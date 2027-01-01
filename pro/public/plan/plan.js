import * as E from './engine.js?v=2';
import { strengthSession } from './fuerza.js?v=1';
import { sendAnswers, createAccount, currentAccount, sendVerification, resetPassword } from './firebase-respuestas.js?v=11';

// =====================================================================
// 1. COSAS QUE PUEDES CAMBIAR SIN SABER PROGRAMAR
// =====================================================================

// Prueba social REAL. Mientras estén vacías, esa pantalla no se muestra al
// público (para verla con el hueco marcado: pro.kipzone.run/plan/?borrador).
// No pongas números ni frases que no sean reales.
// Ejemplo de número:      { value: '1.200', label: 'corredores en Santiago' }
// Ejemplo de testimonio:  { quote: 'Texto exacto', name: 'Nombre A.', detail: 'Corre 10K' }
// photo (opcional): solo la foto real de esa persona y con su permiso.
const PROOF = {
  stats: [],
  testimonials: [
    {
      quote: 'Con Kipzone cada salida tiene un propósito concreto. El equipo ajusta ritmos y sesiones a mi nivel actual, responde ágilmente y aclara cada consulta. Excelente valor por lo que entrega; totalmente recomendable.',
      name: 'Coni',
      photo: 'assets/testimonio-coni.jpg',
      detail: 'Probó la app',
    },
    {
      quote: 'Kipzone destaca por su personalización real: acomoda objetivos, tiempos disponibles y nivel físico en un plan coherente. La sincronización con Apple Watch permite registrar cada sesión sin fricción.',
      name: 'Matías',
      photo: 'assets/testimonio-matias.jpg',
      detail: 'Probó la app',
    },
  ],
};

// Pago web con Polar (polar.sh), que es el comerciante registrado.
// WEB_PURCHASE_LINK es el link de pago de Polar (Catalog > Checkout Links)
// terminado en ?reference_id={uid}: Polar guarda el UID de Firebase en la
// suscripción, y la función polarWebhook (repo kipzone-app) activa
// «Kipzone Pro» en RevenueCat para ese UID.
// En Polar, el Success URL del link debe ser https://pro.kipzone.run/plan/?compra=ok
// Ejemplo: 'https://buy.polar.sh/polar_cl_XXXX?reference_id={uid}'
// Vacío = pago web en pausa: el plan lleva a descargar la app.
const WEB_PURCHASE_LINK = 'https://buy.polar.sh/polar_cl_DO6AYtvnOmHcYhEvg0IwjzXlLr2t6aKmloE8F1BWujX?reference_id={uid}';

// Productos de Polar (Catalog > Products > ⋮ > Copy product ID). Sirven para
// que el plan elegido en la web quede marcado en el pago.
const POLAR_PRODUCTS = {
  annual: '30bd956e-65dd-49c2-8257-03820d0f3e52',
  monthly: 'd604018e-5999-4177-af76-77b6c63e6882',
};

// Precios que cobra Polar en cada moneda: [mensual, anual]. DEBEN ser los
// mismos que están en Polar (Catalog > Products). Si cambias un precio en
// Polar, cámbialo aquí también. Los países sin moneda propia pagan en USD.
const WEB_PRICES = {
  USD: [4.99, 29.99],
  CLP: [4990, 29990],
  ARS: [8013.20, 33159.10],
  BOB: [36.99, 154.99],
  BRL: [27.99, 114.99],
  COP: [18000, 76000],
  CRC: [2400, 10000],
  MXN: [109, 445],
  PEN: [17.99, 74.99],
  PYG: [30000, 125000],
};
// Monedas que se muestran sin decimales.
const NO_CENTS = new Set(['CLP', 'COP', 'CRC', 'PYG']);
const COUNTRY_CURRENCY = { CL: 'CLP', AR: 'ARS', BO: 'BOB', BR: 'BRL', CO: 'COP', CR: 'CRC', MX: 'MXN', PE: 'PEN', PY: 'PYG' };

// «Continuar con Apple» y «Continuar con Google» dentro de Instagram.
// En Facebook y TikTok no están probados: ahí solo salen con /plan/?google=1.
// Direcciones de vuelta que deben estar autorizadas:
// - Google Cloud > Clientes > Web client: https://pro.kipzone.run/plan/google/
// - Apple Developer > Identifiers > Services IDs > com.revive.redsocial.web >
//   Return URLs: https://pro.kipzone.run/plan/apple/
const GOOGLE_CLIENT = '989094287116-mvobufue88lqjlg2591g5jg362t5f05j.apps.googleusercontent.com';
const APPLE_CLIENT = 'com.revive.redsocial.web';

const APP_STORE = 'https://apps.apple.com/app/id6805294126';
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.revive.redsocial';

// =====================================================================
// 2. RESPUESTAS GUARDADAS
// =====================================================================
// Las MISMAS preguntas que el onboarding de la app, con el mismo formato
// (OnboardingPlanAnswers.toJson del repo kipzone-app). Contrato:
// kipzone-app/docs/onboarding/contrato_respuestas_plan_v3.md
// Se guardan en el navegador (30 días) y en Firebase
// (plan_funnel_responses/{uid}, v3). La app las toma cuando la persona
// contrata Premium y arma con ellas su plan diario.
// Para verlas en tu navegador: pro.kipzone.run/plan/?ver=respuestas

const STORAGE_KEY = 'kipzone-embudo-v3';
const MAX_AGE = 30 * 86400000;

const UTM_KEYS = ['source', 'medium', 'campaign', 'content'];
function readUtm() {
  const params = new URLSearchParams(window.location.search);
  const utm = {};
  for (const key of UTM_KEYS) {
    const value = params.get(`utm_${key}`);
    if (value) utm[key] = value.slice(0, 100);
  }
  return utm;
}

// Mismos campos y valores iniciales que la app.
function emptyAnswers() {
  return {
    v: 1,
    goal: null,
    experience: null,
    currentDays: null,
    minutesPerRun: null,
    referenceMeters: 5000,
    referenceSeconds: null,
    referenceUnknown: false,
    weeklySessions: null,
    availableDays: [],
    longRunDay: null,
    longRunAnswered: false,
    startDate: null,
    weeks: null,
    raceDay: null,
    withRace: null,
    goalSeconds: null,
    goalTimeAnswered: false,
    includeStrength: null,
    strengthLevel: null,
    strengthFocus: null,
    strengthMinutes: 30,
    strengthPerWeek: null,
    strengthDays: [],
    gear: [],
    dumbbellUnits: 2,
  };
}

// Sobre la persona. Va aparte de las respuestas del plan: la app no usa estos
// datos para armarlo, así que no pueden mezclarse con ellas.
function emptyProfile() {
  return { age: null, sex: null, planBefore: null };
}

function load() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && saved.version === 3 && Date.now() - saved.savedAt < MAX_AGE) {
      return {
        step: saved.step,
        motive: MOTIVES.find(m => m.id === saved.motive)?.id,
        answers: { ...emptyAnswers(), ...saved.answers },
        profile: { ...emptyProfile(), ...saved.profile },
        answersSavedAt: saved.answersSavedAt || new Date(saved.savedAt).toISOString(),
        utm: saved.utm || {},
        reachedPaywall: !!saved.reachedPaywall,
        account: saved.account || null,
        deferred: false, // El aplazamiento solo vale en el recorrido actual.
      };
    }
  } catch (_) {
    // Navegador sin almacenamiento (modo privado): se empieza de cero.
  }
  return { step: 'cover', answers: emptyAnswers(), profile: emptyProfile(), answersSavedAt: null, utm: {}, reachedPaywall: false, account: null };
}

let lastAnswersJson = null;

function save() {
  // La hora de las respuestas cambia solo cuando cambia una respuesta: entre
  // la app y la web gana la copia respondida más tarde.
  const json = JSON.stringify(state.answers);
  if (json !== lastAnswersJson || !state.answersSavedAt) {
    state.answersSavedAt = new Date().toISOString();
    lastAnswersJson = json;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 3,
      savedAt: Date.now(),
      answersSavedAt: state.answersSavedAt,
      step: state.step,
      motive: state.motive,
      answers: state.answers,
      profile: state.profile,
      utm: state.utm,
      reachedPaywall: state.reachedPaywall,
      account: state.account,
    }));
  } catch (_) {
    // Si no se puede guardar, el embudo sigue funcionando igual.
  }
  if (hasProgress()) send();
}

// Copia en Firebase. Solo desde la primera respuesta: quien abre la portada
// y se va no deja nada.
function send(extra = {}, now = false) {
  sendAnswers({
    answers: state.answers,
    profile: state.profile,
    savedAt: state.answersSavedAt || new Date().toISOString(),
    step: state.step,
    reachedPaywall: state.reachedPaywall,
    platform: platform(),
    utm: state.utm,
    ...extra,
  }, { now });
}

function forget() {
  accountUid = null;
  accountName = '';
  accountEmail = '';
  restoring = false;
  state.account = null;
  switchingAccount = false;
  resumeAfterLogin = null;
  accountResetOffer = false;
  login = false;
  welcome = null;
  state.deferred = false;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (_) {
    // Nada que borrar.
  }
}

// Eventos para medir el embudo (Google Tag Manager u otro). Sin respuestas.
// Eventos del embudo a Google Analytics (gtag en index.html). Si un
// bloqueador lo impide, la encuesta sigue igual.
function track(event, detail = {}) {
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', event, { sitio: window.location.hostname, ...detail });
    }
  } catch (_) { /* la medición nunca rompe la encuesta */ }
}

// =====================================================================
// 3. TEXTOS, ÍCONOS Y REGLAS DE LA APP
// =====================================================================

const ICONS = {
  calendar: '<rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 10h16M9 3v4m6-4v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  seed: '<path d="M12 20v-8m0 0c0-4 3-7 7-7 0 4-3 7-7 7Zm0 0C12 8 9 5 5 5c0 4 3 7 7 7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  shoe: '<path d="M3 16h15a3 3 0 0 0 3-3c-3 0-6-1-8-4l-2 1-2-2-3 1-3 7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  medal: '<circle cx="12" cy="15" r="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m9 10.5-3-7.5h4l2 5m3 2.5 3-7.5h-4l-1.2 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  flag: '<path d="M5 21V4m0 0h11l-2 4 2 4H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  waves: '<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  target: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  bars: '<path d="M5 20v-6m5 6V8m5 12v-9m5 9V4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  person: '<circle cx="12" cy="7" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 20a7 7 0 0 1 14 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="m12 16 4-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  watch: '<rect x="6" y="6" width="12" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 6l.8-3h4.4l.8 3M9 18l.8 3h4.4l.8-3M12 9.5V12l1.8 1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4M12 13v4m-4 3h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  zone: '<path d="M12 3a9 9 0 1 0 9 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M17 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z" fill="currentColor"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M21 11v2M7 11v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  dumbbell: '<path d="M3 10v4m3-6v8m12-8v8m3-6v4M6 12h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  help: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.8" r="1.1" fill="currentColor"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 18h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  card: '<rect x="3" y="6" width="18" height="12.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 10.5h18M6.5 15h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  none: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M6 18 18 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  up: '<path d="M4 17l6-6 4 4 6-7m0 0h-5m5 0v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  google: '<path fill="currentColor" d="M21.35 11.1H12v2.98h5.38c-.24 1.42-1.68 4.16-5.38 4.16-3.24 0-5.88-2.68-5.88-5.99S8.76 6.26 12 6.26c1.84 0 3.08.79 3.78 1.46l2.58-2.48C16.7 3.69 14.56 2.75 12 2.75 6.89 2.75 2.75 6.89 2.75 12S6.89 21.25 12 21.25c5.34 0 8.87-3.75 8.87-9.04 0-.61-.07-1.07-.15-1.53Z"/>',
  apple: '<path fill="currentColor" d="M16.6 2c.12 1.2-.4 2.4-1.13 3.25-.8.9-2.1 1.6-3.3 1.5-.16-1.17.45-2.4 1.18-3.18C14.17 2.66 15.52 2.05 16.6 2ZM20.5 17.3c-.48 1.06-.7 1.53-1.32 2.47-.87 1.31-2.1 2.95-3.6 2.98-1.34.02-1.7-.87-3.53-.86-1.83.01-2.22.88-3.56.86-1.5-.03-2.68-1.51-3.55-2.83C2.5 16.23 2 11.46 3.51 9.12c1.08-1.67 2.78-2.65 4.37-2.65 1.62 0 2.64.9 3.98.9 1.3 0 2.1-.91 3.96-.91 1.41 0 2.9.76 3.96 2.07-3.48 1.9-2.92 6.88.72 8.77Z"/>',
  android: '<path fill="currentColor" d="M6.5 8.5h11A4 4 0 0 0 16 5.38l1.23-2.13-.87-.5-1.25 2.16a7 7 0 0 0-6.22 0L7.64 2.75l-.87.5L8 5.38A4 4 0 0 0 6.5 8.5Zm2.75-2a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Zm5.5 0a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5ZM6.5 10v8a1 1 0 0 0 1 1H8v2a1 1 0 0 0 2 0v-2h4v2a1 1 0 0 0 2 0v-2h.5a1 1 0 0 0 1-1v-8h-11ZM4 10a1 1 0 0 0-1 1v6a1 1 0 0 0 2 0v-6a1 1 0 0 0-1-1Zm16 0a1 1 0 0 0-1 1v6a1 1 0 0 0 2 0v-6a1 1 0 0 0-1-1Z"/>',
};

// Distancias con plan real en la app (onboardingGoals).
const GOALS = [
  { value: 'fiveK', short: '5K', title: '5K', sub: '5 kilómetros', meters: 5000, race: false, weeks: [8, 12, 16], recommended: 12 },
  { value: 'tenK', short: '10K', title: '10K', sub: '10 kilómetros', meters: 10000, race: false, weeks: [8, 12, 16], recommended: 12 },
  { value: 'halfMarathon', short: '21K', title: 'Media maratón', sub: '21 kilómetros', meters: 21097.5, race: true, weeks: [12, 16, 20], recommended: 16, minWeeks: 12, maxWeeks: 20 },
  { value: 'marathon', short: '42K', title: 'Maratón', sub: '42 kilómetros', meters: 42195, race: true, weeks: [16, 20, 24], recommended: 20, minWeeks: 16, maxWeeks: 24 },
];

const LEVELS = [
  { value: 'starting', label: 'Estoy empezando', icon: 'seed' },
  { value: 'regular', label: 'Corro con regularidad', icon: 'shoe' },
  { value: 'experienced', label: 'Tengo experiencia', icon: 'medal' },
];

