// Motor del plan de KipZone Coaching, versión web de la vista previa.
//
// Es una copia fiel, en JavaScript, de las reglas de la app (repositorio
// kipzone-app, solo lectura):
// - lib/zona_dorada/race_estimate.dart: VDOT, umbral con las bandas de la
//   calculadora de Bakken y ritmo fácil de Jack Daniels (59–74 % del VDOT).
// - lib/zona_dorada/training/level_plan.dart: niveles (Inicio, Base, Método y
//   Más volumen), recetas y reparto de la semana.
// - docs/zona_dorada_motor_por_niveles.md: diseño y fuentes.
//
// Si cambia una regla en la app, hay que cambiarla aquí. La app sigue siendo
// la que arma el plan real; esto solo muestra la semana tipo.

export const SUPPORTED_METERS = [5000, 10000, 21097.5, 42195];

export const DISTANCE_LABELS = {
  5000: '5K',
  10000: '10K',
  21097.5: 'Media maratón',
  42195: 'Maratón',
};

// Límites del capítulo 5 del libro: 4–6 h por semana (pp. 32 y 87).
export const METHOD_MIN_MINUTES = 240;
export const METHOD_MAX_MINUTES = 360;

// Marca de 5K sugerida cuando el corredor no la conoce (decisión KipZone
// aprobada el 2026-11-11, `suggestedFiveKSeconds`).
export const SUGGESTED_FIVE_K = {
  start: 40 * 60,
  base: 32 * 60,
  method: 26 * 60,
  volume: 23 * 60,
};

export const LEVEL_NAMES = {
  start: 'Inicio',
  base: 'Base',
  method: 'Método',
  volume: 'Más volumen',
};

const WARMUP = 600;
const COOLDOWN = 300;
const EASY_LOW = 40 * 60;
const LONG_LOW = 60 * 60;
const LONG_HIGH = 90 * 60;
const EASY_MINIMUM = 20 * 60;

// Recetas documentadas que usa el motor por niveles (planning.dart).
export const RECIPES = {
  'support-6x5': { reps: 6, work: 300, recovery: 45 },
  'support-6x6': { reps: 6, work: 360, recovery: 60 },
  'main-4x10': { reps: 4, work: 600, recovery: 90 },
};

export function trainingLevel({ experience, minutes }) {
  if (experience === 'starting' || !minutes) return 'start';
  if (minutes < METHOD_MIN_MINUTES) return 'base';
  if (minutes <= METHOD_MAX_MINUTES) return 'method';
  return 'volume';
}

