import * as E from './engine.js?v=1';
import { sendAnswers, createAccount, currentAccount, resetPassword } from './firebase-respuestas.js?v=4';

// =====================================================================
// 1. COSAS QUE PUEDES CAMBIAR SIN SABER PROGRAMAR
// =====================================================================

// Prueba social REAL. Mientras estén vacías, esa pantalla no se muestra al
// público (para verla con el hueco marcado: kipzone.run/plan/?borrador).
// No pongas números ni frases que no sean reales.
// Ejemplo de número:      { value: '1.200', label: 'corredores en Santiago' }
// Ejemplo de testimonio:  { quote: 'Texto exacto', name: 'Nombre A.', detail: 'Corre 10K' }
const PROOF = {
  stats: [],
  testimonials: [
    {
      quote: 'Con Kipzone cada salida tiene un propósito concreto. El equipo ajusta ritmos y sesiones a mi nivel actual, responde ágilmente y aclara cada consulta. Excelente valor por lo que entrega; totalmente recomendable.',
      name: 'Coni',
      detail: 'Probó la app',
    },
    {
      quote: 'Kipzone destaca por su personalización real: acomoda objetivos, tiempos disponibles y nivel físico en un plan coherente. La sincronización con Apple Watch permite registrar cada sesión sin fricción.',
      name: 'Matías',
      detail: 'Probó la app',
    },
  ],
};

// La pantalla final no muestra precios: lleva a descargar la app, y KipZone
// Pro se activa dentro de ella.
// Pago en la web (opción A), con RevenueCat. Pega aquí el enlace de pago
// («Web Purchase Link») que te da el panel de RevenueCat y escribe {uid}
// donde va el ID de la persona, según indique RevenueCat. Mientras esté en
// null, la pantalla final es la de descarga y Pro se activa en la app.
// En RevenueCat, la página de «pago exitoso» debe volver a:
//   https://kipzone.run/plan/?compra=ok
const WEB_PURCHASE_LINK = null;

const APP_STORE = 'https://apps.apple.com/app/id6805294126';
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.revive.redsocial';

// =====================================================================
// 2. RESPUESTAS GUARDADAS
// =====================================================================
// En el navegador de cada persona, 30 días, con el nombre de abajo. Para
// verlas en tu navegador: kipzone.run/plan/?ver=respuestas
// Además se copian en Firebase (plan/firebase-respuestas.js).

const STORAGE_KEY = 'kipzone-embudo-v2';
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

// Una clave por pregunta (13), en el orden del cuestionario de la app.
function emptyAnswers() {
  return {
    goal: null, // 1
    level: null, // 2
    currentDays: null, // 3
    minutes: null, // 4
    weeklyKm: '', weeklyKmUnknown: false, // 5
    longestKm: '', longestKmUnknown: false, // 6
    sessions: null, // 7
    availableDays: [], // 8
    longRunDay: null, // 9
    weeks: null, // 10
    startDate: '', // 11
    hasRace: null, raceDate: '', // 12
    refMeters: 5000, refTime: '', refSuggested: true, refConfirmed: false, // 13
  };
}

function load() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && saved.version === 2 && Date.now() - saved.savedAt < MAX_AGE) {
      return { step: saved.step, answers: { ...emptyAnswers(), ...saved.answers }, utm: saved.utm || {}, reachedPaywall: !!saved.reachedPaywall, account: saved.account || null };
    }
  } catch (_) {
    // Navegador sin almacenamiento (modo privado): se empieza de cero.
  }
  return { step: 'cover', answers: emptyAnswers(), utm: {}, reachedPaywall: false, account: null };
}

function save() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, savedAt: Date.now(), step: state.step, answers: state.answers, utm: state.utm, reachedPaywall: state.reachedPaywall, account: state.account }));
  } catch (_) {
    // Si no se puede guardar, el embudo sigue funcionando igual.
  }
  if (hasProgress()) send();
}

// Copia en Firebase. Solo desde la primera respuesta: quien abre la portada
// y se va no deja nada.
function send(extra = {}, now = false) {
  const a = state.answers;
  sendAnswers({
    answers: a,
    weeklyKm: parseKm(a.weeklyKm),
    longestKm: parseKm(a.longestKm),
    refSeconds: E.parseTime(a.refTime),
    step: state.step,
    reachedPaywall: state.reachedPaywall,
    platform: platform(),
    utm: state.utm,
    ...extra,
  }, { now });
}

function forget() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (_) {
    // Nada que borrar.
  }
}

// Eventos para medir el embudo (Google Tag Manager u otro). Sin respuestas.
function track(event, detail = {}) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, embudo: 'kipzone_pro', ...detail });
}

// =====================================================================
// 3. TEXTOS E ÍCONOS
// =====================================================================

const ICONS = {
  five: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ten: '<path d="M4 17l6-6 4 4 6-7m0 0h-5m5 0v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 10h16M9 3v4m6-4v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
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
  google: '<path fill="currentColor" d="M21.35 11.1H12v2.98h5.38c-.24 1.42-1.68 4.16-5.38 4.16-3.24 0-5.88-2.68-5.88-5.99S8.76 6.26 12 6.26c1.84 0 3.08.79 3.78 1.46l2.58-2.48C16.7 3.69 14.56 2.75 12 2.75 6.89 2.75 2.75 6.89 2.75 12S6.89 21.25 12 21.25c5.34 0 8.87-3.75 8.87-9.04 0-.61-.07-1.07-.15-1.53Z"/>',
  minus: '<path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  plus: '<path d="M12 6v12M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  apple: '<path fill="currentColor" d="M16.6 2c.12 1.2-.4 2.4-1.13 3.25-.8.9-2.1 1.6-3.3 1.5-.16-1.17.45-2.4 1.18-3.18C14.17 2.66 15.52 2.05 16.6 2ZM20.5 17.3c-.48 1.06-.7 1.53-1.32 2.47-.87 1.31-2.1 2.95-3.6 2.98-1.34.02-1.7-.87-3.53-.86-1.83.01-2.22.88-3.56.86-1.5-.03-2.68-1.51-3.55-2.83C2.5 16.23 2 11.46 3.51 9.12c1.08-1.67 2.78-2.65 4.37-2.65 1.62 0 2.64.9 3.98.9 1.3 0 2.1-.91 3.96-.91 1.41 0 2.9.76 3.96 2.07-3.48 1.9-2.92 6.88.72 8.77Z"/>',
  android: '<path fill="currentColor" d="M6.5 8.5h11A4 4 0 0 0 16 5.38l1.23-2.13-.87-.5-1.25 2.16a7 7 0 0 0-6.22 0L7.64 2.75l-.87.5L8 5.38A4 4 0 0 0 6.5 8.5Zm2.75-2a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Zm5.5 0a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5ZM6.5 10v8a1 1 0 0 0 1 1H8v2a1 1 0 0 0 2 0v-2h4v2a1 1 0 0 0 2 0v-2h.5a1 1 0 0 0 1-1v-8h-11ZM4 10a1 1 0 0 0-1 1v6a1 1 0 0 0 2 0v-6a1 1 0 0 0-1-1Zm16 0a1 1 0 0 0-1 1v6a1 1 0 0 0 2 0v-6a1 1 0 0 0-1-1Z"/>',
};

