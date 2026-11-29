import * as E from './engine.js?v=1';
import { sendAnswers } from './firebase-respuestas.js?v=1';

// =====================================================================
// 1. COSAS QUE PUEDES CAMBIAR SIN SABER PROGRAMAR
// =====================================================================

// Precios: los pone cada tienda según el país. Si los escribes aquí tal
// cual quieres que se vean (por ejemplo '$29.990 al año'), aparecen en la
// pantalla de pago. Si los dejas en null, dice «Precio en la tienda».
const PRICES = { annual: null, monthly: null };

// Prueba social REAL. Mientras estén vacías, la pantalla muestra un hueco
// amarillo marcado. No pongas números ni frases que no sean reales.
// Ejemplo de número:      { value: '1.200', label: 'corredores en Santiago' }
// Ejemplo de testimonio:  { quote: 'Texto exacto', name: 'Nombre A.', detail: 'Corre 10K' }
const PROOF = { stats: [], testimonials: [] };

// Hoy KipZone Pro se paga dentro de la app. Si algún día hay pago en la web,
// pon aquí la dirección y el botón final irá directo ahí.
const CHECKOUT_URL = null;

const APP_STORE = 'https://apps.apple.com/app/id6805294126';
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.revive.redsocial';

// =====================================================================
// 2. RESPUESTAS GUARDADAS EN EL NAVEGADOR
// =====================================================================
// Se guardan en el navegador de cada persona con el nombre de abajo. Duran
// 30 días. Para verlas en tu navegador: kipzone.run/plan/?ver=respuestas

const STORAGE_KEY = 'kipzone-embudo-v1';
const MAX_AGE = 30 * 86400000;

// De qué anuncio o enlace vino (utm_source, utm_campaign…). Se guarda la
// primera vez y se manda junto con las respuestas.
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

function emptyAnswers() {
  return { goal: null, level: null, days: null, hasRace: null, raceDate: '', refMeters: 5000, refTime: '', refUnknown: false, struggles: [] };
}

function load() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && saved.version === 1 && Date.now() - saved.savedAt < MAX_AGE) {
      return { step: saved.step, answers: { ...emptyAnswers(), ...saved.answers }, utm: saved.utm || {}, reachedPaywall: !!saved.reachedPaywall };
    }
  } catch (_) {
    // Navegador sin almacenamiento (modo privado): se empieza de cero.
  }
  return { step: 'cover', answers: emptyAnswers(), utm: {}, reachedPaywall: false };
}

function save() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, savedAt: Date.now(), step: state.step, answers: state.answers, utm: state.utm, reachedPaywall: state.reachedPaywall }));
  } catch (_) {
    // Si no se puede guardar, el embudo sigue funcionando igual.
  }
  if (hasProgress()) send();
}

// Copia en Firebase (ver plan/firebase-respuestas.js). Solo desde la primera
// respuesta: quien abre la portada y se va no deja nada.
function send(extra = {}, now = false) {
  const a = state.answers;
  sendAnswers({
    answers: a,
    refSeconds: !a.refUnknown ? E.parseTime(a.refTime) : null,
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

// Eventos para medir el embudo (si después conectas Google Tag Manager o
// similar). No incluyen respuestas personales.
function track(event, detail = {}) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, embudo: 'kipzone_pro', ...detail });
}

// =====================================================================
// 3. TEXTOS E ÍCONOS
// =====================================================================