const AGES = [
  ['13-17', '13 a 17', 'Con permiso de tu madre, padre o tutor'],
  ['18-24', '18 a 24'],
  ['25-34', '25 a 34'],
  ['35-44', '35 a 44'],
  ['45-54', '45 a 54'],
  ['55+', '55 o más'],
];

const SEXES = [
  ['male', 'Masculino'],
  ['female', 'Femenino'],
  ['nonBinary', 'No binario'],
  ['skip', 'Prefiero no decirlo'],
];

const PLANS_BEFORE = [
  { value: 'never', label: 'Nunca', icon: 'seed' },
  { value: 'free', label: 'Sí, uno gratis', icon: 'phone' },
  { value: 'paid', label: 'Sí, uno pagado', icon: 'card' },
  { value: 'coach', label: 'Sí, con entrenador', icon: 'person' },
];

const STRENGTH_LEVELS = [
  { value: 'beginner', label: 'Principiante' },
  { value: 'intermediate', label: 'Intermedio' },
  { value: 'advanced', label: 'Avanzado' },
];

// Material, en el orden de la app (OnboardingGear).
const GEAR = [
  ['bodyweight', 'Solo mi peso corporal'],
  ['band', 'Banda elástica'],
  ['barbell', 'Barra con discos'],
  ['bench', 'Banco'],
  ['dumbbells', 'Mancuernas'],
  ['kettlebell', 'Pesa rusa'],
  ['pullUpBar', 'Barra de dominadas'],
  ['jumpRope', 'Cuerda para saltar'],
  ['medicineBall', 'Balón medicinal'],
  ['stabilityBall', 'Pelota de estabilidad'],
  ['abWheel', 'Rueda abdominal'],
  ['cableStation', 'Máquina de poleas'],
  ['fullGym', 'Gimnasio completo'],
];
// Lo que marca «Gimnasio completo»: todo menos el peso corporal.
const FULL_GYM = ['band', 'barbell', 'bench', 'dumbbells', 'kettlebell', 'pullUpBar', 'jumpRope', 'medicineBall', 'stabilityBall', 'abWheel', 'cableStation'];

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const DAY_LOWER = DAY_NAMES.map((d) => d.toLowerCase());
const DAY_CHIPS = ['L', 'M', 'Mi', 'J', 'V', 'S', 'D'];
const DAY_SHORT = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const goalOf = (ans = state.answers) => GOALS.find((g) => g.value === ans.goal);
// Días mínimos de carrera: 2 para 5K, 10K, empezar y volver; 3 para 21K y 42K (mínimo del motor de carrera de la app).
const minRunDays = (ans = state.answers) => (goalOf(ans)?.race ? 3 : 2);
const isRaceGoal = (ans = state.answers) => goalOf(ans)?.race === true;

// Minutos que corre hoy por semana (salidas × minutos por salida).
const currentMinutes = (a = state.answers) => (!a.currentDays ? 0 : a.currentDays * (a.minutesPerRun || 0));
const levelOf = (a = state.answers) => E.trainingLevel({ experience: a.experience, minutes: currentMinutes(a) });

// La marca que se usa: la elegida o la sugerida por nivel (como la app).
function referenceSeconds(a = state.answers) {
  if (!a.referenceUnknown && a.referenceSeconds != null) return a.referenceSeconds;
  return Math.round(E.SUGGESTED_FIVE_K[levelOf(a)] * a.referenceMeters / 5000);
}

// Tiempo estimado para la meta, desde la marca (Riegel), redondeado al minuto.
function estimatedGoalSeconds(a = state.answers) {
  const meters = goalOf(a)?.meters || 5000;
  const t = referenceSeconds(a) * (meters / a.referenceMeters) ** 1.06;
  return Math.round(t / 60) * 60;
}

const needsRace = (a = state.answers) => isRaceGoal(a) || a.withRace === true;

// Semanas del plan: con carrera, del inicio a la semana de la carrera
// incluida; sin carrera, las elegidas.
function planWeeks(a = state.answers) {
  if (needsRace(a)) {
    if (!validDate(a.startDate) || !validDate(a.raceDay)) return null;
    const days = daysBetween(a.startDate, a.raceDay);
    return days < 0 ? null : Math.floor(days / 7) + 1;
  }
  return a.weeks;
}

// =====================================================================
// 4. AYUDANTES
// =====================================================================

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

const svg = (name) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = ICONS[name];
  return el;
};

const header = (eyebrow, title, lead) => [
  eyebrow && h('p', { class: 'eyebrow' }, eyebrow),
  h('h1', { id: 'titulo' }, title),
  lead && h('p', { class: 'lead' }, lead),
];

// Una opción. `lead` es un texto corto a la izquierda (5K, 12…).
function row({ label, sub, icon, lead, badge, checked, onClick, multi = false }) {
  return h('li', {},
    h('button', { type: 'button', class: 'row', role: multi ? 'checkbox' : 'radio', 'aria-checked': String(!!checked), onclick: onClick },
      icon && h('span', { class: 'icon' }, svg(icon)),
      lead && h('span', { class: 'icon lead-text' }, lead),
      h('span', { class: 'row-text' },
        h('span', { class: 'row-label' }, h('b', {}, label, badge && h('span', { class: 'badge' }, badge)), sub && h('small', {}, sub)),
        h('span', { class: 'mark', 'aria-hidden': 'true' }))));
}

const list = (...rows) => h('ul', { class: 'list', role: 'radiogroup', 'aria-labelledby': 'titulo' }, rows);

// Tarjetas grandes en cuadrícula, para respuestas muy cortas.
function tiles(options, { selected, onPick }) {
  return h('div', { class: 'tiles', role: 'radiogroup', 'aria-labelledby': 'titulo' },
    options.map(([value, label, sub]) => h('button', { type: 'button', class: 'tile', role: 'radio', 'aria-checked': String(selected === value), onclick: () => onPick(value) },
      h('b', {}, label), sub && h('small', {}, sub))));
}

// Botones de números o días en una fila.
function chips(values, { label, selected, onPick, enabled = () => true, tall = false, aria }) {
  return h('div', { class: `segments${tall ? '' : ' segments-small'}`, style: `grid-template-columns: repeat(${values.length}, 1fr)`, role: 'group', 'aria-label': aria || null },
    values.map((v) => h('button', {
      type: 'button',
      class: 'segment',
      role: 'checkbox',
      'aria-checked': String(!!selected(v)),
      disabled: !enabled(v),
      onclick: () => onPick(v),
    }, label(v))));
}

const hint = (text) => h('p', { class: 'hint' }, text);
const fieldLabel = (text) => h('p', { class: 'field-label' }, text);

// Cambia una respuesta y vuelve a dibujar.
function set(change) {
  change(state.answers);
  save();
  render();
}

// Elige y pasa sola a la siguiente pantalla (preguntas de una sola opción).
function choose(change) {
  set(change);
  advance();
}

function chooseProfile(key, value) {
  state.profile[key] = value;
  save();
  render();
  advance();
}

function advance() {
  window.clearTimeout(advanceTimer);
  advanceTimer = window.setTimeout(next, reduceMotion() ? 0 : 280);
}

function toggleDay(days, d) {
  const chosen = new Set(days);
  if (chosen.has(d)) chosen.delete(d);
  else chosen.add(d);
  return [...chosen].sort((x, y) => x - y);
}

let advanceTimer = 0;

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const dateOf = (text) => new Date(`${text}T12:00:00`);

function today() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
}

function plusDays(text, n) {
  const d = dateOf(text);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

const weekday = (text) => ((dateOf(text).getDay() + 6) % 7) + 1; // 1 = lunes

const daysBetween = (from, to) => Math.round((dateOf(to) - dateOf(from)) / 86400000);

function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text || '')) return false;
  const d = dateOf(text);
  return !Number.isNaN(d.getTime()) && isoDate(d) === text;
}

