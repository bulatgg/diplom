const exerciseNames: Record<string, string> = {
  'barbell bench press': 'Жим штанги лежа',
  'barbell wide bench press': 'Жим штанги широким хватом',
  'barbell full squat': 'Присед со штангой',
  'barbell squat': 'Присед со штангой',
  'barbell deadlift': 'Становая тяга',
  'barbell romanian deadlift': 'Румынская тяга со штангой',
  'dumbbell romanian deadlift': 'Румынская тяга с гантелями',
  'barbell bent over row': 'Тяга штанги в наклоне',
  'barbell reverse grip bent over row': 'Тяга штанги в наклоне обратным хватом',
  'dumbbell bench press': 'Жим гантелей лежа',
  'dumbbell biceps curl': 'Подъем гантелей на бицепс',
  'dumbbell alternate biceps curl': 'Попеременный подъем гантелей на бицепс',
  'dumbbell lateral raise': 'Разведение гантелей в стороны',
  'dumbbell seated shoulder press': 'Жим гантелей сидя',
  'dumbbell shoulder press': 'Жим гантелей на плечи',
  'cable lat pulldown': 'Тяга верхнего блока',
  'cable pulldown': 'Тяга верхнего блока',
  'cable triceps pushdown': 'Разгибание рук на блоке',
  'barbell hip thrust': 'Ягодичный мост со штангой',
  'hip thrust': 'Ягодичный мост',
  'kettlebell swing': 'Махи гирей',
  'sled 45 degrees leg press': 'Жим ногами в тренажере',
  'lever seated leg press': 'Жим ногами сидя',
  'dumbbell lunge': 'Выпады с гантелями',
  'bodyweight walking lunge': 'Выпады в ходьбе',
  'front plank': 'Планка',
  plank: 'Планка',
  'pull-up': 'Подтягивания',
  'wide grip pull-up': 'Подтягивания широким хватом',
  'push-up': 'Отжимания',
  crunch: 'Скручивания',
  'floor crunch': 'Скручивания на полу',
  burpee: 'Берпи',
};

const labels: Record<string, string> = {
  back: 'Спина',
  cardio: 'Кардио',
  chest: 'Грудь',
  'lower arms': 'Предплечья',
  'lower legs': 'Голень',
  neck: 'Шея',
  shoulders: 'Плечи',
  'upper arms': 'Руки',
  'upper legs': 'Ноги',
  waist: 'Пресс',
  abs: 'Пресс',
  biceps: 'Бицепс',
  triceps: 'Трицепс',
  quadriceps: 'Квадрицепсы',
  hamstrings: 'Бицепс бедра',
  glutes: 'Ягодицы',
  calves: 'Икры',
  lats: 'Широчайшие',
  pectorals: 'Грудные',
  delts: 'Дельты',
  traps: 'Трапеции',
  forearms: 'Предплечья',
  adductors: 'Приводящие мышцы',
  abductors: 'Отводящие мышцы',
  'body weight': 'Без оборудования',
  bodyweight: 'Без оборудования',
  barbell: 'Штанга',
  dumbbell: 'Гантели',
  cable: 'Блочный тренажер',
  kettlebell: 'Гиря',
  band: 'Резинка',
  resistance: 'Резинка',
  leverage: 'Тренажер',
  'leverage machine': 'Тренажер',
  'assisted machine': 'Тренажер',
  machine: 'Тренажер',
  medicine: 'Медбол',
  'medicine ball': 'Медбол',
  bosu: 'BOSU',
  rope: 'Канат',
  wheel: 'Ролик',
  'roller': 'Ролик',
  'stability ball': 'Фитбол',
};

function normalize(value: string) {
  return value.trim().toLocaleLowerCase('en-US').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function titleCase(value: string) {
  return value
    .split(' ')
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toLocaleUpperCase('en-US')}${word.slice(1)}`)
    .join(' ');
}

export function translateExerciseName(value: string) {
  const normalizedValue = normalize(value);
  return exerciseNames[normalizedValue] ?? titleCase(value);
}

export function translateExerciseLabel(value: string) {
  const normalizedValue = normalize(value);
  return labels[normalizedValue] ?? value;
}

export function getTranslatedMuscleFilters() {
  return ['Все', 'Грудь', 'Спина', 'Ноги', 'Плечи', 'Руки', 'Пресс', 'Ягодицы', 'Кардио'];
}
