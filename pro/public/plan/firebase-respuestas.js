// Envía las respuestas del embudo /plan/ a Firestore.
//
// - Cada visitante entra con una sesión anónima de Firebase (sin nombre,
//   correo ni teléfono) y escribe un solo documento:
//   plan_funnel_responses/{uid de la sesión}. Si avanza, el mismo documento
//   se actualiza.
// - Formato v3: las respuestas van con el formato de la app
//   (OnboardingPlanAnswers.toJson), así la app las usa tal cual para armar el
//   plan cuando la persona contrata. Contrato y reglas en el repo kipzone-app:
//   docs/onboarding/contrato_respuestas_plan_v3.md y firebase/firestore.rules
//   (validFunnelDocV3). Si Firestore rechaza el envío, el embudo sigue
//   funcionando igual: nada de esto bloquea al usuario.
// - El SDK se carga recién con la primera respuesta, para que la portada
//   abra rápido.
// - Cuenta: la sesión anónima se convierte en una cuenta de Apple, Google
//   o correo SIN cambiar de ID (linkWith…), así las respuestas quedan en
//   su cuenta. Si esa cuenta ya existía en KipZone, se entra con ella y las
//   respuestas se copian a su documento. El ID de la cuenta es el mismo que
//   usa la app en RevenueCat (Purchases.logIn con el UID de Firebase).

import { firebaseConfig } from './firebase-config.js?v=1';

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
      // App con nombre propio: no se mezcla con otras sesiones de Firebase.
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

// Arma el documento v3 solo con campos permitidos por las reglas. Las
// respuestas van sin campos vacíos (null): la app los toma como «sin
// responder».
const ANSWER_KEYS = ['v', 'goal', 'experience', 'currentDays', 'minutesPerRun',
  'referenceMeters', 'referenceSeconds', 'referenceUnknown', 'weeklySessions',
  'availableDays', 'longRunDay', 'longRunAnswered', 'startDate', 'weeks',
  'raceDay', 'withRace', 'goalSeconds', 'goalTimeAnswered', 'includeStrength',
  'strengthLevel', 'strengthFocus', 'strengthMinutes', 'strengthPerWeek',
  'strengthDays', 'gear', 'dumbbellUnits'];

// Sobre la persona (validFunnelProfile): van aparte porque la app no los usa
// para armar el plan. Solo se manda lo que respondió.
const PROFILE_KEYS = ['age', 'sex', 'planBefore'];

function toDocument(snapshot) {
  const answers = {};
  for (const key of ANSWER_KEYS) {
    const value = snapshot.answers[key];
    if (value === null || value === undefined) continue;
    answers[key] = Array.isArray(value) ? value.slice() : value;
  }
  for (const key of ['availableDays', 'strengthDays']) {
    if (answers[key]) answers[key] = [...new Set(answers[key])].sort((a, b) => a - b);
  }
  const doc = {
    v: 3,
    answers,
    savedAt: snapshot.savedAt,
    source: 'web',
    lastStep: String(snapshot.step).slice(0, 20),
    reachedPaywall: !!snapshot.reachedPaywall,
    platform: snapshot.platform,
  };
  const profile = {};
  for (const key of PROFILE_KEYS) {
    const value = snapshot.profile && snapshot.profile[key];
    if (value && value !== 'skip') profile[key] = value;
  }
  if (Object.keys(profile).length) doc.profile = profile;
  if (snapshot.storeClick) doc.storeClick = snapshot.storeClick;
  if (snapshot.utm && Object.keys(snapshot.utm).length) doc.utm = snapshot.utm;
  return doc;
}

let withoutProfile = false; // Las reglas publicadas aún no aceptan `profile`.

async function flush() {
  if (!pending || disabled) return;
  const snapshot = withoutProfile ? { ...pending, profile: null } : pending;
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
      const saved = existing && existing.exists() ? existing.data() : null;
      // Gana la copia respondida más tarde: si la cuenta ya tiene respuestas
      // más nuevas (de la app), no se pisan con unas más antiguas de la web.
      if (saved && saved.v === 3 && typeof saved.savedAt === 'string' && saved.savedAt > data.savedAt) {
        createdFor = uid;
        return;
      }
      if (saved) await fs.updateDoc(ref, data);
      else await fs.setDoc(ref, { ...data, createdAt: fs.serverTimestamp() });
      createdFor = uid;
    } else {
      await fs.updateDoc(ref, data);
    }
  } catch (error) {
    // Reglas aún no publicadas, sesión anónima apagada o sin conexión: no
    // se reintenta en esta visita para no gastar lecturas ni batería.
    // Si lo rechazado es el perfil, las respuestas del plan se mandan igual.
    if (error && error.code === 'permission-denied' && toDocument(snapshot).profile) {
      withoutProfile = true;
      pending = pending || snapshot;
      await flush();
      return;
    }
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
  const has = (id) => user.providerData.some((p) => p.providerId === id);
  const provider = has('apple.com') ? 'apple' : has('google.com') ? 'google' : 'password';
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

// Contraseña al azar para las cuentas creadas solo con el correo. Nadie la ve
// ni se guarda: la persona crea la suya con el enlace que recibe.
function randomPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return `${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}aA1!`;
}