// Pregunta 1, tal cual la app.
const GOALS = [
  { value: 'fiveK', label: 'Mejorar mi 5K', icon: 'five', meters: 5000, short: '5K', plan: 'Tu plan para mejorar tu 5K.' },
  { value: 'tenK', label: 'Preparar 10K', icon: 'ten', meters: 10000, short: '10K', plan: 'Tu plan para preparar tu 10K.' },
  { value: 'wellbeing', label: 'Correr con constancia', icon: 'calendar', short: 'constancia', plan: 'Tu plan para correr con constancia.' },
  { value: 'return', label: 'Volver a correr', icon: 'restart', short: 'volver a correr', plan: 'Tu plan para volver a correr.' },
];

// Pregunta 2, tal cual la app.
const LEVELS = [
  { value: 'starting', label: 'Estoy empezando', icon: 'seed' },
  { value: 'regular', label: 'Corro con regularidad', icon: 'shoe' },
  { value: 'experienced', label: 'Tengo experiencia', icon: 'medal' },
];

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const DAY_SHORT = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

const goalOf = (ans = state.answers) => GOALS.find((g) => g.value === ans.goal);
const levelOf = (ans = state.answers) => E.trainingLevel({ experience: ans.level, minutes: ans.minutes ?? 0 });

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

function row({ label, sub, icon, checked, onClick, multi = false }) {
  return h('li', {},
    h('button', { type: 'button', class: 'row', role: multi ? 'checkbox' : 'radio', 'aria-checked': String(!!checked), onclick: onClick },
      icon && h('span', { class: 'icon' }, svg(icon)),
      h('span', { class: 'row-text' },
        h('span', { class: 'row-label' }, h('b', {}, label), sub && h('small', {}, sub)),
        h('span', { class: 'mark', 'aria-hidden': 'true' }))));
}

// Elegir una opción la marca y pasa sola a la siguiente pantalla.
function singleChoice(items, key) {
  return h('ul', { class: 'list', role: 'radiogroup', 'aria-labelledby': 'titulo' },
    items.map((item) => row({
      ...item,
      checked: state.answers[key] === item.value,
      onClick: () => choose(key, item.value),
    })));
}

function numberButtons(values, key, label) {
  return h('div', { class: 'segments', role: 'radiogroup', 'aria-labelledby': 'titulo' },
    values.map((n) => h('button', {
      type: 'button',
      class: 'segment',
      role: 'radio',
      'aria-checked': String(state.answers[key] === n),
      'aria-label': label(n),
      onclick: () => choose(key, n),
    }, String(n))));
}

function choose(key, value) {
  state.answers[key] = value;
  save();
  render();
  autoAdvance();
}

let advanceTimer = 0;
let levelTapped = null; // nivel tocado en «Tu nivel», solo para mostrar la explicación
function autoAdvance() {
  window.clearTimeout(advanceTimer);
  advanceTimer = window.setTimeout(next, reduceMotion() ? 0 : 280);
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function parseKm(text) {
  const n = Number(String(text || '').trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 1000 && String(text).trim() !== '' ? Math.round(n * 10) / 10 : null;
}

function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function today() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function nextMonday() {
  const d = today();
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return isoDate(d);
}

function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text || '')) return false;
  const d = new Date(`${text}T12:00:00`);
  return !Number.isNaN(d.getTime()) && isoDate(d) === text;
}

function dateText(text, withYear = true) {
  if (!validDate(text)) return '';
  return new Date(`${text}T12:00:00`).toLocaleDateString('es-CL', { weekday: withYear ? undefined : 'long', day: 'numeric', month: 'long', year: withYear ? 'numeric' : undefined });
}

function weeksBetween(from, to) {
  if (!validDate(from) || !validDate(to)) return null;
  const days = (new Date(`${to}T12:00:00`) - new Date(`${from}T12:00:00`)) / 86400000;
  return days > 0 ? Math.ceil(days / 7) : null;
}

