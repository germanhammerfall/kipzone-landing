// Envía las respuestas del embudo /plan/ a Firestore.
//
// - Cada visitante entra con una sesión anónima de Firebase (sin nombre,
//   correo ni teléfono) y escribe un solo documento:
//   plan_funnel_responses/{uid de la sesión}. Si avanza, el mismo documento
//   se actualiza.
// - Las reglas que lo permiten están en plan/firestore.plan-funnel.rules.proposed
//   y hay que agregarlas a firebase/firestore.rules del repo kipzone-app.
//   Mientras no estén publicadas, Firestore rechaza el envío y el embudo
//   sigue funcionando igual: nada de esto bloquea al usuario.
// - El SDK se carga recién con la primera respuesta, para que la portada
//   abra rápido.
// - «Guarda tu plan»: la sesión anónima se convierte en una cuenta de Google
//   o de correo SIN cambiar de ID (linkWith…), así las respuestas quedan en
//   su cuenta. Si esa cuenta ya existía en KipZone, se entra con ella y las
//   respuestas se copian a su documento. El ID de la cuenta es el mismo que
//   usa la app en RevenueCat (Purchases.logIn con el UID de Firebase).

import { firebaseConfig } from '../organizadores/firebase-client.js?v=1';

export { toDocument };

const SDK = '10.14.1';
const COLLECTION = 'plan_funnel_responses';
const WAIT_MS = 1500;

let sdkPromise = null;
let timer = 0;
let pending = null;
let createdFor = null; // UID cuyo documento ya se creó en esta visita
let disabled = false;
let lastSnapshot = null;

