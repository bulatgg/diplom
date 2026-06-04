import type { AthleteLevel, TrainingGoal, TrainingPlace } from '@/types/fitness';
import type { OnboardingProfile } from '@/types/onboarding';

export type TrainingSetPlan = {
  weightKg: number;
  reps: number;
};

export type TrainingCycleExercise = {
  id: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  sets: TrainingSetPlan[];
  restSeconds: number;
};

export type TrainingCycleDay = {
  id: string;
  dayNumber: number;
  type: 'workout' | 'rest';
  title: string;
  focus: string;
  durationMinutes: number;
  exercises: TrainingCycleExercise[];
};

export type TrainingCycle = {
  id: string;
  title: string;
  goal: TrainingGoal;
  place: TrainingPlace;
  level: AthleteLevel;
  compatibleLevels: AthleteLevel[];
  equipment: string[];
  focusMuscles: string[];
  recommendedFor: string[];
  tags: string[];
  weeks: number;
  daysPerWeek: number;
  durationDays: number;
  description: string;
  days: TrainingCycleDay[];
};

type WorkoutDayPreset = {
  title: string;
  focus: string;
  durationMinutes: number;
  exercises: TrainingCycleExercise[];
};

const baseStrengthDays: WorkoutDayPreset[] = [
  {
    title: 'База силы: жим и ноги',
    focus: 'Грудь, ноги и спина',
    durationMinutes: 45,
    exercises: [
      {
        id: 'bench-press',
        name: 'Жим лежа',
        muscleGroup: 'Грудь',
        equipment: 'Штанга',
        restSeconds: 120,
        sets: [
          { weightKg: 50, reps: 8 },
          { weightKg: 50, reps: 8 },
          { weightKg: 52.5, reps: 6 },
          { weightKg: 52.5, reps: 6 },
        ],
      },
      {
        id: 'squat',
        name: 'Присед со штангой',
        muscleGroup: 'Ноги',
        equipment: 'Штанга',
        restSeconds: 150,
        sets: [
          { weightKg: 60, reps: 8 },
          { weightKg: 60, reps: 8 },
          { weightKg: 65, reps: 6 },
          { weightKg: 65, reps: 6 },
        ],
      },
      {
        id: 'deadlift',
        name: 'Становая тяга',
        muscleGroup: 'Спина',
        equipment: 'Штанга',
        restSeconds: 180,
        sets: [
          { weightKg: 70, reps: 5 },
          { weightKg: 70, reps: 5 },
          { weightKg: 75, reps: 5 },
        ],
      },
    ],
  },
  {
    title: 'Техника и объем',
    focus: 'Легкий объем всего тела',
    durationMinutes: 40,
    exercises: [
      {
        id: 'bench-press',
        name: 'Жим лежа легкий',
        muscleGroup: 'Грудь',
        equipment: 'Штанга',
        restSeconds: 90,
        sets: [
          { weightKg: 42.5, reps: 10 },
          { weightKg: 42.5, reps: 10 },
          { weightKg: 42.5, reps: 10 },
        ],
      },
      {
        id: 'squat',
        name: 'Присед техника',
        muscleGroup: 'Ноги',
        equipment: 'Штанга',
        restSeconds: 90,
        sets: [
          { weightKg: 50, reps: 10 },
          { weightKg: 50, reps: 10 },
          { weightKg: 50, reps: 10 },
        ],
      },
      {
        id: 'barbell-row',
        name: 'Тяга штанги в наклоне',
        muscleGroup: 'Спина',
        equipment: 'Штанга',
        restSeconds: 90,
        sets: [
          { weightKg: 40, reps: 10 },
          { weightKg: 40, reps: 10 },
          { weightKg: 42.5, reps: 8 },
        ],
      },
    ],
  },
  {
    title: 'Силовой акцент',
    focus: 'Тяжелые подходы и контроль прогресса',
    durationMinutes: 50,
    exercises: [
      {
        id: 'deadlift',
        name: 'Становая тяга тяжелая',
        muscleGroup: 'Спина',
        equipment: 'Штанга',
        restSeconds: 180,
        sets: [
          { weightKg: 75, reps: 4 },
          { weightKg: 80, reps: 4 },
          { weightKg: 80, reps: 4 },
        ],
      },
      {
        id: 'bench-press',
        name: 'Жим лежа тяжелый',
        muscleGroup: 'Грудь',
        equipment: 'Штанга',
        restSeconds: 150,
        sets: [
          { weightKg: 55, reps: 5 },
          { weightKg: 55, reps: 5 },
          { weightKg: 57.5, reps: 4 },
        ],
      },
    ],
  },
];

