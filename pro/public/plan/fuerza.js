// La sesión de fuerza del plan, con las mismas reglas de la app (motor de
// fuerza «kz-fuerza-4»): mismo nivel, enfoque, minutos y equipo dan los mismos
// ejercicios, series y repeticiones. Si cambian en la app, se cambian aquí.
// Solo están los ejercicios que la encuesta puede entregar.

const LEVELS = ['beginner', 'intermediate', 'advanced'];

// Partes de la sesión, en orden. Con 20 minutos entran las cuatro primeras.
const TEMPLATES = {
  legsCore: ['squat', 'hinge', 'core', 'calf', 'single-leg', 'core-side'],
  fullBody: ['squat', 'push', 'hinge', 'core', 'pull', 'single-leg'],
};

// [id, nombre, nivel mínimo, medida, por lado, mancuernas, equipo, con peso,
//  tipo, orden para nivel avanzado]
const EXERCISES = {
  'squat': [
    ['squat-two-db', 'Sentadilla con dos mancuernas a los lados', 1, 'reps', false, 2, [], true, 'squat', 3],
    ['squat-goblet-db', 'Sentadilla goblet con una mancuerna', 1, 'reps', false, 1, [], true, 'squat', 6],
    ['squat-kb', 'Sentadilla goblet con pesa rusa', 1, 'reps', false, 0, ['kettlebell'], true, 'squat', 7],
    ['squat-band', 'Sentadilla con banda sobre las rodillas', 0, 'reps', false, 0, ['band'], false, 'squat', 9],
    ['squat-bw', 'Sentadilla con peso corporal', 0, 'reps', false, 0, [], false, 'squat', 8],
    ['lateral-box-jump', 'Salto lateral al cajón', 2, 'reps', true, 0, ['bench'], false, 'plyo', 4],
    ['barbell-narrow-stance-squat', 'Sentadilla con barra y pies juntos', 1, 'reps', false, 0, ['barbell'], true, 'squat', 0],
    ['dumbbell-front-squat', 'Sentadilla frontal con mancuernas', 1, 'reps', false, 2, [], true, 'squat', 1],
    ['front-squats-kettlebell-over-shoulders', 'Sentadilla con pesa rusa al hombro', 1, 'reps', false, 0, ['kettlebell'], true, 'squat', 2],
    ['kneeling-squat-jumps-bodyweight', 'Salto de rodillas a sentadilla', 2, 'reps', false, 0, [], false, 'plyo', 5],
  ],
  'hinge': [
    ['rdl-db', 'Peso muerto rumano con mancuernas', 1, 'reps', false, 2, [], true, 'hinge', 1],
    ['rdl-barbell', 'Peso muerto rumano con barra', 1, 'reps', false, 0, ['barbell'], true, 'hinge', 0],
    ['kb-deadlift', 'Peso muerto con pesa rusa', 1, 'reps', false, 0, ['kettlebell'], true, 'hinge', 9],
    ['deadlift-band', 'Peso muerto con banda', 1, 'reps', false, 0, ['band'], false, 'hinge', 5.5],
    ['glute-bridge-abduction', 'Puente de glúteos con apertura de rodillas', 0, 'reps', false, 0, [], false, 'hinge', 12],
    ['good-morning-goblet', 'Buenos días con mancuerna al pecho', 1, 'reps', false, 1, [], true, 'hinge', 6],
    ['ball-leg-curl-single', 'Curl de isquiotibiales a una pierna con pelota', 2, 'reps', true, 0, ['stabilityBall'], false, 'kneeFlexion', 4],
    ['sl-glute-bridge-chair', 'Puente de glúteos a una pierna con el pie en una silla', 1, 'reps', true, 0, ['bench'], false, 'hinge', 7],
    ['cable-hamstring-curl', 'Curl de isquiotibiales de pie en polea', 1, 'reps', true, 0, ['cableStation'], true, 'kneeFlexion', 10],
    ['dumbbell-figure-four-hip-thrust', 'Hip thrust con figura cuatro y mancuerna', 2, 'reps', true, 1, ['bench'], true, 'hinge', 2],
    ['kettlebell-single-leg-glute-bridge-pullover', 'Puente a una pierna con pullover de pesa rusa', 2, 'reps', true, 0, ['kettlebell'], true, 'hinge', 5],
    ['kettlebell-single-leg-hip-thrust', 'Hip thrust a una pierna con pesa rusa', 1, 'reps', true, 0, ['kettlebell', 'bench'], true, 'hinge', 3],
    ['overhead-med-ball-throw', 'Lanzamiento de balón por encima de la cabeza', 1, 'reps', false, 0, ['medicineBall'], false, 'plyo', 11],
  ],
  'core': [
    ['plank', 'Plancha de antebrazos', 1, 'time', false, 0, [], false, 'coreFront', 3],
    ['dead-bug', 'Bicho muerto', 0, 'reps', true, 0, [], false, 'coreFront', 6],
    ['bird-dog', 'Brazo y pierna contrarios en cuatro apoyos', 0, 'reps', true, 0, [], false, 'coreFront', 5],
    ['high-plank', 'Plancha alta', 0, 'time', false, 0, [], false, 'coreFront', 4],
    ['body-saw-plank', 'Plancha con desplazamiento', 2, 'reps', false, 0, [], false, 'coreFront', 2],
    ['ab-wheel-all-the-way-out', 'Rueda abdominal completa', 2, 'reps', false, 0, ['abWheel'], false, 'coreFront', 0],
    ['hanging-leg-raises', 'Elevación de piernas colgado', 2, 'reps', false, 0, ['pullUpBar'], false, 'coreFront', 1],
  ],
  'calf': [
    ['calf-raise-db', 'Elevación de talones con dos mancuernas', 1, 'reps', false, 2, [], true, 'calf', 1],
    ['calf-raise-band', 'Elevación de talones con banda', 0, 'reps', false, 0, ['band'], false, 'calf', 3],
    ['calf-raise', 'Elevación de talones a dos piernas', 0, 'reps', false, 0, [], false, 'calf', 4],
    ['calf-raise-clap', 'Elevación de talones explosiva', 1, 'reps', false, 0, [], false, 'calf', 2],
    ['barbell-standing-leg-calf-raises', 'Elevación de talones de pie con barra', 1, 'reps', false, 0, ['barbell'], true, 'calf', 0],
  ],
  'single-leg': [
    ['split-squat-db', 'Sentadilla dividida con pesa rusa', 1, 'reps', true, 0, ['kettlebell'], true, 'singleLeg', 5],
    ['bulgarian-bench', 'Sentadilla búlgara con el pie en un banco', 1, 'reps', true, 0, ['bench'], true, 'singleLeg', 6],
    ['reverse-lunge-band', 'Zancada hacia atrás con banda', 1, 'reps', true, 0, ['band'], false, 'singleLeg', 7],
    ['reverse-lunge', 'Zancada hacia atrás alternando', 0, 'reps', true, 0, [], false, 'singleLeg', 10],
    ['single-leg-rdl-bw', 'Peso muerto a una pierna sin peso', 0, 'reps', true, 0, [], false, 'singleLeg', 9],
    ['standing-side-leg-raise', 'Elevación lateral de pierna de pie', 0, 'reps', true, 0, [], false, 'singleLeg', 8],
    ['box-pistol', 'Sentadilla patinador con contrapeso', 2, 'reps', true, 0, [], false, 'singleLeg', 4],
    ['pistol-box', 'Sentadilla a una pierna hasta el banco', 2, 'reps', true, 0, ['bench'], false, 'singleLeg', 3],
    ['barbell-bulgarian-split-squat', 'Sentadilla búlgara con barra', 2, 'reps', true, 0, ['barbell', 'bench'], true, 'singleLeg', 0],
    ['barbell-front-rack-lunge', 'Zancada con barra al frente', 2, 'reps', true, 0, ['barbell'], true, 'singleLeg', 1],
    ['dumbbell-single-leg-squat', 'Sentadilla a una pierna con mancuerna de contrapeso', 2, 'reps', true, 1, [], true, 'singleLeg', 2],
  ],
  'core-side': [
    ['suitcase-carry', 'Caminata con una mancuerna al costado', 1, 'time', true, 1, [], true, 'coreSide', 2],
    ['side-plank', 'Plancha lateral', 1, 'time', true, 0, [], false, 'coreSide', 3],
    ['side-plank-dip', 'Plancha lateral con bajada de cadera', 1, 'reps', true, 0, [], false, 'coreSide', 4],
    ['heel-taps', 'Toques de talón', 0, 'reps', true, 0, [], false, 'coreSide', 5],
    ['turkish-get-up', 'Levantada turca con pesa rusa', 2, 'reps', true, 0, ['kettlebell'], true, 'coreSide', 0],
    ['dumbbell-side-plank-with-rear-fly', 'Plancha lateral con apertura de mancuerna', 2, 'reps', true, 1, [], true, 'coreSide', 1],
  ],
  'push': [
    ['db-bench-press', 'Press en banco con mancuernas', 1, 'reps', false, 2, ['bench'], true, 'push', 2],
    ['push-up', 'Flexión', 1, 'reps', false, 0, [], false, 'push', 4],
    ['wall-push-up', 'Flexión inclinada con las manos en una silla', 0, 'reps', false, 0, [], false, 'push', 5],
    ['bench-press-barbell', 'Press de banca con barra', 1, 'reps', false, 0, ['barbell', 'bench'], true, 'push', 0],
    ['military-press-barbell', 'Press militar con barra de pie', 1, 'reps', false, 0, ['barbell'], true, 'push', 1],
    ['archer-push-up', 'Flexión arquero', 2, 'reps', true, 0, [], false, 'push', 3],
  ],
  'pull': [
    ['negative-pull-up', 'Dominada negativa', 1, 'reps', false, 0, ['pullUpBar'], false, 'pull', 3],
    ['db-row', 'Remo a una mano con mancuerna', 0, 'reps', true, 1, [], true, 'pull', 4.5],
    ['kb-row', 'Remo con pesa rusa', 0, 'reps', true, 0, ['kettlebell'], true, 'pull', 5],
    ['band-row', 'Remo con banda elástica', 0, 'reps', false, 0, ['band'], false, 'pull', 6],
    ['curl-barbell', 'Curl de bíceps con barra', 0, 'reps', false, 0, ['barbell'], true, 'pull', 7],
    ['row-barbell', 'Remo con barra inclinado', 1, 'reps', false, 0, ['barbell'], true, 'pull', 1],
    ['curl-cable', 'Curl de bíceps en polea', 0, 'reps', false, 0, ['cableStation'], true, 'pull', 9],
    ['renegade-row-db', 'Remo en plancha con mancuernas', 2, 'reps', true, 2, [], true, 'pull', 2],
    ['pull-up', 'Dominada', 2, 'reps', false, 0, ['pullUpBar'], false, 'pull', 0],
    ['bodyweight-bent-over-rear-delt-fly', 'Apertura de hombro posterior sin peso', 0, 'reps', false, 0, [], false, 'pull', 10],
    ['cable-rear-delt-fly', 'Apertura de hombro posterior en polea', 1, 'reps', false, 0, ['cableStation'], true, 'pull', 4],
  ],
};