// method: 'apple' | 'google' | 'email' | 'quick' (solo correo, para el
// navegador de Instagram). «quick» solo crea cuentas nuevas: si el correo ya
// tiene cuenta falla con auth/email-already-in-use y nunca entra en ella. Devuelve { uid, email, provider, existing }.
// Los errores llevan .code de Firebase para mostrar un mensaje claro.
// idToken (y rawNonce con Apple): el permiso cuando se entró por la página de
// Google o de Apple, sin ventana.
export async function createAccount({ method, email, password, name, login, idToken, rawNonce }) {
  const { auth, authSdk } = await loadSdk();
  const user = auth.currentUser;
  let existing = false;
  if (idToken) {
    const credential = method === 'apple'
      ? new authSdk.OAuthProvider('apple.com').credential({ idToken, rawNonce })
      : authSdk.GoogleAuthProvider.credential(idToken);
    try {
      if (user && user.isAnonymous) await authSdk.linkWithCredential(user, credential);
      else await authSdk.signInWithCredential(auth, credential);
    } catch (error) {
      if (!['auth/credential-already-in-use', 'auth/email-already-in-use'].includes(error.code)) throw error;
      // Ya tiene cuenta de KipZone: Google o Apple comprobó que es suya.
      await authSdk.signInWithCredential(auth, credential);
      existing = true;
    }
  } else if (method === 'google' || method === 'apple') {
    let provider;
    let fromError;
    if (method === 'google') {
      provider = new authSdk.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      fromError = (error) => authSdk.GoogleAuthProvider.credentialFromError(error);
    } else {
      // «Iniciar sesión con Apple»: el mismo proveedor que usa la app en iPhone.
      provider = new authSdk.OAuthProvider('apple.com');
      provider.addScope('email');
      provider.addScope('name');
      provider.setCustomParameters({ locale: 'es' });
      fromError = (error) => authSdk.OAuthProvider.credentialFromError(error);
    }
    try {
      if (user && user.isAnonymous) await authSdk.linkWithPopup(user, provider);
      else await authSdk.signInWithPopup(auth, provider);
    } catch (error) {
      if (error.code !== 'auth/credential-already-in-use') throw error;
      // Ya tiene cuenta de KipZone con ese Google o Apple: se entra con ella.
      const credential = fromError(error);
      if (!credential) throw error;
      await authSdk.signInWithCredential(auth, credential);
      existing = true;
    }
  } else if (method === 'quick') {
    // Corrigió el correo y escribió el mismo: sigue con su cuenta.
    const same = user && !user.isAnonymous && (user.email || '').toLowerCase() === email.toLowerCase();
    if (!same) {
      const secret = randomPassword();
      if (user && user.isAnonymous) await authSdk.linkWithCredential(user, authSdk.EmailAuthProvider.credential(email, secret));
      else await authSdk.createUserWithEmailAndPassword(auth, email, secret);
    }
  } else if (login) {
    await authSdk.signInWithEmailAndPassword(auth, email, password);
    existing = true;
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
    void flush();
  }
  const member = auth.currentUser;
  // Tras autenticar, ninguna tarea secundaria debe retener el embudo.
  const registration = method === 'email' && !existing;
  if (registration) {
    void authSdk.updateProfile(member, { displayName: name }).catch(() => {});
  }
  // Con «quick», el enlace para crear la contraseña también confirma el correo.
  const mail = method === 'quick' ? resetPassword(member.email)
    : registration && !member.emailVerified ? sendVerification(member.uid) : null;
  const verification = mail && mail.then(() => 'sent', () => 'failed');
  return { ...accountOf(member), existing, needsPassword: method === 'quick', name: member.displayName || (registration ? name : ''), verification };
}

export async function sendVerification(uid) {
  const { auth, authSdk } = await loadSdk();
  const user = auth.currentUser;
  if (!user || user.uid !== uid || user.isAnonymous) throw new Error('Sesión inválida');
  auth.languageCode = 'es';
  await authSdk.sendEmailVerification(user);
}

// Correo para recuperar la contraseña.
export async function resetPassword(email) {
  const { auth, authSdk } = await loadSdk();
  auth.languageCode = 'es';
  await authSdk.sendPasswordResetEmail(auth, email);
}
