import * as E from './engine.js?v=1';

// ---- Configuración de venta ----
// Hoy KipZone Pro solo se contrata dentro de la app (App Store o Google Play,
// vía RevenueCat). Los precios cambian por país y los pone la tienda, por eso
// están vacíos: si se completan aquí (texto tal cual, p. ej. «$29.990/año»),
// la pantalla de pago los muestra. Si algún día hay pago web, `checkoutUrl`
// manda el botón principal a esa dirección en vez de a la tienda.
const CONFIG = {
  prices: { annual: null, monthly: null },
  checkoutUrl: null,
  appStore: 'https://apps.apple.com/app/id6805294126',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.revive.redsocial',
};

const STORAGE_KEY = 'kz-plan-funnel-v1';
const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const DAY_SHORT = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const GOAL_METERS = { fiveK: 5000, tenK: 10000, half: 21097.5, marathon: 42195 };
const GOAL_LABELS = { fiveK: '5K', tenK: '10K', half: 'media maratón', marathon: 'maratón' };

const DEFAULTS = {
  purpose: null,
  distance: null,
  experience: null,
  currentDays: null,
  minutes: 150,
  refMeters: 5000,
  refTime: '',
  refSuggested: false,
  availableDays: [],
  maxSessions: null,
  longRunDay: null,
  raceDate: '',
  noRaceDate: false,
  watch: null,
};

const screen = document.querySelector('[data-screen]');
const actions = document.querySelector('[data-actions]');
const backButton = document.querySelector('[data-back]');
const progress = document.querySelector('[data-progress]');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

let state = restore();
let loadingTimer = 0;

function restore() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && saved.answers) return { step: saved.step || 'intro', answers: { ...DEFAULTS, ...saved.answers } };
  } catch (_) {
    // Sin almacenamiento (modo privado, bloqueado): se empieza de cero.
  }
  return { step: 'intro', answers: { ...DEFAULTS } };
}

function persist() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {
    // No es imprescindible: solo sirve para no perder las respuestas al recargar.
  }
}

function track(event, detail = {}) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, funnel: 'kipzone_pro_plan', ...detail });
}

// ---- Derivados de las respuestas ----

const a = () => state.answers;
const isStarting = (ans = a()) => ans.experience === 'starting';
const goal = (ans = a()) => (ans.purpose === 'distance' ? ans.distance : ans.purpose);
const isRace = (ans = a()) => ans.purpose === 'distance' && (ans.distance === 'half' || ans.distance === 'marathon');
const level = (ans = a()) => E.trainingLevel({ experience: ans.experience, minutes: isStarting(ans) ? 0 : ans.minutes });

function refSeconds(ans = a()) {
  if (isStarting(ans)) return null;
  return E.parseTime(ans.refTime);
}

function engineAnswers(ans = a()) {
  const days = ans.availableDays.length ? ans.availableDays : [2, 4, 7];
  return {
    experience: ans.experience,
    minutes: isStarting(ans) ? 0 : ans.minutes,
    currentDays: ans.currentDays || 0,
    maxSessions: Math.min(ans.maxSessions || days.length, days.length),
    availableDays: days,
    longRunDay: ans.longRunDay,
    refMeters: ans.refMeters,
    refSeconds: refSeconds(ans),
  };
}

function suggestReference() {
  const ans = a();
  ans.refTime = E.formatDuration(E.suggestedSeconds(level(), ans.refMeters));
  ans.refSuggested = true;
}

function weeksUntil(dateText) {
  if (!dateText) return null;
  const race = new Date(`${dateText}T12:00:00`);
  if (Number.isNaN(race.getTime())) return null;
  const days = (race - Date.now()) / 86400000;
  return days > 0 ? Math.ceil(days / 7) : null;
}

function minutesLabel(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// ---- Utilidades de DOM ----

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'html') el.innerHTML = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

function heading(title, subtitle) {
  return [h('h1', { class: 'q-title', id: 'screen-title' }, title), subtitle && h('p', { class: 'q-sub' }, subtitle)];
}