const ICONS = {
  back: '<path d="M15 4.5 7.5 12l7.5 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  five: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ten: '<path d="M4 17l6-6 4 4 6-7m0 0h-5m5 0v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  half: '<path d="M5 21V4m0 0h11l-2 4 2 4H5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 10h16M9 3v4m6-4v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  seed: '<path d="M12 20v-8m0 0c0-4 3-7 7-7 0 4-3 7-7 7Zm0 0C12 8 9 5 5 5c0 4 3 7 7 7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  shoe: '<path d="M3 16h15a3 3 0 0 0 3-3c-3 0-6-1-8-4l-2 1-2-2-3 1-3 7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  medal: '<circle cx="12" cy="15" r="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m9 10.5-3-7.5h4l2 5m3 2.5 3-7.5h-4l-1.2 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="m12 16 4-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M21 11v2M7 11v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  flat: '<path d="M3 12h4l2-4 3 8 2-4h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  question: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14m0 3h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  waves: '<path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  target: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  bars: '<path d="M5 20v-6m5 6V8m5 12v-9m5 9V4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  person: '<circle cx="12" cy="7" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 20a7 7 0 0 1 14 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  watch: '<rect x="6" y="6" width="12" height="12" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 6l.8-3h4.4l.8 3M9 18l.8 3h4.4l.8-3M12 9.5V12l1.8 1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4M12 13v4m-4 3h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  zone: '<path d="M12 3a9 9 0 1 0 9 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M17 3l1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z" fill="currentColor"/>',
  apple: '<path fill="currentColor" d="M16.6 2c.12 1.2-.4 2.4-1.13 3.25-.8.9-2.1 1.6-3.3 1.5-.16-1.17.45-2.4 1.18-3.18C14.17 2.66 15.52 2.05 16.6 2ZM20.5 17.3c-.48 1.06-.7 1.53-1.32 2.47-.87 1.31-2.1 2.95-3.6 2.98-1.34.02-1.7-.87-3.53-.86-1.83.01-2.22.88-3.56.86-1.5-.03-2.68-1.51-3.55-2.83C2.5 16.23 2 11.46 3.51 9.12c1.08-1.67 2.78-2.65 4.37-2.65 1.62 0 2.64.9 3.98.9 1.3 0 2.1-.91 3.96-.91 1.41 0 2.9.76 3.96 2.07-3.48 1.9-2.92 6.88.72 8.77Z"/>',
  android: '<path fill="currentColor" d="M6.5 8.5h11A4 4 0 0 0 16 5.38l1.23-2.13-.87-.5-1.25 2.16a7 7 0 0 0-6.22 0L7.64 2.75l-.87.5L8 5.38A4 4 0 0 0 6.5 8.5Zm2.75-2a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5Zm5.5 0a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5ZM6.5 10v8a1 1 0 0 0 1 1H8v2a1 1 0 0 0 2 0v-2h4v2a1 1 0 0 0 2 0v-2h.5a1 1 0 0 0 1-1v-8h-11ZM4 10a1 1 0 0 0-1 1v6a1 1 0 0 0 2 0v-6a1 1 0 0 0-1-1Zm16 0a1 1 0 0 0-1 1v6a1 1 0 0 0 2 0v-6a1 1 0 0 0-1-1Z"/>',
};

const GOALS = [
  { value: 'fiveK', label: 'Mejorar mi 5K', sub: 'Correrlo más rápido', icon: 'five', meters: 5000, short: '5K' },
  { value: 'tenK', label: 'Preparar un 10K', sub: 'Terminarlo o bajar mi tiempo', icon: 'ten', meters: 10000, short: '10K' },
  { value: 'half', label: 'Preparar una media maratón', sub: '21 kilómetros', icon: 'half', meters: 21097.5, short: 'media maratón' },
  { value: 'wellbeing', label: 'Correr con constancia', sub: 'Una rutina que pueda mantener', icon: 'calendar', short: 'constancia' },
  { value: 'return', label: 'Volver a correr', sub: 'Después de un tiempo parado', icon: 'restart', short: 'regreso' },
];

const LEVELS = [
  { value: 'starting', label: 'Estoy empezando', sub: 'Corro poco o nada', icon: 'seed' },
  { value: 'regular', label: 'Corro con regularidad', sub: 'Salgo varias veces al mes', icon: 'shoe' },
  { value: 'experienced', label: 'Tengo experiencia', sub: 'Entreno hace tiempo, con constancia', icon: 'medal' },
];

const STRUGGLES = [
  { value: 'pace', label: 'No sabía a qué ritmo correr', icon: 'gauge' },
  { value: 'tired', label: 'Terminaba agotado o con molestias', icon: 'battery' },
  { value: 'consistency', label: 'Me costaba ser constante', icon: 'calendar' },
  { value: 'plateau', label: 'Dejé de mejorar', icon: 'flat' },
  { value: 'none', label: 'Nunca he seguido un plan', icon: 'question' },
];

const goalOf = (ans = state.answers) => GOALS.find((g) => g.value === ans.goal);
const isStarting = (ans = state.answers) => ans.level === 'starting';

// =====================================================================
// 4. AYUDANTES
// =====================================================================

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'html') el.innerHTML = value;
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