function loadSdk() {
  if (!sdkPromise) {
    sdkPromise = Promise.all([
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-firestore.js`),
    ]).then(async ([appSdk, authSdk, fs]) => {
      // App con nombre propio: no se mezcla con la sesión de organizadores.
      const name = 'kipzone-plan';
      const app = appSdk.getApps().find((a) => a.name === name) || appSdk.initializeApp(firebaseConfig, name);
      const auth = authSdk.getAuth(app);
      // Espera a saber si ya había sesión guardada, pero con un límite: en
      // algunos navegadores esa revisión puede quedarse pegada.
      await Promise.race([
        new Promise((resolve) => { const stop = authSdk.onAuthStateChanged(auth, () => { stop(); resolve(); }); }),
        new Promise((resolve) => { window.setTimeout(resolve, 4000); }),
      ]);
      if (!auth.currentUser) await authSdk.signInAnonymously(auth);
      return { db: fs.getFirestore(app), auth, authSdk, fs };
    }).catch((error) => {
      // Sin conexión al bajar el SDK: se vuelve a intentar con el próximo cambio.
      sdkPromise = null;
      throw error;
    });
  }
  return sdkPromise;
}

// Arma el documento solo con campos permitidos por las reglas. Las claves
// siguen el orden de las 13 preguntas.
function toDocument(snapshot) {
  const a = snapshot.answers;
  const answers = {};
  const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
  if (a.goal) answers.goal = a.goal; // 1
  if (a.level) answers.level = a.level; // 2
  if (Number.isInteger(a.currentDays)) answers.currentDays = a.currentDays; // 3
  if (Number.isInteger(a.minutes)) answers.minutes = a.minutes; // 4
  if (a.weeklyKmUnknown) answers.weeklyKmUnknown = true; // 5
  else if (typeof snapshot.weeklyKm === 'number') answers.weeklyKm = snapshot.weeklyKm;
  if (a.longestKmUnknown) answers.longestKmUnknown = true; // 6
  else if (typeof snapshot.longestKm === 'number') answers.longestKm = snapshot.longestKm;
  if (Number.isInteger(a.sessions)) answers.sessions = a.sessions; // 7
  if (Array.isArray(a.availableDays) && a.availableDays.length) answers.availableDays = a.availableDays.slice(0, 7); // 8
  if (Number.isInteger(a.longRunDay)) answers.longRunDay = a.longRunDay; // 9
  if (Number.isInteger(a.weeks)) answers.weeks = a.weeks; // 10
  if (isDate(a.startDate)) answers.startDate = a.startDate; // 11
  if (a.hasRace) answers.hasRace = a.hasRace; // 12
  if (a.hasRace === 'yes' && isDate(a.raceDate)) answers.raceDate = a.raceDate;
  if (Number.isInteger(snapshot.refSeconds)) { // 13
    answers.refMeters = a.refMeters;
    answers.refSeconds = snapshot.refSeconds;
    answers.refSuggested = !!a.refSuggested;
  }
  const doc = {
    v: 2,
    answers,
    lastStep: snapshot.step,
    reachedPaywall: snapshot.reachedPaywall,
    platform: snapshot.platform,
  };
  if (snapshot.storeClick) doc.storeClick = snapshot.storeClick;
  if (snapshot.utm && Object.keys(snapshot.utm).length) doc.utm = snapshot.utm;
  return doc;
}

async function flush() {
  if (!pending || disabled) return;
  const snapshot = pending;
  pending = null;
  try {
    const { db, auth, fs } = await loadSdk();
    const uid = auth.currentUser.uid;
    const ref = fs.doc(db, COLLECTION, uid);
    const data = { ...toDocument(snapshot), updatedAt: fs.serverTimestamp() };
    if (createdFor !== uid) {
      // La primera vez se crea con su fecha de inicio; si ya existía (volvió
      // otro día con la misma sesión), se actualiza sin tocar esa fecha.
      const existing = await fs.getDoc(ref).catch(() => null);
      if (existing && existing.exists()) await fs.updateDoc(ref, data);
      else await fs.setDoc(ref, { ...data, createdAt: fs.serverTimestamp() });
      createdFor = uid;
    } else {
      await fs.updateDoc(ref, data);
    }
  } catch (error) {
    // Reglas aún no publicadas, sesión anónima apagada o sin conexión: no
    // se reintenta en esta visita para no gastar lecturas ni batería.
    if (error && (error.code === 'permission-denied' || error.code === 'auth/operation-not-allowed' || error.code === 'auth/admin-restricted-operation')) {
      disabled = true;
    }
    console.info('[plan] respuestas no enviadas:', error && error.code ? error.code : error);
  }
}

// Programa un envío. Si llegan varios cambios seguidos, se manda solo el
// último (Firestore admite como mucho un cambio por segundo por documento).
export function sendAnswers(snapshot, { now = false } = {}) {
  lastSnapshot = snapshot;
  if (disabled) return;
  pending = snapshot;
  window.clearTimeout(timer);
  timer = window.setTimeout(flush, now ? 0 : WAIT_MS);
}

// ---- Cuenta: «Guarda tu plan» ----

function accountOf(user) {
  if (!user || user.isAnonymous) return null;
  const provider = user.providerData.some((p) => p.providerId === 'google.com') ? 'google' : 'password';
  return { uid: user.uid, email: user.email || '', provider };
}

// Cuenta ya creada en este navegador (o null).
export async function currentAccount() {
  try {
    const { auth } = await loadSdk();
    return accountOf(auth.currentUser);
  } catch (_) {
    return null;
  }
}

// method: 'google' | 'email'. Devuelve { uid, email, provider, existing }.
// Los errores llevan .code de Firebase para mostrar un mensaje claro.
export async function createAccount({ method, email, password }) {
  const { auth, authSdk } = await loadSdk();
  const user = auth.currentUser;
  let existing = false;
  if (method === 'google') {
    const provider = new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      if (user && user.isAnonymous) await authSdk.linkWithPopup(user, provider);
      else await authSdk.signInWithPopup(auth, provider);
    } catch (error) {
      if (error.code !== 'auth/credential-already-in-use') throw error;
      // Ya tiene cuenta de KipZone con ese Google: se entra con ella.
      const credential = authSdk.GoogleAuthProvider.credentialFromError(error);
      await authSdk.signInWithCredential(auth, credential);
      existing = true;
    }
  } else {
    const credential = authSdk.EmailAuthProvider.credential(email, password);
    try {
      if (user && user.isAnonymous) await authSdk.linkWithCredential(user, credential);
      else await authSdk.createUserWithEmailAndPassword(auth, email, password);
    } catch (error) {
      if (error.code !== 'auth/email-already-in-use' && error.code !== 'auth/credential-already-in-use') throw error;
      // Ese correo ya tiene cuenta: se entra con su contraseña.
      await authSdk.signInWithEmailAndPassword(auth, email, password);
      existing = true;
    }
  }
  // Las respuestas van al documento de la cuenta (nuevo si cambió el UID).
  disabled = false;
  if (lastSnapshot) {
    pending = lastSnapshot;
    window.clearTimeout(timer);
    await flush();
  }
  return { ...accountOf(auth.currentUser), existing };
}

// Correo para recuperar la contraseña.
export async function resetPassword(email) {
  const { auth, authSdk } = await loadSdk();
  await authSdk.sendPasswordResetEmail(auth, email);
}