const homeStartDays: WorkoutDayPreset[] = [
  {
    title: 'Домашний старт',
    focus: 'Все тело без оборудования',
    durationMinutes: 28,
    exercises: [
      {
        id: 'push-ups',
        name: 'Отжимания',
        muscleGroup: 'Грудь',
        equipment: 'Без оборудования',
        restSeconds: 75,
        sets: [
          { weightKg: 0, reps: 10 },
          { weightKg: 0, reps: 10 },
          { weightKg: 0, reps: 8 },
        ],
      },
      {
        id: 'lunges',
        name: 'Выпады',
        muscleGroup: 'Ноги',
        equipment: 'Собственный вес',
        restSeconds: 75,
        sets: [
          { weightKg: 0, reps: 12 },
          { weightKg: 0, reps: 12 },
          { weightKg: 0, reps: 12 },
        ],
      },
      {
        id: 'plank',
        name: 'Планка',
        muscleGroup: 'Корпус',
        equipment: 'Коврик',
        restSeconds: 60,
        sets: [
          { weightKg: 0, reps: 30 },
          { weightKg: 0, reps: 30 },
          { weightKg: 0, reps: 30 },
        ],
      },
    ],
  },
  {
    title: 'Домашнее жиросжигание',
    focus: 'Темп, корпус и выносливость',
    durationMinutes: 32,
    exercises: [
      {
        id: 'burpees',
        name: 'Берпи',
        muscleGroup: 'Все тело',
        equipment: 'Без оборудования',
        restSeconds: 60,
        sets: [
          { weightKg: 0, reps: 8 },
          { weightKg: 0, reps: 8 },
          { weightKg: 0, reps: 6 },
        ],
      },
      {
        id: 'crunches',
        name: 'Скручивания',
        muscleGroup: 'Пресс',
        equipment: 'Коврик',
        restSeconds: 45,
        sets: [
          { weightKg: 0, reps: 15 },
          { weightKg: 0, reps: 15 },
          { weightKg: 0, reps: 15 },
        ],
      },
      {
        id: 'kettlebell-swing',
        name: 'Махи гирей',
        muscleGroup: 'Все тело',
        equipment: 'Гиря',
        restSeconds: 75,
        sets: [
          { weightKg: 12, reps: 15 },
          { weightKg: 12, reps: 15 },
          { weightKg: 12, reps: 12 },
        ],
      },
    ],
  },
];

const gymMuscleDays: WorkoutDayPreset[] = [
  {
    title: 'Верх тела: масса',
    focus: 'Грудь, плечи и руки',
    durationMinutes: 55,
    exercises: [
      {
        id: 'dumbbell-bench-press',
        name: 'Жим гантелей лежа',
        muscleGroup: 'Грудь',
        equipment: 'Гантели',
        restSeconds: 120,
        sets: [
          { weightKg: 24, reps: 10 },
          { weightKg: 24, reps: 10 },
          { weightKg: 26, reps: 8 },
          { weightKg: 26, reps: 8 },
        ],
      },
      {
        id: 'seated-dumbbell-press',
        name: 'Жим гантелей сидя',
        muscleGroup: 'Плечи',
        equipment: 'Гантели',
        restSeconds: 90,
        sets: [
          { weightKg: 18, reps: 10 },
          { weightKg: 18, reps: 10 },
          { weightKg: 20, reps: 8 },
        ],
      },
      {
        id: 'triceps-pushdown',
        name: 'Разгибание рук на блоке',
        muscleGroup: 'Руки',
        equipment: 'Блок',
        restSeconds: 75,
        sets: [
          { weightKg: 25, reps: 12 },
          { weightKg: 25, reps: 12 },
          { weightKg: 30, reps: 10 },
        ],
      },
    ],
  },
  {
    title: 'Низ тела: масса',
    focus: 'Ноги и ягодицы',
    durationMinutes: 55,
    exercises: [
      {
        id: 'leg-press',
        name: 'Жим ногами',
        muscleGroup: 'Ноги',
        equipment: 'Тренажер',
        restSeconds: 120,
        sets: [
          { weightKg: 120, reps: 12 },
          { weightKg: 130, reps: 10 },
          { weightKg: 140, reps: 10 },
          { weightKg: 140, reps: 8 },
        ],
      },
      {
        id: 'romanian-deadlift',
        name: 'Румынская тяга',
        muscleGroup: 'Ноги',
        equipment: 'Штанга',
        restSeconds: 120,
        sets: [
          { weightKg: 50, reps: 10 },
          { weightKg: 55, reps: 10 },
          { weightKg: 60, reps: 8 },
        ],
      },
      {
        id: 'hip-thrust',
        name: 'Ягодичный мост',
        muscleGroup: 'Ягодицы',
        equipment: 'Штанга',
        restSeconds: 100,
        sets: [
          { weightKg: 60, reps: 12 },
          { weightKg: 70, reps: 10 },
          { weightKg: 70, reps: 10 },
        ],
      },
    ],
  },
];

