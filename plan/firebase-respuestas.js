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

import { firebaseConfig } from '../organizadores/firebase-client.js?v=1';

export { toDocument };

const SDK = '10.14.1';
const COLLECTION = 'plan_funnel_responses';
const WAIT_MS = 1500;

let sdkPromise = null;
let timer = 0;
let pending = null;
let created = false;
let disabled = false;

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
      const user = auth.currentUser || (await authSdk.signInAnonymously(auth)).user;
      return { db: fs.getFirestore(app), uid: user.uid, fs };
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
    const { db, uid, fs } = await loadSdk();
    const ref = fs.doc(db, COLLECTION, uid);
    const data = { ...toDocument(snapshot), updatedAt: fs.serverTimestamp() };
    if (!created) {
      // La primera vez se crea con su fecha de inicio; si ya existía (volvió
      // otro día con la misma sesión), se actualiza sin tocar esa fecha.
      const existing = await fs.getDoc(ref).catch(() => null);
      if (existing && existing.exists()) await fs.updateDoc(ref, data);
      else await fs.setDoc(ref, { ...data, createdAt: fs.serverTimestamp() });
      created = true;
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
  if (disabled) return;
  pending = snapshot;
  window.clearTimeout(timer);
  timer = window.setTimeout(flush, now ? 0 : WAIT_MS);
}