function option({ label, sub, selected, onSelect, multi = false }) {
  return h(
    'button',
    {
      type: 'button',
      class: `option${selected ? ' is-selected' : ''}`,
      role: multi ? 'checkbox' : 'radio',
      'aria-checked': selected ? 'true' : 'false',
      onclick: onSelect,
    },
    h('span', { class: 'option-text' }, h('b', {}, label), sub && h('small', {}, sub)),
    h('span', { class: 'option-mark', 'aria-hidden': 'true' })
  );
}

function choiceList(items, current, onChoose, auto = true) {
  return h(
    'div',
    { class: 'options', role: 'radiogroup', 'aria-labelledby': 'screen-title' },
    items.map((item) =>
      option({
        label: item.label,
        sub: item.sub,
        selected: current === item.value,
        onSelect: () => {
          onChoose(item.value);
          persist();
          render();
          if (auto) window.setTimeout(next, motion.matches ? 0 : 220);
        },
      })
    )
  );
}

function chips(items, current, onChoose, label) {
  return h(
    'div',
    { class: 'chips', role: 'radiogroup', 'aria-label': label },
    items.map((item) =>
      h(
        'button',
        {
          type: 'button',
          class: `chip${current === item.value ? ' is-selected' : ''}`,
          role: 'radio',
          'aria-checked': current === item.value ? 'true' : 'false',
          onclick: () => onChoose(item.value),
        },
        item.label
      )
    )
  );
}

// ---- Pasos ----