function minutesLabel(min) {
  const hours = Math.floor(min / 60);
  const rest = min % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

// La marca sugerida por la app para su nivel, a la distancia elegida.
function suggestReference() {
  const a = state.answers;
  a.refTime = E.formatDuration(E.suggestedSeconds(levelOf(), a.refMeters));
  a.refSuggested = true;
}

// Un tiempo es posible si el ritmo queda entre 2:30 y 20:00 por kilómetro
// (más rápido que eso no existe; más lento es caminar muy despacio).
function timeProblem(ans = state.answers) {
  const seconds = E.parseTime(ans.refTime);
  if (!seconds) return 'Elige un tiempo.';
  const pace = seconds / (ans.refMeters / 1000);
  if (pace < 150) return `Revisa el tiempo: ${E.formatDuration(seconds)} es demasiado rápido para ${E.DISTANCE_LABELS[ans.refMeters]}.`;
  if (pace > 1200) return `Revisa el tiempo: ${E.formatDuration(seconds)} es demasiado lento para ${E.DISTANCE_LABELS[ans.refMeters]}.`;
  return '';
}

// Ritmos con las mismas fórmulas de la app (engine.js).
function paces(ans = state.answers) {
  const seconds = E.parseTime(ans.refTime);
  if (!seconds || timeProblem(ans)) return null;
  try {
    const est = E.estimate(ans.refMeters, seconds);
    const [fast, slow] = E.easyPace(est.vdot);
    const goal = goalOf(ans);
    const target = goal && goal.meters && goal.meters !== ans.refMeters ? E.equivalentRaceSeconds(est.vdot, goal.meters) : null;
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

// Campo de kilómetros con «No lo sé» (preguntas 5 y 6).
function kmQuestion(key, eyebrow, title, lead) {
  const a = state.answers;
  const unknownKey = `${key}Unknown`;
  const invalid = String(a[key]).trim() !== '' && parseKm(a[key]) === null;
  return {
    body: [
      header(eyebrow, title, lead),
      h('label', { class: 'field', for: key },
        h('span', {}, 'Kilómetros'),
        h('span', { class: 'input-unit' },
          h('input', {
            class: `input${invalid ? ' is-invalid' : ''}`,
            id: key,
            type: 'text',
            inputmode: 'decimal',
            autocomplete: 'off',
            placeholder: '0',
            value: a[key],
            oninput: (e) => {
              a[key] = e.target.value;
              a[unknownKey] = false;
              save();
              e.target.classList.toggle('is-invalid', String(a[key]).trim() !== '' && parseKm(a[key]) === null);
              document.querySelector('.actions .cta').disabled = parseKm(a[key]) === null;
            },
          }),
          h('span', { 'aria-hidden': 'true' }, 'km'))),
      h('button', { type: 'button', class: 'text-button', onclick: () => { a[key] = ''; a[unknownKey] = true; save(); next(); } }, 'No lo sé'),
    ],
    cta: { label: 'Continuar', onClick: next, disabled: parseKm(a[key]) === null },
  };
}

// =====================================================================
// 5. LAS PANTALLAS, EN ORDEN
// =====================================================================
// kind: 'cover' portada · 'question' pregunta (cuenta en la barra) ·
// 'value' pantalla de confianza · 'loading' · 'summary' · 'paywall'.
// when: solo aparece si se cumple la condición.

const SCREENS = [
  {
    id: 'cover',
    kind: 'cover',
    render: () => ({
      body: [
        h('figure', { class: 'cover-art' }, h('img', { src: 'assets/corredores.webp?v=1', width: 941, height: 1672, alt: '', fetchpriority: 'high' })),
        h('div', { class: 'cover-copy' },
          h('p', { class: 'eyebrow' }, 'KipZone Coaching'),
          h('h1', { id: 'titulo' }, 'Comienza tu ', h('span', {}, 'viaje.')),
          h('p', { class: 'lead' }, 'Tu plan con el método noruego, a tu medida. Responde y te mostramos tu semana de entrenamiento.'),
          hasProgress() && h('button', { type: 'button', class: 'resume', onclick: () => { state.answers = emptyAnswers(); forget(); render(); } }, 'Empezar de cero')),
      ],
      cta: { label: hasProgress() ? 'Seguir donde quedé' : 'Empezar', onClick: () => (hasProgress() ? go(resumeStep()) : next()) },
      note: ['Toma 2 minutos · Gratis', h('br'), 'Guardamos tus respuestas sin tu nombre ni tu contacto.'],
    }),
  },

  // ---- Pregunta 1 ----
  {
    id: 'goal',
    kind: 'question',
    render: () => ({ body: [header('Tu objetivo', '¿Cuál es tu objetivo?'), singleChoice(GOALS, 'goal')] }),
  },

  // ---- Pregunta 2 ----
  {
    id: 'level',
    kind: 'question',
    render: () => ({ body: [header('Tu nivel', '¿Cuál es tu nivel actual?'), singleChoice(LEVELS, 'level')] }),
  },

  // ---- Confianza 1: el método ----
  {
    id: 'method',
    kind: 'value',
    render: () => ({
      className: 'value',
      body: [
        header('El método', 'Entrena como los noruegos.'),
        h('div', { class: 'hero-stat' },
          h('p', {}, 'Tu plan se basa en el método noruego'),
          h('b', {}, 'Desarrollado por Marius Bakken y usado por corredores de élite.')),
        h('ul', { class: 'features' },
          feature('waves', 'Mucho trote suave', 'La mayor parte de tu semana es cómoda, a un ritmo en el que puedes conversar.'),
          feature('target', 'Umbral a la intensidad justa', 'Intervalos controlados que terminas con reserva, no reventado.'),
          feature('bars', 'Una semana estable', 'El mismo volumen semana a semana. Mejoras por constancia.')),
        h('details', { class: 'sources' },
          h('summary', {}, 'Ver fuentes'),
          h('ul', {},
            h('li', {}, h('a', { href: 'https://www.mariusbakken.com/the-norwegian-model.html', rel: 'noopener', target: '_blank' }, 'Marius Bakken · el modelo noruego')),
            h('li', {}, h('a', { href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10000870/', rel: 'noopener', target: '_blank' }, 'Casado y otros (2023) · entrenamiento de corredores de élite')))),
      ],
      cta: { label: 'Continuar', onClick: next },
    }),
  },

  // ---- Pregunta 3 ----
  {
    id: 'currentDays',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu semana actual', '¿Cuántos días corres por semana ahora?'),
        numberButtons([0, 1, 2, 3, 4, 5, 6, 7], 'currentDays', (n) => (n === 1 ? '1 día' : `${n} días`)),
      ],
    }),
  },

  // ---- Pregunta 4 ----
  {
    id: 'minutes',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const value = a.minutes ?? 150;
      const output = h('output', { class: 'big-number', for: 'minutos' }, minutesLabel(value));
      return {
        body: [
          header('Tu semana actual', '¿Cuántos minutos corres por semana ahora?', 'Sumando todas tus salidas.'),
          h('div', { class: 'slider' },
            output,
            h('input', {
              type: 'range',
              id: 'minutos',
              min: 0,
              max: 600,
              step: 15,
              value,
              'aria-labelledby': 'titulo',
              oninput: (e) => { a.minutes = Number(e.target.value); output.textContent = minutesLabel(a.minutes); save(); },
            }),
            h('div', { class: 'slider-scale', 'aria-hidden': 'true' }, h('span', {}, '0'), h('span', {}, '10 h'))),
        ],
        cta: { label: 'Continuar', onClick: () => { if (a.minutes == null) a.minutes = value; next(); } },
      };
    },
  },

  // ---- Confianza 2: tu nivel ----
  {
    id: 'yourLevel',
    kind: 'value',
    render: () => {
      const a = state.answers;
      const level = levelOf();
      const minutes = a.minutes ?? 0;
      const text = {
        start: 'Empiezas alternando correr y caminar 3 días por semana, con un día libre entre medio. En 9 semanas llegas a correr 30 minutos seguidos.',
        base: `Una sesión de umbral por semana y el resto rodajes fáciles. Usamos tus ${minutes} minutos tal cual: el plan no sube por calendario.`,
        method: 'La semana del método: dos sesiones de umbral, un rodaje fácil y una salida larga, con días suaves entre medio.',
        volume: 'La semana del método más rodajes fáciles extra hasta completar tus minutos, sin juntar dos sesiones de umbral.',
      }[level];
      // El nivel no se elige: sale de los minutos por semana (y de «Estoy
      // empezando»), con las mismas reglas de la app. Tocar otro nivel
      // explica qué hace falta y lleva a cambiar esa respuesta.
      const steps = [
        ['start', 'Inicio', 'Empiezas de cero', 'Inicio es para quien está empezando o todavía no corre.'],
        ['base', 'Base', 'Hasta 4 h por semana', 'Base necesita de 1 a 239 minutos por semana.'],
        ['method', 'Método', '4 a 6 h por semana', 'Método necesita de 240 a 360 minutos por semana.'],
        ['volume', 'Más volumen', 'Más de 6 h por semana', 'Más volumen necesita más de 360 minutos por semana.'],
      ];
      const tapped = steps.find((st) => st[0] === levelTapped);
      let hint = null;
      if (tapped && tapped[0] !== level) {
        const starting = a.level === 'starting';
        hint = h('div', { class: 'level-hint', role: 'status' },
          h('p', {}, starting && tapped[0] !== 'start'
            ? `Respondiste «Estoy empezando», por eso tu nivel es Inicio. Para ${tapped[1]} cambia tu nivel actual.`
            : `${tapped[3]} Tú corres ${minutes} minutos.`),
          h('button', { type: 'button', class: 'text-button', onclick: () => { levelTapped = null; go(starting && tapped[0] !== 'start' ? 'level' : 'minutes'); } },
            starting && tapped[0] !== 'start' ? 'Cambiar mi nivel actual' : 'Cambiar mis minutos'));
      }
      return {
        className: 'value',
        body: [
          header('Tu punto de partida', ['Tu nivel: ', h('span', { class: 'accent' }, E.LEVEL_NAMES[level]), '.']),
          h('p', { class: 'lead' }, text),
          h('p', { class: 'note level-note' }, a.level === 'starting' ? 'Se calcula con tu respuesta «Estoy empezando».' : `Se calcula con tus ${minutes} minutos por semana. Toca un nivel para ver qué necesita.`),
          h('ul', { class: 'levels', 'aria-label': 'Niveles del plan' },
            steps.map(([id, name, sub]) => h('li', {},
              h('button', {
                type: 'button',
                class: `level${id === level ? ' is-current' : ''}${id === levelTapped && id !== level ? ' is-tapped' : ''}`,
                'aria-current': id === level ? 'true' : null,
                onclick: () => {
                  levelTapped = id;
                  render();
                  document.querySelector('.level-hint')?.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
                },
              }, h('b', {}, name), h('small', {}, id === level ? `${sub} · Tu nivel` : sub))))),
          hint,
          h('p', { class: 'note' }, 'Ningún nivel queda fuera: cada uno tiene su plan.'),
        ],
        cta: { label: 'Continuar', onClick: next },
      };
    },
  },

  // ---- Pregunta 5 ----
  { id: 'weeklyKm', kind: 'question', render: () => kmQuestion('weeklyKm', 'Tu volumen', '¿Cuál es tu volumen semanal actual?', 'Los kilómetros que corres en una semana normal. Es opcional.') },

  // ---- Pregunta 6 ----
  { id: 'longestKm', kind: 'question', render: () => kmQuestion('longestKm', 'Tu volumen', '¿Cuál es tu tirada más larga actual?', 'Tu salida más larga de las últimas semanas. Es opcional.') },

  // ---- Pregunta 7 ----
  {
    id: 'sessions',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu plan', '¿Cuántas salidas quieres por semana?'),
        numberButtons([1, 2, 3, 4, 5, 6, 7], 'sessions', (n) => (n === 1 ? '1 salida' : `${n} salidas`)),
      ],
    }),
  },

  // ---- Pregunta 8 ----
  {
    id: 'availableDays',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const need = a.sessions || 1;
      const toggle = (d) => {
        const set = new Set(a.availableDays);
        if (set.has(d)) set.delete(d);
        else set.add(d);
        a.availableDays = [...set].sort((x, y) => x - y);
        if (a.longRunDay && !set.has(a.longRunDay)) a.longRunDay = null;
        save();
        render();
      };
      const missing = need - a.availableDays.length;
      return {
        body: [
          header('Tu plan', '¿Qué días tienes disponibles?', `Puedes elegir más días que salidas. Elige al menos ${need}.`),
          h('ul', { class: 'list', role: 'group', 'aria-labelledby': 'titulo' },
            DAY_NAMES.map((name, i) => row({ label: name, multi: true, checked: a.availableDays.includes(i + 1), onClick: () => toggle(i + 1) }))),
          h('p', { class: 'note' }, missing > 0 && a.availableDays.length ? `Te ${missing === 1 ? 'falta 1 día' : `faltan ${missing} días`} para tus ${need} salidas.` : ''),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: missing > 0 },
      };
    },
  },

  // ---- Pregunta 9 ----
  {
    id: 'longRunDay',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu plan', '¿Qué día prefieres para la salida larga?', 'Entre los días que tienes disponibles.'),
        h('ul', { class: 'list', role: 'radiogroup', 'aria-labelledby': 'titulo' },
          (state.answers.availableDays.length ? state.answers.availableDays : [1, 2, 3, 4, 5, 6, 7]).map((d) =>
            row({ label: DAY_NAMES[d - 1], checked: state.answers.longRunDay === d, onClick: () => choose('longRunDay', d) }))),
      ],
    }),
  },

  // ---- Confianza 3: cómo funciona ----
  {
    id: 'how',
    kind: 'value',
    render: () => ({
      className: 'value',
      body: [
        header('Cómo funciona', 'Un plan que te dice qué hacer cada día.'),
        h('ul', { class: 'features' },
          feature('person', 'Hecho a tu medida', 'Con tu objetivo, tu nivel, tus minutos y los días que elegiste.'),
          feature('gauge', 'El ritmo de cada sesión', 'Cuánto correr suave y a qué ritmo hacer el umbral, al segundo. Sin adivinar.'),
          feature('battery', 'Esfuerzo bien dosificado', 'Los días exigentes nunca van seguidos ni pegados a la salida larga.'),
          feature('watch', 'Guía en tu reloj', 'Cada sesión llega a tu Apple Watch con alertas de ritmo en cada tramo.')),
      ],
      cta: { label: 'Continuar', onClick: next },
    }),
  },

  // ---- Pregunta 10 ----
  {
    id: 'weeks',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const value = a.weeks ?? 12;
      const set = (n) => { a.weeks = Math.min(26, Math.max(1, n)); save(); render(); };
      return {
        body: [
          header('Tu programa', '¿Cuántas semanas dura tu programa?', 'Entre 1 y 26 semanas.'),
          h('div', { class: 'stepper' },
            h('button', { type: 'button', class: 'stepper-button', 'aria-label': 'Una semana menos', disabled: value <= 1, onclick: () => set(value - 1) }, svg('minus')),
            h('output', { class: 'big-number', 'aria-live': 'polite' }, `${value}`, h('small', {}, value === 1 ? 'semana' : 'semanas')),
            h('button', { type: 'button', class: 'stepper-button', 'aria-label': 'Una semana más', disabled: value >= 26, onclick: () => set(value + 1) }, svg('plus'))),
          h('div', { class: 'pills pills-center', role: 'radiogroup', 'aria-label': 'Atajos' },
            [8, 12, 16].map((n) => h('button', { type: 'button', class: 'pill', role: 'radio', 'aria-checked': String(value === n), onclick: () => set(n) }, `${n} semanas`))),
        ],
        cta: { label: 'Continuar', onClick: () => { if (a.weeks == null) a.weeks = value; next(); } },
      };
    },
  },

  // ---- Pregunta 11 ----
  {
    id: 'startDate',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const value = a.startDate || nextMonday();
      const note = h('p', { class: 'note' }, dateText(value, false));
      return {
        body: [
          header('Tu programa', '¿Cuándo quieres empezar?'),
          h('label', { class: 'field', for: 'inicio' },
            h('span', {}, 'Fecha de inicio'),
            h('input', {
              class: 'input',
              id: 'inicio',
              type: 'date',
              min: isoDate(today()),
              value,
              oninput: (e) => {
                a.startDate = e.target.value;
                save();
                note.textContent = dateText(a.startDate, false);
                document.querySelector('.actions .cta').disabled = !validDate(a.startDate) || a.startDate < isoDate(today());
              },
            })),
          note,
        ],
        cta: { label: 'Continuar', onClick: () => { if (!a.startDate) a.startDate = value; next(); } },
      };
    },
  },

  // ---- Pregunta 12 ----
  {
    id: 'race',
    kind: 'question',
    render: () => {
      const a = state.answers;
      const start = a.startDate || nextMonday();
      const minRace = (() => { const d = new Date(`${start}T12:00:00`); d.setDate(d.getDate() + 7); return isoDate(d); })();
      const raceOk = () => validDate(a.raceDate) && a.raceDate >= minRace;
      const note = h('p', { class: 'note' }, raceNote(start));
      return {
        body: [
          header('Tu carrera', '¿Tienes fecha de carrera?'),
          h('ul', { class: 'list', role: 'radiogroup', 'aria-labelledby': 'titulo' },
            row({ label: 'Sí', sub: 'Eliges la fecha', icon: 'flag', checked: a.hasRace === 'yes', onClick: () => { a.hasRace = 'yes'; save(); render(); document.getElementById('carrera')?.focus(); } }),
            row({ label: 'Sin carrera prevista', icon: 'shoe', checked: a.hasRace === 'no', onClick: () => { a.hasRace = 'no'; a.raceDate = ''; choose('hasRace', 'no'); } })),
          a.hasRace === 'yes' && h('label', { class: 'field', for: 'carrera' },
            h('span', {}, 'Fecha de la carrera'),
            h('input', {
              class: 'input',
              id: 'carrera',
              type: 'date',
              min: minRace,
              value: a.raceDate,
              oninput: (e) => {
                a.raceDate = e.target.value;
                save();
                note.textContent = raceNote(start);
                document.querySelector('.actions .cta').disabled = !raceOk();
              },
            })),
          note,
        ],
        cta: a.hasRace === 'yes' ? { label: 'Continuar', onClick: next, disabled: !raceOk() } : null,
      };
    },
  },

  // ---- Confianza 4: prueba social ----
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
            h('li', { class: 'testimonial' }, h('blockquote', {}, `«${t.quote}»`), h('footer', {}, t.name, t.detail ? ` · ${t.detail}` : '')))),
          empty && [
            h('div', { class: 'placeholder', role: 'note' }, h('b', {}, 'Espacio para números reales'), h('p', {}, 'Ej.: corredores activos o kilómetros conquistados. Se completa en PROOF.stats, en plan/plan.js.')),
            h('div', { class: 'placeholder', role: 'note' }, h('b', {}, 'Espacio para testimonios reales'), h('p', {}, 'Frases textuales de usuarios, con su permiso. Se completa en PROOF.testimonials, en plan/plan.js.')),
          ],
          // En borrador se ve dónde irían los números que faltan.
          !empty && !PROOF.stats.length && new URLSearchParams(window.location.search).has('borrador') &&
            h('div', { class: 'placeholder placeholder-after', role: 'note' }, h('b', {}, 'Espacio para números reales'), h('p', {}, 'Solo visible con ?borrador. Se completa en PROOF.stats, en plan/plan.js.')),
        ],
        cta: { label: 'Continuar', onClick: next },
      };
    },
  },

  // ---- Pregunta 13 ----
  {
    id: 'reference',
    kind: 'question',
    render: () => {
      const a = state.answers;
      if (!a.refTime || a.refSuggested) suggestReference();
      const result = paces();
      return {
        body: [
          header('Tu ritmo', '¿Cuál es tu marca reciente?', 'Elige la distancia y gira las ruedas hasta tu tiempo. Viene con un valor sugerido para tu nivel.'),
          h('div', { class: 'pills', role: 'radiogroup', 'aria-label': 'Distancia' },
            E.SUPPORTED_METERS.map((m) => h('button', {
              type: 'button',
              class: 'pill',
              role: 'radio',
              'aria-checked': String(a.refMeters === m),
              onclick: () => { a.refMeters = m; if (a.refSuggested) suggestReference(); save(); render(); },
            }, E.DISTANCE_LABELS[m]))),
          h('div', { class: 'field' },
            h('span', { 'data-time-label': '' }, a.refSuggested ? 'Tiempo sugerido' : 'Tu tiempo'),
            timeWheels(a.refTime, (seconds) => {
              a.refTime = E.formatDuration(seconds);
              a.refSuggested = false;
              save();
              updateTime();
            })),
          h('p', { class: 'note time-problem', role: 'alert', 'data-time-problem': '' }, a.refTime ? timeProblem() : ''),
          h('div', { class: 'metrics', 'data-metrics': '' }, result && metricsFor(result)),
        ],
        cta: { label: 'Crear mi plan', onClick: () => { a.refConfirmed = true; next(); }, disabled: !!timeProblem() },
      };
    },
  },

  {
    id: 'loading',
    kind: 'loading',
    render: () => {
      const text = h('p', { 'aria-live': 'polite' }, 'Leyendo tus respuestas');
      const lines = ['Leyendo tus respuestas', 'Calculando tus ritmos', 'Repartiendo tu semana'];
      const step = reduceMotion() ? 300 : 800;
      lines.forEach((line, i) => window.setTimeout(() => { if (state.step === 'loading') text.textContent = line; }, step * i));
      window.clearTimeout(advanceTimer);
      advanceTimer = window.setTimeout(next, step * lines.length);
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ring.setAttribute('class', 'ring');
      ring.setAttribute('viewBox', '0 0 72 72');
      ring.setAttribute('aria-hidden', 'true');
      ring.innerHTML = '<circle class="track" cx="36" cy="36" r="32"/><circle class="fill" cx="36" cy="36" r="32"/>';
      return { className: 'loading', body: [ring, h('h1', { id: 'titulo' }, 'Creando tu plan'), text] };
    },
  },

  { id: 'summary', kind: 'summary', render: renderPlan },
  { id: 'account', kind: 'account', render: renderAccount },
  { id: 'paywall', kind: 'paywall', render: renderPaywall },
];