// «sábado 9 de mayo», como la app.
function longDate(text) {
  if (!validDate(text)) return '';
  const d = dateOf(text);
  return `${DAY_LOWER[weekday(text) - 1]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}
const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function shortDate(text) {
  const d = dateOf(text);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

const todayIso = () => isoDate(today());
const startOrToday = () => (validDate(state.answers.startDate) ? state.answers.startDate : todayIso());

// El domingo de la semana w del plan (semana 1 = la del inicio).
function sundayOfWeek(w) {
  const first = plusDays(startOrToday(), (w - 1) * 7);
  return plusDays(first, (7 - weekday(first)) % 7);
}

const weeksUntil = (race) => Math.floor(daysBetween(startOrToday(), race) / 7) + 1;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const weekdayPlural = (d) => (d >= 6 ? `${DAY_LOWER[d - 1]}s` : DAY_LOWER[d - 1]);

// Ritmo posible: entre 2:30 y 15:00 por kilómetro (los límites de la app).
function paceOk(seconds, meters) {
  if (!(seconds > 0)) return false;
  const pace = seconds / (meters / 1000);
  return pace >= 150 && pace <= 900;
}

// Ritmos con las mismas fórmulas de la app (engine.js).
function paces(a = state.answers) {
  const seconds = referenceSeconds(a);
  if (!paceOk(seconds, a.referenceMeters)) return null;
  try {
    const est = E.estimate(a.referenceMeters, seconds);
    const [fast, slow] = E.easyPace(est.vdot);
    const goal = goalOf(a);
    const target = goal && goal.meters !== a.referenceMeters ? E.equivalentRaceSeconds(est.vdot, goal.meters) : null;
    return { threshold: E.formatPace(est.threshold), easy: `${E.formatPace(fast)}–${E.formatPace(slow)}`, target, goal };
  } catch (_) {
    return null;
  }
}

function platform() {
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
}

// Elegir la distancia ajusta lo que depende de ella, como en la app.
function pickGoal(a, g) {
  a.goal = g.value;
  if (!g.weeks.includes(a.weeks)) a.weeks = null;
  if (g.race) {
    a.withRace = true;
  } else {
    a.goalSeconds = null;
    a.goalTimeAnswered = false;
    if (a.withRace === true && !a.raceDay) a.withRace = null;
  }
  if (a.referenceSeconds == null) a.referenceMeters = g.race ? 10000 : 5000;
}

// Cambiar de distancia desde «Ajustemos un detalle» (conserva la carrera).
function switchGoal(a, value) {
  const g = GOALS.find((x) => x.value === value);
  a.goal = value;
  if (!g.race) {
    a.withRace = !!a.raceDay;
    if (!g.weeks.includes(a.weeks)) a.weeks = g.recommended;
    a.goalSeconds = null;
  }
}

// =====================================================================
// 5. LAS PANTALLAS, EN ORDEN (las preguntas, igual que la app)
// =====================================================================
// kind: 'cover' portada · 'question' pregunta (cuenta en la barra) ·
// 'value' pantalla de confianza · 'account' cuenta · 'loading' ·
// 'summary' · 'paywall'. when: solo aparece si se cumple la condición.

// La motivación orienta la presentación. El motor sigue usando distancia,
// experiencia y volumen reales, sin inferirlos de esta respuesta.
const MOTIVES = [
  { id: 'race', label: 'Entrenar para una carrera', icon: 'flag' },
  { id: 'begin', label: 'Empezar a correr de cero', icon: 'seed' },
  { id: 'faster', label: 'Mejorar mis tiempos', icon: 'target' },
  { id: 'return', label: 'Volver a correr', icon: 'shoe' },
];

const INTRO = {
  race: {
    title: 'Llega a la largada con un plan',
    slides: [
      ['mi-objetivo', 'Tu carrera tiene fecha. Tu plan también.', 'Dinos cuándo corres y repartimos tu preparación en las semanas que quedan.'],
      ['hoy', 'Cada día sabes qué correr', 'Cuánto tiempo, a qué ritmo y cuándo descansar. Abres la app y sales.'],
      ['resumen', 'Cabe en tu semana real', 'Eliges qué días corres y cuál prefieres para el fondo. El plan se arma alrededor.'],
    ],
  },
  faster: {
    title: 'Mejora tu marca sin correr siempre a tope',
    slides: [
      ['mi-objetivo', 'Tus ritmos salen de tu marca', 'Dinos tu tiempo en 5K, 10K, 21K o 42K y calculamos a qué ritmo entrenar.'],
      ['resumen', 'Suave de verdad. Fuerte con control.', 'La mayoría de tus minutos van cómodos. Los intervalos, al ritmo que corresponde a tu marca.'],
      ['hoy', 'Tu reloj te guía', 'Cada sesión llega a tu Garmin o Apple Watch con sus tramos y sus ritmos.'],
    ],
  },
  begin: {
    title: 'Empieza con una vuelta a la manzana',
    intro: 'Conquista territorios con KipZone. Tu plan adapta el método noruego a tus primeros pasos, alternando caminatas y trote suave.',
    slides: [
      ['preguntas', 'Un plan hecho con tus respuestas', 'Tus días, tus minutos y tu nivel. Nada genérico.'],
      ['hoy', 'Tu sesión de hoy, en tu reloj', 'Cuánto correr, a qué ritmo y cuándo descansar, directo en tu Garmin o Apple Watch.'],
      ['map', 'Conquista territorios de tu ciudad', 'Una motivación extra para salir a correr.'],
    ],
  },
  return: {
    title: 'Vuelve a correr a tu ritmo',
    intro: 'Recupera el hábito conquistando territorios en KipZone. Adaptamos el método noruego a lo que corres hoy.',
    slides: [
      ['preguntas', 'Un plan hecho con tus respuestas', 'Tus días, tus minutos y tu nivel. Nada genérico.'],
      ['hoy', 'Tu sesión de hoy, en tu reloj', 'Cuánto correr, a qué ritmo y cuándo descansar, directo en tu Garmin o Apple Watch.'],
      ['map', 'Conquista territorios de tu ciudad', 'Una motivación extra para salir a correr.'],
    ],
  },
};

function renderTrust() {
  const info = INTRO[state.motive];
  const performance = !info.intro;
  const source = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  return {
    className: 'intro trust',
    body: [
      h('div', { class: 'honor' },
        h('strong', { class: performance ? 'medals' : '' }, performance ? '2' : 'Miles'),
        h('span', {}, performance ? 'oros olímpicos' : 'de descargas'),
        !performance && h('small', {}, 'Google Play y App Store')),
      h('h1', { id: 'titulo' }, info.title),
      h('p', { class: 'lead' }, info.intro || 'Con el método noruego entrenó Jakob Ingebrigtsen, oro en Tokio y París. KipZone lleva sus principios a tu nivel, tus ritmos y tu semana.'),
      h('details', { class: 'sources' },
        h('summary', {}, 'Conoce el método noruego'),
        h('p', {}, 'Mucho trote suave y sesiones de intensidad controlada según tu experiencia y tus minutos semanales.'),
        source('https://www.mariusbakken.com/the-norwegian-model.html', 'Marius Bakken · El modelo noruego'),
        source('https://pmc.ncbi.nlm.nih.gov/articles/PMC10000870/', 'Casado y colaboradores · Estudio de 2023'),
        performance && source('https://worldathletics.org/athletes/norway/jakob-ingebrigtsen-14653717', 'World Athletics · Jakob Ingebrigtsen')),
    ],
    cta: { label: 'Siguiente', onClick: next },
  };
}

function renderBenefit(index) {
  const slides = INTRO[state.motive].slides;
  const [image, title, description] = slides[index];
  const map = image === 'map';
  const src = map ? '../assets/territory-frames-360/frame-052.webp' : '../assets/app/' + image + '.webp';
  return {
    className: 'intro benefit',
    body: [
      h('div', { class: 'device-window', 'aria-hidden': 'true' },
        h('div', { class: 'device' }, h('img', { src, alt: '', fetchpriority: 'high' }))),
      h('div', { class: 'benefit-dots', role: 'img', 'aria-label': `Beneficio ${index + 1} de 3` },
        slides.map((_, i) => h('span', { class: i === index ? 'active' : '' }))),
      h('p', { class: 'eyebrow' }, 'Con KipZone'),
      h('h1', { id: 'titulo' }, title),
      h('p', { class: 'lead' }, description),
    ],
    cta: { label: index === 2 ? 'Continuar' : 'Siguiente', onClick: next },
  };
}

// Los cuatro niveles, del más básico al más completo. El nivel no se elige:
// sale de lo que corre hoy, con las mismas reglas de la app (trainingLevel).
// `race` es el texto para 21K y 42K, que usan el motor de carrera.
// Nombre comercial y promesa de cada nivel. `week` y `race` dicen solo lo que
// el motor de la app entrena de verdad (level_plan.dart y race_plan.dart).
const TRAINING_LEVELS = [
  { id: 'start', name: 'Despegue', hours: 'Desde cero', win: 'De caminar a correr sin parar', week: 'Intervalos de carrera y caminata que avanzan por etapas.', raceWin: 'Construye tu distancia', race: 'Un fondo que crece por etapas, con ritmos calculados para ti.' },
  { id: 'base', name: 'Base Aeróbica', hours: 'Menos de 4 h', win: 'Gana ritmo con pocas horas', week: '1 sesión de umbral de lactato por semana y rodajes suaves.' },
  { id: 'method', name: 'Umbral Noruego', hours: '4 a 6 h', win: 'Sostén un ritmo más rápido', week: 'Hasta 2 sesiones de umbral de lactato por semana, más un fondo.' },
  { id: 'volume', name: 'Nivel Avanzado', hours: 'Más de 6 h', win: 'Potencia tu motor aeróbico', week: 'Hasta 2 sesiones de umbral por semana y más kilómetros suaves.' },
];

// Lo que trae de verdad la semana de la persona: «2 sesiones de umbral, 1
// rodaje suave y 1 fondo por semana». En 21K y 42K la semana cambia por fases
// y la arma la app: ahí va el texto general.
function weekText(week) {
  const count = (kind) => week.sessions.filter(({ session }) => session?.kind === kind).length;
  const quality = count('quality');
  const easy = count('easy');
  const long = count('long');
  const parts = [
    quality && plural(quality, 'sesión de umbral', 'sesiones de umbral'),
    easy && plural(easy, 'rodaje suave', 'rodajes suaves'),
    long && plural(long, 'fondo', 'fondos'),
  ].filter(Boolean);
  return `${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0]} por semana.`;
}

// Los 4 planes, del más básico al más completo, con el de la persona
// destacado. Cuál le toca sale de lo que corre hoy, igual que en la app.
function planLadder(week) {
  const level = levelOf();
  const race = isRaceGoal();
  return h('ol', { class: 'ladder', 'aria-label': 'Planes, del más básico al más completo' },
    TRAINING_LEVELS.map((l, i) => {
      const yours = l.id === level;
      const detail = yours && week && level !== 'start' ? weekText(week) : (race && l.race) || l.week;
      return h('li', { class: `rung${yours ? ' is-yours' : ''}`, 'aria-current': yours ? 'true' : null },
        h('span', { class: 'rung-bars', 'aria-hidden': 'true' }, TRAINING_LEVELS.map((_, n) => h('i', { class: n <= i ? 'on' : '' }))),
        h('div', { class: 'rung-text' },
          h('div', { class: 'rung-name' }, yours && h('span', { class: 'rung-tag' }, 'Tu plan'), h('b', {}, l.name), h('span', { class: 'rung-hours' }, l.hours, l.id !== 'start' && h('span', {}, ' por semana'))),
          h('small', {}, (race && l.raceWin) || l.win),
          h('p', {}, detail)));
    }));
}

// La fuerza que va a recibir en la app: sus días y su sesión. Igual que en la
// app, hay una sesión en cada día que eligió.
function strengthPlan(a = state.answers) {
  if (!a.includeStrength) return null;
  const session = strengthSession(a);
  return session && { ...session, days: [...a.strengthDays].sort((x, y) => x - y) };
}

const strengthFocusLabel = (a = state.answers) => (a.strengthFocus === 'fullBody' ? 'Cuerpo completo' : 'Piernas y tronco');

// «Martes y jueves»
function daysText(days) {
  const names = days.map((d, i) => (i ? DAY_LOWER[d - 1] : DAY_NAMES[d - 1]));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0];
}

const doseText = (e) => `${plural(e.sets, 'serie', 'series')} de ${e.target} ${e.measure === 'time' ? 'segundos' : 'repeticiones'}${e.perSide ? ' por lado' : ''}`;

const SCREENS = [
  {
    id: 'cover',
    kind: 'cover',
    render: () => ({
      body: [
        h('figure', { class: 'cover-art' }, h('img', { src: document.getElementById('cover-photo')?.href || 'assets/club-kipzone.webp', width: 1200, height: 800, alt: '', fetchpriority: 'high' })),
        h('div', { class: 'cover-copy' },
          h('p', { class: 'eyebrow' }, 'KipZone Pro'),
          h('h1', { id: 'titulo' }, 'Corramos ', h('span', {}, 'juntos.')),
          h('p', { class: 'lead' }, 'Cuéntanos qué distancia te ilusiona correr y qué días puedes entrenar. Armemos un plan a tu ritmo.'),
          hasProgress() && h('button', { type: 'button', class: 'resume', onclick: () => { state.answers = emptyAnswers(); state.profile = emptyProfile(); state.motive = null; forget(); render(); } }, 'Empezar de cero')),
      ],
      cta: { label: hasProgress() ? 'Seguir donde quedé' : 'Crear mi plan', onClick: () => (hasProgress() ? resumePlan() : next()) },
      note: '3 minutos · Cuestionario gratuito',
    }),
  },

  {
    id: 'motive', kind: 'question',
    render: () => ({
      body: [
        header('Tu objetivo', '¿En qué podemos ayudarte?'),
        list(MOTIVES.map(({ id, label, icon }) => row({
          label, icon, checked: state.motive === id,
          onClick: () => { state.motive = id; save(); render(); },
        }))),
      ],
      cta: { label: 'Continuar', disabled: !state.motive, onClick: () => {
        track('embudo_objetivo', { motivo: state.motive });
        next();
      } },
    }),
  },
  // Segunda pregunta. Opcional: «Prefiero no decirlo» nunca se envía.
  {
    id: 'sex',
    kind: 'question',
    render: () => ({
      className: 'question gender-screen',
      body: [
        h('h1', { id: 'titulo' }, '¿Cuál es tu género?'),
        h('p', { class: 'lead' }, 'Nos ayuda a conocer a nuestros corredores. No será visible en tu perfil.'),
        list(SEXES.map(([value, label]) => row({ label, checked: state.profile.sex === value, onClick: () => { state.profile.sex = value; save(); render(); } }))),
      ],
      cta: { label: 'Continuar', disabled: !state.profile.sex, onClick: next },
    }),
  },
  { id: 'method', kind: 'value', render: renderTrust },
  ...[0, 1, 2].map(index => ({
    id: 'benefit' + (index + 1), kind: 'value', render: () => renderBenefit(index),
  })),

  // ---- Distancia ----
  {
    id: 'goal',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu meta', '¿Qué distancia quieres preparar?'),
        list(GOALS.map((g) => row({ lead: g.short, label: g.title, sub: g.sub, checked: state.answers.goal === g.value, onClick: () => choose((a) => pickGoal(a, g)) }))),
      ],
    }),
  },

  // ---- Nivel ----
  {
    id: 'level',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu nivel', '¿Cómo describes tu nivel?'),
        list(LEVELS.map((l) => row({ ...l, checked: state.answers.experience === l.value, onClick: () => set((a) => { a.experience = l.value; }) }))),
      ],
      cta: { label: 'Continuar', onClick: next, disabled: !done.level() },
    }),
  },

  // ---- Planes anteriores ----
  {
    id: 'planBefore',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu experiencia', '¿Has seguido un plan de entrenamiento antes?'),
        list(PLANS_BEFORE.map(({ value, ...o }) => row({ ...o, checked: state.profile.planBefore === value, onClick: () => chooseProfile('planBefore', value) }))),
      ],
    }),
  },

  // ---- Lo que corre hoy ----
  {
    id: 'current',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const runs = a.currentDays > 0;
      return {
        body: [
          header('Tu semana actual', '¿Cuánto corres hoy en una semana normal?'),
          fieldLabel('Salidas por semana'),
          chips([1, 2, 3, 4, 5, 6, 7], { label: String, selected: (v) => v === a.currentDays, onPick: (v) => set((x) => { x.currentDays = v; }), aria: 'Salidas por semana' }),
          h('div', { class: `dim${runs ? '' : ' is-off'}` },
            fieldLabel('Minutos por salida'),
            chips([20, 30, 45, 60, 90], { label: String, selected: (v) => runs && v === a.minutesPerRun, onPick: (v) => set((x) => { x.minutesPerRun = v; }), enabled: () => runs, aria: 'Minutos por salida' })),
          runs && a.minutesPerRun && hint(`${a.currentDays} × ${a.minutesPerRun} min = ${currentMinutes()} min por semana.`),
          h('div', { class: 'spaced' }, list(row({ icon: 'seed', label: 'Todavía no corro', checked: a.currentDays === 0, onClick: () => set((x) => { x.currentDays = 0; x.minutesPerRun = null; }) }))),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: !done.current() },
      };
    },
  },

  // ---- Resultado: el nivel que le corresponde ----

  // ---- Cuenta obligatoria después de las primeras preguntas ----
  { id: 'account', kind: 'account', when: () => !accountUid && !state.deferred, render: renderAccount },
  { id: 'welcome', kind: 'account', when: () => Boolean(welcome), render: renderWelcome },

  // ---- Sobre la persona ----
  {
    id: 'age',
    kind: 'question',
    render: () => ({
      body: [
        header('Sobre ti', '¿Qué edad tienes?', 'Nos ayuda a conocer a nuestros corredores. No cambia tu plan.'),
        tiles(AGES, { selected: state.profile.age, onPick: (v) => chooseProfile('age', v) }),
      ],
    }),
  },

  // ---- Marca de referencia ----
  {
    id: 'reference',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const seconds = referenceSeconds();
      const valid = a.referenceUnknown || paceOk(seconds, a.referenceMeters);
      const result = paces();
      return {
        body: [
          header('Tu ritmo', '¿En cuánto tiempo correrías hoy esta distancia?', 'Elige la que conozcas. Puede ser distinta de tu meta.'),
          chips(GOALS.map((g) => g.meters), {
            label: (m) => GOALS.find((g) => g.meters === m).short,
            selected: (m) => !a.referenceUnknown && m === a.referenceMeters,
            onPick: (m) => set((x) => {
              x.referenceUnknown = false;
              if (m !== x.referenceMeters) { x.referenceMeters = m; x.referenceSeconds = null; }
              if (x.referenceSeconds == null) x.referenceSeconds = referenceSeconds(x);
            }),
            aria: 'Distancia',
          }),
          h('div', { class: `field dim${a.referenceUnknown ? ' is-off' : ''}` },
            timeWheels(seconds, (v) => { a.referenceSeconds = v; save(); updateReference(); })),
          h('p', { class: 'note time-problem', role: 'alert', 'data-time-problem': '' }, valid ? '' : 'Revisa el tiempo: parece muy rápido o muy lento.'),
          a.referenceUnknown && hint(`Usaremos un tiempo estimado para tu nivel: ${E.formatDuration(seconds)} en ${GOALS.find((g) => g.meters === a.referenceMeters)?.short || '5K'}.`),
          h('div', { class: 'metrics', 'data-metrics': '' }, !a.referenceUnknown && result && metricsFor(result)),
          h('div', { class: 'spaced' }, h('ul', { class: 'list', role: 'group' },
            row({ icon: 'help', label: 'Todavía no sé mi tiempo', sub: 'Usamos uno de referencia para tu nivel.', multi: true, checked: a.referenceUnknown, onClick: () => set((x) => { x.referenceUnknown = !x.referenceUnknown; }) }))),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: !valid },
      };
    },
  },

  // ---- Días de carrera ----
  {
    id: 'frequency',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu plan', '¿Cuántos días a la semana te gustaría correr?'),
        chips([2, 3, 4, 5, 6], { label: String, tall: true, enabled: (v) => v >= minRunDays(), selected: (v) => v === state.answers.weeklySessions, onPick: (v) => choose((x) => { x.weeklySessions = v; }), aria: 'Días por semana' }),
        hint('Con 3 o 4 días ya se progresa.'),
      ],
    }),
  },

  // ---- Días disponibles ----
  {
    id: 'available',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const need = a.weeklySessions || 3;
      const n = a.availableDays.length;
      return {
        body: [
          header('Tu plan', '¿Qué días tienes disponibles?'),
          chips([1, 2, 3, 4, 5, 6, 7], {
            label: (d) => DAY_CHIPS[d - 1],
            selected: (d) => a.availableDays.includes(d),
            onPick: (d) => set((x) => {
              x.availableDays = toggleDay(x.availableDays, d);
              if (x.longRunDay && !x.availableDays.includes(x.longRunDay)) { x.longRunDay = null; x.longRunAnswered = false; }
            }),
            aria: 'Días disponibles',
          }),
          hint(n >= need ? 'Listo. Con más días el plan tiene margen para acomodar tu semana.' : `Elige al menos ${plural(need, 'día', 'días')}.`),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: n < need },
      };
    },
  },

  // ---- Día del fondo ----
  {
    id: 'longRun',
    kind: 'question',
    render: () => {
      const a = state.answers;
      if (a.longRunDay && !a.availableDays.includes(a.longRunDay)) a.longRunDay = null;
      return {
        body: [
          header('Tu plan', '¿Qué día prefieres para tu fondo?', 'El fondo es tu salida más larga de la semana.'),
          list(
            a.availableDays.map((d) => row({ label: DAY_NAMES[d - 1], checked: a.longRunAnswered && a.longRunDay === d, onClick: () => choose((x) => { x.longRunDay = d; x.longRunAnswered = true; }) })),
            row({ label: 'Sin preferencia', sub: 'Lo ubica el plan.', checked: a.longRunAnswered && a.longRunDay == null, onClick: () => choose((x) => { x.longRunDay = null; x.longRunAnswered = true; }) })),
        ],
      };
    },
  },

  // ---- Inicio ----
  {
    id: 'start',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const t = todayIso();
      const tomorrow = plusDays(t, 1);
      const monday = plusDays(t, ((8 - weekday(t) - 1) % 7) + 1);
      // Los domingos, «Mañana» ya es el próximo lunes: se muestra una sola vez.
      const options = [['Hoy', t], ['Mañana', tomorrow], ['Próximo lunes', monday]]
        .filter(([, date], i, all) => all.findIndex(([, d]) => d === date) === i);
      const quick = options.map(([, date]) => date);
      const custom = validDate(a.startDate) && !quick.includes(a.startDate);
      return {
        body: [
          header('Tu plan', '¿Cuándo quieres empezar tu plan?'),
          list(
            options.map(([label, date]) =>
              row({ icon: 'calendar', label, sub: longDate(date), checked: a.startDate === date, onClick: () => choose((x) => { x.startDate = date; }) })),
            datePickerRow({ label: custom ? capital(longDate(a.startDate)) : 'Elegir otra fecha', sub: custom ? 'Otra fecha' : null, checked: custom, min: t, max: plusDays(t, 183), value: a.startDate || t, onPick: (v) => choose((x) => { x.startDate = v; }) })),
        ],
      };
    },
  },

  // ---- Carrera ----
  {
    id: 'race',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const goal = goalOf() || GOALS[0];
      const race = a.withRace === false ? null : a.raceDay;
      const quick = goal.weeks.map((w) => [sundayOfWeek(w), w]);
      const custom = validDate(race) && !quick.some(([d]) => d === race);
      const start = startOrToday();
      return {
        body: [
          header('Tu carrera', '¿Cuándo es tu carrera?', goal.race ? 'Contamos las semanas desde tu inicio.' : `Si no tienes una, igual preparamos tus ${goal.short}.`),
          list(
            quick.map(([date, w]) => row({ lead: String(w), label: capital(longDate(date)), sub: `${w} semanas de plan`, badge: w === goal.recommended ? 'Recomendado' : null, checked: race === date, onClick: () => choose((x) => { x.raceDay = date; x.withRace = true; }) })),
            datePickerRow({ label: custom ? capital(longDate(race)) : 'Elegir otra fecha', sub: custom ? `${weeksUntil(race)} semanas de plan` : null, checked: custom, min: start, max: plusDays(start, 26 * 7 - 1), value: validDate(race) ? race : sundayOfWeek(goal.recommended), onPick: (v) => choose((x) => { x.raceDay = v; x.withRace = true; }) }),
            !goal.race && row({ icon: 'up', label: 'No tengo carrera', sub: `Solo quiero mejorar mi ${goal.short}.`, checked: a.withRace === false, onClick: () => choose((x) => { x.withRace = false; }) })),
        ],
      };
    },
  },

  // ---- Meta de tiempo (21K y 42K) ----
  {
    id: 'goalTime',
    kind: 'question',
    when: () => isRaceGoal(),
    render: () => {
      const a = state.answers;
      const goal = goalOf();
      const seconds = a.goalSeconds ?? estimatedGoalSeconds();
      const none = a.goalTimeAnswered && a.goalSeconds == null;
      const valid = none || paceOk(seconds, goal.meters);
      return {
        body: [
          header('Tu meta', `¿Tienes una meta de tiempo para tus ${goal.short}?`, 'Opcional. Tu plan entrena desde tu forma actual.'),
          h('div', { class: `field dim${none ? ' is-off' : ''}` },
            timeWheels(seconds, (v) => { a.goalSeconds = v; a.goalTimeAnswered = true; save(); updateGoalTime(); })),
          h('p', { class: 'note time-problem', role: 'alert', 'data-time-problem': '' }, valid ? '' : 'Revisa el tiempo: parece muy rápido o muy lento.'),
          !none && a.goalSeconds == null && hint(`Estimado según tu marca: ${E.formatDuration(seconds)}. Muévelo o sigue sin meta.`),
          h('div', { class: 'spaced' }, list(
            row({ icon: 'flag', label: `Usar ${E.formatDuration(seconds)} como meta`, checked: a.goalSeconds != null && !none, onClick: () => set((x) => { x.goalSeconds = seconds; x.goalTimeAnswered = true; }) }),
            row({ icon: 'none', label: 'Sin meta de tiempo', checked: none, onClick: () => set((x) => { x.goalSeconds = null; x.goalTimeAnswered = true; }) }))),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: !(valid && (a.goalTimeAnswered || a.goalSeconds != null)) },
      };
    },
  },

  // ---- Duración (5K y 10K sin carrera) ----
  {
    id: 'weeks',
    kind: 'question',
    when: () => !isRaceGoal() && state.answers.withRace === false,
    render: () => {
      const goal = goalOf() || GOALS[0];
      const start = startOrToday();
      return {
        body: [
          header('Tu plan', '¿Cuánto quieres que dure tu plan?'),
          list(goal.weeks.map((w) => row({ lead: String(w), label: `${w} semanas`, sub: `Hasta el ${longDate(plusDays(start, w * 7 - 1))}`, badge: w === goal.recommended ? 'Recomendado' : null, checked: state.answers.weeks === w, onClick: () => choose((x) => { x.weeks = w; }) }))),
        ],
      };
    },
  },

  // ---- Prueba social ----
  {
    id: 'proof',
    kind: 'value',
    // Sin números ni testimonios reales, no se muestra al público.
    when: () => PROOF.stats.length > 0 || PROOF.testimonials.length > 0 || new URLSearchParams(window.location.search).has('borrador'),
    render: () => {
      const empty = !PROOF.stats.length && !PROOF.testimonials.length;
      return {
        className: 'value',
        body: [
          header('Comunidad KipZone', PROOF.testimonials.length ? 'Lo que dicen quienes ya entrenan con KipZone.' : 'Corredores que ya salen a conquistar.'),
          PROOF.stats.length > 0 && h('div', { class: 'stats-row' }, PROOF.stats.map((s) => h('div', { class: 'metric is-accent' }, h('b', {}, s.value), h('span', {}, s.label)))),
          PROOF.testimonials.length > 0 && h('ul', { class: 'testimonials' }, PROOF.testimonials.map((t) =>
            h('li', { class: 'testimonial' }, h('blockquote', {}, `«${t.quote}»`), h('footer', {}, t.photo && h('img', { src: t.photo, width: 44, height: 44, alt: '' }), h('span', {}, t.name, t.detail ? ` · ${t.detail}` : ''))))),
          empty && [
            h('div', { class: 'placeholder', role: 'note' }, h('b', {}, 'Espacio para números reales'), h('p', {}, 'Ej.: corredores activos o kilómetros conquistados. Se completa en PROOF.stats, en plan/plan.js.')),
            h('div', { class: 'placeholder', role: 'note' }, h('b', {}, 'Espacio para testimonios reales'), h('p', {}, 'Frases textuales de usuarios, con su permiso. Se completa en PROOF.testimonials, en plan/plan.js.')),
          ],
        ],
        cta: { label: 'Continuar', onClick: next },
      };
    },
  },

  // ---- Fuerza ----
  {
    id: 'strength',
    kind: 'question',
    render: () => ({
      body: [
        header('Fuerza', '¿Te gustaría sumar fuerza a tu plan?'),
        list(
          row({ icon: 'dumbbell', label: 'Sí, añadir fuerza', sub: 'Ejercicios para corredores, con videos.', checked: state.answers.includeStrength === true, onClick: () => choose((x) => { x.includeStrength = true; }) }),
          row({ icon: 'shoe', label: 'Solo quiero correr', sub: 'Puedes sumarla más adelante.', checked: state.answers.includeStrength === false, onClick: () => choose((x) => { x.includeStrength = false; }) })),
      ],
    }),
  },
  {
    id: 'strengthLevel',
    kind: 'question',
    when: () => state.answers.includeStrength === true,
    render: () => ({
      body: [
        header('Fuerza', '¿Qué experiencia tienes entrenando fuerza?'),
        list(STRENGTH_LEVELS.map((l) => row({ label: l.label, checked: state.answers.strengthLevel === l.value, onClick: () => choose((x) => { x.strengthLevel = l.value; }) }))),
      ],
    }),
  },
  {
    id: 'strengthFocus',
    kind: 'question',
    when: () => state.answers.includeStrength === true,
    render: () => ({
      body: [
        header('Fuerza', '¿En qué quieres enfocarte?'),
        list(
          row({ icon: 'shoe', label: 'Fuerza para correr', sub: 'Piernas y tronco.', checked: state.answers.strengthFocus === 'legsCore', onClick: () => choose((x) => { x.strengthFocus = 'legsCore'; }) }),
          row({ icon: 'person', label: 'Fuerza integral', sub: 'Cuerpo completo.', checked: state.answers.strengthFocus === 'fullBody', onClick: () => choose((x) => { x.strengthFocus = 'fullBody'; }) })),
      ],
    }),
  },
  {
    id: 'strengthMinutes',
    kind: 'question',
    when: () => state.answers.includeStrength === true,
    render: () => ({
      body: [
        header('Fuerza', '¿Cuánto tiempo tienes por sesión?'),
        list([20, 30, 45].map((m) => row({ lead: String(m), label: `${m} minutos`, badge: m === 30 ? 'Recomendado' : null, checked: state.answers.strengthMinutes === m, onClick: () => choose((x) => { x.strengthMinutes = m; }) }))),
      ],
      cta: { label: 'Continuar', onClick: next },
    }),
  },
  {
    id: 'strengthPerWeek',
    kind: 'question',
    when: () => state.answers.includeStrength === true,
    render: () => ({
      body: [
        header('Fuerza', '¿Cuántas sesiones de fuerza quieres por semana?'),
        chips([1, 2], { label: String, tall: true, selected: (v) => v === state.answers.strengthPerWeek, onPick: (v) => choose((x) => { x.strengthPerWeek = v; }), aria: 'Sesiones por semana' }),
        hint('Una o dos sesiones bastan para correr mejor.'),
      ],
    }),
  },
  {
    id: 'strengthDays',
    kind: 'question',
    when: () => state.answers.includeStrength === true,
    render: () => {
      const a = state.answers;
      const need = a.strengthPerWeek || 1;
      const n = a.strengthDays.length;
      return {
        body: [
          header('Fuerza', '¿Qué días te acomoda entrenar fuerza?', 'Pueden ser distintos de tus días de carrera.'),
          chips([1, 2, 3, 4, 5, 6, 7], { label: (d) => DAY_CHIPS[d - 1], selected: (d) => a.strengthDays.includes(d), onPick: (d) => set((x) => { x.strengthDays = toggleDay(x.strengthDays, d); }), aria: 'Días de fuerza' }),
          hint(n >= need ? 'El plan deja descanso entre fuerza y tus días más exigentes.' : `Elige al menos ${plural(need, 'día', 'días')}.`),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: n < need },
      };
    },
  },
  {
    id: 'gear',
    kind: 'question',
    when: () => state.answers.includeStrength === true,
    render: () => {
      const a = state.answers;
      const toggle = (g) => set((x) => {
        const has = (k) => x.gear.includes(k);
        if (g === 'fullGym') {
          x.gear = has('fullGym') ? x.gear.filter((k) => k !== 'fullGym') : [...new Set([...x.gear, 'fullGym', ...FULL_GYM])];
          return;
        }
        x.gear = has(g) ? x.gear.filter((k) => k !== g) : [...x.gear, g];
        // Quitar algo del gimnasio deja de ser «completo».
        if (FULL_GYM.includes(g) && !x.gear.includes(g)) x.gear = x.gear.filter((k) => k !== 'fullGym');
      });
      return {
        body: [
          header('Fuerza', '¿Con qué equipo cuentas?', '«Gimnasio completo» marca todo: quita lo que no tengas.'),
          h('ul', { class: 'list', role: 'group', 'aria-labelledby': 'titulo' },
            GEAR.map(([key, label]) => [
              row({ label, multi: true, checked: a.gear.includes(key), onClick: () => toggle(key) }),
              key === 'dumbbells' && a.gear.includes('dumbbells') && h('li', { class: 'sub-choice' },
                chips([1, 2], { label: (v) => (v === 1 ? 'Una' : 'Dos'), selected: (v) => v === a.dumbbellUnits, onPick: (v) => set((x) => { x.dumbbellUnits = v; }), aria: 'Mancuernas' })),
            ])),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: !a.gear.length },
      };
    },
  },

  { id: 'finishAccount', kind: 'account', when: () => !accountUid && state.deferred, render: renderAccount },
  {
    id: 'loading',
    kind: 'loading',
    render: () => {
      const goal = goalOf();
      const text = h('p', { 'aria-live': 'polite' }, 'Revisamos tus días, tu nivel y tu meta.');
      window.clearTimeout(advanceTimer);
      advanceTimer = window.setTimeout(next, reduceMotion() ? 300 : 1400);
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ring.setAttribute('class', 'ring');
      ring.setAttribute('viewBox', '0 0 72 72');
      ring.setAttribute('aria-hidden', 'true');
      ring.innerHTML = '<circle class="track" cx="36" cy="36" r="32"/><circle class="fill" cx="36" cy="36" r="32"/>';
      return { className: 'loading', body: [ring, h('h1', { id: 'titulo' }, `Armando tu plan${goal ? ` de ${goal.short}` : ''}…`), text] };
    },
  },

  { id: 'summary', kind: 'summary', render: renderPlan },
  { id: 'paywall', kind: 'paywall', render: renderPaywall },
  { id: 'trial', kind: 'paywall', render: renderTrial },
  { id: 'download', kind: 'paywall', render: renderDownload },
];

function feature(icon, title, text) {
  return h('li', { class: 'feature' },
    h('span', { class: 'feature-icon' }, svg(icon)),
    h('div', {}, h('b', {}, title), text && h('p', {}, text)));
}

function metric(label, value, unit, accent) {
  return h('div', { class: `metric${accent ? ' is-accent' : ''}` }, h('small', {}, label), h('b', {}, value), unit && h('span', {}, unit));
}

function metricsFor(r) {
  return [
    metric('Tu umbral', r.threshold, 'min/km', true),
    metric('Tu ritmo suave', r.easy, 'min/km', true),
    r.target && metric(`Tu ${r.goal.short} hoy`, E.formatDuration(r.target), 'estimado'),
  ];
}

// Fila «Elegir otra fecha» con el calendario del teléfono.
function datePickerRow({ label, sub, checked, min, max, value, onPick }) {
  const input = h('input', {
    class: 'date-overlay',
    type: 'date',
    min,
    max,
    value,
    tabindex: '-1',
    'aria-hidden': 'true',
    onchange: (e) => { if (validDate(e.target.value) && e.target.value >= min && e.target.value <= max) onPick(e.target.value); },
  });
  const li = row({ icon: 'calendar', label, sub, checked, onClick: () => { try { input.showPicker(); } catch (_) { input.focus(); input.click(); } } });
  li.classList.add('date-row');
  li.append(input);
  return li;
}

// ---- Ruedas para elegir un tiempo (horas, minutos, segundos) ----
// En el celular el teclado numérico no trae «:», así que el tiempo se elige
// girando tres ruedas, como el temporizador del iPhone. Funcionan con el
// dedo, con la rueda del mouse, tocando un número o con las flechas.
const WHEEL_ITEM = 44;

function wheelColumn({ values, value, unit, label, onChange }) {
  let index = Math.max(0, values.indexOf(value));
  let ready = false;
  let timer = 0;
  const items = values.map((v, i) => h('div', {
    class: `wheel-item${i === index ? ' is-selected' : ''}`,
    role: 'option',
    'aria-selected': String(i === index),
    onclick: () => scrollTo(i, true),
  }, String(v).padStart(unit === 'h' ? 1 : 2, '0')));
  const col = h('div', { class: 'wheel', role: 'listbox', tabindex: '0', 'aria-label': label }, items);
  function scrollTo(i, smooth) {
    col.scrollTo({ top: i * WHEEL_ITEM, behavior: smooth && !reduceMotion() ? 'smooth' : 'auto' });
  }
  function settle() {
    const i = Math.min(values.length - 1, Math.max(0, Math.round(col.scrollTop / WHEEL_ITEM)));
    if (i === index) return;
    items[index].classList.remove('is-selected');
    items[index].setAttribute('aria-selected', 'false');
    index = i;
    items[index].classList.add('is-selected');
    items[index].setAttribute('aria-selected', 'true');
    onChange(values[index]);
  }
  col.addEventListener('scroll', () => {
    if (!ready) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(settle, 90);
  }, { passive: true });
  col.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      scrollTo(Math.min(values.length - 1, Math.max(0, index + (e.key === 'ArrowDown' ? 1 : -1))), true);
    }
  });
  // Se ubica en el valor actual cuando ya está en pantalla.
  window.requestAnimationFrame(() => {
    scrollTo(index, false);
    window.setTimeout(() => { ready = true; }, 60);
  });
  return h('div', { class: 'wheel-column' }, col, h('span', { class: 'wheel-unit', 'aria-hidden': 'true' }, unit));
}

function timeWheels(total, onChange) {
  const parts = { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const change = (key) => (v) => {
    parts[key] = v;
    const seconds = parts.h * 3600 + parts.m * 60 + parts.s;
    if (seconds > 0) onChange(seconds);
  };
  return h('div', { class: 'wheels' },
    wheelColumn({ values: range(7), value: parts.h, unit: 'h', label: 'Horas', onChange: change('h') }),
    wheelColumn({ values: range(60), value: parts.m, unit: 'min', label: 'Minutos', onChange: change('m') }),
    wheelColumn({ values: range(60), value: parts.s, unit: 's', label: 'Segundos', onChange: change('s') }));
}

const TIME_PROBLEM = 'Revisa el tiempo: parece muy rápido o muy lento.';

// Mientras giran las ruedas se actualiza solo lo que depende del tiempo.
function updateReference() {
  const a = state.answers;
  const valid = a.referenceUnknown || paceOk(referenceSeconds(), a.referenceMeters);
  const result = paces();
  const box = document.querySelector('[data-metrics]');
  if (box) box.replaceChildren(...(result && !a.referenceUnknown ? metricsFor(result).filter(Boolean) : []));
  const warning = document.querySelector('[data-time-problem]');
  if (warning) warning.textContent = valid ? '' : TIME_PROBLEM;
  const button = document.querySelector('.actions .cta');
  if (button) button.disabled = !valid;
}

function updateGoalTime() {
  const a = state.answers;
  const valid = paceOk(a.goalSeconds, goalOf().meters);
  const warning = document.querySelector('[data-time-problem]');
  if (warning) warning.textContent = valid ? '' : TIME_PROBLEM;
  const rows = document.querySelectorAll('.screen .list .row');
  if (rows[0]) {
    rows[0].querySelector('b').textContent = `Usar ${E.formatDuration(a.goalSeconds)} como meta`;
    rows[0].setAttribute('aria-checked', 'true');
  }
  if (rows[1]) rows[1].setAttribute('aria-checked', 'false');
  document.querySelector('.screen .hint')?.remove();
  const button = document.querySelector('.actions .cta');
  if (button) button.disabled = !valid;
}

// ---- Comprobación (las reglas simples del motor de carrera de la app) ----
// La app vuelve a comprobar todo con sus generadores reales al armar el plan.
function checkPlan(a = state.answers) {
  const goal = goalOf(a);
  if (!goal) return { message: 'Elige la distancia.', fixes: [{ label: 'Elegir distancia', step: 'goal' }] };
  if (!goal.race) return null;
  const shorter = goal.value === 'marathon' ? 'halfMarathon' : 'tenK';
  const shorterLabel = goal.value === 'marathon' ? '21K' : '10K';
  if (a.experience === 'starting' || currentMinutes(a) === 0) {
    return {
      message: `Para ${goal.short} primero necesitas una base. Empieza con 10K o 5K y llega más lejos después.`,
      fixes: [
        { label: 'Preparar 10K', apply: (x) => switchGoal(x, 'tenK') },
        { label: 'Preparar 5K', apply: (x) => switchGoal(x, 'fiveK') },
      ],
    };
  }
  if ((a.weeklySessions || 0) < 3) return { message: `Para ${goal.short} necesitas al menos 3 días por semana para correr.`, fixes: [{ label: 'Elegir los días', step: 'frequency' }, { label: `Preparar ${shorterLabel}`, apply: (x) => switchGoal(x, shorter) }] };
  const weeks = planWeeks(a);
  if (weeks == null) return { message: 'Elige la fecha de tu carrera.', fixes: [{ label: 'Elegir la fecha de la carrera', step: 'race' }] };
  if (weeks < goal.minWeeks) {
    return {
      message: `Tu carrera llega muy pronto. ${goal.short} necesita al menos ${goal.minWeeks} semanas.`,
      fixes: [{ label: 'Elegir otra fecha', step: 'race' }, { label: `Preparar ${shorterLabel}`, apply: (x) => switchGoal(x, shorter) }],
    };
  }
  if (weeks > goal.maxWeeks) {
    // Empezar el lunes de la semana que deja las semanas recomendadas.
    const startIso = plusDays(a.raceDay, -(goal.recommended - 1) * 7 - weekday(a.raceDay) + 1);
    return {
      message: 'Tu carrera queda muy lejos para empezar ahora.',
      fixes: [{ label: `Empezar el ${shortDate(startIso)}`, apply: (x) => { x.startDate = startIso; } }, { label: 'Elegir otra fecha', step: 'race' }],
    };
  }
  return null;
}

let fixReturn = null; // pregunta abierta desde «Ajustemos un detalle»

function applyFix(fix) {
  if (fix.apply) set(fix.apply);
  if (fix.step) {
    fixReturn = 'summary';
    go(fix.step);
  }
}

// Lo que el motor de 5K y 10K de la app necesita para la semana tipo.
function engineAnswers(a = state.answers) {
  return {
    experience: a.experience,
    minutes: currentMinutes(a),
    currentDays: a.currentDays ?? 0,
    maxSessions: a.weeklySessions ?? 3,
    availableDays: a.availableDays.length ? a.availableDays : [1, 2, 3, 4, 5, 6, 7],
    longRunDay: a.longRunDay,
    refMeters: a.referenceMeters,
    refSeconds: referenceSeconds(a),
  };
}

function renderPlan() {
  const a = state.answers;
  const problem = checkPlan();
  if (problem) {
    return {
      className: 'value plan-screen',
      body: [
        header('Tu plan', 'Ajustemos un detalle.', problem.message),
        problem.fixes.length > 1 && list(problem.fixes.slice(1).map((f) => row({ label: f.label, onClick: () => applyFix(f) }))),
      ],
      cta: { label: problem.fixes[0].label, onClick: () => applyFix(problem.fixes[0]) },
    };
  }
  const goal = goalOf();
  const level = levelOf();
  const week = goal.race ? null : E.buildWeek(engineAnswers());
  const runDays = week ? week.sessions.filter((s) => s.session).length : Math.min(a.weeklySessions || 3, a.availableDays.length || 7);
  const strength = strengthPlan(a);
  const strengthCount = strength ? strength.days.length || a.strengthPerWeek || 2 : 0;
  const result = paces();
  const rows = [
    ['calendar', `${planWeeks()} semanas de entrenamiento`],
    ['shoe', `${plural(runDays, 'día', 'días')} de carrera por semana`],
    strengthCount > 0 && ['dumbbell', `${plural(strengthCount, 'sesión', 'sesiones')} de fuerza por semana`],
    // Despegue y Base Aeróbica no llevan fondo en 5K y 10K.
    a.longRunDay && (!week || week.sessions.some((s) => s.session?.kind === 'long')) && ['flag', `Fondo los ${weekdayPlural(a.longRunDay)}`],
    needsRace() && validDate(a.raceDay) && ['trophy', `Carrera el ${longDate(a.raceDay)}`],
  ].filter(Boolean);
  return {
    className: 'value plan-screen level-screen',
    body: [
      header('Tu plan está listo', [h('span', { class: 'accent' }, TRAINING_LEVELS.find((l) => l.id === level).name), '.'],
        ['method', 'volume'].includes(level) ? `El método noruego completo para tus ${goal.short}.` : `El método noruego adaptado a ti para tus ${goal.short}.`),
      planLadder(week),
      h('div', { class: 'plan-card' },
        h('p', { class: 'plan-card-title' }, 'PREPÁRATE PARA TUS ', h('span', {}, goal.short)),
        h('ul', {}, rows.map(([icon, text]) => h('li', {}, svg(icon), h('span', {}, text))))),
      result && h('div', { class: 'metrics' }, metricsFor(result)),
      (a.referenceUnknown || a.referenceSeconds == null) && h('p', { class: 'note' }, 'Ritmos calculados con la marca sugerida para tu nivel.'),
      week && [
        h('h2', { class: 'section-title' }, 'Tu semana tipo'),
        week.level === 'start' && h('p', { class: 'note' }, `Semana 1 de ${E.C25K_WEEKS}: cada semana corres un poco más.`),
        h('ol', { class: 'week', 'aria-label': 'Semana tipo' },
          week.sessions.map(({ weekday: wd, session }) => {
            const lifts = strength?.days.includes(wd);
            return h('li', { class: `day day-${session ? session.kind : lifts ? 'strength' : 'rest'}` },
              h('span', { class: 'day-name' }, DAY_SHORT[wd - 1]),
              h('div', { class: 'day-body' },
                (session || !lifts) && h('b', {}, session ? session.title : 'Descanso'),
                session && h('small', {}, session.detail),
                lifts && h('b', { class: 'day-lift' }, svg('dumbbell'), `Fuerza · ${a.strengthMinutes} min`),
                lifts && h('small', {}, `${strengthFocusLabel(a)} · ${plural(strength.exercises.length, 'ejercicio', 'ejercicios')}`)));
          })),
      ],
      strength && [
        h('h2', { class: 'section-title' }, 'Tu plan de fuerza'),
        h('p', { class: 'note strength-note' }, `${strength.days.length ? `${daysText(strength.days)} · ` : ''}${a.strengthMinutes} min · ${strengthFocusLabel(a)}`),
        h('ol', { class: 'week lifts', 'aria-label': 'Ejercicios de tu sesión de fuerza' },
          strength.exercises.map((e) => h('li', { class: 'day' },
            h('span', { class: 'lift-dose', 'aria-hidden': 'true' }, `${e.sets}×${e.target}${e.measure === 'time' ? ' s' : ''}`),
            h('div', { class: 'day-body' }, h('b', {}, e.title), h('small', {}, doseText(e)))))),
        h('p', { class: 'note' }, 'Cada sesión incluye calentamiento y estiramientos. En la app sigues cada ejercicio paso a paso.'),
      ],
      h('p', { class: 'note' }, 'Plan orientativo. No es una recomendación deportiva validada ni reemplaza a un profesional.'),
    ],
    cta: { label: 'Continuar', onClick: next },
  };
}

// ---- Cuenta con correo, Apple o Google ----
// Navegadores dentro de Instagram, Facebook o TikTok: ahí no sirven las ventanas
// emergentes de Google y Apple (ver startAccess).
const inAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok/i.test(navigator.userAgent || '');

// Ahí la cuenta nueva se crea solo con el correo: la contraseña se crea
// después, con el enlace que llega por correo.
const quickAccount = () => inAppBrowser() && !login;

const ACCOUNT_ERRORS = {
  'auth/popup-blocked': 'Tu navegador bloqueó la ventana para entrar. Usa tu correo, o permite ventanas emergentes y vuelve a intentarlo.',
  'auth/invalid-email': 'Revisa el correo: parece que está mal escrito.',
  'auth/missing-password': 'Escribe una contraseña de al menos 6 caracteres.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/wrong-password': 'Revisa el correo y la contraseña e inténtalo otra vez.',
  'auth/invalid-credential': 'Revisa el correo y la contraseña e inténtalo otra vez.',
  'auth/invalid-login-credentials': 'Revisa el correo y la contraseña e inténtalo otra vez.',
  'auth/too-many-requests': 'Demasiados intentos seguidos. Espera un momento y vuelve a intentarlo.',
  'auth/network-request-failed': 'No hay conexión. Revisa tu internet y vuelve a intentarlo.',
  'auth/operation-not-allowed': 'Este método todavía no está activado. Prueba con otro.',
  'auth/account-exists-with-different-credential': 'Ese correo ya tiene cuenta en KipZone con otro método. Entra con ese método.',
};
const SILENT_ERRORS = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];
const PROVIDER_NAMES = { apple: 'Apple', google: 'Google' };

let accountBusy = false;
let returning = ''; // 'apple' | 'google' mientras termina el acceso al volver
let accountError = '';
let accountResetOffer = false;
let accessMessage = ''; // por qué se pide entrar al final
let accountEmail = '';
let accountName = '';
let login = false;
let welcome = null;
let resendAfter = 0;

function accountLabel(account) {
  if (!account) return '';
  if (account.provider === 'password') return `tu correo ${account.email}`;
  return `tu cuenta de ${PROVIDER_NAMES[account.provider] || 'Google'}${account.email ? ` (${account.email})` : ''}`;
}

// Volver a escribir el correo de una cuenta creada solo con el correo.
function correctEmail(target) {
  switchingAccount = true;
  login = false;
  accountResetOffer = false;
  resumeAfterLogin = target;
  welcome = null;
  go('account');
}

// Quien se registró solo con el correo necesita su contraseña para la app.
function passwordNote() {
  if (!state.account?.needsPassword) return null;
  return h('p', { class: 'note' }, `Para entrar a la app, crea tu contraseña con el enlace que enviamos a ${state.account.email}. Revisa también la carpeta de spam.`);
}

// ---- Apple y Google sin ventana emergente, para el navegador de Instagram ----
// Va a la página de Apple o Google y vuelve por /plan/google/ (Apple pasa antes
// por /plan/apple/, en pro/worker.js). Lo pendiente vive en sessionStorage:
// solo esta pestaña puede terminar el acceso que empezó.
const ACCESS_KEY = 'kipzone-google';
const redirectAccess = () => inAppBrowser()
  && (/Instagram/i.test(navigator.userAgent) || new URLSearchParams(window.location.search).get('google') === '1');
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

async function startAccess(method) {
  const apple = method === 'apple';
  try {
    const random = () => hex(crypto.getRandomValues(new Uint8Array(16)));
    const rawNonce = random();
    // Firebase compara el permiso de Apple con el SHA-256 de rawNonce.
    const nonce = apple ? hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawNonce))) : rawNonce;
    const pending = { method, state: random(), nonce, rawNonce, step: state.step, resume: resumeAfterLogin, search: window.location.search };
    window.sessionStorage.setItem(ACCESS_KEY, JSON.stringify(pending));
    const common = { state: pending.state, nonce, redirect_uri: `${window.location.origin}/plan/${method}/` };
    const url = apple
      ? `https://appleid.apple.com/auth/authorize?${new URLSearchParams({
        ...common, client_id: APPLE_CLIENT, response_type: 'code id_token', response_mode: 'form_post', scope: 'name email', locale: 'es_MX',
      })}`
      : `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
        ...common, client_id: GOOGLE_CLIENT, response_type: 'id_token', scope: 'openid email profile', prompt: 'select_account', hl: 'es',
      })}`;
    track('embudo_acceso_inicio', { metodo: method });
    window.location.assign(url);
  } catch (_) {
    accountError = `No pudimos entrar con ${PROVIDER_NAMES[method]}. Usa tu correo.`;
    render();
  }
}

// Al volver de Apple o Google. true si había un acceso que terminar.
function finishAccess() {
  let pending = null;
  try {
    pending = JSON.parse(window.sessionStorage.getItem(ACCESS_KEY) || 'null');
    window.sessionStorage.removeItem(ACCESS_KEY);
  } catch (_) {
    return false;
  }
  if (!pending?.reply) return false;
  const { reply } = pending;
  const method = pending.method === 'apple' ? 'apple' : 'google';
  let valid = false;
  try {
    const part = reply.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(window.atob(part));
    valid = reply.state === pending.state && claims.nonce === pending.nonce
      && claims.aud === (method === 'apple' ? APPLE_CLIENT : GOOGLE_CLIENT);
  } catch (_) {
    valid = false;
  }
  switchingAccount = true; // la cuenta la decide lo que eligió en Apple o Google
  resumeAfterLogin = pending.resume || null;
  state.deferred = pending.step === 'finishAccount';
  go(pending.step === 'finishAccount' ? 'finishAccount' : 'account');
  if (valid) {
    returning = method;
    saveAccount(method, '', '', { idToken: reply.token, rawNonce: pending.rawNonce }).finally(() => { returning = ''; });
  } else if (!['access_denied', 'user_cancelled_authorize'].includes(reply.error)) {
    accountError = `No pudimos entrar con ${PROVIDER_NAMES[method]}. Usa tu correo.`;
    track('embudo_cuenta_error', { codigo: 'redireccion', metodo: method });
    render();
  }
  return true;
}

async function saveAccount(method, email, password, access = {}) {
  if (accountBusy) return;
  accountBusy = true;
  accountError = '';
  accountResetOffer = false;
  render();
  try {
    const account = await createAccount({ method, email, password, name: method === 'email' ? accountName : '', login, ...access });
    switchingAccount = false;
    state.account = { email: account.email, provider: account.provider, needsPassword: account.needsPassword };
    accountUid = account.uid;
    track('embudo_cuenta_creada', { metodo: method === 'quick' ? 'solo_correo' : account.provider, existente: account.existing });
    accountBusy = false;
    account.finishPlan = state.step === 'finishAccount';
    state.deferred = false;
    welcome = account;
    resendAfter = account.verification ? Date.now() + 30000 : 0;
    go('welcome');
  } catch (error) {
    accountBusy = false;
    const code = error && error.code;
    if (!SILENT_ERRORS.includes(code)) {
      accountError = method !== 'email' && ['auth/invalid-credential', 'auth/operation-not-allowed', 'auth/unauthorized-domain', 'auth/invalid-oauth-client-id'].includes(code)
        ? `No pudimos entrar con ${PROVIDER_NAMES[method]}. Prueba con otro método.`
        : ACCOUNT_ERRORS[code] || 'No pudimos guardar tu plan. Vuelve a intentarlo en un momento.';
      accountResetOffer = method === 'email' && ['auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials'].includes(code);
      if (accountResetOffer) {
        login = true;
        accountError = state.step === 'account'
          ? 'No pudimos iniciar sesión. Puedes seguir respondiendo y entrar al final para ver tu plan.'
          : 'Usa tu contraseña de KipZone, recupérala o entra con el método que usaste al registrarte.';
      }
      if (method === 'quick' && code === 'auth/email-already-in-use') {
        login = true;
        accountResetOffer = true;
        accountError = 'Ese correo ya tiene cuenta en KipZone. Entra con tu contraseña o pide un enlace para crearla.';
        // A mitad del cuestionario no se frena: sigue y entra al final.
        if (state.step === 'account' && !accountUid) {
          accessMessage = accountError;
          track('embudo_cuenta_error', { codigo: code, metodo: method });
          state.deferred = true;
          continueAfterAccess();
          return;
        }
      }
      track('embudo_cuenta_error', { codigo: code || 'desconocido', metodo: method });
    }
    render();
  }
}

// Reutiliza la misma descarga desde que se muestra el formulario.
let clubPhoto;
function prepareClubPhoto() {
  if (!clubPhoto) {
    clubPhoto = h('img', { class: 'club-photo', alt: '', decoding: 'async', src: 'assets/club-kipzone.webp' });
    clubPhoto.onerror = () => { clubPhoto.hidden = true; };
  }
  return clubPhoto;
}

function renderWelcome() {
  const member = welcome;
  const first = member.name?.trim().split(/\s+/)[0];
  const message = h('p', { class: 'lead', role: 'status' },
    member.needsPassword ? `Guardaremos tu plan en ${member.email}. Sigue con tu plan.`
      : member.verification ? '¡Tu cuenta está lista! Sigue con tu plan. Puedes verificar tu correo más tarde.'
      : 'Tu cuenta está lista. Sigamos preparando tu plan de entrenamiento.');
  member.verification?.then(status => {
    if (member !== welcome || !message.isConnected) return;
    if (status === 'failed') {
      resendAfter = 0;
      message.textContent = member.needsPassword
        ? `Guardaremos tu plan en ${member.email}. No pudimos enviar el correo para crear tu contraseña: vuelve a pedirlo aquí abajo.`
        : 'No pudimos enviar el correo de verificación. Puedes continuar con tu plan y verificarlo más tarde.';
    } else {
      message.textContent = member.needsPassword
        ? `Guardaremos tu plan en ${member.email}. Te enviamos un enlace para crear tu contraseña: la usarás para entrar a la app. Puedes hacerlo más tarde.`
        : `¡Tu cuenta está lista! Puedes continuar y verificar tu correo más tarde. Enviamos un enlace a ${member.email}.`;
    }
  });
  const resend = h('button', { class: 'text-button', type: 'button', onclick: async () => {
    if (Date.now() < resendAfter) {
      message.textContent = 'Revisa tu bandeja de entrada y la carpeta de spam. Espera 30 segundos antes de volver a pedir el enlace.';
      return;
    }
    resend.disabled = true;
    try {
      await (member.needsPassword ? resetPassword(member.email) : sendVerification(member.uid));
      resendAfter = Date.now() + 30000;
      message.textContent = `Enviamos otro enlace a ${member.email}.`;
    } catch {
      message.textContent = 'No pudimos reenviar el correo. Espera un momento y vuelve a intentarlo.';
    } finally {
      resend.disabled = false;
    }
  } }, member.needsPassword ? 'Reenviar enlace' : 'Reenviar correo de verificación');
  const photo = prepareClubPhoto();
  const confetti = h('div', { class: 'confetti', hidden: true, 'aria-hidden': 'true' }, Array.from({ length: 64 }, () =>
        h('i', { style: `left:${Math.random()*100}%;animation-delay:${Math.random()*1.1}s;animation-duration:${2+Math.random()*1.6}s` })));
  // Espera a que el navegador pinte la foto sin bloquear el botón Continuar.
  const celebrate = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (confetti.isConnected && photo.naturalWidth) confetti.hidden = false;
  }));
  if (photo.decode) photo.decode().then(celebrate, () => { photo.hidden = true; });
  else if (photo.complete) celebrate();
  else photo.addEventListener('load', celebrate, { once: true });

  return {
    className: 'value club',
    body: [
      photo,
      header('Club KipZone', `¡Te damos la bienvenida${first ? ', ' + first : ''}!`),
      message, member.verification && resend,
      member.needsPassword && h('button', { class: 'text-button', type: 'button', onclick: () => correctEmail(member.finishPlan ? 'loading' : resumeAfterLogin) }, 'Corregir mi correo'),
      confetti,
    ],
    cta: { label: 'Continuar', onClick: () => { welcome = null; if (member.finishPlan) go('loading'); else continueAfterAccess(); } },
  };
}

function continueAfterAccess() {
  const target = resumeAfterLogin;
  resumeAfterLogin = null;
  if (target) go(target);
  else next();
}

function renderAccount() {
  // Volvió con la sesión guardada: se recupera sola y sigue, sin preguntar.
  if (accountBusy && returning) {
    return { className: 'value account-screen', body: header('Tu cuenta', `Entrando con ${PROVIDER_NAMES[returning]}…`) };
  }
  if (restoring && !switchingAccount) {
    return { className: 'value account-screen', body: header('Tu plan', 'Recuperando tu plan…') };
  }
  prepareClubPhoto();
  const name = h('input', { class: 'input', id: 'nombre', autocomplete: 'name', required: true, maxlength: 80, placeholder: 'Tu nombre', value: accountName, oninput: e => { accountName = e.target.value; name.setCustomValidity(''); } });
  const blocked = inAppBrowser();
  const quick = quickAccount();
  const email = h('input', { class: 'input', id: 'correo', required: true, type: 'email', inputmode: 'email', autocomplete: 'email', placeholder: 'tu@correo.com', value: accountEmail, oninput: (e) => { accountEmail = e.target.value; } });
  const password = h('input', { class: 'input', id: 'clave', type: 'password', required: true, autocomplete: login ? 'current-password' : 'new-password', placeholder: 'Al menos 6 caracteres', minlength: '6' });
  const submit = (e) => {
    e.preventDefault();
    if (quick) {
      accountEmail = email.value.trim();
      saveAccount('quick', accountEmail);
      return;
    }
    accountName = name.value.trim();
    if (!login && !accountName) {
      name.setCustomValidity('Escribe tu nombre.');
      name.reportValidity();
      return;
    }
    accountEmail = email.value.trim();
    saveAccount('email', accountEmail, password.value);
  };
  return {
    className: 'value account-screen',
    cta: state.step === 'account' && !accountUid && accountResetOffer && !accountBusy ? {
      label: 'Continuar con el cuestionario',
      onClick: () => {
        state.deferred = true;
        accountResetOffer = false;
        track('embudo_acceso_aplazado');
        continueAfterAccess();
      },
    } : null,
    body: [
      header('Tu cuenta', login ? 'Inicia sesión' : 'Únete al club KipZone',
        quick ? 'Guardamos tu plan y corremos juntos.' : state.step === 'finishAccount' ? accessMessage || 'Ya respondiste las preguntas. Entra o crea tu cuenta para ver tu plan.' : ''),
      h('form', { class: 'account-form', onsubmit: submit },
        !login && !quick && h('label', { class: 'field', for: 'nombre' }, h('span', {}, 'Nombre'), name),
        h('label', { class: 'field', for: 'correo' }, h('span', {}, 'Correo electrónico'), email),
        !quick && h('label', { class: 'field', for: 'clave' }, h('span', {}, 'Contraseña'), password),
        h('button', { type: 'submit', class: 'cta', disabled: accountBusy }, accountBusy ? 'Guardando…' : login ? 'Iniciar sesión' : quick ? 'Unirme al club' : 'Crear cuenta')),
      h('p', { class: 'actions-note account-privacy' }, 'Al continuar aceptas la ', h('a', { href: '/privacy/', target: '_blank', rel: 'noopener' }, 'política de privacidad'), '.'),
      accountError && h('p', { class: 'note account-error', role: 'alert' }, accountError),
      (accountResetOffer || (blocked && login)) && h('button', {
        type: 'button',
        class: 'text-button',
        onclick: async () => {
          try {
            await resetPassword(accountEmail);
            accountError = `Te enviamos un correo a ${accountEmail} para crear una contraseña nueva.`;
          } catch (_) {
            accountError = 'No pudimos enviar el correo. Revisa la dirección y vuelve a intentarlo.';
          }
          // En Instagram sigue a la vista «Continuar con el cuestionario».
          accountResetOffer = blocked;
          render();
        },
      }, blocked ? 'Enviarme un enlace para crear mi contraseña' : 'Olvidé mi contraseña'),
      // Con «solo correo» no se ofrece entrar: es para gente nueva.
      !quick && h('button', { type: 'button', class: 'text-button', disabled: accountBusy, onclick: () => {
        login = !login;
        accountError = '';
        accountResetOffer = false;
        render();
      } }, login ? 'Crear una cuenta' : 'Ya tengo cuenta · Iniciar sesión'),
      redirectAccess() && h('div', { class: 'account-buttons' },
        h('button', { type: 'button', class: 'cta apple-button', disabled: accountBusy, onclick: () => startAccess('apple') }, svg('apple'), 'Continuar con Apple'),
        h('button', { type: 'button', class: 'cta cta-secondary google-button', disabled: accountBusy, onclick: () => startAccess('google') }, svg('google'), 'Continuar con Google')),
      blocked
        ? login && !redirectAccess() && h('p', { class: 'note account-hint' }, '¿Entras a la app con Google? Escribe ese mismo correo y pide el enlace para crear una contraseña.')
        : h('div', { class: 'account-buttons' },
          h('button', { type: 'button', class: 'cta apple-button', disabled: accountBusy, onclick: () => saveAccount('apple') }, svg('apple'), 'Continuar con Apple'),
          h('button', { type: 'button', class: 'cta cta-secondary google-button', disabled: accountBusy, onclick: () => saveAccount('google') }, svg('google'), 'Continuar con Google')),
    ],
  };
}

// ---- Pantalla final: pagar en la web o descargar ----
function storeLink(kind, secondary) {
  return h('a', {
    class: `cta store-button${secondary ? ' cta-secondary' : ''}`,
    href: kind === 'ios' ? APP_STORE : GOOGLE_PLAY,
    onclick: () => {
      const store = kind === 'ios' ? 'app_store' : 'google_play';
      track('embudo_tienda_click', { tienda: store });
      send({ storeClick: store }, true);
    },
  }, svg(kind === 'ios' ? 'apple' : 'android'),
  h('span', {}, h('small', {}, kind === 'ios' ? 'Descargar en' : 'Disponible en'), kind === 'ios' ? 'App Store' : 'Google Play'));
}

function storeButtons(note) {
  const order = platform() === 'android' ? ['android', 'ios'] : ['ios', 'android'];
  return [
    h('div', { class: 'store-buttons' }, storeLink(order[0]), storeLink(order[1], true)),
    note && h('p', { class: 'actions-note' }, note),
  ];
}

function proFeatures() {
  return h('ul', { class: 'features' },
    feature('target', 'Plan del método noruego'),
    feature('watch', 'Las sesiones, en tu reloj', 'Sincroniza Garmin o Apple Watch.'),
    feature('dumbbell', 'Fuerza para corredores', 'Con videos de cada ejercicio.'),
    feature('trophy', 'Arenas y ranking', 'Compite en tu zona.'));
}

function answersSummary() {
  const a = state.answers;
  const goal = goalOf();
  const rows = [
    ['Distancia', goal?.title],
    ['Nivel', LEVELS.find((l) => l.value === a.experience)?.label],
    ['Hoy corres', a.currentDays === 0 ? 'Todavía no corro' : a.currentDays ? `${a.currentDays} × ${a.minutesPerRun || 0} min` : ''],
    ['Marca', a.referenceUnknown || a.referenceSeconds == null ? 'Sugerida para tu nivel' : `${GOALS.find((g) => g.meters === a.referenceMeters)?.short} en ${E.formatDuration(a.referenceSeconds)}`],
    ['Días de carrera', a.weeklySessions ? String(a.weeklySessions) : ''],
    ['Días disponibles', a.availableDays.map((d) => DAY_SHORT[d - 1]).join(', ')],
    ['Fondo', a.longRunAnswered ? (a.longRunDay ? DAY_NAMES[a.longRunDay - 1] : 'Sin preferencia') : ''],
    ['Inicio', capital(longDate(a.startDate))],
    ['Carrera', needsRace() ? capital(longDate(a.raceDay)) : a.withRace === false ? 'No tengo carrera' : ''],
    ['Meta de tiempo', isRaceGoal() && a.goalTimeAnswered ? (a.goalSeconds ? E.formatDuration(a.goalSeconds) : 'Sin meta') : ''],
    ['Duración', planWeeks() ? `${planWeeks()} semanas` : ''],
    ['Fuerza', a.includeStrength === true ? `${a.strengthDays.length || a.strengthPerWeek || 2} × ${a.strengthMinutes} min por semana` : a.includeStrength === false ? 'Solo correr' : ''],
  ].filter((x) => x[1]);
  return h('details', { class: 'answers' },
    h('summary', {}, 'Tus respuestas'),
    h('dl', {}, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])));
}

function purchaseUrl(plan) {
  if (!WEB_PURCHASE_LINK || !state.account || !accountUid) return null;
  let url = WEB_PURCHASE_LINK.replace('{uid}', encodeURIComponent(accountUid));
  // El plan elegido en la web queda marcado en el pago de Polar.
  const productId = plan && POLAR_PRODUCTS[plan];
  if (productId) url += `&product_id=${encodeURIComponent(productId)}`;
  // El correo de su cuenta llega ya escrito en el pago de Polar.
  const email = state.account.email;
  return email ? `${url}&customer_email=${encodeURIComponent(email)}` : url;
}

function renderPaywall() {
  const a = state.answers;
  const goal = goalOf();
  if (!state.reachedPaywall) {
    state.reachedPaywall = true;
    save();
  }
  const url = purchaseUrl();

  // Pago en la web: con cuenta y con el link de Polar configurado.
  if (url) {
    track('embudo_pago_visto', { objetivo: a.goal, nivel: a.experience });
    return {
      className: 'paywall',
      onClose: () => { track('embudo_pago_cerrado'); go('download'); },
      body: [
        h('span', { class: 'pro-badge' }, 'KipZone Pro'),
        h('h1', { id: 'titulo' }, goal ? `Tus ${goal.short} empiezan hoy.` : 'Tu plan empieza hoy.'),
        h('p', { class: 'lead' }, goal ? `Tu plan de ${goal.short} queda activo en la app apenas pagues.` : 'Tu plan queda activo en la app apenas pagues.'),
        proFeatures(),
        h('p', { class: 'note' }, `Paga, descarga la app y entra con ${state.account.provider === 'password' ? 'tu correo' : `tu cuenta de ${PROVIDER_NAMES[state.account.provider] || 'Google'}`}.`),
        h('button', { type: 'button', class: 'text-button', onclick: () => correctEmail('paywall') }, state.account?.needsPassword ? 'Corregir mi correo' : 'Usar otra cuenta'),
        h('button', { type: 'button', class: 'text-button', onclick: () => go('download') }, 'Prefiero pagar dentro de la app'),
      ],
      custom: [
        h('button', {
          type: 'button',
          class: 'cta',
          onclick: () => { track('embudo_activar_click'); go('trial'); },
        }, 'Activar KipZone Pro'),
        h('p', { class: 'actions-note' }, 'Pago seguro con tarjeta · Cancela cuando quieras'),
      ],
    };
  }

  // Descarga: Pro se activa dentro de la app.
  track('embudo_descarga_vista', { objetivo: a.goal, nivel: a.experience });
  const login = state.account ? ` y entra con ${accountLabel(state.account)}` : ', e inicia sesión';
  return {
    className: 'paywall',
    body: [
      h('span', { class: 'pro-badge' }, 'KipZone Pro'),
      h('h1', { id: 'titulo' }, 'Descarga KipZone y empieza tu plan.'),
      h('p', { class: 'lead' }, goal ? `Tu plan de ${goal.short} te espera en la app, con KipZone Pro:` : 'Tu plan te espera en la app, con KipZone Pro:'),
      proFeatures(),
      h('ol', { class: 'steps' },
        h('li', {}, h('span', {}, h('b', {}, 'Descarga KipZone'), ` desde la App Store o Google Play${login}.`)),
        h('li', {}, h('span', {}, h('b', {}, 'Activa KipZone Pro'), ' dentro de la app.')),
        h('li', {}, h('span', {}, h('b', {}, 'Entra a Mi entrenamiento'), state.account ? ': tu plan te estará esperando.' : ' y responde estas mismas preguntas. Tu plan queda listo.'))),
      passwordNote(),
      answersSummary(),
    ],
    custom: storeButtons('Descarga gratis · Activas Pro dentro de la app'),
  };
}

// Semana gratis: una pantalla corta antes del pago de Polar.
// Los 7 días gratis se configuran en cada producto de Polar (Free Trial).
// Polar avisa por correo 3 días antes de que termine la prueba.
// País y moneda de la visita (los mismos que usa Polar para cobrar).
let visitCurrency = null;
let visitCurrencyLoading = false;
function loadVisitCurrency() {
  if (visitCurrency || visitCurrencyLoading) return;
  visitCurrencyLoading = true;
  fetch('/plan/pais/', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((data) => {
      visitCurrency = COUNTRY_CURRENCY[data && data.country] || 'USD';
      if (state.step === 'trial') render();
    });
}

function money(amount, currency) {
  const whole = Number.isInteger(amount);
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount).replace(/\u00a0/g, ' ');
}

let trialPlan = 'annual';


function renderTrial() {
  const url = purchaseUrl(trialPlan);
  if (!url) return renderDownload();
  if (state.trialSeen !== true) {
    state.trialSeen = true;
    track('embudo_prueba_vista', { objetivo: state.answers.goal, nivel: state.answers.experience });
  }
  loadVisitCurrency();
  const icon = (paths) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = paths;
    return el;
  };
  const stroke = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const UNLOCK = `<rect x="5" y="11" width="14" height="10" rx="2.5" ${stroke}/><path d="M8 11V8a4 4 0 0 1 7.5-2" ${stroke}/>`;
  const BELL = `<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 4a2 2 0 0 0 4 0" ${stroke}/>`;
  const STAR = `<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5Z" ${stroke}/>`;
  const LOCK = `<rect x="5" y="11" width="14" height="10" rx="2.5" ${stroke}/><path d="M8 11V8a4 4 0 0 1 8 0v3" ${stroke}/>`;

  // Precios en la moneda de la visita, con el mismo modelo que la app:
  // anual con «Ahorra N%», el mensual × 12 tachado y «sale a X/mes».
  const cur = visitCurrency;
  const [monthly, annual] = cur ? WEB_PRICES[cur] : [null, null];
  const save = cur ? Math.round((1 - annual / (monthly * 12)) * 100) : 0;
  const pick = (plan) => () => { trialPlan = plan; render(); };
  const planCard = (plan, title, badge, price, strike, sub) => h('button', {
    type: 'button',
    class: 'trial-plan',
    role: 'radio',
    'aria-checked': String(trialPlan === plan),
    onclick: pick(plan),
  },
    h('span', { class: 'trial-plan-top' }, h('b', {}, title), badge && h('span', { class: 'trial-save' }, badge)),
    h('span', { class: 'trial-plan-price' }, strike && h('s', {}, strike), h('span', {}, price || '…')),
    sub && h('small', {}, sub));
  // Solo el anual tiene 7 días gratis; el mensual se cobra desde hoy.
  const isAnnual = trialPlan === 'annual';
  const chosenPrice = cur ? (isAnnual ? `${money(annual, cur)} al año` : `${money(monthly, cur)} al mes`) : '';
  const CARD = `<rect x="3" y="6" width="18" height="13" rx="2.5" ${stroke}/><path d="M3 10h18M7 15h3" ${stroke}/>`;
  const REPEAT = `<path d="M17 2.5 20 5.5 17 8.5M4 11V9.5a4 4 0 0 1 4-4h12M7 21.5 4 18.5l3-3M20 13v1.5a4 4 0 0 1-4 4H4" ${stroke}/>`;

  const step = (svgPaths, when, title, text) => h('li', { class: 'trial-step' },
    h('span', { class: 'trial-node' }, icon(svgPaths)),
    h('div', {}, h('small', {}, when), h('b', {}, title), h('p', {}, text)));
  return {
    className: 'paywall trial',
    onClose: () => { track('embudo_pago_cerrado'); go('download'); },
    body: [
      h('div', { class: 'trial-hero' },
        h('div', { class: 'trial-days', 'aria-hidden': 'true' }, isAnnual
          ? h('div', {}, h('b', {}, '7'), h('small', {}, 'días gratis'))
          : h('div', {}, h('b', {}, 'Pro'), h('small', {}, 'desde hoy'))),
        isAnnual
          ? h('h1', { id: 'titulo' }, 'Pruébalo ', h('span', {}, 'gratis.'))
          : h('h1', { id: 'titulo' }, 'Empieza ', h('span', {}, 'hoy.')),
        h('p', { class: 'lead' }, isAnnual ? 'Con el plan anual, hoy no pagas nada.' : 'Sin permanencia. Cancela cuando quieras.')),
      h('div', { class: 'trial-plans', role: 'radiogroup', 'aria-label': 'Elige tu plan' },
        planCard('annual', 'Anual', save > 0 ? `Ahorra ${save}%` : null,
          cur && `${money(annual, cur)}/año`, cur && save > 0 && money(monthly * 12, cur),
          cur && `sale a ${money(NO_CENTS.has(cur) ? Math.round(annual / 12) : Math.round(annual / 12 * 100) / 100, cur)}/mes`),
        // Sin el código del producto mensual no se ofrece aquí (Polar abriría el anual).
        POLAR_PRODUCTS.monthly && planCard('monthly', 'Mensual', null, cur && `${money(monthly, cur)}/mes`, null, 'sin permanencia')),
      isAnnual
        ? h('ol', { class: 'trial-card' },
          step(UNLOCK, 'Hoy', 'Todo KipZone Pro, sin pagar', 'Tu plan, tu reloj y la fuerza, desde ya.'),
          step(BELL, 'Día 4', 'Te avisamos por correo', 'Te recordamos que tu semana está por terminar.'),
          step(STAR, 'Día 7', 'Empieza tu suscripción', chosenPrice ? `${chosenPrice}. Si cancelas antes, no se te cobra nada.` : 'Si cancelas antes, no se te cobra nada.'))
        : h('ol', { class: 'trial-card' },
          step(CARD, 'Hoy', chosenPrice ? `Pagas ${chosenPrice}` : 'Pagas tu primer mes', 'Y tienes todo KipZone Pro desde ya.'),
          step(REPEAT, 'Cada mes', 'Se renueva solo', 'Cancela cuando quieras, sin permanencia.')),
    ],
    custom: [
      h('a', {
        class: 'cta trial-cta',
        href: url,
        onclick: () => { track('embudo_pago_click', { plan: trialPlan }); send({ storeClick: 'web_checkout' }, true); },
      }, isAnnual ? 'Empezar mis 7 días gratis' : 'Activar plan mensual'),
      h('p', { class: 'actions-note trial-note' }, icon(LOCK), 'Pago seguro con Polar · Tarjeta o Google Pay'),
    ],
  };
}