const STEPS = [
  {
    id: 'intro',
    progress: false,
    render: () => ({
      className: 'intro',
      body: [
        h('figure', { class: 'intro-art' },
          h('img', { src: '/assets/metodo-noruego-kipzone.webp', width: 1600, height: 900, alt: 'Cuatro iPhone con el plan de entrenamiento de KipZone y un Apple Watch' })),
        h('p', { class: 'eyebrow' }, 'KipZone Coaching'),
        h('h1', { class: 'intro-title', id: 'screen-title' }, 'Tu plan con el ', h('em', {}, 'método noruego.')),
        h('p', { class: 'q-sub' }, 'Responde unas preguntas y te mostramos tu semana de entrenamiento, con tus ritmos calculados.'),
        h('ul', { class: 'intro-points' },
          h('li', {}, 'Mucho trote suave y umbral a la intensidad justa'),
          h('li', {}, 'Cada día, una orden simple: «40 min a 6:10–7:20»'),
          h('li', {}, 'Para 5K, 10K, media maratón, maratón o para volver a correr')),
      ],
      primary: { label: 'Crear mi plan', onClick: next },
      note: '2 minutos · Gratis · Sin crear cuenta',
    }),
  },
  {
    id: 'purpose',
    render: () => ({
      body: [
        heading('¿Qué quieres conseguir?'),
        choiceList(
          [
            { value: 'distance', label: 'Mejorar una distancia', sub: '5K, 10K, media maratón o maratón' },
            { value: 'wellbeing', label: 'Correr con constancia', sub: 'Una semana que puedas sostener' },
            { value: 'returnToRunning', label: 'Volver a correr', sub: 'Después de un tiempo parado' },
          ],
          a().purpose,
          (v) => (a().purpose = v)
        ),
      ],
    }),
  },
  {
    id: 'distance',
    when: (ans) => ans.purpose === 'distance',
    render: () => ({
      body: [
        heading('¿Qué distancia quieres mejorar?'),
        choiceList(
          [
            { value: 'fiveK', label: '5 km' },
            { value: 'tenK', label: '10 km' },
            { value: 'half', label: 'Media maratón', sub: '21,1 km' },
            { value: 'marathon', label: 'Maratón', sub: '42,2 km' },
          ],
          a().distance,
          (v) => {
            a().distance = v;
            if (!a().refTime || a().refSuggested) a().refMeters = GOAL_METERS[v] <= 10000 ? GOAL_METERS[v] : 5000;
          }
        ),
      ],
    }),
  },
  {
    id: 'experience',
    render: () => ({
      body: [
        heading('¿Cómo describes tu nivel?'),
        choiceList(
          [
            { value: 'starting', label: 'Estoy empezando', sub: 'Corro poco o nada' },
            { value: 'regular', label: 'Corro con regularidad', sub: 'Salgo varias veces al mes' },
            { value: 'experienced', label: 'Tengo experiencia', sub: 'Entreno con constancia hace tiempo' },
          ],
          a().experience,
          (v) => (a().experience = v)
        ),
      ],
    }),
  },
  {
    id: 'currentDays',
    when: (ans) => !isStarting(ans),
    render: () => ({
      body: [
        heading('¿Cuántos días corres ahora?', 'En una semana normal.'),
        chips(
          [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: String(n) })),
          a().currentDays,
          (v) => {
            a().currentDays = v;
            persist();
            window.setTimeout(next, motion.matches ? 0 : 220);
            render();
          },
          'Días por semana'
        ),
      ],
    }),
  },
  {
    id: 'minutes',
    when: (ans) => !isStarting(ans),
    render: () => {
      const value = h('output', { class: 'big-number', for: 'minutes' });
      const levelTag = h('p', { class: 'level-tag' });
      const update = () => {
        value.textContent = minutesLabel(a().minutes);
        levelTag.innerHTML = '';
        levelTag.append('Tu nivel: ', h('b', {}, E.LEVEL_NAMES[level()]));
      };
      const input = h('input', {
        type: 'range',
        id: 'minutes',
        min: 15,
        max: 600,
        step: 15,
        value: a().minutes,
        'aria-labelledby': 'screen-title',
        oninput: (event) => {
          a().minutes = Number(event.target.value);
          update();
          persist();
        },
      });
      update();
      return {
        body: [
          heading('¿Cuántos minutos corres por semana?', 'Sumando todas tus salidas. Con esto se arma tu nivel.'),
          h('div', { class: 'slider' }, value, input, h('div', { class: 'slider-scale', 'aria-hidden': 'true' }, h('span', {}, '15 min'), h('span', {}, '10 h'))),
          levelTag,
          h('p', { class: 'hint' }, 'Tu semana usa el 100 % de estos minutos: no se sube por calendario.'),
        ],
        primary: { label: 'Continuar', onClick: next },
      };
    },
  },
  {
    id: 'reference',
    when: (ans) => !isStarting(ans),
    render: () => {
      const ans = a();
      if (!ans.refTime) suggestReference();
      const result = h('div', { class: 'live-result', 'aria-live': 'polite' });
      const input = h('input', {
        class: 'time-input',
        id: 'ref-time',
        type: 'text',
        inputmode: 'numeric',
        autocomplete: 'off',
        placeholder: ans.refMeters >= 21097.5 ? 'h:mm:ss' : 'mm:ss',
        value: ans.refTime,
        'aria-label': 'Tiempo',
        oninput: (event) => {
          ans.refTime = event.target.value;
          ans.refSuggested = false;
          showResult();
          persist();
        },
      });
      const suggested = h('p', { class: 'hint' });
      function showResult() {
        result.innerHTML = '';
        suggested.textContent = ans.refSuggested ? 'Es la marca sugerida para tu nivel. Si sabes la tuya, cámbiala.' : '';
        const seconds = E.parseTime(ans.refTime);
        input.classList.toggle('is-invalid', !seconds && ans.refTime.trim() !== '');
        if (!seconds) return;
        try {
          const est = E.estimate(ans.refMeters, seconds);
          const [fast, slow] = E.easyPace(est.vdot);
          result.append(
            h('div', {}, h('small', {}, 'Tu umbral'), h('b', {}, `${E.formatPace(est.threshold)}`), h('small', {}, 'min/km')),
            h('div', {}, h('small', {}, 'Tu ritmo fácil'), h('b', {}, `${E.formatPace(fast)}–${E.formatPace(slow)}`), h('small', {}, 'min/km'))
          );
        } catch (_) {
          // Tiempo fuera de rango: no se muestra nada.
        }
      }
      showResult();
      return {
        body: [
          heading('¿Cuál es tu marca reciente?', 'Un tiempo en carrera o en un entrenamiento a tope. Con ella calculamos tus ritmos.'),
          chips(
            E.SUPPORTED_METERS.map((m) => ({ value: m, label: E.DISTANCE_LABELS[m] })),
            ans.refMeters,
            (v) => {
              ans.refMeters = v;
              if (ans.refSuggested) suggestReference();
              persist();
              render();
            },
            'Distancia de la marca'
          ),
          h('label', { class: 'time-field', for: 'ref-time' }, h('span', {}, 'Tiempo'), input),
          suggested,
          result,
          h('button', { type: 'button', class: 'link-button', onclick: () => { suggestReference(); persist(); render(); } }, 'No la sé: usar la sugerida'),
        ],
        primary: { label: 'Continuar', onClick: next, disabled: !E.parseTime(ans.refTime) },
      };
    },
  },
  {
    id: 'method',
    progress: false,
    render: () => ({
      className: 'interstitial',
      body: [
        h('p', { class: 'eyebrow' }, 'Así funciona'),
        h('h1', { class: 'q-title', id: 'screen-title' }, 'Entrena como ', h('em', {}, 'los noruegos.')),
        h('ol', { class: 'method-steps' },
          h('li', {}, h('b', {}, 'Mucho trote suave.'), ' La mayor parte de tu semana es fácil, a un ritmo cómodo.'),
          h('li', {}, h('b', {}, 'Umbral a la intensidad justa.'), ' Intervalos controlados, con recuperación corta. Terminas con reserva, no reventado.'),
          h('li', {}, h('b', {}, 'Una semana estable.'), ' El mismo volumen semana a semana. Mejoras por constancia, no por castigo.')),
        h('p', { class: 'hint' }, isStarting()
          ? 'Si estás empezando, partes con correr y caminar 3 días por semana, hasta correr 30 minutos seguidos.'
          : 'Tus ritmos salen de la fórmula VDOT con tu marca: umbral y fácil, al segundo.'),
      ],
      primary: { label: 'Continuar', onClick: next },
    }),
  },
  {
    id: 'availableDays',
    render: () => {
      const ans = a();
      const toggle = (d) => {
        const set = new Set(ans.availableDays);
        if (set.has(d)) set.delete(d);
        else set.add(d);
        ans.availableDays = [...set].sort((x, y) => x - y);
        if (ans.maxSessions && ans.maxSessions > ans.availableDays.length) ans.maxSessions = ans.availableDays.length || null;
        if (ans.longRunDay && !set.has(ans.longRunDay)) ans.longRunDay = null;
        persist();
        render();
      };
      return {
        body: [
          heading('¿Qué días puedes correr?', isStarting() ? 'Elige al menos 3: el plan deja un día libre entre salidas.' : 'Marca todos los que tengas disponibles.'),
          h('div', { class: 'weekdays', role: 'group', 'aria-labelledby': 'screen-title' },
            DAY_NAMES.map((name, i) =>
              h('button', {
                type: 'button',
                class: `weekday${ans.availableDays.includes(i + 1) ? ' is-selected' : ''}`,
                'aria-pressed': ans.availableDays.includes(i + 1) ? 'true' : 'false',
                'aria-label': name,
                onclick: () => toggle(i + 1),
              }, h('span', { 'aria-hidden': 'true' }, DAY_SHORT[i])))),
        ],
        primary: { label: 'Continuar', onClick: next, disabled: !ans.availableDays.length },
      };
    },
  },
  {
    id: 'maxSessions',
    when: (ans) => !isStarting(ans) && ans.availableDays.length > 1,
    render: () => {
      const ans = a();
      const n = ans.availableDays.length;
      if (!ans.maxSessions) ans.maxSessions = Math.min(n, Math.max(ans.currentDays || 3, 2));
      return {
        body: [
          heading('¿Cuántas salidas quieres como máximo?', `Tienes ${n} días disponibles.`),
          chips(
            Array.from({ length: n }, (_, i) => ({ value: i + 1, label: String(i + 1) })),
            ans.maxSessions,
            (v) => {
              ans.maxSessions = v;
              persist();
              window.setTimeout(next, motion.matches ? 0 : 220);
              render();
            },
            'Salidas por semana'
          ),
          level() === 'base' && h('p', { class: 'hint' }, 'En tu nivel, el plan nunca pone más salidas de las que ya haces.'),
        ],
      };
    },
  },
  {
    id: 'longRunDay',
    when: (ans) => {
      const lv = level(ans);
      return (lv === 'method' || lv === 'volume') && Math.min(ans.maxSessions || 0, ans.availableDays.length) >= 3;
    },
    render: () => ({
      body: [
        heading('¿Qué día prefieres para la salida larga?'),
        choiceList(
          [
            ...a().availableDays.map((d) => ({ value: d, label: DAY_NAMES[d - 1] })),
            { value: 0, label: 'Me da igual', sub: 'Va el domingo o el sábado si están libres' },
          ],
          a().longRunDay,
          (v) => (a().longRunDay = v)
        ),
      ],
    }),
  },
  {
    id: 'raceDate',
    when: (ans) => isRace(ans),
    render: () => {
      const ans = a();
      const today = new Date();
      const min = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7).toISOString().slice(0, 10);
      const info = h('p', { class: 'hint', 'aria-live': 'polite' });
      const show = () => {
        const w = weeksUntil(ans.raceDate);
        info.textContent = w ? `Faltan ${w} semanas. Tu plan va por fases hasta ese día.` : '';
      };
      show();
      return {
        body: [
          heading('¿Cuándo es tu carrera?', 'En la app el plan termina la semana de la carrera.'),
          h('label', { class: 'time-field', for: 'race-date' }, h('span', {}, 'Fecha'),
            h('input', {
              class: 'time-input',
              id: 'race-date',
              type: 'date',
              min,
              value: ans.raceDate,
              oninput: (event) => {
                ans.raceDate = event.target.value;
                ans.noRaceDate = false;
                show();
                persist();
                render();
              },
            })),
          info,
          h('button', { type: 'button', class: 'link-button', onclick: () => { ans.raceDate = ''; ans.noRaceDate = true; persist(); next(); } }, 'Todavía no tengo fecha'),
        ],
        primary: { label: 'Continuar', onClick: next, disabled: !ans.raceDate },
      };
    },
  },
  {
    id: 'watch',
    render: () => ({
      body: [
        heading('¿Con qué sales a correr?'),
        choiceList(
          [
            { value: 'apple', label: 'Con Apple Watch' },
            { value: 'phone', label: 'Solo con el teléfono' },
            { value: 'other', label: 'Con otro reloj' },
          ],
          a().watch,
          (v) => (a().watch = v)
        ),
      ],
    }),
  },
  {
    id: 'loading',
    progress: false,
    noBack: true,
    render: () => {
      const items = [
        'Leyendo tus respuestas',
        isStarting() ? 'Preparando tu primera semana' : 'Calculando tu umbral y tu ritmo fácil',
        'Repartiendo tu semana',
        'Dejando días fáciles alrededor de los exigentes',
      ];
      const list = h('ul', { class: 'loading-list' }, items.map((t) => h('li', {}, t)));
      const steps = [...list.children];
      const delay = motion.matches ? 250 : 700;
      steps.forEach((li, i) => window.setTimeout(() => li.classList.add('is-done'), delay * (i + 1)));
      window.clearTimeout(loadingTimer);
      loadingTimer = window.setTimeout(next, delay * (items.length + 1));
      return {
        className: 'loading',
        body: [h('div', { class: 'spinner', 'aria-hidden': 'true' }), h('h1', { class: 'q-title', id: 'screen-title' }, 'Creando tu plan'), list],
      };
    },
  },
  { id: 'result', progress: false, render: renderResult },
  { id: 'paywall', progress: false, render: renderPaywall },
];

