import type {
  BodyWeightEntry,
  MuscleFrequency,
  RecentWorkout,
  ReportPeriod,
  SaveCompletedWorkoutInput,
  WorkoutCalendarDay,
  WorkoutAdjustmentInsight,
  WorkoutDetail,
  WorkoutPerformanceInsight,
  WorkoutReport,
  WorkoutSummary,
} from '@/types/workout-history';
import type { StrengthProfileMap } from '@/lib/training-algorithm';

type StoredWorkoutExercise = {
  id: string;
  name: string;
  muscleGroup: string;
  plannedSets: number;
  completedSets: number;
  volumeKg: number;
};

type StoredWorkout = {
  id: string;
  trainingDayId: string;
  trainingDayTitle: string;
  completedAt: string;
  durationSeconds: number;
  totalSets: number;
  completedSets: number;
  totalVolumeKg: number;
  exercises: StoredWorkoutExercise[];
};

const STORAGE_KEY = 'diplom_sport_completed_workouts';
const WEIGHT_STORAGE_KEY = 'diplom_sport_body_weight_entries';
const DEFAULT_MUSCLES = ['Грудь', 'Спина', 'Ноги', 'Плечи'];
const DEFAULT_WEIGHT_POINTS = [75, 74.6, 74.2, 73.9, 73.5, 73.1, 72.8];

function getSetKey(exerciseId: string, setIndex: number) {
  return `${exerciseId}-${setIndex}`;
}

function createWorkoutId() {
  return `workout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function initializeWorkoutHistory() {
  if (typeof localStorage === 'undefined') {
    return;
  }

  if (!localStorage.getItem(STORAGE_KEY)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
  }

  if (!localStorage.getItem(WEIGHT_STORAGE_KEY)) {
    localStorage.setItem(WEIGHT_STORAGE_KEY, JSON.stringify([]));
  }
}

export async function saveCompletedWorkout({ day, completedSets, durationSeconds }: SaveCompletedWorkoutInput) {
  await initializeWorkoutHistory();

  const workouts = readWorkouts();
  const totalSets = day.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const completedSetsCount = Object.values(completedSets).filter(Boolean).length;
  const exercises = day.exercises.map((exercise) => {
    const completedExerciseSets = exercise.sets.filter((_, setIndex) => completedSets[getSetKey(exercise.id, setIndex)]).length;
    const volumeKg = exercise.sets.reduce((sum, set, setIndex) => {
      return completedSets[getSetKey(exercise.id, setIndex)] ? sum + set.weightKg * set.reps : sum;
    }, 0);

    return {
      id: exercise.id,
      name: exercise.name,
      muscleGroup: exercise.muscleGroup,
      plannedSets: exercise.sets.length,
      completedSets: completedExerciseSets,
      volumeKg,
    };
  });
  const totalVolumeKg = exercises.reduce((sum, exercise) => sum + exercise.volumeKg, 0);
  const workout: StoredWorkout = {
    id: createWorkoutId(),
    trainingDayId: day.id,
    trainingDayTitle: day.title,
    completedAt: new Date().toISOString(),
    durationSeconds,
    totalSets,
    completedSets: completedSetsCount,
    totalVolumeKg,
    exercises,
  };

  writeWorkouts([workout, ...workouts]);

  return workout.id;
}

export async function saveAndSyncCompletedWorkout(input: SaveCompletedWorkoutInput) {
  return saveCompletedWorkout(input);
}

export async function loadWorkoutPerformanceInsights(): Promise<WorkoutPerformanceInsight[]> {
  return [];
}

export async function loadWorkoutAdjustmentInsights(): Promise<WorkoutAdjustmentInsight[]> {
  return [];
}

export async function loadExerciseProgressionWeights() {
  return new Map<string, number>();
}

export async function loadStrengthProfiles(): Promise<StrengthProfileMap> {
  return {};
}

export async function saveBodyWeightEntry(weightKg: number, note?: string) {
  await initializeWorkoutHistory();

  const entries = readWeightEntries();
  const entry: BodyWeightEntry = {
    id: `weight-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    weightKg,
    recordedAt: new Date().toISOString(),
    note: note?.trim() || null,
  };

  writeWeightEntries([entry, ...entries]);

  return entry.id;
}

export async function saveAndSyncBodyWeightEntry(weightKg: number, note?: string) {
  return saveBodyWeightEntry(weightKg, note);
}

export async function syncWorkoutHistory() {
  return getWorkoutReport();
}