function row({ label, sub, icon, checked, multi, onClick }) {
  return h('li', {},
    h('button', { type: 'button', class: 'row', role: multi ? 'checkbox' : 'radio', 'aria-checked': String(!!checked), onclick: onClick },
      icon && h('span', { class: 'icon' }, svg(icon)),
      h('span', { class: 'row-text' },
        h('span', { class: 'row-label' }, h('b', {}, label), sub && h('small', {}, sub)),
        h('span', { class: 'mark', 'aria-hidden': 'true' }))));
}

// Elegir una opción la marca y pasa sola a la siguiente pantalla, como en
// las apps: menos toques, menos abandono.
function singleChoice(items, key) {
  return h('ul', { class: 'list', role: 'radiogroup', 'aria-labelledby': 'titulo' },
    items.map((item) => row({
      ...item,
      checked: state.answers[key] === item.value,
      onClick: () => {
        state.answers[key] = item.value;
        save();
        render();
        autoAdvance();
      },
    })));
}

let advanceTimer = 0;
function autoAdvance() {
  window.clearTimeout(advanceTimer);
  advanceTimer = window.setTimeout(next, reduceMotion() ? 0 : 280);
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function weeksUntil(date) {
  if (!date) return null;
  const d = new Date(`${date}T12:00:00`);
  const days = (d - Date.now()) / 86400000;
  return Number.isFinite(days) && days > 0 ? Math.ceil(days / 7) : null;
}

function dateText(date) {
  const d = new Date(`${date}T12:00:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Ritmos de umbral y fácil con las mismas fórmulas de la app (engine.js).
function paces(ans = state.answers) {
  const seconds = !isStarting(ans) && !ans.refUnknown ? E.parseTime(ans.refTime) : null;
  if (!seconds) return null;
  try {
    const est = E.estimate(ans.refMeters, seconds);
    const [fast, slow] = E.easyPace(est.vdot);
    const goal = goalOf(ans);
    const target = goal && goal.meters && goal.meters !== ans.refMeters ? E.equivalentRaceSeconds(est.vdot, goal.meters) : null;
    return { est, threshold: E.formatPace(est.threshold), easy: `${E.formatPace(fast)}–${E.formatPace(slow)}`, target, goal };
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

// =====================================================================
// 5. LAS PANTALLAS, EN ORDEN
// =====================================================================
// kind: 'cover' portada · 'question' pregunta (cuenta en la barra) ·
// 'value' pantalla de valor · 'loading' · 'paywall' pago.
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
          h('h1', { id: 'titulo' }, 'Conquista tu ciudad ', h('span', {}, 'corriendo.')),
          h('p', { class: 'lead' }, 'Tu plan con el método noruego, a tu medida. Seis preguntas y lo armamos.'),
          hasProgress() && h('button', { type: 'button', class: 'resume', onclick: () => { state.answers = emptyAnswers(); forget(); render(); } }, 'Empezar de cero')),
      ],
      cta: { label: hasProgress() ? 'Seguir donde quedé' : 'Empezar', onClick: () => (hasProgress() ? go(resumeStep()) : next()) },
      note: ['Toma 1 minuto · Gratis', h('br'), 'Guardamos tus respuestas sin tu nombre ni tu contacto.'],
    }),
  },
  {
    id: 'goal',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu objetivo', '¿Cuál es tu objetivo?'),
        singleChoice(GOALS, 'goal'),
        h('p', { class: 'note' }, 'En la app también puedes preparar un maratón.'),
      ],
    }),
  },
  {
    id: 'level',
    kind: 'question',
    render: () => ({ body: [header('Tu nivel', '¿Cuál es tu nivel actual?'), singleChoice(LEVELS, 'level')] }),
  },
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
  {
    id: 'days',
    kind: 'question',
    render: () => ({
      body: [
        header('Tu semana', '¿Cuántos días corres por semana?', 'Hoy, en una semana normal.'),
        h('div', { class: 'segments', role: 'radiogroup', 'aria-labelledby': 'titulo' },
          [0, 1, 2, 3, 4, 5, 6, 7].map((n) => h('button', {
            type: 'button',
            class: 'segment',
            role: 'radio',
            'aria-checked': String(state.answers.days === n),
            'aria-label': n === 1 ? '1 día' : `${n} días`,
            onclick: () => { state.answers.days = n; save(); render(); autoAdvance(); },
          }, String(n)))),
        h('p', { class: 'note' }, state.answers.days === 0 ? 'Perfecto: el plan empieza alternando correr y caminar.' : ''),
      ],
    }),
  },
  {
    id: 'race',
    kind: 'question',
    render: () => {
      const ans = state.answers;
      const min = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const weeks = weeksUntil(ans.raceDate);
      return {
        body: [
          header('Tu carrera', '¿Tienes una carrera en mente?'),
          h('ul', { class: 'list', role: 'radiogroup', 'aria-labelledby': 'titulo' },
            row({ label: 'Sí, tengo fecha', icon: 'calendar', checked: ans.hasRace === 'yes', onClick: () => { ans.hasRace = 'yes'; save(); render(); document.getElementById('fecha')?.focus(); } }),
            row({ label: 'Todavía no', icon: 'shoe', checked: ans.hasRace === 'no', onClick: () => { ans.hasRace = 'no'; ans.raceDate = ''; save(); render(); autoAdvance(); } })),
          ans.hasRace === 'yes' && h('label', { class: 'field', for: 'fecha' },
            h('span', {}, 'Fecha de la carrera'),
            h('input', { class: 'input', id: 'fecha', type: 'date', min, value: ans.raceDate, oninput: (e) => { ans.raceDate = e.target.value; save(); updateRace(); } })),
          h('p', { class: 'note', 'data-race-note': '' }, raceNote()),
        ],
        cta: ans.hasRace === 'yes' ? { label: 'Continuar', onClick: next, disabled: !weeks } : null,
      };
    },
  },
  {
    id: 'time',
    kind: 'question',
    when: (ans) => !isStarting(ans),
    render: () => {
      const ans = state.answers;
      const result = paces();
      const invalid = ans.refTime.trim() !== '' && !E.parseTime(ans.refTime);
      return {
        body: [
          header('Tu ritmo', '¿Cuál es tu tiempo reciente?', 'En una carrera o un entrenamiento a tope. Con él calculamos tus ritmos.'),
          h('div', { class: 'pills', role: 'radiogroup', 'aria-label': 'Distancia' },
            E.SUPPORTED_METERS.map((m) => h('button', {
              type: 'button',
              class: 'pill',
              role: 'radio',
              'aria-checked': String(ans.refMeters === m),
              onclick: () => { ans.refMeters = m; ans.refUnknown = false; save(); render(); },
            }, E.DISTANCE_LABELS[m]))),
          h('label', { class: 'field', for: 'tiempo' },
            h('span', {}, 'Tiempo'),
            h('input', {
              class: `input${invalid ? ' is-invalid' : ''}`,
              id: 'tiempo',
              type: 'text',
              inputmode: 'numeric',
              autocomplete: 'off',
              placeholder: ans.refMeters > 10000 ? '1:45:00' : '25:00',
              value: ans.refTime,
              oninput: (e) => { ans.refTime = e.target.value; ans.refUnknown = false; save(); updateTime(); },
            })),
          h('div', { class: 'metrics', 'data-metrics': '' }, result && metricsFor(result)),
          h('button', { type: 'button', class: 'text-button', onclick: () => { ans.refUnknown = true; ans.refTime = ''; save(); next(); } }, 'No lo sé'),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: !E.parseTime(ans.refTime) },
      };
    },
  },
  {
    id: 'struggles',
    kind: 'question',
    render: () => {
      const ans = state.answers;
      const toggle = (value) => {
        const set = new Set(ans.struggles);
        if (value === 'none') {
          ans.struggles = set.has('none') ? [] : ['none'];
        } else {
          set.delete('none');
          if (set.has(value)) set.delete(value);
          else set.add(value);
          ans.struggles = [...set];
        }
        save();
        render();
      };
      return {
        body: [
          header('Tu experiencia', '¿Qué te costaba de tus planes anteriores?', 'Elige todas las que quieras.'),
          h('ul', { class: 'list', role: 'group', 'aria-labelledby': 'titulo' },
            STRUGGLES.map((s) => row({ ...s, multi: true, checked: ans.struggles.includes(s.value), onClick: () => toggle(s.value) }))),
        ],
        cta: { label: 'Continuar', onClick: next, disabled: !ans.struggles.length },
      };
    },
  },
  {
    id: 'how',
    kind: 'value',
    render: () => {
      const s = new Set(state.answers.struggles);
      return {
        className: 'value',
        body: [
          header('Cómo funciona', 'Un plan que te dice qué hacer cada día.'),
          h('ul', { class: 'features' },
            feature('person', 'Hecho a tu medida', 'Según tu objetivo, tu nivel y los días que tienes. Ningún nivel queda fuera.', s.has('consistency') || s.has('none')),
            feature('gauge', 'El ritmo de cada sesión', 'Cuánto correr suave y a qué ritmo hacer el umbral, al segundo. Sin adivinar.', s.has('pace') || s.has('plateau')),
            feature('battery', 'Esfuerzo bien dosificado', 'Días suaves alrededor de los exigentes, para que llegues con energía a cada sesión.', s.has('tired')),
            feature('watch', 'Guía en tu reloj', 'Cada sesión llega a tu Apple Watch con alertas de ritmo en cada tramo.')),
        ],
        cta: { label: 'Continuar', onClick: next },
      };
    },
  },
  {
    id: 'proof',
    kind: 'value',
    // Sin números ni testimonios reales, la pantalla no se muestra al público.
    // Para ver el hueco marcado: kipzone.run/plan/?borrador
    when: () => PROOF.stats.length > 0 || PROOF.testimonials.length > 0 || new URLSearchParams(window.location.search).has('borrador'),
    render: () => {
      const empty = !PROOF.stats.length && !PROOF.testimonials.length;
      return {
        className: 'value',
        body: [
          header('Comunidad KipZone', 'Corredores que ya salen a conquistar.'),
          PROOF.stats.length > 0 && h('div', { class: 'stats-row' }, PROOF.stats.map((s) => h('div', { class: 'metric is-accent' }, h('b', {}, s.value), h('span', {}, s.label)))),
          PROOF.testimonials.length > 0 && h('ul', { class: 'testimonials' }, PROOF.testimonials.map((t) =>
            h('li', { class: 'testimonial' }, h('blockquote', {}, `«${t.quote}»`), h('footer', {}, t.name, t.detail ? ` · ${t.detail}` : '')))),
          empty && [
            h('div', { class: 'placeholder', role: 'note' }, h('b', {}, 'Espacio para números reales'), h('p', {}, 'Ej.: corredores activos o kilómetros conquistados. Se completa en PROOF.stats, en plan/plan.js.')),
            h('div', { class: 'placeholder', role: 'note' }, h('b', {}, 'Espacio para testimonios reales'), h('p', {}, 'Frases textuales de usuarios, con su permiso. Se completa en PROOF.testimonials, en plan/plan.js.')),
          ],
        ],
        cta: { label: 'Continuar', onClick: next },
      };
    },
  },
  {
    id: 'loading',
    kind: 'loading',
    render: () => {
      const text = h('p', { 'aria-live': 'polite' }, 'Leyendo tus respuestas');
      const lines = ['Leyendo tus respuestas', paces() ? 'Calculando tus ritmos' : 'Eligiendo tu punto de partida', 'Preparando tu plan'];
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
  {
    id: 'summary',
    kind: 'value',
    render: () => {
      const ans = state.answers;
      const goal = goalOf();
      const result = paces();
      const weeks = ans.hasRace === 'yes' ? weeksUntil(ans.raceDate) : null;
      return {
        className: 'value',
        body: [
          header('Tu punto de partida', 'Tu plan está listo para empezar.'),
          h('div', { class: 'metrics' },
            metric('Objetivo', goal ? capital(goal.short) : '—'),
            metric('Días por semana', ans.days === 0 ? 'Desde cero' : String(ans.days ?? '—')),
            weeks && metric('Tu carrera', `${weeks} semanas`),
            result && metricsFor(result)),
          h('p', { class: 'note' }, result
            ? `Calculado con tu ${E.DISTANCE_LABELS[ans.refMeters]} en ${ans.refTime}.`
            : isStarting() ? 'Empiezas alternando correr y caminar, hasta correr 30 minutos seguidos.' : 'Tus ritmos se calculan en la app, con tu marca o una sugerida para tu nivel.'),
          h('p', { class: 'note' }, 'En la app ajustas los últimos detalles de tu semana y empiezas.'),
        ],
        cta: { label: 'Activar mi plan', onClick: next },
      };
    },
  },
  { id: 'paywall', kind: 'paywall', render: renderPaywall },
];

function feature(icon, title, text, highlight = false) {
  return h('li', { class: `feature${highlight ? ' is-highlight' : ''}` },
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

const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function raceNote() {
  const weeks = weeksUntil(state.answers.raceDate);
  return weeks ? `Faltan ${weeks} semanas. Tu plan llega justo a ese día.` : '';
}

// Actualiza el aviso y el botón al elegir la fecha, sin redibujar el campo.
function updateRace() {
  const note = document.querySelector('[data-race-note]');
  const button = document.querySelector('.actions .cta');
  if (note) note.textContent = raceNote();
  if (button) button.disabled = !weeksUntil(state.answers.raceDate);
}

// Actualiza solo los ritmos mientras se escribe, sin redibujar el campo.
function updateTime() {
  const box = document.querySelector('[data-metrics]');
  const input = document.getElementById('tiempo');
  const button = document.querySelector('.actions .cta');
  const ok = E.parseTime(state.answers.refTime);
  const result = paces();
  if (box) box.replaceChildren(...(result ? metricsFor(result).filter(Boolean) : []));
  if (input) input.classList.toggle('is-invalid', state.answers.refTime.trim() !== '' && !ok);
  if (button) button.disabled = !ok;
}

function renderPaywall() {
  const ans = state.answers;
  const os = platform();
  const goal = goalOf();
  track('embudo_pago_visto', { objetivo: ans.goal, nivel: ans.level });
  if (!state.reachedPaywall) {
    state.reachedPaywall = true;
    save();
  }

  const storeLink = (kind, secondary) => h('a', {
    class: `cta${secondary ? ' cta-secondary' : ''}`,
    href: kind === 'ios' ? APP_STORE : GOOGLE_PLAY,
    onclick: () => {
      const store = kind === 'ios' ? 'app_store' : 'google_play';
      track('embudo_tienda_click', { tienda: store });
      send({ storeClick: store }, true);
    },
  }, svg(kind === 'ios' ? 'apple' : 'android'), kind === 'ios' ? 'Descargar en App Store' : 'Descargar en Google Play');

  let buttons;
  if (CHECKOUT_URL) buttons = h('a', { class: 'cta', href: CHECKOUT_URL, onclick: () => track('embudo_pago_click') }, 'Activar KipZone Pro');
  else if (os === 'desktop') buttons = h('div', { class: 'cta-row' }, storeLink('ios'), storeLink('android', true));
  else buttons = [storeLink(os), h('p', { class: 'actions-note' }, 'Activas Pro dentro de la app · Cancela cuando quieras')];

  const summary = [
    ['Objetivo', goal ? goal.label : ''],
    ['Nivel', LEVELS.find((l) => l.value === ans.level)?.label],
    ['Días que corres', ans.days != null ? String(ans.days) : ''],
    ['Carrera', ans.hasRace === 'yes' ? dateText(ans.raceDate) : 'Sin fecha'],
    !isStarting() && ['Tiempo reciente', ans.refUnknown || !ans.refTime ? 'No lo sé' : `${E.DISTANCE_LABELS[ans.refMeters]} en ${ans.refTime}`],
  ].filter((x) => x && x[1]);

  return {
    className: 'paywall',
    body: [
      h('span', { class: 'pro-badge' }, 'KipZone Pro'),
      h('h1', { id: 'titulo' }, goal && goal.meters ? `Tu plan para el ${goal.short}, completo.` : 'Tu plan, completo.'),
      h('ul', { class: 'features' },
        feature('target', 'Plan del método noruego', 'Adaptado a tu nivel y a tu meta: 5K, 10K, media maratón o maratón.'),
        feature('zone', 'Tu Zona Dorada', 'Tu ritmo de umbral: la intensidad justa para mejorar sin pasarte.'),
        feature('watch', 'Las sesiones, en tu Apple Watch', 'Llegan a la app Entrenamiento con alertas de ritmo. Necesitas iPhone con iOS 17 o superior.'),
        feature('trophy', 'Arenas y ranking', 'Compite en las arenas y sube en el ranking de tu zona.')),
      h('div', { class: 'plans', role: 'list' },
        h('div', { class: 'plan plan-annual', role: 'listitem' },
          h('span', { class: 'plan-name' }, h('b', {}, 'Anual', h('span', { class: 'plan-tag' }, 'Recomendado')), h('small', {}, 'Un pago al año')),
          h('span', { class: 'plan-price' }, PRICES.annual || 'Precio en la tienda')),
        h('div', { class: 'plan', role: 'listitem' },
          h('span', { class: 'plan-name' }, h('b', {}, 'Mensual'), h('small', {}, 'Sin permanencia')),
          h('span', { class: 'plan-price' }, PRICES.monthly || 'Precio en la tienda'))),
      h('ol', { class: 'steps' },
        h('li', {}, h('span', {}, h('b', {}, 'Descarga KipZone'), ' e inicia sesión.')),
        h('li', {}, h('span', {}, h('b', {}, 'Activa Pro'), ' en la app. Si tu cuenta puede, la tienda te muestra la prueba gratis antes de cobrar.')),
        h('li', {}, h('span', {}, h('b', {}, 'Entra a Coaching'), ' y responde Mi objetivo. Tu plan queda listo.'))),
      h('details', { class: 'answers' },
        h('summary', {}, 'Tus respuestas'),
        h('dl', {}, summary.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))),
      h('p', { class: 'legal' },
        'El pago se hace con la App Store o Google Play, dentro de la app. La suscripción se renueva sola al precio del plan, salvo que la canceles al menos 24 horas antes de que termine el período. Puedes cancelarla cuando quieras en los ajustes de tu cuenta de la tienda. ',
        h('a', { href: '/terms/' }, 'Términos'), ' · ', h('a', { href: '/privacy/' }, 'Privacidad')),
    ],
    custom: buttons,
  };
}

// Pantalla para ver tus propias respuestas: kipzone.run/plan/?ver=respuestas
function renderSavedAnswers() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch (_) {
    raw = null;
  }
  const data = raw ? JSON.parse(raw) : null;
  return {
    className: 'value',
    body: [
      header('Solo en este navegador', 'Respuestas guardadas'),
      data
        ? h('pre', { class: 'answers', style: 'padding:16px;white-space:pre-wrap;font-size:14px' }, JSON.stringify(data, null, 2))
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
if (!Object.keys(state.utm).length) state.utm = readUtm();
let goingBack = false;

const active = () => SCREENS.filter((s) => !s.when || s.when(state.answers));
const questions = () => active().filter((s) => s.kind === 'question');
const current = () => active().find((s) => s.id === state.step) || SCREENS[0];

function hasProgress() {
  return Boolean(state.answers.goal);
}

// Al volver otro día: si ya respondió todo, va a donde quedó (resumen o
// pago); si no, a la primera pregunta sin responder.
function resumeStep() {
  const pending = firstUnanswered();
  if (pending !== 'summary') return pending;
  return ['summary', 'paywall'].includes(savedStep) ? savedStep : 'summary';
}

function firstUnanswered() {
  const a = state.answers;
  const done = {
    goal: !!a.goal,
    level: !!a.level,
    days: a.days != null,
    race: a.hasRace === 'no' || (a.hasRace === 'yes' && weeksUntil(a.raceDate)),
    time: a.refUnknown || !!E.parseTime(a.refTime),
    struggles: a.struggles.length > 0,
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
  if (new URLSearchParams(window.location.search).get('ver') === 'respuestas') {
    return paint({ kind: 'value', id: 'saved' }, renderSavedAnswers());
  }
  const screen = current();
  paint(screen, screen.render());
}

function paint(screen, view) {
  document.body.dataset.kind = screen.kind;
  document.body.dataset.step = screen.id;

  const qs = questions();
  const index = qs.findIndex((q) => q.id === screen.id);
  const done = index >= 0 ? index + 1 : qs.filter((q) => active().indexOf(q) < active().indexOf(screen)).length;
  const showProgress = screen.kind === 'question' || screen.kind === 'value' && screen.id !== 'saved' && screen.id !== 'summary';
  progressEl.hidden = !showProgress;
  progressEl.firstElementChild.style.width = `${Math.round((done / qs.length) * 100)}%`;
  progressEl.setAttribute('aria-valuenow', String(done));
  progressEl.setAttribute('aria-valuemax', String(qs.length));
  barTitle.hidden = index < 0;
  barTitle.textContent = index >= 0 ? `${index + 1} de ${qs.length}` : '';
  brandEl.hidden = index >= 0;
  backEl.style.visibility = screen.kind === 'cover' || screen.kind === 'loading' || screen.id === 'saved' ? 'hidden' : 'visible';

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