const homeMuscleDays: WorkoutDayPreset[] = [
  {
    title: 'Дом: грудь и руки',
    focus: 'Грудь, руки и корпус',
    durationMinutes: 38,
    exercises: [
      {
        id: 'push-ups',
        name: 'Отжимания',
        muscleGroup: 'Грудь',
        equipment: 'Собственный вес',
        restSeconds: 75,
        sets: [
          { weightKg: 0, reps: 12 },
          { weightKg: 0, reps: 12 },
          { weightKg: 0, reps: 10 },
          { weightKg: 0, reps: 10 },
        ],
      },
      {
        id: 'dumbbell-bench-press',
        name: 'Жим гантелей лежа на полу',
        muscleGroup: 'Грудь',
        equipment: 'Гантели',
        restSeconds: 90,
        sets: [
          { weightKg: 10, reps: 12 },
          { weightKg: 10, reps: 12 },
          { weightKg: 12, reps: 10 },
        ],
      },
      {
        id: 'biceps-curl',
        name: 'Сгибание рук с гантелями',
        muscleGroup: 'Руки',
        equipment: 'Гантели',
        restSeconds: 60,
        sets: [
          { weightKg: 6, reps: 12 },
          { weightKg: 6, reps: 12 },
          { weightKg: 6, reps: 10 },
        ],
      },
    ],
  },
  {
    title: 'Дом: ноги и спина',
    focus: 'Ноги, ягодицы и спина',
    durationMinutes: 40,
    exercises: [
      {
        id: 'lunges',
        name: 'Выпады с гантелями',
        muscleGroup: 'Ноги',
        equipment: 'Гантели',
        restSeconds: 75,
        sets: [
          { weightKg: 8, reps: 12 },
          { weightKg: 8, reps: 12 },
          { weightKg: 10, reps: 10 },
        ],
      },
      {
        id: 'romanian-deadlift',
        name: 'Румынская тяга с гантелями',
        muscleGroup: 'Ноги',
        equipment: 'Гантели',
        restSeconds: 90,
        sets: [
          { weightKg: 12, reps: 12 },
          { weightKg: 12, reps: 12 },
          { weightKg: 14, reps: 10 },
        ],
      },
      {
        id: 'plank',
        name: 'Планка',
        muscleGroup: 'Корпус',
        equipment: 'Коврик',
        restSeconds: 45,
        sets: [
          { weightKg: 0, reps: 35 },
          { weightKg: 0, reps: 35 },
          { weightKg: 0, reps: 30 },
        ],
      },
    ],
  },
];