// Al cerrar el pago con la X: descarga la app sin pagar aquí. La semana gratis
// es la que ofrece la app al activar Pro (ver la portada de pro.kipzone.run).
function renderDownload() {
  const goal = goalOf();
  track('embudo_descarga_vista', { objetivo: state.answers.goal, nivel: state.answers.experience });
  return {
    className: 'intro benefit download',
    body: [
      h('div', { class: 'device-window', 'aria-hidden': 'true' },
        h('div', { class: 'device' }, h('img', { src: '../assets/app/hoy.webp', alt: '' }))),
      h('h1', { id: 'titulo' }, 'Pruébalo gratis en la app.'),
      h('p', { class: 'lead' }, `${goal ? `Tu plan de ${goal.short}` : 'Tu plan'} te espera. La primera semana de Pro es gratis.`),
      state.account && h('p', { class: 'note' }, `Entra con ${accountLabel(state.account)}.${state.account.needsPassword ? ' Crea tu contraseña con el enlace que te enviamos.' : ''}`),
    ],
    custom: storeButtons('Descarga gratis · Cancela cuando quieras'),
  };
}

// Vuelta desde el pago de Polar: pro.kipzone.run/plan/?compra=ok
function renderPurchaseDone() {
  track('embudo_compra_ok');
  return {
    className: 'paywall purchase-done',
    body: [
      h('span', { class: 'pro-badge' }, 'KipZone Pro'),
      h('h1', { id: 'titulo' }, ['Ya eres ', h('span', { class: 'accent' }, 'KipZone Pro'), '.']),
      h('p', { class: 'lead' }, 'Tu plan y tu suscripción ya están en tu cuenta. Solo falta la app.'),
      h('ol', { class: 'steps' },
        h('li', {}, h('span', {}, h('b', {}, 'Descarga KipZone'), ' con los botones de abajo.')),
        h('li', {}, h('span', {}, h('b', {}, 'Entra'), state.account ? ` con ${accountLabel(state.account)}.` : ' con la misma cuenta que creaste aquí.')),
        h('li', {}, h('span', {}, h('b', {}, 'Abre Mi entrenamiento'), ': tu plan te está esperando.'))),
      passwordNote(),
      h('p', { class: 'note' }, 'Te llegará un correo con el recibo y el enlace para administrar o cancelar tu suscripción.'),
    ],
    custom: storeButtons('Entra con la misma cuenta para ver tu Pro'),
  };
}