export function formatPace(secondsPerKm) {
  const s = Math.round(secondsPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatDuration(totalSeconds) {
  const s = Math.round(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// «25:30», «1:52:10» o «52» (minutos) a segundos. null si no se entiende.
export function parseTime(text) {
  const parts = String(text || '').trim().split(':').map((p) => p.trim());
  if (!parts.length || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const n = parts.map(Number);
  let seconds;
  if (n.length === 1) seconds = n[0] * 60;
  else if (n.length === 2) seconds = n[0] * 60 + n[1];
  else seconds = n[0] * 3600 + n[1] * 60 + n[2];
  if (n.length > 1 && n[n.length - 1] >= 60) return null;
  if (n.length === 3 && n[1] >= 60) return null;
  return seconds > 0 ? seconds : null;
}

function oxygenCost(metresPerMinute) {
  return -4.6 + 0.182258 * metresPerMinute + 0.000104 * metresPerMinute * metresPerMinute;
}

function sustainableFraction(minutes) {
  return 0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes);
}

function secondsPerKmAtDemand(demand) {
  const discriminant = 0.182258 * 0.182258 + 4 * 0.000104 * (4.6 + demand);
  const metresPerMinute = (Math.sqrt(discriminant) - 0.182258) / (2 * 0.000104);
  return 60000 / metresPerMinute;
}

// RacePaceEstimate.calculate
export function estimate(meters, seconds) {
  if (!SUPPORTED_METERS.includes(meters) || !(seconds > 0)) {
    throw new RangeError('Marca no válida');
  }
  const minutes = seconds / 60;
  const vdot = oxygenCost(meters / minutes) / sustainableFraction(minutes);
  if (!(vdot > 0) || !Number.isFinite(vdot)) throw new RangeError('Marca no válida');
  const threshold = secondsPerKmAtDemand(vdot * 0.88);
  const band = (min, max, fast, slow) => ({
    min,
    max,
    fast: threshold * fast,
    slow: threshold * slow,
    display: `${formatPace(threshold * fast)} – ${formatPace(threshold * slow)} min/km`,
  });
  return {
    vdot,
    threshold,
    intervals: [band(1, 3, 1.01, 1.03), band(4, 5, 1.03, 1.06), band(8, 12, 1.06, 1.09)],
  };
}

// danielsEasyPace: (rápido, lento) en s/km.
export function easyPace(vdot) {
  return [secondsPerKmAtDemand(vdot * 0.74), secondsPerKmAtDemand(vdot * 0.59)];
}

// danielsEquivalentRaceSeconds: tiempo equivalente con el mismo VDOT.
export function equivalentRaceSeconds(vdot, meters) {
  const scoreAt = (minutes) => oxygenCost(meters / minutes) / sustainableFraction(minutes);
  let fast = (meters / 1000) * 1.5;
  let slow = (meters / 1000) * 20;
  if (scoreAt(fast) < vdot || scoreAt(slow) > vdot) return null;
  for (let i = 0; i < 100; i++) {
    const middle = (fast + slow) / 2;
    if (scoreAt(middle) > vdot) fast = middle;
    else slow = middle;
  }
  return ((fast + slow) / 2) * 60;
}

// workTarget: banda VDOT para 1–3, 4–5 y 8–12 min; 6–8 min, 5–7 s/km más
// lento que el umbral (p. 95).
export function workTarget(est, workSeconds) {
  const band = est.intervals.find((b) => workSeconds >= b.min * 60 && workSeconds <= b.max * 60);
  if (band) return band.display;
  const minutes = workSeconds / 60;
  if (minutes >= 6 && minutes <= 8) {
    return `${formatPace(est.threshold + 5)} – ${formatPace(est.threshold + 7)} min/km`;
  }
  return `${formatPace(est.threshold)} min/km`;
}

// levelReference: la marca declarada o la sugerida por nivel. Fuera del 5K
// la sugerida mantiene el ritmo del 5K, como la app (`_suggestReference`).
export function reference(level, meters, seconds) {
  const declared = SUPPORTED_METERS.includes(meters) && seconds > 0;
  const m = declared ? meters : 5000;
  const s = declared ? seconds : SUGGESTED_FIVE_K[level];
  const est = estimate(m, s);
  const [easyFast, easySlow] = easyPace(est.vdot);
  return {
    meters: m,
    seconds: s,
    suggested: !declared,
    est,
    easyTarget: `${formatPace(easyFast)} – ${formatPace(easySlow)} min/km`,
  };
}

export function suggestedSeconds(level, meters) {
  return Math.round((SUGGESTED_FIVE_K[level] * meters) / 5000);
}

// ---- Reparto de la semana (level_plan.dart) ----

export function circularDayGap(a, b) {
  const d = Math.abs(a - b) % 7;
  return Math.min(d, 7 - d);
}

// 1 = lunes … 7 = domingo.
export function longRunWeekday(availableDays, chosen) {
  if (chosen && availableDays.includes(chosen)) return chosen;
  if (!availableDays.length) return chosen || 7;
  for (const d of [7, 6]) if (availableDays.includes(d)) return d;
  return Math.max(...availableDays);
}

function combinations(items, k, from = 0) {
  if (k === 0) return [[]];
  const out = [];
  for (let i = from; i <= items.length - k; i++) {
    for (const rest of combinations(items, k - 1, i + 1)) out.push([items[i], ...rest]);
  }
  return out;
}

export function daysAroundLong(offsets, count, longOffset) {
  if (count >= offsets.length) return offsets.slice();
  const chosen = [longOffset ?? offsets[offsets.length - 1]];
  while (chosen.length < count) {
    const gap = (o) => Math.min(...chosen.map((c) => circularDayGap(o, c)));
    const next = offsets
      .filter((o) => !chosen.includes(o))
      .reduce((a, b) => (gap(b) > gap(a) ? b : a));
    chosen.push(next);
  }
  return chosen.sort((a, b) => a - b);
}

export function hardDays(days, long, count) {
  const candidates = days.filter((d) => d !== long);
  for (let k = Math.min(count, candidates.length); k > 0; k--) {
    let best = null;
    let bestMin = -1;
    let bestSum = -1;
    for (const combo of combinations(candidates, k)) {
      const points = [long, ...combo];
      let minGap = 7;
      let sum = 0;
      let ok = true;
      for (let a = 0; a < points.length && ok; a++) {
        for (let b = a + 1; b < points.length; b++) {
          const g = circularDayGap(points[a], points[b]);
          if (g < 2) {
            ok = false;
            break;
          }
          minGap = Math.min(minGap, g);
          sum += g;
        }
      }
      if (!ok) continue;
      if (minGap > bestMin || (minGap === bestMin && sum > bestSum)) {
        best = combo;
        bestMin = minGap;
        bestSum = sum;
      }
    }
    if (best) return best.sort((a, b) => a - b);
  }
  return [];
}

function spreadDays(offsets, count) {
  if (count >= offsets.length) return offsets;
  const out = [];
  for (let i = 0; i < count; i++) out.push(offsets[Math.floor((i * offsets.length) / count)]);
  return out;
}

function separated(offsets, count) {
  const out = [];
  for (const d of offsets) {
    if (out.length === count) break;
    if (!out.length || d - out[out.length - 1] >= 2) out.push(d);
  }
  return out.length === count ? out : spreadDays(offsets, count);
}

export function assignRoles(days, roles, longDayOffset) {
  const free = days.slice();
  const out = new Map();
  let long = null;
  if (roles.includes('long')) {
    const d = longDayOffset != null && free.includes(longDayOffset) ? longDayOffset : free[free.length - 1];
    out.set(d, 'long');
    free.splice(free.indexOf(d), 1);
    long = d;
  }
  const quality = roles.filter((r) => r === 'main' || r === 'support');
  if (quality.length && free.length && long != null) {
    let hard = hardDays(days, long, quality.length);
    if (!hard.length) {
      hard = [free.reduce((a, b) => (circularDayGap(b, long) > circularDayGap(a, long) ? b : a))];
    }
    if (quality.length === 1) out.set(hard[0], quality[0]);
    else {
      out.set(hard[0], 'support');
      if (hard.length > 1) out.set(hard[1], 'main');
    }
    for (let i = free.length - 1; i >= 0; i--) if (out.has(free[i])) free.splice(i, 1);
  } else if (quality.length && free.length) {
    out.set(free[0], 'support');
    const first = free.shift();
    if (quality.length > 1 && free.length) {
      const far = free.reduce((a, b) => (b - first > a - first ? b : a));
      if (far - first >= 2) {
        out.set(far, 'main');
        free.splice(free.indexOf(far), 1);
      }
    }
    if (quality.length === 1) out.set(first, quality[0]);
  }
  for (const d of free) out.set(d, 'easy');
  return out;
}

// Couch to 5K del NHS, bloques (correr, caminar) en segundos.
const C25K = [
  [[[60, 90], [60, 90], [60, 90], [60, 90], [60, 90], [60, 90], [60, 90], [60, 0]]],
  [[[90, 120], [90, 120], [90, 120], [90, 120], [90, 120], [90, 0]]],
  [[[90, 90], [180, 180], [90, 90], [180, 0]]],
  [[[180, 90], [300, 150], [180, 90], [300, 0]]],
  [[[300, 180], [300, 180], [300, 0]], [[480, 300], [480, 0]], [[1200, 0]]],
  [[[300, 180], [480, 180], [300, 0]], [[600, 180], [600, 0]], [[1500, 0]]],
  [[[1500, 0]]],
  [[[1680, 0]]],
  [[[1800, 0]]],
];
export const C25K_WEEKS = C25K.length;

function qualitySeconds(r, reps) {
  return WARMUP + reps * r.work + (reps - 1) * r.recovery + COOLDOWN;
}

function floorMinutes(seconds) {
  return Math.floor(seconds / 60) * 60;
}

function qualitySession(recipe, reps, ref) {
  return {
    kind: 'quality',
    title: `Intervalos · ${reps} × ${recipe.work / 60} min`,
    seconds: qualitySeconds(recipe, reps),
    detail: `Calienta 10 min · ${reps} × ${recipe.work / 60} min a ${workTarget(ref.est, recipe.work)} · recupera ${formatDuration(recipe.recovery)} trotando o caminando · 5 min suave`,
    target: workTarget(ref.est, recipe.work),
  };
}

function easySession(seconds, long, ref) {
  return {
    kind: long ? 'long' : 'easy',
    title: `${long ? 'Salida larga' : 'Carrera fácil'} · ${Math.round(seconds / 60)} min`,
    seconds,
    detail: `${Math.round(seconds / 60)} min a ${ref.easyTarget}, cómodo de principio a fin`,
    target: ref.easyTarget,
  };
}

function startRun(week, run, ref) {
  const runs = C25K[Math.min(week, C25K.length - 1)];
  const blocks = runs[Math.min(run, runs.length - 1)];
  const running = blocks.reduce((n, b) => n + b[0], 0);
  const total = 600 + blocks.reduce((n, b) => n + b[0] + b[1], 0);
  const continuous = blocks.length === 1;
  const first = blocks[0];
  return {
    kind: 'start',
    title: continuous ? `Correr · ${running / 60} min seguidos` : `Correr y caminar · ${blocks.length} bloques`,
    seconds: total,
    detail: continuous
      ? `5 min caminando · ${running / 60} min corriendo suave · 5 min caminando`
      : `5 min caminando · alterna ${formatDuration(first[0])} corriendo y ${formatDuration(first[1])} caminando · 5 min caminando`,
    target: ref.easyTarget,
  };
}

// Una semana del plan (la estructura es plana: se repite, pp. 98 y 102).
// answers: { experience, minutes, currentDays, maxSessions, availableDays
// (1–7), longRunDay, refMeters, refSeconds }. La semana empieza en lunes.
export function buildWeek(answers, week = 0) {
  const level = trainingLevel(answers);
  const ref = reference(level, answers.refMeters, answers.refSeconds);
  const offsets = answers.availableDays.slice().sort((a, b) => a - b).map((d) => d - 1);
  const budget = (answers.minutes || 0) * 60;
  const plan = new Map();

  if (level === 'start') {
    const days = separated(offsets, Math.min(3, answers.maxSessions || 3, offsets.length));
    days.forEach((d, i) => plan.set(d, startRun(week, i, ref)));
  } else if (level === 'base') {
    const r = RECIPES['support-6x5'];
    const reps = Math.max(1, Math.min(r.reps, Math.floor((budget * 0.3) / r.work)));
    const q = qualitySeconds(r, reps);
    let count = Math.min(answers.maxSessions, offsets.length, Math.max(1, answers.currentDays || 0));
    while (count > 1 && (budget - q) / (count - 1) < EASY_MINIMUM) count--;
    const days = separated(offsets, count);
    const roles = assignRoles(days, ['support', ...Array(count - 1).fill('easy')]);
    const easyCount = count - 1;
    const easy = easyCount === 0 ? 0 : floorMinutes((budget - q) / easyCount);
    for (const d of days) {
      plan.set(d, roles.get(d) === 'support' ? qualitySession(r, reps, ref) : easySession(Math.min(LONG_HIGH, Math.max(EASY_MINIMUM, easy)), false, ref));
    }
  } else {
    const count = Math.min(answers.maxSessions, offsets.length);
    const priority = ['main', 'support', 'long', ...Array(Math.max(0, count - 3)).fill('easy')].slice(0, count);
    const longWeekday = longRunWeekday(answers.availableDays, answers.longRunDay);
    const longOffset = offsets.includes(longWeekday - 1) ? longWeekday - 1 : null;
    const days = daysAroundLong(offsets, count, longOffset);
    const roles = assignRoles(days, priority, longOffset);
    const support = RECIPES['support-6x6'];
    const main = RECIPES['main-4x10'];
    const values = [...roles.values()];
    const quality = values.filter((r) => r === 'main' || r === 'support').length;
    const remaining = budget - (quality > 0 ? qualitySeconds(support, support.reps) : 0) - (quality > 1 ? qualitySeconds(main, main.reps) : 0);
    const easyCount = values.filter((r) => r === 'easy').length;
    const hasLong = values.includes('long');
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const long = !hasLong ? 0 : easyCount === 0 ? clamp(remaining, EASY_MINIMUM, LONG_HIGH) : clamp(remaining - easyCount * EASY_LOW, LONG_LOW, LONG_HIGH);
    const easy = easyCount === 0 ? 0 : Math.trunc(clamp((remaining - long) / easyCount, EASY_MINIMUM, LONG_HIGH));
    for (const d of days) {
      const role = roles.get(d);
      if (role === 'main' || role === 'support') {
        const r = role === 'main' ? main : support;
        plan.set(d, qualitySession(r, r.reps, ref));
      } else {
        plan.set(d, easySession(floorMinutes(role === 'long' ? long : easy), role === 'long', ref));
      }
    }
  }

  const sessions = [];
  for (let d = 0; d < 7; d++) sessions.push({ weekday: d + 1, session: plan.get(d) || null });
  const totalSeconds = sessions.reduce((n, s) => n + (s.session ? s.session.seconds : 0), 0);
  return { level, ref, sessions, totalSeconds };
}