function feature(icon, title, text) {
  return h('li', { class: 'feature' },
    h('span', { class: 'feature-icon' }, svg(icon)),
    h('div', {}, h('b', {}, title), h('p', {}, text)));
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

function raceNote(start) {
  const a = state.answers;
  const weeks = weeksBetween(start, a.raceDate);
  return a.hasRace === 'yes' && weeks ? `Faltan ${weeks} semanas desde tu inicio.` : '';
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

function timeWheels(text, onChange) {
  const total = E.parseTime(text) || 0;
  const parts = { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const change = (key) => (v) => {
    parts[key] = v;
    onChange(parts.h * 3600 + parts.m * 60 + parts.s);
  };
  return h('div', { class: 'wheels' },
    wheelColumn({ values: range(7), value: parts.h, unit: 'h', label: 'Horas', onChange: change('h') }),
    wheelColumn({ values: range(60), value: parts.m, unit: 'min', label: 'Minutos', onChange: change('m') }),
    wheelColumn({ values: range(60), value: parts.s, unit: 's', label: 'Segundos', onChange: change('s') }));
}

// Actualiza solo los ritmos mientras se elige el tiempo, sin redibujar las ruedas.
function updateTime() {
  const box = document.querySelector('[data-metrics]');
  const button = document.querySelector('.actions .cta');
  const problem = timeProblem();
  const result = paces();
  if (box) box.replaceChildren(...(result ? metricsFor(result).filter(Boolean) : []));
  if (button) button.disabled = !!problem;
  const warning = document.querySelector('[data-time-problem]');
  if (warning) warning.textContent = problem;
  const label = document.querySelector('[data-time-label]');
  if (label) label.textContent = state.answers.refSuggested ? 'Tiempo sugerido' : 'Tu tiempo';
}

// Lo que el motor de la app necesita, con las respuestas de las 13 preguntas.
function engineAnswers() {
  const a = state.answers;
  return {
    experience: a.level,
    minutes: a.minutes ?? 0,
    currentDays: a.currentDays ?? 0,
    maxSessions: a.sessions ?? 3,
    availableDays: a.availableDays.length ? a.availableDays : [1, 2, 3, 4, 5, 6, 7],
    longRunDay: a.longRunDay,
    refMeters: a.refMeters,
    refSeconds: E.parseTime(a.refTime),
  };
}

function renderPlan() {
  const a = state.answers;
  const week = E.buildWeek(engineAnswers());
  const result = paces();
  const goal = goalOf();
  const count = week.sessions.filter((s) => s.session).length;
  const raceWeeks = a.hasRace === 'yes' ? weeksBetween(a.startDate, a.raceDate) : null;
  return {
    className: 'value plan-screen',
    body: [
      header('Tu plan está listo', goal ? goal.plan : 'Tu plan.'),
      h('p', { class: 'lead' },
        `Nivel ${E.LEVEL_NAMES[week.level]} · ${count} ${count === 1 ? 'salida' : 'salidas'} · ${minutesLabel(Math.round(week.totalSeconds / 60))} por semana`),
      h('div', { class: 'metrics' },
        metric('Programa', `${a.weeks ?? 12} semanas`, `desde el ${dateText(a.startDate)}`),
        raceWeeks && metric('Tu carrera', dateText(a.raceDate), `en ${raceWeeks} semanas`),
        result && metricsFor(result)),
      a.refSuggested && h('p', { class: 'note' }, 'Ritmos calculados con la marca sugerida para tu nivel.'),
      raceWeeks && a.weeks && raceWeeks > a.weeks && h('p', { class: 'note' }, `Tu carrera es en ${raceWeeks} semanas y tu programa dura ${a.weeks}. En la app puedes alargarlo hasta la fecha de la carrera.`),
      week.level === 'start' && h('p', { class: 'note' }, `Semana 1 de ${E.C25K_WEEKS}: cada semana corres un poco más.`),
      h('h2', { class: 'section-title' }, 'Tu semana tipo'),
      h('ol', { class: 'week', 'aria-label': 'Semana tipo' },
        week.sessions.map(({ weekday, session }) =>
          h('li', { class: `day day-${session ? session.kind : 'rest'}` },
            h('span', { class: 'day-name' }, DAY_SHORT[weekday - 1]),
            h('div', { class: 'day-body' },
              h('b', {}, session ? session.title : 'Descanso'),
              session && h('small', {}, session.detail))))),
      h('p', { class: 'note' }, 'Plan orientativo. No es una recomendación deportiva validada ni reemplaza a un profesional.'),
    ],
    cta: { label: 'Guardar mi plan', onClick: next },
  };
}

// Pantalla final: descargar la app. Sin precios ni planes; siempre se ven
// los dos botones (primero el de la tienda de su teléfono).
// ---- Guarda tu plan: crear cuenta ----
// Navegadores dentro de Instagram o Facebook: Google no deja entrar desde ahí.
const inAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok/i.test(navigator.userAgent || '');

const ACCOUNT_ERRORS = {
  'auth/popup-blocked': 'Tu navegador bloqueó la ventana de Google. Usa tu correo, o permite ventanas emergentes y vuelve a intentarlo.',
  'auth/invalid-email': 'Revisa el correo: parece que está mal escrito.',
  'auth/missing-password': 'Escribe una contraseña de al menos 6 caracteres.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/wrong-password': 'Ese correo ya tiene cuenta en KipZone y la contraseña no coincide.',
  'auth/invalid-credential': 'Ese correo ya tiene cuenta en KipZone y la contraseña no coincide.',
  'auth/invalid-login-credentials': 'Ese correo ya tiene cuenta en KipZone y la contraseña no coincide.',
  'auth/too-many-requests': 'Demasiados intentos seguidos. Espera un momento y vuelve a intentarlo.',
  'auth/network-request-failed': 'No hay conexión. Revisa tu internet y vuelve a intentarlo.',
  'auth/operation-not-allowed': 'Este método todavía no está activado. Prueba con el otro.',
  'auth/account-exists-with-different-credential': 'Ese correo ya tiene cuenta en KipZone con otro método. Entra con ese método.',
};
const SILENT_ERRORS = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

let accountBusy = false;
let accountError = '';
let accountResetOffer = false;
let accountEmail = '';

function accountLabel(account) {
  if (!account) return '';
  return account.provider === 'google' ? `tu cuenta de Google${account.email ? ` (${account.email})` : ''}` : `tu correo ${account.email}`;
}

async function saveAccount(method, email, password) {
  if (accountBusy) return;
  accountBusy = true;
  accountError = '';
  accountResetOffer = false;
  render();
  try {
    const account = await createAccount({ method, email, password });
    state.account = { email: account.email, provider: account.provider };
    accountUid = account.uid;
    track('embudo_cuenta_creada', { metodo: account.provider, existente: account.existing });
    accountBusy = false;
    save();
    next();
  } catch (error) {
    accountBusy = false;
    const code = error && error.code;
    if (!SILENT_ERRORS.includes(code)) {
      accountError = ACCOUNT_ERRORS[code] || 'No pudimos guardar tu plan. Vuelve a intentarlo en un momento.';
      accountResetOffer = ['auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials'].includes(code);
      track('embudo_cuenta_error', { codigo: code || 'desconocido' });
    }
    render();
  }
}

function renderAccount() {
  const goal = goalOf();
  if (state.account) {
    return {
      className: 'value account-screen',
      body: [
        header('Tu plan está guardado', 'Listo, tu plan quedó en tu cuenta.', `Entra a la app de KipZone con ${accountLabel(state.account)} y lo vas a encontrar ahí.`),
      ],
      cta: { label: 'Continuar', onClick: next },
    };
  }
  const blockedGoogle = inAppBrowser();
  const email = h('input', { class: 'input', id: 'correo', type: 'email', inputmode: 'email', autocomplete: 'email', placeholder: 'tu@correo.com', value: accountEmail, oninput: (e) => { accountEmail = e.target.value; } });
  const password = h('input', { class: 'input', id: 'clave', type: 'password', autocomplete: 'new-password', placeholder: 'Al menos 6 caracteres', minlength: '6' });
  const submit = (e) => {
    e.preventDefault();
    accountEmail = email.value.trim();
    saveAccount('email', accountEmail, password.value);
  };
  return {
    className: 'value account-screen',
    body: [
      header('Guarda tu plan', goal && goal.meters ? `Guarda tu plan para el ${goal.short}.` : 'Guarda tu plan.', 'Crea tu cuenta de KipZone. Después entras a la app con esta misma cuenta y tu plan te estará esperando.'),
      blockedGoogle
        ? h('p', { class: 'note account-hint' }, 'Para usar Google, abre esta página en Safari o Chrome (menú ··· → «Abrir en el navegador»). O usa tu correo aquí abajo.')
        : h('button', { type: 'button', class: 'cta cta-secondary google-button', disabled: accountBusy, onclick: () => saveAccount('google') }, svg('google'), 'Continuar con Google'),
      !blockedGoogle && h('p', { class: 'divider' }, h('span', {}, 'o con tu correo')),
      h('form', { class: 'account-form', onsubmit: submit, novalidate: true },
        h('label', { class: 'field', for: 'correo' }, h('span', {}, 'Correo'), email),
        h('label', { class: 'field', for: 'clave' }, h('span', {}, 'Contraseña'), password),
        h('button', { type: 'submit', class: 'cta', disabled: accountBusy }, accountBusy ? 'Guardando…' : 'Guardar mi plan')),
      accountError && h('p', { class: 'note account-error', role: 'alert' }, accountError),
      accountResetOffer && h('button', {
        type: 'button',
        class: 'text-button',
        onclick: async () => {
          try {
            await resetPassword(accountEmail);
            accountError = `Te enviamos un correo a ${accountEmail} para crear una contraseña nueva.`;
          } catch (_) {
            accountError = 'No pudimos enviar el correo. Revisa la dirección y vuelve a intentarlo.';
          }
          accountResetOffer = false;
          render();
        },
      }, 'Olvidé mi contraseña'),
      h('p', { class: 'note' }, 'Si ya tienes cuenta en KipZone, usa la misma y tu plan quedará ahí.'),
      h('button', { type: 'button', class: 'text-button skip-button', onclick: () => go('paywall') }, 'Ahora no, solo quiero descargar la app'),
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
    feature('target', 'Plan del método noruego', 'Adaptado a tu nivel y a tu meta: 5K, 10K, media maratón o maratón.'),
    feature('zone', 'Tu Zona Dorada', 'Tu ritmo de umbral: la intensidad justa para mejorar sin pasarte.'),
    feature('watch', 'Las sesiones, en tu Apple Watch', 'Llegan a la app Entrenamiento con alertas de ritmo. Necesitas iPhone con iOS 17 o superior.'),
    feature('trophy', 'Arenas y ranking', 'Compite en las arenas y sube en el ranking de tu zona.'));
}

function answersSummary() {
  const a = state.answers;
  const goal = goalOf();
  const km = (key) => (a[`${key}Unknown`] ? 'No lo sé' : parseKm(a[key]) != null ? `${parseKm(a[key])} km` : '');
  const rows = [
    ['Objetivo', goal?.label],
    ['Nivel', LEVELS.find((l) => l.value === a.level)?.label],
    ['Días que corres', a.currentDays != null ? String(a.currentDays) : ''],
    ['Minutos por semana', a.minutes != null ? String(a.minutes) : ''],
    ['Volumen semanal', km('weeklyKm')],
    ['Tirada más larga', km('longestKm')],
    ['Salidas por semana', a.sessions ? String(a.sessions) : ''],
    ['Días disponibles', a.availableDays.map((d) => DAY_SHORT[d - 1]).join(', ')],
    ['Salida larga', a.longRunDay ? DAY_NAMES[a.longRunDay - 1] : ''],
    ['Duración', a.weeks ? `${a.weeks} semanas` : ''],
    ['Inicio', dateText(a.startDate)],
    ['Carrera', a.hasRace === 'yes' ? dateText(a.raceDate) : a.hasRace === 'no' ? 'Sin carrera prevista' : ''],
    ['Marca reciente', a.refTime ? `${E.DISTANCE_LABELS[a.refMeters]} en ${a.refTime}${a.refSuggested ? ' (sugerida)' : ''}` : ''],
  ].filter((x) => x[1]);
  return h('details', { class: 'answers' },
    h('summary', {}, 'Tus respuestas'),
    h('dl', {}, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])));
}

let payInApp = false; // «Prefiero pagar en la app»: muestra la descarga

function purchaseUrl() {
  if (!WEB_PURCHASE_LINK || !state.account || !accountUid) return null;
  return WEB_PURCHASE_LINK.replace('{uid}', encodeURIComponent(accountUid));
}

function renderPaywall() {
  const a = state.answers;
  const goal = goalOf();
  if (!state.reachedPaywall) {
    state.reachedPaywall = true;
    save();
  }
  const url = !payInApp && purchaseUrl();

  // Pago en la web: con cuenta y con el enlace de RevenueCat configurado.
  if (url) {
    track('embudo_pago_visto', { objetivo: a.goal, nivel: a.level });
    return {
      className: 'paywall',
      body: [
        h('span', { class: 'pro-badge' }, 'KipZone Pro'),
        h('h1', { id: 'titulo' }, 'Activa KipZone Pro y empieza hoy.'),
        h('p', { class: 'lead' }, goal && goal.meters ? `Tu plan para el ${goal.short} queda activo en la app apenas pagues.` : 'Tu plan queda activo en la app apenas pagues.'),
        proFeatures(),
        h('ol', { class: 'steps' },
          h('li', {}, h('span', {}, h('b', {}, 'Activa KipZone Pro'), ' aquí, con tu tarjeta.')),
          h('li', {}, h('span', {}, h('b', {}, 'Descarga KipZone'), ` y entra con ${accountLabel(state.account)}.`)),
          h('li', {}, h('span', {}, h('b', {}, 'Abre Coaching'), ': tu plan y tu Pro ya están ahí.'))),
        answersSummary(),
        h('button', { type: 'button', class: 'text-button', onclick: () => { payInApp = true; render(); } }, 'Prefiero pagar dentro de la app'),
      ],
      custom: [
        h('a', {
          class: 'cta',
          href: url,
          onclick: () => { track('embudo_pago_click'); send({ storeClick: 'web_checkout' }, true); },
        }, 'Activar KipZone Pro'),
        h('p', { class: 'actions-note' }, 'Pago seguro con tarjeta · Cancela cuando quieras'),
      ],
    };
  }

  // Descarga: Pro se activa dentro de la app.
  track('embudo_descarga_vista', { objetivo: a.goal, nivel: a.level });
  const login = state.account ? ` y entra con ${accountLabel(state.account)}` : ', e inicia sesión';
  return {
    className: 'paywall',
    body: [
      h('span', { class: 'pro-badge' }, 'KipZone Pro'),
      h('h1', { id: 'titulo' }, 'Descarga KipZone y empieza tu plan.'),
      h('p', { class: 'lead' }, goal && goal.meters ? `Tu plan para el ${goal.short} te espera en la app, con KipZone Pro:` : 'Tu plan te espera en la app, con KipZone Pro:'),
      proFeatures(),
      h('ol', { class: 'steps' },
        h('li', {}, h('span', {}, h('b', {}, 'Descarga KipZone'), ` desde la App Store o Google Play${login}.`)),
        h('li', {}, h('span', {}, h('b', {}, 'Activa KipZone Pro'), ' dentro de la app.')),
        h('li', {}, h('span', {}, h('b', {}, 'Entra a Coaching'), state.account ? ': tu plan te estará esperando.' : ' y responde Mi objetivo con estas mismas respuestas. Tu plan queda listo.'))),
      answersSummary(),
    ],
    custom: storeButtons('Descarga gratis · Activas Pro dentro de la app'),
  };
}

// Vuelta desde el pago de RevenueCat: kipzone.run/plan/?compra=ok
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
        h('li', {}, h('span', {}, h('b', {}, 'Abre Coaching'), ': tu plan te está esperando.'))),
      h('p', { class: 'note' }, 'Te llegará un correo con el recibo y el enlace para administrar o cancelar tu suscripción.'),
    ],
    custom: storeButtons('Entra con la misma cuenta para ver tu Pro'),
  };
}