// Pantalla para ver tus propias respuestas: pro.kipzone.run/plan/?ver=respuestas
function renderSavedAnswers() {
  let data = null;
  try {
    data = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
  } catch (_) {
    data = null;
  }
  return {
    className: 'value',
    body: [
      header('Solo en este navegador', 'Respuestas guardadas'),
      data
        ? h('pre', { class: 'answers saved-json' }, JSON.stringify(data, null, 2))
        : h('p', { class: 'lead' }, 'Este navegador no tiene respuestas guardadas.'),
    ],
    cta: data ? { label: 'Borrar respuestas', onClick: () => { forget(); window.location.href = './'; } } : { label: 'Ir al cuestionario', onClick: () => { window.location.href = './'; } },
  };
}

// =====================================================================
// 6. NAVEGACIÓN
// =====================================================================

const screenEl = document.querySelector('[data-screen]');
const actionsEl = document.querySelector('[data-actions]');
const backEl = document.querySelector('[data-back]');
const closeEl = document.querySelector('[data-close]');
const barTitle = document.querySelector('[data-bar-title]');
const brandEl = document.querySelector('[data-brand]');
const progressEl = document.querySelector('[data-progress]');

let state = load();
lastAnswersJson = JSON.stringify(state.answers);
let accountUid = null;
let resumeAfterLogin = null;
let restoring = false; // recuperando la cuenta guardada en este navegador
let switchingAccount = false;
if (!Object.keys(state.utm).length) state.utm = readUtm();
let goingBack = false;