const gymFatLossDays: WorkoutDayPreset[] = [
  {
    title: 'Зал: круговая нагрузка',
    focus: 'Все тело и темп',
    durationMinutes: 45,
    exercises: [
      {
        id: 'leg-press',
        name: 'Жим ногами',
        muscleGroup: 'Ноги',
        equipment: 'Тренажер',
        restSeconds: 60,
        sets: [
          { weightKg: 70, reps: 15 },
          { weightKg: 70, reps: 15 },
          { weightKg: 75, reps: 12 },
        ],
      },
      {
        id: 'lat-pulldown',
        name: 'Тяга верхнего блока',
        muscleGroup: 'Спина',
        equipment: 'Блочный тренажер',
        restSeconds: 60,
        sets: [
          { weightKg: 30, reps: 15 },
          { weightKg: 30, reps: 15 },
          { weightKg: 35, reps: 12 },
        ],
      },
      {
        id: 'dumbbell-bench-press',
        name: 'Жим гантелей',
        muscleGroup: 'Грудь',
        equipment: 'Гантели',
        restSeconds: 60,
        sets: [
          { weightKg: 14, reps: 15 },
          { weightKg: 14, reps: 12 },
          { weightKg: 14, reps: 12 },
        ],
      },
    ],
  },
  {
    title: 'Зал: интервальный день',
    focus: 'Выносливость, ноги и корпус',
    durationMinutes: 42,
    exercises: [
      {
        id: 'kettlebell-swing',
        name: 'Махи гирей',
        muscleGroup: 'Все тело',
        equipment: 'Гиря',
        restSeconds: 60,
        sets: [
          { weightKg: 12, reps: 18 },
          { weightKg: 12, reps: 18 },
          { weightKg: 16, reps: 15 },
        ],
      },
      {
        id: 'crunches',
        name: 'Скручивания',
        muscleGroup: 'Пресс',
        equipment: 'Коврик',
        restSeconds: 45,
        sets: [
          { weightKg: 0, reps: 18 },
          { weightKg: 0, reps: 18 },
          { weightKg: 0, reps: 18 },
        ],
      },
      {
        id: 'lateral-raise',
        name: 'Махи гантелями в стороны',
        muscleGroup: 'Плечи',
        equipment: 'Гантели',
        restSeconds: 45,
        sets: [
          { weightKg: 6, reps: 15 },
          { weightKg: 6, reps: 15 },
          { weightKg: 6, reps: 12 },
        ],
      },
    ],
  },
];

const advancedStrengthDays: WorkoutDayPreset[] = [
  {
    title: 'Продвинутый: тяжелый жим',
    focus: 'Грудь, плечи и спина',
    durationMinutes: 65,
    exercises: [
      {
        id: 'bench-press',
        name: 'Жим лежа тяжелый',
        muscleGroup: 'Грудь',
        equipment: 'Штанга',
        restSeconds: 180,
        sets: [
          { weightKg: 90, reps: 5 },
          { weightKg: 95, reps: 4 },
          { weightKg: 100, reps: 3 },
          { weightKg: 100, reps: 3 },
        ],
      },
      {
        id: 'barbell-row',
        name: 'Тяга штанги в наклоне',
        muscleGroup: 'Спина',
        equipment: 'Штанга',
        restSeconds: 120,
        sets: [
          { weightKg: 70, reps: 8 },
          { weightKg: 75, reps: 8 },
          { weightKg: 75, reps: 6 },
        ],
      },
      {
        id: 'seated-dumbbell-press',
        name: 'Жим гантелей сидя',
        muscleGroup: 'Плечи',
        equipment: 'Гантели',
        restSeconds: 100,
        sets: [
          { weightKg: 24, reps: 8 },
          { weightKg: 24, reps: 8 },
          { weightKg: 26, reps: 6 },
        ],
      },
    ],
  },
  {
    title: 'Продвинутый: присед и тяга',
    focus: 'Ноги, спина и ягодицы',
    durationMinutes: 70,
    exercises: [
      {
        id: 'squat',
        name: 'Присед тяжелый',
        muscleGroup: 'Ноги',
        equipment: 'Штанга',
        restSeconds: 180,
        sets: [
          { weightKg: 110, reps: 5 },
          { weightKg: 115, reps: 4 },
          { weightKg: 120, reps: 3 },
        ],
      },
      {
        id: 'deadlift',
        name: 'Становая тяга тяжелая',
        muscleGroup: 'Спина',
        equipment: 'Штанга',
        restSeconds: 210,
        sets: [
          { weightKg: 130, reps: 4 },
          { weightKg: 140, reps: 3 },
          { weightKg: 145, reps: 3 },
        ],
      },
      {
        id: 'hip-thrust',
        name: 'Ягодичный мост',
        muscleGroup: 'Ягодицы',
        equipment: 'Штанга',
        restSeconds: 120,
        sets: [
          { weightKg: 90, reps: 8 },
          { weightKg: 95, reps: 8 },
          { weightKg: 100, reps: 6 },
        ],
      },
    ],
  },
];

function makeRestDay(cycleId: string, dayNumber: number): TrainingCycleDay {
  return {
    id: `${cycleId}-day-${dayNumber}`,
    dayNumber,
    type: 'rest',
    title: 'День восстановления',
    focus: 'Отдых, сон, легкая прогулка или растяжка',
    durationMinutes: 0,
    exercises: [],
  };
}