// Pantalla para ver tus propias respuestas: kipzone.run/plan/?ver=respuestas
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
const barTitle = document.querySelector('[data-bar-title]');
const brandEl = document.querySelector('[data-brand]');
const progressEl = document.querySelector('[data-progress]');

let state = load();
let accountUid = null;
if (!Object.keys(state.utm).length) state.utm = readUtm();
let goingBack = false;

const active = () => SCREENS.filter((s) => !s.when || s.when(state.answers));
const questions = () => active().filter((s) => s.kind === 'question');
const current = () => active().find((s) => s.id === state.step) || SCREENS[0];

function hasProgress() {
  return Boolean(state.answers.goal);
}

// Al volver otro día: si ya respondió todo, va a donde quedó (plan o pago);
// si no, a la primera pregunta sin responder.
function resumeStep() {
  const pending = firstUnanswered();
  if (pending !== 'summary') return pending;
  return ['summary', 'account', 'paywall'].includes(savedStep) ? savedStep : 'summary';
}

function firstUnanswered() {
  const a = state.answers;
  const done = {
    goal: !!a.goal,
    level: !!a.level,
    currentDays: a.currentDays != null,
    minutes: a.minutes != null,
    weeklyKm: a.weeklyKmUnknown || parseKm(a.weeklyKm) != null,
    longestKm: a.longestKmUnknown || parseKm(a.longestKm) != null,
    sessions: !!a.sessions,
    availableDays: a.availableDays.length >= (a.sessions || 1),
    longRunDay: !!a.longRunDay,
    weeks: !!a.weeks,
    startDate: validDate(a.startDate),
    race: a.hasRace === 'no' || (a.hasRace === 'yes' && validDate(a.raceDate)),
    reference: a.refConfirmed && !timeProblem(a),
  };
  const pending = questions().find((q) => !done[q.id]);
  return pending ? pending.id : 'summary';
}