// ---- Plan ----

function renderResult() {
  const ans = a();
  const week = E.buildWeek(engineAnswers());
  const { ref } = week;
  const [easyFast, easySlow] = E.easyPace(ref.est.vdot);
  const target = goal();
  const stats = [
    h('div', { class: 'stat' }, h('small', {}, 'Umbral'), h('b', {}, E.formatPace(ref.est.threshold)), h('small', {}, 'min/km')),
    h('div', { class: 'stat' }, h('small', {}, 'Ritmo fácil'), h('b', {}, `${E.formatPace(easyFast)}–${E.formatPace(easySlow)}`), h('small', {}, 'min/km')),
  ];
  if (GOAL_METERS[target] && GOAL_METERS[target] !== ref.meters && !isStarting()) {
    const seconds = E.equivalentRaceSeconds(ref.est.vdot, GOAL_METERS[target]);
    if (seconds) stats.push(h('div', { class: 'stat' }, h('small', {}, `Tu ${GOAL_LABELS[target]} hoy`), h('b', {}, E.formatDuration(seconds)), h('small', {}, 'estimado')));
  }

  const sessions = week.sessions.filter((s) => s.session).length;
  const summary = isRace()
    ? `Nivel ${E.LEVEL_NAMES[week.level]} · Plan por fases hasta tu carrera`
    : `Nivel ${E.LEVEL_NAMES[week.level]} · ${sessions} ${sessions === 1 ? 'salida' : 'salidas'} · ${minutesLabel(Math.round(week.totalSeconds / 60))} por semana`;

  const body = [
    h('p', { class: 'eyebrow' }, 'Tu plan está listo'),
    h('h1', { class: 'q-title', id: 'screen-title' }, isRace() ? `Rumbo a tu ${GOAL_LABELS[target]}` : 'Tu semana de ', !isRace() && h('em', {}, 'entrenamiento.')),
    h('p', { class: 'q-sub' }, summary),
    !isStarting() && h('div', { class: 'stats' }, stats),
    !isStarting() && ref.suggested && h('p', { class: 'hint' }, 'Ritmos con la marca sugerida para tu nivel. En la app puedes corregirla.'),
    !isStarting() && !ref.suggested && h('p', { class: 'hint' }, `Calculado con tu ${E.DISTANCE_LABELS[ref.meters]} en ${E.formatDuration(ref.seconds)}.`),
  ];

  if (isRace()) {
    const w = weeksUntil(ans.raceDate);
    body.push(
      h('ol', { class: 'phases', 'aria-label': 'Fases del plan' },
        ['Base', 'Construcción', 'Específica', 'Reducción final', 'Carrera'].map((p) => h('li', {}, p))),
      h('p', { class: 'hint' }, `${w ? `${w} semanas hasta tu carrera. ` : ''}El total y la salida larga suben por separado, con una semana de descarga cada 4. En la fase específica practicas tu ritmo de carrera.`)
    );
  } else {
    if (week.level === 'start') {
      body.push(h('p', { class: 'week-note' }, h('b', {}, `Semana 1 de ${E.C25K_WEEKS}.`), ' Cada semana corres un poco más, hasta correr 30 minutos seguidos.'));
    }
    body.push(
      h('ol', { class: 'week', 'aria-label': 'Semana tipo' },
        week.sessions.map(({ weekday, session }) =>
          h('li', { class: `day day-${session ? session.kind : 'rest'}` },
            h('span', { class: 'day-name' }, DAY_SHORT[weekday - 1]),
            h('div', { class: 'day-body' },
              h('b', {}, session ? session.title : 'Descanso'),
              session && h('small', {}, session.detail)))))
    );
  }

  body.push(
    h('div', { class: 'locked' },
      h('p', {}, h('b', {}, 'Con KipZone Pro'), ' sigues este plan en la app, semana a semana, y cada sesión te guía tramo por tramo',
        ans.watch === 'apple' ? ', también desde tu Apple Watch.' : '.')),
    h('p', { class: 'disclaimer' }, 'Plan orientativo. No es una recomendación deportiva validada ni reemplaza a un profesional.')
  );

  track('funnel_plan_shown', { level: week.level, goal: target });
  return {
    className: 'result',
    body,
    primary: { label: 'Activar mi plan', onClick: next },
  };
}