function makeWorkoutDay(cycleId: string, dayNumber: number, preset: WorkoutDayPreset): TrainingCycleDay {
  return {
    id: `${cycleId}-day-${dayNumber}`,
    dayNumber,
    type: 'workout',
    title: preset.title,
    focus: preset.focus,
    durationMinutes: preset.durationMinutes,
    exercises: preset.exercises,
  };
}

function buildDays(cycleId: string, presets: WorkoutDayPreset[], workoutDayNumbers: number[]) {
  let presetIndex = 0;

  return Array.from({ length: 30 }, (_, index) => {
    const dayNumber = index + 1;

    if (!workoutDayNumbers.includes(dayNumber)) {
      return makeRestDay(cycleId, dayNumber);
    }

    const preset = presets[presetIndex % presets.length];
    presetIndex += 1;

    return makeWorkoutDay(cycleId, dayNumber, preset);
  });
}

export const trainingCycleLibrary: TrainingCycle[] = [
  {
    id: 'base-strength-cycle',
    title: 'Сила базы за 30 дней',
    goal: 'strength',
    place: 'gym',
    level: 'beginner',
    compatibleLevels: ['beginner', 'intermediate'],
    equipment: ['Штанга', 'Стойки', 'Скамья'],
    focusMuscles: ['Грудь', 'Ноги', 'Спина'],
    recommendedFor: ['новичкам в зале', 'тем, кто хочет освоить базовые движения', 'пользователям с целью силы'],
    tags: ['сила', 'база', 'зал', '1ПМ'],
    weeks: 4,
    daysPerWeek: 3,
    durationDays: 30,
    description: 'Стартовый силовой цикл для базы: жим, присед, тяга, техника и дни восстановления.',
    days: buildDays('base-strength-cycle', baseStrengthDays, [1, 3, 5, 8, 10, 12, 15, 17, 19, 22, 24, 26]),
  },
  {
    id: 'home-start-cycle',
    title: 'Домашний старт на 30 дней',
    goal: 'fatLoss',
    place: 'home',
    level: 'beginner',
    compatibleLevels: ['beginner'],
    equipment: ['Без оборудования', 'Коврик', 'Гиря'],
    focusMuscles: ['Все тело', 'Пресс', 'Ноги', 'Грудь'],
    recommendedFor: ['домашним тренировкам', 'похудению', 'мягкому старту без сложного инвентаря'],
    tags: ['похудение', 'дом', 'выносливость', 'новичок'],
    weeks: 4,
    daysPerWeek: 4,
    durationDays: 30,
    description: 'Домашний цикл без сложного инвентаря: все тело, корпус, темп и восстановление.',
    days: buildDays('home-start-cycle', homeStartDays, [1, 2, 4, 6, 8, 9, 11, 13, 15, 16, 18, 20, 22, 23, 25, 27]),
  },
  {
    id: 'gym-muscle-cycle',
    title: 'Масса верх/низ',
    goal: 'muscle',
    place: 'gym',
    level: 'intermediate',
    compatibleLevels: ['intermediate', 'advanced'],
    equipment: ['Гантели', 'Штанга', 'Тренажеры', 'Блочный тренажер'],
    focusMuscles: ['Грудь', 'Плечи', 'Руки', 'Ноги', 'Ягодицы'],
    recommendedFor: ['набору массы', 'тренировкам в зале', 'пользователям со средней подготовкой'],
    tags: ['масса', 'верх-низ', 'зал', 'объем'],
    weeks: 4,
    daysPerWeek: 4,
    durationDays: 30,
    description: 'Зальный цикл для набора: чередуем верх и низ, держим объем и постепенно повышаем нагрузку.',
    days: buildDays('gym-muscle-cycle', gymMuscleDays, [1, 2, 4, 5, 8, 9, 11, 12, 15, 16, 18, 19, 22, 23, 25, 26]),
  },
  {
    id: 'home-muscle-cycle',
    title: 'Домашняя масса с гантелями',
    goal: 'muscle',
    place: 'home',
    level: 'beginner',
    compatibleLevels: ['beginner', 'intermediate'],
    equipment: ['Гантели', 'Коврик', 'Собственный вес'],
    focusMuscles: ['Грудь', 'Руки', 'Ноги', 'Спина', 'Корпус'],
    recommendedFor: ['набору массы дома', 'пользователям с гантелями', 'мягкому росту рабочих весов'],
    tags: ['масса', 'дом', 'гантели', 'фуллбоди'],
    weeks: 4,
    daysPerWeek: 3,
    durationDays: 30,
    description: 'Домашний цикл для набора мышц: гантели, собственный вес, умеренный объем и безопасная прогрессия.',
    days: buildDays('home-muscle-cycle', homeMuscleDays, [1, 3, 5, 8, 10, 12, 15, 17, 19, 22, 24, 26]),
  },
  {
    id: 'gym-fat-loss-cycle',
    title: 'Зал: снижение веса и тонус',
    goal: 'fatLoss',
    place: 'gym',
    level: 'intermediate',
    compatibleLevels: ['beginner', 'intermediate'],
    equipment: ['Тренажеры', 'Блочный тренажер', 'Гантели', 'Гиря', 'Коврик'],
    focusMuscles: ['Все тело', 'Ноги', 'Спина', 'Грудь', 'Пресс'],
    recommendedFor: ['похудению в зале', 'улучшению выносливости', 'пользователям с доступом к тренажерам'],
    tags: ['похудение', 'зал', 'круговая', 'тонус'],
    weeks: 4,
    daysPerWeek: 4,
    durationDays: 30,
    description: 'Зальный цикл для снижения веса: больше повторений, короткий отдых и нагрузка на все тело.',
    days: buildDays('gym-fat-loss-cycle', gymFatLossDays, [1, 2, 4, 6, 8, 9, 11, 13, 15, 16, 18, 20, 22, 23, 25, 27]),
  },
  {
    id: 'advanced-strength-cycle',
    title: 'Продвинутая сила',
    goal: 'strength',
    place: 'gym',
    level: 'advanced',
    compatibleLevels: ['advanced'],
    equipment: ['Штанга', 'Гантели', 'Стойки', 'Скамья'],
    focusMuscles: ['Грудь', 'Ноги', 'Спина', 'Плечи', 'Ягодицы'],
    recommendedFor: ['опытным пользователям', 'силовому прогрессу', 'тем, кто уже знает технику базовых движений'],
    tags: ['сила', 'продвинутый', 'зал', 'база'],
    weeks: 4,
    daysPerWeek: 3,
    durationDays: 30,
    description: 'Цикл для опытных: тяжелые базовые движения, длинный отдых и осторожная прогрессия без фантастических скачков.',
    days: buildDays('advanced-strength-cycle', advancedStrengthDays, [1, 3, 5, 8, 10, 12, 15, 17, 19, 22, 24, 26]),
  },
];