// Lo que va primero según la duración, salvo en avanzado.
function preferred(slot, minutes, focus) {
  if (slot === 'core' && minutes === 20) return 'high-plank';
  if (slot === 'core' && minutes === 45) return 'bird-dog';
  if (slot === 'core-side' && minutes === 45) return 'side-plank-dip';
  if (slot === 'single-leg' && minutes === 45) return 'single-leg-rdl-bw';
  if (slot === 'single-leg' && minutes === 30 && focus === 'fullBody') return 'standing-side-leg-raise';
  return null;
}

function dose(e, level, minutes) {
  const pick = (beginner, intermediate, advanced) => [beginner, intermediate, advanced][level];
  const sets = minutes === 20 || (minutes === 30 && level === 0) ? 2 : 3;
  let target;
  if (e.measure === 'time') target = e.kind === 'coreSide' ? pick(15, 20, 30) : pick(20, 30, 40);
  else if (level === 2) {
    if (e.weighted || e.kind === 'plyo') target = e.kind === 'calf' ? 8 : 6;
    else if (e.kind === 'push' || e.kind === 'pull') target = 8;
    else target = e.perSide ? 10 : 12;
  } else target = e.perSide ? pick(6, 8) : pick(8, 10);
  return { title: e.title, id: e.id, sets, measure: e.measure, target, perSide: e.perSide };
}

// Recibe las respuestas de la encuesta. Devuelve null si falta alguna.
export function strengthSession({ strengthLevel, strengthFocus, strengthMinutes, gear = [], dumbbellUnits }) {
  const level = LEVELS.indexOf(strengthLevel);
  const template = TEMPLATES[strengthFocus];
  if (level < 0 || !template || ![20, 30, 45].includes(strengthMinutes)) return null;
  const dumbbells = gear.includes('dumbbells') ? dumbbellUnits || 0 : 0;
  const exercises = [];
  for (const slot of strengthMinutes === 20 ? template.slice(0, 4) : template) {
    const options = EXERCISES[slot]
      .map(([id, title, min, measure, perSide, units, needs, weighted, kind, rank]) => ({ id, title, min, measure, perSide, units, needs, weighted, kind, rank }))
      .filter((e) => e.min <= level && e.units <= dumbbells && e.needs.every((g) => gear.includes(g)));
    if (level === 2) options.sort((a, b) => a.rank - b.rank);
    const first = level < 2 && options.find((e) => e.id === preferred(slot, strengthMinutes, strengthFocus));
    const choice = first || options[0];
    if (choice) exercises.push(dose(choice, level, strengthMinutes));
  }
  return { exercises };
}