const active = () => SCREENS.filter((s) => !s.when || s.when(state.answers));
const questions = () => active().filter((s) => s.kind === 'question');
const current = () => SCREENS.find((s) => s.id === state.step) || SCREENS[0];

function hasProgress() {
  return Boolean(state.answers.goal);
}

// Cuándo está respondida cada pregunta (las mismas condiciones de la app).
const done = {
  motive: () => Boolean(state.motive || state.answers.goal),
  goal: () => !!state.answers.goal,
  level: () => !!state.answers.experience,
  planBefore: () => !!state.profile.planBefore,
  age: () => !!state.profile.age,
  sex: () => !!state.profile.sex,
  current: () => { const a = state.answers; return a.currentDays != null && (a.currentDays === 0 || a.minutesPerRun != null); },
  reference: () => { const a = state.answers; return a.referenceUnknown || paceOk(referenceSeconds(), a.referenceMeters); },
  frequency: () => (state.answers.weeklySessions || 0) >= minRunDays(),
  available: () => state.answers.availableDays.length >= (state.answers.weeklySessions || 3),
  longRun: () => state.answers.longRunAnswered,
  start: () => validDate(state.answers.startDate),
  race: () => { const a = state.answers; return (a.withRace !== false && validDate(a.raceDay)) || (!isRaceGoal() && a.withRace === false); },
  goalTime: () => state.answers.goalTimeAnswered || state.answers.goalSeconds != null,
  weeks: () => !!state.answers.weeks,
  strength: () => state.answers.includeStrength != null,
  strengthLevel: () => !!state.answers.strengthLevel,
  strengthFocus: () => !!state.answers.strengthFocus,
  strengthMinutes: () => [20, 30, 45].includes(state.answers.strengthMinutes),
  strengthPerWeek: () => !!state.answers.strengthPerWeek,
  strengthDays: () => state.answers.strengthDays.length >= (state.answers.strengthPerWeek || 1),
  gear: () => state.answers.gear.length > 0,
};