export const trainingCycle = trainingCycleLibrary[0];
export const todayTrainingDay = getNextWorkoutDay(trainingCycle);

export function findTrainingCycle(cycleId?: string | null) {
  return trainingCycleLibrary.find((cycle) => cycle.id === cycleId) ?? trainingCycleLibrary[0];
}

export function findTrainingCycleDay(cycleId?: string | null, dayId?: string | null) {
  const cycle = findTrainingCycle(cycleId);
  const requestedDay = cycle.days.find((day) => day.id === dayId);
  const day = requestedDay?.type === 'workout' ? requestedDay : getNextWorkoutDay(cycle);

  return { cycle, day };
}

export function getNextWorkoutDay(cycle: TrainingCycle) {
  return cycle.days.find((day) => day.type === 'workout') ?? cycle.days[0];
}

export function getRecommendedCycles(profile: OnboardingProfile) {
  return [...trainingCycleLibrary].sort((first, second) => getCycleScore(second, profile) - getCycleScore(first, profile));
}

function getCycleScore(cycle: TrainingCycle, profile: OnboardingProfile) {
  let score = 0;

  if (profile.goal === 'gain_muscle' && cycle.goal === 'muscle') {
    score += 4;
  }

  if (profile.goal === 'lose_weight' && cycle.goal === 'fatLoss') {
    score += 4;
  }

  if (profile.fitnessLevel === cycle.level) {
    score += 2;
  }

  if (profile.trainingPlace === cycle.place) {
    score += 2;
  }

  if (profile.trainingPlace === 'mixed') {
    score += 1;
  }

  if (cycle.daysPerWeek <= profile.trainingDaysPerWeek) {
    score += 1;
  }

  return score;
}