function next() {
  const list = active();
  const i = list.findIndex((s) => s.id === state.step);
  const target = list[i + 1];
  if (target) go(target.id);
}

function go(id) {
  window.clearTimeout(advanceTimer);
  levelTapped = null;
  goingBack = false;
  state.step = id;
  save();
  window.history.pushState({ step: id }, '', `#${id}`);
  track('embudo_paso', { paso: id });
  render();
}

window.addEventListener('popstate', (event) => {
  window.clearTimeout(advanceTimer);
  let id = event.state?.step || 'cover';
  // Volver no repite la animación de carga.
  if (id === 'loading') {
    const list = active();
    id = state.step === 'summary' ? list[list.findIndex((s) => s.id === 'loading') - 1].id : 'summary';
  }
  if (!active().some((s) => s.id === id)) id = 'cover';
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
  const screen = current();
  paint(screen, screen.render());
}

function paint(screen, view) {
  document.body.dataset.kind = screen.kind;
  document.body.dataset.step = screen.id;

  const list = active();
  const qs = questions();
  const index = qs.findIndex((q) => q.id === screen.id);
  const done = index >= 0 ? index + 1 : qs.filter((q) => list.indexOf(q) < list.indexOf(screen)).length;
  const showProgress = screen.kind === 'question' || (screen.kind === 'value' && screen.id !== 'saved');
  progressEl.hidden = !showProgress;
  progressEl.firstElementChild.style.width = `${Math.round((done / qs.length) * 100)}%`;
  progressEl.setAttribute('aria-valuenow', String(done));
  progressEl.setAttribute('aria-valuemax', String(qs.length));
  barTitle.hidden = index < 0;
  barTitle.textContent = index >= 0 ? `${index + 1} de ${qs.length}` : '';
  brandEl.hidden = index >= 0;
  backEl.style.visibility = screen.kind === 'cover' || screen.kind === 'loading' || screen.id === 'saved' || screen.id === 'done' ? 'hidden' : 'visible';

  screenEl.className = `screen ${view.className || screen.kind}${goingBack ? ' is-back' : ''}`;
  screenEl.replaceChildren(...[view.body].flat(Infinity).filter(Boolean));

  actionsEl.replaceChildren();
  if (view.custom) actionsEl.append(...[view.custom].flat());
  if (view.cta) actionsEl.append(h('button', { type: 'button', class: 'cta', disabled: view.cta.disabled, onclick: view.cta.onClick }, view.cta.label));
  if (view.note) actionsEl.append(h('p', { class: 'actions-note' }, view.note));
  actionsEl.hidden = !actionsEl.children.length;

  const title = screenEl.querySelector('#titulo');
  document.title = `${title ? title.textContent : 'Tu plan'} · KipZone`;
  window.scrollTo(0, 0);
}

// ---- Arranque ----
// Quien vuelve siempre ve la portada, con «Seguir donde quedé».
const savedStep = state.step === 'loading' ? 'summary' : state.step;
state.step = 'cover';
window.history.replaceState({ step: 'cover' }, '', window.location.search ? `${window.location.search}#cover` : '#cover');
render();

// Si ya guardó su plan antes, recupera el ID de su cuenta (para el pago web).
if (state.account) {
  currentAccount().then((account) => {
    if (account) {
      accountUid = account.uid;
    } else {
      // La sesión se cerró en este navegador: hay que volver a guardar.
      state.account = null;
      save();
    }
    if (['account', 'paywall'].includes(state.step)) render();
  });
}