function platform() {
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
}

function storeButton(kind, primary) {
  const ios = kind === 'ios';
  return h('a', {
    class: `button ${primary ? 'primary' : 'secondary'} store`,
    href: ios ? CONFIG.appStore : CONFIG.googlePlay,
    onclick: () => track('funnel_store_click', { store: ios ? 'app_store' : 'google_play' }),
  }, h('span', {}, h('small', {}, 'Descargar en'), h('b', {}, ios ? 'App Store' : 'Google Play')));
}

function renderPaywall() {
  const ans = a();
  const lv = level();
  const os = platform();
  const showWatch = ans.watch === 'apple' || os === 'ios';
  const engine = engineAnswers();

  const benefits = [
    { title: 'KipZone Coaching con el método noruego', sub: 'Tu plan completo: Mi objetivo, Mi plan con calendario semanal y sesiones, Encuentra tu Umbral y Resultados y progreso.' },
    showWatch && { title: 'Tu plan en el Apple Watch', sub: 'Cada sesión se carga en la app Entrenamiento con sus tramos y la alerta de ritmo de cada uno (iOS 17 o superior). Y tus corridas del reloj llegan solas a KipZone.' },
    { title: 'Arenas premium y ranking de tu zona', sub: 'Dentro de las arenas, tus vueltas suman durante la temporada del mes y compites en el ranking.' },
    { title: 'Social Runs recurrentes', sub: 'Crea corridas que se repiten para tu grupo.' },
  ].filter(Boolean);

  const plans = [
    { id: 'annual', title: 'Anual', price: CONFIG.prices.annual, tag: 'Recomendado' },
    { id: 'monthly', title: 'Mensual', price: CONFIG.prices.monthly, tag: 'Sin permanencia' },
  ];

  const answersSummary = [
    ['Objetivo', ans.purpose === 'distance' ? `Mejorar ${GOAL_LABELS[ans.distance]}` : ans.purpose === 'wellbeing' ? 'Correr con constancia' : 'Volver a correr'],
    ['Nivel', { starting: 'Estoy empezando', regular: 'Corro con regularidad', experienced: 'Tengo experiencia' }[ans.experience]],
    !isStarting() && ['Días que corres ahora', String(ans.currentDays)],
    !isStarting() && ['Minutos por semana', String(ans.minutes)],
    !isStarting() && ['Marca reciente', `${E.DISTANCE_LABELS[ans.refMeters]} en ${ans.refTime}`],
    ['Días disponibles', engine.availableDays.map((d) => DAY_SHORT[d - 1]).join(', ')],
    !isStarting() && ['Salidas máximas', String(engine.maxSessions)],
    ans.longRunDay && ['Salida larga', DAY_NAMES[ans.longRunDay - 1]],
    isRace() && ans.raceDate && ['Carrera', new Date(`${ans.raceDate}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' })],
  ].filter(Boolean);

  let cta;
  if (CONFIG.checkoutUrl) {
    cta = h('a', { class: 'button primary', href: CONFIG.checkoutUrl, onclick: () => track('funnel_checkout_click') }, 'Activar KipZone Pro');
  } else if (os === 'desktop') {
    cta = h('div', { class: 'store-row' }, storeButton('ios', true), storeButton('android', false));
  } else {
    cta = storeButton(os, true);
  }

  track('funnel_paywall_shown', { level: lv });

  return {
    className: 'paywall',
    body: [
      h('p', { class: 'eyebrow' }, 'KipZone Pro'),
      h('h1', { class: 'q-title', id: 'screen-title' }, 'Tu plan ', h('em', {}, E.LEVEL_NAMES[lv]), ' te espera.'),
      h('p', { class: 'q-sub' }, 'Activa Pro en la app y entrena con tu plan desde hoy.'),
      h('ul', { class: 'benefits' }, benefits.map((b) => h('li', {}, h('b', {}, b.title), h('small', {}, b.sub)))),
      h('div', { class: 'plans', role: 'list' },
        plans.map((p) => h('div', { class: `plan plan-${p.id}`, role: 'listitem' },
          h('span', { class: 'plan-tag' }, p.tag),
          h('b', {}, p.title),
          h('span', { class: 'plan-price' }, p.price || 'Precio en la tienda de tu país')))),
      h('ol', { class: 'how' },
        h('li', {}, h('b', {}, 'Descarga KipZone'), ' e inicia sesión.'),
        h('li', {}, h('b', {}, 'Elige tu plan Pro'), ' en la app. Si tu cuenta es elegible, la tienda te muestra la prueba gratis antes de cobrar.'),
        h('li', {}, h('b', {}, 'Abre Coaching y entra a Mi objetivo.'), ' Responde lo mismo que aquí. Tu plan queda listo.')),
      h('details', { class: 'answers' },
        h('summary', {}, 'Tus respuestas para Mi objetivo'),
        h('dl', {}, answersSummary.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))),
      h('p', { class: 'legal' }, 'El cobro se hace con la App Store o Google Play, dentro de la app. La suscripción se renueva automáticamente al precio del plan elegido, salvo que la canceles al menos 24 horas antes del fin del período. Puedes gestionarla o cancelarla en los ajustes de tu cuenta de la tienda. ',
        h('a', { href: '/terms/' }, 'Términos'), ' · ', h('a', { href: '/privacy/' }, 'Privacidad')),
    ],
    custom: cta,
    note: 'Cancela cuando quieras',
  };
}

// ---- Navegación ----

function visibleSteps() {
  return STEPS.filter((s) => !s.when || s.when(a()));
}

function currentStep() {
  return visibleSteps().find((s) => s.id === state.step) || STEPS[0];
}

function next() {
  const steps = visibleSteps();
  const index = steps.findIndex((s) => s.id === state.step);
  const target = steps[Math.min(index + 1, steps.length - 1)];
  if (!target || target.id === state.step) return;
  go(target.id, true);
}

function go(id, push) {
  window.clearTimeout(loadingTimer);
  state.step = id;
  persist();
  if (push) window.history.pushState({ step: id }, '', `#${id}`);
  track('funnel_step', { step: id });
  render();
}

function back() {
  window.history.back();
}

window.addEventListener('popstate', (event) => {
  let id = event.state?.step || window.location.hash.slice(1) || 'intro';
  // Volver desde el plan no repite la animación de carga.
  if (id === 'loading') id = state.step === 'result' ? 'watch' : 'result';
  if (!visibleSteps().some((s) => s.id === id)) id = 'intro';
  state.step = id;
  persist();
  render();
});

function render() {
  const step = currentStep();
  const view = step.render();
  const steps = visibleSteps().filter((s) => s.progress !== false);
  const index = steps.findIndex((s) => s.id === step.id);

  document.body.dataset.step = step.id;
  backButton.hidden = step.id === 'intro' || step.noBack;
  progress.hidden = index < 0;
  if (index >= 0) {
    const value = Math.round(((index + 1) / (steps.length + 1)) * 100);
    progress.firstElementChild.style.width = `${value}%`;
    progress.setAttribute('aria-valuenow', String(value));
  }

  screen.className = `screen ${view.className || 'question'}`;
  screen.replaceChildren(...[view.body].flat().filter(Boolean));

  actions.replaceChildren();
  if (view.primary || view.custom) {
    if (view.custom) actions.append(view.custom);
    if (view.primary) {
      actions.append(h('button', { type: 'button', class: 'button primary', disabled: view.primary.disabled, onclick: view.primary.onClick }, view.primary.label));
    }
    if (view.note) actions.append(h('p', { class: 'actions-note' }, view.note));
    actions.hidden = false;
  } else {
    actions.hidden = true;
  }

  const title = screen.querySelector('#screen-title');
  document.title = `${title ? title.textContent : 'Crea tu plan'} | KipZone Coaching`;
  window.scrollTo(0, 0);
  if (document.activeElement && document.activeElement !== document.body && !screen.contains(document.activeElement)) {
    screen.focus({ preventScroll: true });
  }
}

backButton.addEventListener('click', back);

// Al recargar a mitad de camino se retoma donde quedó (la carga no se repite).
if (state.step === 'loading') state.step = 'result';
if (!visibleSteps().some((s) => s.id === state.step)) state.step = 'intro';
window.history.replaceState({ step: state.step }, '', `#${state.step}`);
if (state.step !== 'intro') {
  // Para que «volver» funcione después de recargar.
  window.history.replaceState({ step: 'intro' }, '', '#intro');
  window.history.pushState({ step: state.step }, '', `#${state.step}`);
}
render();