// Al volver otro día: si ya respondió todo, va a donde quedó (plan o pago);
// si no, a la primera pregunta sin responder.
function resumePlan() {
  const target = resumeStep();
  const needsAccess = !accountUid && done.goal() && done.level() && done.current();
  if (needsAccess) {
    state.deferred = false;
    resumeAfterLogin = target;
    go('account');
  } else {
    go(target);
  }
}

function resumeStep() {
  // Quien ya iba más adelante cuando se agregaron las preguntas personales
  // no vuelve atrás por ellas.
  const passed = { planBefore: done.current, age: done.frequency, sex: done.goal };
  const pending = questions().find((q) => !done[q.id]() && !passed[q.id]?.());
  if (pending) return pending.id;
  if (savedStep === 'download' || savedStep === 'trial') return 'paywall';
  return ['summary', 'paywall'].includes(savedStep) && active().some((s) => s.id === savedStep) ? savedStep : 'summary';
}

// La siguiente pantalla activa después de la actual (aunque la actual se
// haya ocultado, como la cuenta recién creada).
function next() {
  if (fixReturn && state.step !== 'summary' && done[state.step]?.()) {
    const target = fixReturn;
    fixReturn = null;
    go(target);
    return;
  }
  const from = SCREENS.findIndex((s) => s.id === state.step);
  const target = SCREENS.slice(from + 1).find((s) => !s.when || s.when(state.answers));
  if (target) go(target.id);
}