export async function getWorkoutReport(): Promise<WorkoutReport> {
  await initializeWorkoutHistory();

  const workouts = readWorkouts();
  const allWorkouts = getRecentWorkouts(workouts, workouts.length);
  const weightEntries = readWeightEntries();

  return {
    summary: getSummary(workouts),
    muscleFrequency: {
      week: getMuscleFrequency(workouts, 'week'),
      month: getMuscleFrequency(workouts, 'month'),
      all: getMuscleFrequency(workouts, 'all'),
    },
    recentWorkouts: getRecentWorkouts(workouts, 3),
    allWorkouts,
    calendarDays: buildCalendarDays(allWorkouts),
    strengthProfiles: [],
    weightEntries,
    weightPoints: weightEntries.length > 0 ? weightEntries.slice().reverse().map((entry) => entry.weightKg) : DEFAULT_WEIGHT_POINTS,
  };
}

export async function getWorkoutDetail(workoutId: string): Promise<WorkoutDetail | null> {
  await initializeWorkoutHistory();

  const workout = readWorkouts().find((item) => item.id === workoutId);

  if (!workout) {
    return null;
  }

  return {
    ...mapWorkout(workout),
    exercises: workout.exercises.map((exercise) => ({
      ...exercise,
      sets: [],
    })),
  };
}

function readWorkouts() {
  if (typeof localStorage === 'undefined') {
    return [];
  }

  const rawValue = localStorage.getItem(STORAGE_KEY);

  if (!rawValue) {
    return [];
  }

  try {
    return JSON.parse(rawValue) as StoredWorkout[];
  } catch {
    return [];
  }
}

function writeWorkouts(workouts: StoredWorkout[]) {
  if (typeof localStorage === 'undefined') {
    return;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(workouts));
}

function readWeightEntries() {
  if (typeof localStorage === 'undefined') {
    return [];
  }

  const rawValue = localStorage.getItem(WEIGHT_STORAGE_KEY);

  if (!rawValue) {
    return [];
  }

  try {
    return JSON.parse(rawValue) as BodyWeightEntry[];
  } catch {
    return [];
  }
}

function writeWeightEntries(entries: BodyWeightEntry[]) {
  if (typeof localStorage === 'undefined') {
    return;
  }

  localStorage.setItem(WEIGHT_STORAGE_KEY, JSON.stringify(entries));
}

function getSummary(workouts: StoredWorkout[]): WorkoutSummary {
  return {
    workouts: workouts.length,
    totalTimeSeconds: workouts.reduce((sum, workout) => sum + workout.durationSeconds, 0),
    totalVolumeKg: workouts.reduce((sum, workout) => sum + workout.totalVolumeKg, 0),
  };
}

function getRecentWorkouts(workouts: StoredWorkout[], limit: number): RecentWorkout[] {
  return workouts.slice(0, limit).map(mapWorkout);
}

function mapWorkout(workout: StoredWorkout): RecentWorkout {
  return {
    id: workout.id,
    date: formatShortDate(workout.completedAt),
    isoDate: workout.completedAt,
    title: workout.trainingDayTitle,
    result: `${workout.completedSets}/${workout.totalSets} подходов · ${Math.round(workout.totalVolumeKg)} кг`,
    durationSeconds: workout.durationSeconds,
    totalVolumeKg: workout.totalVolumeKg,
    completedSets: workout.completedSets,
    totalSets: workout.totalSets,
  };
}

function getMuscleFrequency(workouts: StoredWorkout[], period: ReportPeriod): MuscleFrequency[] {
  const since = getPeriodStart(period);
  const values = new Map<string, number>();

  workouts
    .filter((workout) => !since || new Date(workout.completedAt) >= since)
    .forEach((workout) => {
      workout.exercises.forEach((exercise) => {
        values.set(exercise.muscleGroup, (values.get(exercise.muscleGroup) ?? 0) + 1);
      });
    });

  const labels = Array.from(new Set([...DEFAULT_MUSCLES, ...values.keys()]));

  return labels.map((label) => ({
    label,
    value: values.get(label) ?? 0,
  }));
}

function getPeriodStart(period: ReportPeriod) {
  if (period === 'all') {
    return undefined;
  }

  const days = period === 'week' ? 7 : 30;
  const date = new Date();
  date.setDate(date.getDate() - days);

  return date;
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(value));
}

function buildCalendarDays(workouts: RecentWorkout[]): WorkoutCalendarDay[] {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const workoutsByDate = new Map<string, string[]>();

  workouts.forEach((workout) => {
    const dateKey = toDateKey(new Date(workout.isoDate));
    workoutsByDate.set(dateKey, [...(workoutsByDate.get(dateKey) ?? []), workout.id]);
  });

  return Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1;
    const date = new Date(year, month, day);
    const dateKey = toDateKey(date);
    const workoutIds = workoutsByDate.get(dateKey) ?? [];

    return {
      date: dateKey,
      day,
      hasWorkout: workoutIds.length > 0,
      workoutIds,
    };
  });
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}