function go(id) {
  window.clearTimeout(advanceTimer);
  goingBack = false;

  accountError = '';
  state.step = id;
  save();
  window.history.pushState({ step: id }, '', `#${id}`);
  track('embudo_paso', { paso: id });
  render();
}

window.addEventListener('popstate', (event) => {
  window.clearTimeout(advanceTimer);
  fixReturn = null;
  let id = event.state?.step || 'cover';
  // Volver no repite la animación de carga.
  if (id === 'loading') {
    const list_ = active();
    id = state.step === 'summary' ? list_[list_.findIndex((s) => s.id === 'loading') - 1].id : 'summary';
  }
  // Una pantalla que ya no aplica (la cuenta ya creada) se salta.
  if (!active().some((s) => s.id === id)) {
    if (SCREENS.some((s) => s.id === id)) { window.history.back(); return; }
    id = 'cover';
  }
  if (id === 'cover') {
    resumeAfterLogin = null;
    state.deferred = false;
    switchingAccount = false;
    accountResetOffer = false;
  }
  goingBack = true;
  state.step = id;
  save();
  render();
});

backEl.addEventListener('click', () => window.history.back());

function render() {
  if (new URLSearchParams(window.location.search).get('compra') === 'ok') {
    return paint({ kind: 'paywall', id: 'done' }, renderPurchaseDone());
  }
  if (new URLSearchParams(window.location.search).get('ver') === 'respuestas') {
    return paint({ kind: 'value', id: 'saved' }, renderSavedAnswers());
  }
  if (!INTRO[state.motive] && ['method', 'benefit1', 'benefit2', 'benefit3'].includes(state.step)) {
    state.step = 'motive';
    history.replaceState({ step: state.step }, '', '#motive');
  }
  // También protege las respuestas guardadas antes del registro obligatorio.
  const gate = state.deferred ? 'finishAccount' : 'account';
  if (!accountUid && SCREENS.findIndex(s => s.id === state.step) > SCREENS.findIndex(s => s.id === gate)) {
    state.step = gate;
    history.replaceState({ step: gate }, '', '#' + gate);
  }
  const screen = current();
  paint(screen, screen.render());
}

// Hitos estables: añadir preguntas de fuerza o carrera no hace retroceder la barra.
const progressByStep = {
  motive: 2, sex: 3, method: 4, benefit1: 6, benefit2: 8, benefit3: 10, goal: 12, level: 14, planBefore: 17, current: 20, account: 25, welcome: 28,
  age: 32, reference: 37, frequency: 44, available: 51, longRun: 58,
  start: 65, race: 70, goalTime: 75, weeks: 75, proof: 78,
  strength: 80, strengthLevel: 83, strengthFocus: 85, strengthMinutes: 87,
  strengthPerWeek: 89, strengthDays: 91, gear: 94, finishAccount: 96,
  loading: 99, summary: 100,
};

function paint(screen, view) {
  // Si solo cambia algo dentro de la misma pantalla, la página no se mueve.
  const sameScreen = document.body.dataset.step === screen.id;
  document.body.dataset.kind = screen.kind;
  document.body.dataset.step = screen.id;

  const percent = screen.id === 'welcome' && welcome?.finishPlan ? 98 : progressByStep[screen.id];
  const showProgress = percent != null;
  progressEl.hidden = !showProgress;
  progressEl.firstElementChild.style.width = `${percent ?? 0}%`;
  progressEl.setAttribute('aria-valuenow', String(percent ?? 0));
  barTitle.hidden = !showProgress;
  barTitle.textContent = showProgress ? `${percent}%` : '';
  brandEl.hidden = showProgress;
  backEl.style.visibility = screen.kind === 'cover' || screen.kind === 'loading' || screen.id === 'saved' || screen.id === 'done' ? 'hidden' : 'visible';

  closeEl.hidden = !view.onClose;
  closeEl.onclick = view.onClose || null;

  screenEl.className = `screen ${view.className || screen.kind}${goingBack ? ' is-back' : ''}${sameScreen ? ' is-same' : ''}`;
  screenEl.replaceChildren(...[view.body].flat(Infinity).filter(Boolean));

  actionsEl.replaceChildren();
  if (view.custom) actionsEl.append(...[view.custom].flat());
  if (view.cta) actionsEl.append(h('button', { type: 'button', class: 'cta', disabled: view.cta.disabled, onclick: view.cta.onClick }, view.cta.label));
  if (view.note) actionsEl.append(h('p', { class: 'actions-note' }, view.note));
  actionsEl.hidden = !actionsEl.children.length;

  const title = screenEl.querySelector('#titulo');
  document.title = `${title ? title.textContent : 'Tu plan'} · KipZone`;
  if (!sameScreen) window.scrollTo(0, 0);
}

// ---- Arranque ----
// Quien vuelve siempre ve la portada, con «Seguir donde quedé».
const savedStep = state.step === 'loading' ? 'summary' : state.step;
state.step = 'cover';
window.history.replaceState({ step: 'cover' }, '', window.location.search ? `${window.location.search}#cover` : '#cover');
render();

// Si ya creó su cuenta antes, recupera su ID (para el pago web).
if (!finishAccess() && state.account) {
  restoring = true;
  currentAccount().then((account) => {
    if (!restoring) return;
    restoring = false;
    if (accountUid || accountBusy || switchingAccount) return;
    const waiting = ['account', 'finishAccount'].includes(state.step);
    if (account) {
      accountUid = account.uid;
      state.account = {
        email: account.email,
        provider: account.provider,
        needsPassword: state.account?.email === account.email && !!state.account.needsPassword,
      };
      save();
      if (waiting) continueAfterAccess();
    } else {
      // La sesión se cerró en este navegador: hay que volver a guardar.
      state.account = null;
      save();
      if (waiting) render();
    }
  });
}
