import { getLocalDatabase } from '@/lib/local-database';
import { supabase } from '@/lib/supabase';
import { analyzeExercisePerformance, type StrengthPattern, type StrengthProfileMap } from '@/lib/training-algorithm';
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
  StrengthProfileSummary,
  WorkoutSummary,
} from '@/types/workout-history';

const DEFAULT_MUSCLES = ['Грудь', 'Спина', 'Ноги', 'Плечи'];
const FALLBACK_WEIGHT_POINTS = [75, 74.6, 74.2, 73.9, 73.5, 73.1, 72.8];
const GUEST_OWNER_ID = 'guest';
const SUPABASE_TIMEOUT_MS = 20000;

let initializePromise: Promise<void> | undefined;

type WorkoutRow = {
  id: string;
  owner_id: string;
  remote_id: string | null;
  training_day_id: string;
  training_day_title: string;
  completed_at: string;
  duration_seconds: number;
  total_volume_kg: number;
  completed_sets: number;
  total_sets: number;
  exercise_count: number;
};

type WorkoutExerciseRow = {
  id: string;
  remote_id: string | null;
  workout_id: string;
  exercise_id: string;
  name: string;
  muscle_group: string;
  planned_sets: number;
  completed_sets: number;
  volume_kg: number;
  position: number;
};

type WorkoutSetRow = {
  id: string;
  remote_id: string | null;
  workout_exercise_id: string;
  set_index: number;
  weight_kg: number;
  reps: number;
  completed: number;
};

type ExerciseProgressionRow = {
  exercise_id: string;
  next_weight_kg: number;
};

type StrengthProfileRow = {
  pattern: StrengthPattern;
  estimated_1rm_kg: number;
  confidence: number;
  updated_at?: string;
};

type PerformanceInsightRow = {
  exercise_id: string;
  exercise_name: string;
  muscle_group: string;
  planned_sets: number;
  completed_sets: number;
  performance_score: number;
  current_weight_kg: number;
  next_weight_kg: number;
  estimated_1rm_kg: number | null;
  recommendation: WorkoutPerformanceInsight['recommendation'];
};

type WorkoutAdjustmentRow = {
  id: string;
  adjustment_type: WorkoutAdjustmentInsight['type'];
  exercise_id: string;
  exercise_name: string;
  muscle_group: string;
  detail: string | null;
};

type MuscleRow = {
  muscle_group: string;
  value: number;
};

type WeightRow = {
  id: string;
  owner_id: string;
  remote_id: string | null;
  weight_kg: number;
  recorded_at: string;
  note: string | null;
};

type CompletedWorkoutSnapshot = WorkoutRow & {
  exercises: (WorkoutExerciseRow & { sets: WorkoutSetRow[] })[];
};

type RemoteWorkoutRow = {
  id: string;
  local_id: string | null;
  training_day_id: string | null;
  training_day_title: string;
  completed_at: string;
  duration_seconds: number;
  total_sets: number;
  completed_sets: number;
  total_volume_kg: number;
  source: string;
  created_at: string;
  updated_at: string;
};

type RemoteExerciseRow = {
  id: string;
  workout_id: string;
  exercise_id: string;
  exercise_name: string;
  muscle_group: string | null;
  planned_sets: number;
  completed_sets: number;
  volume_kg: number;
  position: number;
};

type RemoteSetRow = {
  id: string;
  workout_exercise_id: string;
  set_index: number;
  weight_kg: number;
  reps: number;
  completed: boolean;
};

type RemoteWeightRow = {
  id: string;
  local_id: string | null;
  weight_kg: number;
  recorded_at: string;
  note: string | null;
  created_at: string;
  updated_at: string;
};

function getSetKey(exerciseId: string, setIndex: number) {
  return `${exerciseId}-${setIndex}`;
}

function createWorkoutId() {
  return `workout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createWeightEntryId() {
  return `weight-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getLocalOwnerId(userId?: string | null) {
  return userId ?? GUEST_OWNER_ID;
}

async function withSupabaseTimeout<T>(promise: PromiseLike<T>, label: string) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${label} timeout`));
    }, SUPABASE_TIMEOUT_MS);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

const getDatabase = getLocalDatabase;

async function ensureColumn(tableName: string, columnName: string, columnDefinition: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tableName})`);
  const hasColumn = rows.some((row) => row.name === columnName);

  if (!hasColumn) {
    await db.execAsync(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
  }
}

export async function initializeWorkoutHistory() {
  if (!initializePromise) {
    initializePromise = initializeWorkoutHistoryTables();
  }

  return initializePromise;
}

async function initializeWorkoutHistoryTables() {
  const db = await getDatabase();

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS completed_workouts (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NOT NULL DEFAULT 'guest',
      remote_id TEXT,
      training_day_id TEXT NOT NULL,
      training_day_title TEXT NOT NULL,
      completed_at TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL,
      total_sets INTEGER NOT NULL,
      completed_sets INTEGER NOT NULL,
      total_volume_kg REAL NOT NULL,
      exercise_count INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS completed_workout_exercises (
      id TEXT PRIMARY KEY NOT NULL,
      remote_id TEXT,
      workout_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      name TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      planned_sets INTEGER NOT NULL,
      completed_sets INTEGER NOT NULL,
      volume_kg REAL NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (workout_id) REFERENCES completed_workouts (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS completed_workout_sets (
      id TEXT PRIMARY KEY NOT NULL,
      remote_id TEXT,
      workout_exercise_id TEXT NOT NULL,
      set_index INTEGER NOT NULL,
      weight_kg REAL NOT NULL,
      reps INTEGER NOT NULL,
      completed INTEGER NOT NULL,
      FOREIGN KEY (workout_exercise_id) REFERENCES completed_workout_exercises (id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS body_weight_entries (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NOT NULL DEFAULT 'guest',
      remote_id TEXT,
      weight_kg REAL NOT NULL,
      recorded_at TEXT NOT NULL,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS exercise_performance (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NOT NULL DEFAULT 'guest',
      workout_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      pattern TEXT NOT NULL,
      completed_at TEXT NOT NULL,
      planned_sets INTEGER NOT NULL,
      completed_sets INTEGER NOT NULL,
      completion_ratio REAL NOT NULL,
      performance_score INTEGER NOT NULL,
      current_weight_kg REAL NOT NULL,
      next_weight_kg REAL NOT NULL,
      estimated_1rm_kg REAL,
      recommendation TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS strength_profiles (
      owner_id TEXT NOT NULL,
      pattern TEXT NOT NULL,
      estimated_1rm_kg REAL NOT NULL,
      confidence REAL NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (owner_id, pattern)
    );

    CREATE TABLE IF NOT EXISTS workout_adjustments (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NOT NULL DEFAULT 'guest',
      workout_id TEXT NOT NULL,
      adjustment_type TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      exercise_name TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      detail TEXT,
      created_at TEXT NOT NULL
    );
  `);

  await ensureColumn('completed_workouts', 'remote_id', 'TEXT');
  await ensureColumn('completed_workouts', 'owner_id', `TEXT NOT NULL DEFAULT '${GUEST_OWNER_ID}'`);
  await ensureColumn('completed_workout_exercises', 'remote_id', 'TEXT');
  await ensureColumn('completed_workout_exercises', 'position', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn('completed_workout_sets', 'remote_id', 'TEXT');
  await ensureColumn('body_weight_entries', 'remote_id', 'TEXT');
  await ensureColumn('body_weight_entries', 'owner_id', `TEXT NOT NULL DEFAULT '${GUEST_OWNER_ID}'`);
}

export async function saveCompletedWorkout({ day, completedSets, durationSeconds, athleteLevel = 'beginner', adjustments = [] }: SaveCompletedWorkoutInput, ownerId?: string | null) {
  await initializeWorkoutHistory();

  const db = await getDatabase();
  const resolvedOwnerId = getLocalOwnerId(ownerId);
  const workoutId = createWorkoutId();
  const completedAt = new Date().toISOString();
  const totalSets = day.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const completedSetsCount = Object.values(completedSets).filter(Boolean).length;
  const totalVolumeKg = day.exercises.reduce((sum, exercise) => {
    const exerciseVolume = exercise.sets.reduce((exerciseSum, set, setIndex) => {
      return completedSets[getSetKey(exercise.id, setIndex)] ? exerciseSum + set.weightKg * set.reps : exerciseSum;
    }, 0);

    return sum + exerciseVolume;
  }, 0);

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO completed_workouts (
        id,
        owner_id,
        remote_id,
        training_day_id,
        training_day_title,
        completed_at,
        duration_seconds,
        total_sets,
        completed_sets,
        total_volume_kg,
        exercise_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      workoutId,
      resolvedOwnerId,
      null,
      day.id,
      day.title,
      completedAt,
      durationSeconds,
      totalSets,
      completedSetsCount,
      totalVolumeKg,
      day.exercises.length,
    );

    for (const [exerciseIndex, exercise] of day.exercises.entries()) {
      const completedExerciseSets = exercise.sets.filter((_, setIndex) => completedSets[getSetKey(exercise.id, setIndex)]).length;
      const exerciseVolume = exercise.sets.reduce((sum, set, setIndex) => {
        return completedSets[getSetKey(exercise.id, setIndex)] ? sum + set.weightKg * set.reps : sum;
      }, 0);
      const workoutExerciseId = `${workoutId}-${exercise.id}-${exerciseIndex}`;
      const performance = analyzeExercisePerformance({ exercise, completedSets: completedExerciseSets }, athleteLevel);
      const currentWeight = exercise.sets.find((set) => set.weightKg > 0)?.weightKg ?? 0;

      await db.runAsync(
        `INSERT INTO completed_workout_exercises (
          id,
          remote_id,
          workout_id,
          exercise_id,
          name,
          muscle_group,
          planned_sets,
          completed_sets,
          volume_kg,
          position
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        workoutExerciseId,
        null,
        workoutId,
        exercise.id,
        exercise.name,
        exercise.muscleGroup,
        exercise.sets.length,
        completedExerciseSets,
        exerciseVolume,
        exerciseIndex,
      );

      for (const [setIndex, set] of exercise.sets.entries()) {
        const completed = completedSets[getSetKey(exercise.id, setIndex)] ? 1 : 0;

        await db.runAsync(
          `INSERT INTO completed_workout_sets (
            id,
            remote_id,
            workout_exercise_id,
            set_index,
            weight_kg,
            reps,
            completed
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          `${workoutExerciseId}-set-${setIndex}`,
          null,
          workoutExerciseId,
          setIndex + 1,
          set.weightKg,
          set.reps,
          completed,
        );
      }

      await db.runAsync(
        `INSERT INTO exercise_performance (
          id,
          owner_id,
          workout_id,
          exercise_id,
          pattern,
          completed_at,
          planned_sets,
          completed_sets,
          completion_ratio,
          performance_score,
          current_weight_kg,
          next_weight_kg,
          estimated_1rm_kg,
          recommendation
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        `${workoutExerciseId}-performance`,
        resolvedOwnerId,
        workoutId,
        exercise.id,
        performance.pattern,
        completedAt,
        exercise.sets.length,
        completedExerciseSets,
        performance.completionRatio,
        performance.performanceScore,
        currentWeight,
        performance.nextWeightKg,
        performance.estimatedOneRepMax,
        performance.recommendation,
      );

      if (performance.estimatedOneRepMax && performance.estimatedOneRepMax > 0) {
        await upsertStrengthProfile(resolvedOwnerId, performance.pattern, performance.estimatedOneRepMax, completedAt);
      }
    }

    for (const [adjustmentIndex, adjustment] of adjustments.entries()) {
      await db.runAsync(
        `INSERT INTO workout_adjustments (
          id,
          owner_id,
          workout_id,
          adjustment_type,
          exercise_id,
          exercise_name,
          muscle_group,
          detail,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        `${workoutId}-adjustment-${adjustmentIndex}`,
        resolvedOwnerId,
        workoutId,
        adjustment.type,
        adjustment.exerciseId,
        adjustment.exerciseName,
        adjustment.muscleGroup,
        adjustment.detail ?? null,
        completedAt,
      );
    }
  });

  return workoutId;
}

export async function saveAndSyncCompletedWorkout(input: SaveCompletedWorkoutInput, userId?: string | null) {
  const workoutId = await saveCompletedWorkout(input, userId);

  if (!userId) {
    return workoutId;
  }

  try {
    const snapshot = await getCompletedWorkoutSnapshot(workoutId);

    if (snapshot) {
      await syncCompletedWorkoutSnapshot(snapshot, userId);
    }
  } catch (error) {
    console.warn('Failed to sync completed workout', error);
  }

  return workoutId;
}

export async function loadWorkoutPerformanceInsights(workoutId: string, ownerId?: string | null): Promise<WorkoutPerformanceInsight[]> {
  await initializeWorkoutHistory();

  const db = await getDatabase();
  const rows = await db.getAllAsync<PerformanceInsightRow>(
    `SELECT
       ep.exercise_id,
       cwe.name as exercise_name,
       cwe.muscle_group,
       ep.planned_sets,
       ep.completed_sets,
       ep.performance_score,
       ep.current_weight_kg,
       ep.next_weight_kg,
       ep.estimated_1rm_kg,
       ep.recommendation
     FROM exercise_performance ep
     JOIN completed_workout_exercises cwe
       ON cwe.workout_id = ep.workout_id
      AND cwe.exercise_id = ep.exercise_id
     WHERE ep.workout_id = ?
       AND ep.owner_id = ?
     ORDER BY cwe.position ASC`,
    workoutId,
    getLocalOwnerId(ownerId),
  );

  return rows.map((row) => ({
    exerciseId: row.exercise_id,
    exerciseName: row.exercise_name,
    muscleGroup: row.muscle_group,
    plannedSets: row.planned_sets,
    completedSets: row.completed_sets,
    performanceScore: row.performance_score,
    currentWeightKg: row.current_weight_kg,
    nextWeightKg: row.next_weight_kg,
    estimatedOneRepMaxKg: row.estimated_1rm_kg,
    recommendation: row.recommendation,
  }));
}

export async function loadWorkoutAdjustmentInsights(workoutId: string, ownerId?: string | null): Promise<WorkoutAdjustmentInsight[]> {
  await initializeWorkoutHistory();

  const db = await getDatabase();
  const rows = await db.getAllAsync<WorkoutAdjustmentRow>(
    `SELECT id, adjustment_type, exercise_id, exercise_name, muscle_group, detail
     FROM workout_adjustments
     WHERE workout_id = ?
       AND owner_id = ?
     ORDER BY id ASC`,
    workoutId,
    getLocalOwnerId(ownerId),
  );

  return rows.map((row) => ({
    id: row.id,
    type: row.adjustment_type,
    exerciseId: row.exercise_id,
    exerciseName: row.exercise_name,
    muscleGroup: row.muscle_group,
    detail: row.detail ?? undefined,
  }));
}

export async function loadExerciseProgressionWeights(exerciseIds: string[], ownerId?: string | null) {
  await initializeWorkoutHistory();

  if (!exerciseIds.length) {
    return new Map<string, number>();
  }

  const db = await getDatabase();
  const resolvedOwnerId = getLocalOwnerId(ownerId);
  const placeholders = exerciseIds.map(() => '?').join(', ');
  const rows = await db.getAllAsync<ExerciseProgressionRow>(
    `SELECT exercise_id, next_weight_kg
     FROM exercise_performance
     WHERE owner_id = ?
       AND exercise_id IN (${placeholders})
       AND completed_at IN (
         SELECT MAX(completed_at)
         FROM exercise_performance latest
         WHERE latest.owner_id = exercise_performance.owner_id
           AND latest.exercise_id = exercise_performance.exercise_id
         GROUP BY exercise_id
       )`,
    resolvedOwnerId,
    ...exerciseIds,
  );

  return new Map(rows.map((row) => [row.exercise_id, row.next_weight_kg]));
}

export async function loadStrengthProfiles(ownerId?: string | null): Promise<StrengthProfileMap> {
  await initializeWorkoutHistory();

  const db = await getDatabase();
  const rows = await db.getAllAsync<StrengthProfileRow>(
    'SELECT pattern, estimated_1rm_kg, confidence FROM strength_profiles WHERE owner_id = ?',
    getLocalOwnerId(ownerId),
  );

  return rows.reduce<StrengthProfileMap>((profiles, row) => {
    profiles[row.pattern] = {
      estimatedOneRepMax: row.estimated_1rm_kg,
      confidence: row.confidence,
    };

    return profiles;
  }, {});
}

async function upsertStrengthProfile(ownerId: string, pattern: string, estimatedOneRepMax: number, updatedAt: string) {
  const db = await getDatabase();
  const current = await db.getFirstAsync<{ estimated_1rm_kg: number; confidence: number }>(
    'SELECT estimated_1rm_kg, confidence FROM strength_profiles WHERE owner_id = ? AND pattern = ? LIMIT 1',
    ownerId,
    pattern,
  );
  const nextOneRepMax = current ? current.estimated_1rm_kg * 0.7 + estimatedOneRepMax * 0.3 : estimatedOneRepMax;
  const nextConfidence = Math.min(1, (current?.confidence ?? 0) + 0.15);

  await db.runAsync(
    `INSERT INTO strength_profiles (owner_id, pattern, estimated_1rm_kg, confidence, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(owner_id, pattern) DO UPDATE SET
       estimated_1rm_kg = excluded.estimated_1rm_kg,
       confidence = excluded.confidence,
       updated_at = excluded.updated_at`,
    ownerId,
    pattern,
    nextOneRepMax,
    nextConfidence,
    updatedAt,
  );
}

export async function saveBodyWeightEntry(weightKg: number, note?: string, ownerId?: string | null) {
  await initializeWorkoutHistory();

  const db = await getDatabase();
  const id = createWeightEntryId();
  const resolvedOwnerId = getLocalOwnerId(ownerId);

  await db.runAsync(
    'INSERT INTO body_weight_entries (id, owner_id, remote_id, weight_kg, recorded_at, note) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    resolvedOwnerId,
    null,
    weightKg,
    new Date().toISOString(),
    note?.trim() || null,
  );

  return id;
}

export async function saveAndSyncBodyWeightEntry(weightKg: number, note?: string, userId?: string | null) {
  const id = await saveBodyWeightEntry(weightKg, note, userId);

  if (!userId) {
    return id;
  }

  try {
    const db = await getDatabase();
    const rows = await db.getAllAsync<WeightRow>(
      'SELECT id, owner_id, remote_id, weight_kg, recorded_at, note FROM body_weight_entries WHERE id = ? AND owner_id = ? LIMIT 1',
      id,
      getLocalOwnerId(userId),
    );

    if (rows[0]) {
      await syncBodyWeightRow(rows[0], userId);
    }
  } catch (error) {
    console.warn('Failed to sync body weight entry', error);
  }

  return id;
}

export async function syncWorkoutHistory(userId?: string | null) {
  await initializeWorkoutHistory();

  if (!userId) {
    return;
  }

  try {
    await syncUnsyncedCompletedWorkouts(userId);
    await pullRemoteCompletedWorkouts(userId);
    await syncUnsyncedBodyWeights(userId);
    await pullRemoteBodyWeights(userId);
  } catch (error) {
    console.warn('Failed to sync workout history', error);
  }
}

export async function getWorkoutReport(ownerId?: string | null): Promise<WorkoutReport> {
  await initializeWorkoutHistory();
  const resolvedOwnerId = getLocalOwnerId(ownerId);

  const [summary, recentWorkouts, allWorkouts, weekMuscles, monthMuscles, allMuscles, strengthProfiles, weightEntries] = await Promise.all([
    getSummary(resolvedOwnerId),
    getRecentWorkouts(3, resolvedOwnerId),
    getRecentWorkouts(60, resolvedOwnerId),
    getMuscleFrequency('week', resolvedOwnerId),
    getMuscleFrequency('month', resolvedOwnerId),
    getMuscleFrequency('all', resolvedOwnerId),
    getStrengthProfileSummaries(resolvedOwnerId),
    getBodyWeightEntries(resolvedOwnerId),
  ]);

  return {
    summary,
    muscleFrequency: {
      week: weekMuscles,
      month: monthMuscles,
      all: allMuscles,
    },
    recentWorkouts,
    allWorkouts,
    calendarDays: buildCalendarDays(allWorkouts),
    strengthProfiles,
    weightEntries,
    weightPoints: weightEntries.length ? weightEntries.map((entry) => entry.weightKg) : FALLBACK_WEIGHT_POINTS,
  };
}

async function getStrengthProfileSummaries(ownerId: string): Promise<StrengthProfileSummary[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<Required<StrengthProfileRow>>(
    `SELECT pattern, estimated_1rm_kg, confidence, updated_at
     FROM strength_profiles
     WHERE owner_id = ?
     ORDER BY updated_at DESC`,
    ownerId,
  );

  return rows.map((row) => ({
    pattern: row.pattern,
    label: formatStrengthPattern(row.pattern),
    estimatedOneRepMaxKg: row.estimated_1rm_kg,
    confidence: row.confidence,
    updatedAt: row.updated_at,
  }));
}

function formatStrengthPattern(pattern: string) {
  const labels: Record<string, string> = {
    arms: 'Руки',
    bench: 'Жим',
    cardio: 'Кардио',
    core: 'Корпус',
    deadlift: 'Тяга',
    general: 'Общая сила',
    pull: 'Спина',
    shoulder_press: 'Плечи',
    squat: 'Присед',
  };

  return labels[pattern] ?? pattern;
}

export async function getWorkoutDetail(workoutId: string): Promise<WorkoutDetail | null> {
  await initializeWorkoutHistory();

  const snapshot = await getCompletedWorkoutSnapshot(workoutId);

  if (!snapshot) {
    return null;
  }

  return {
    ...mapWorkoutRow(snapshot),
    exercises: snapshot.exercises.map((exercise) => ({
      id: exercise.exercise_id,
      name: exercise.name,
      muscleGroup: exercise.muscle_group,
      plannedSets: exercise.planned_sets,
      completedSets: exercise.completed_sets,
      volumeKg: exercise.volume_kg,
      sets: exercise.sets.map((set) => ({
        setIndex: set.set_index,
        weightKg: set.weight_kg,
        reps: set.reps,
        completed: Boolean(set.completed),
      })),
    })),
  };
}

async function getCompletedWorkoutSnapshot(workoutId: string): Promise<CompletedWorkoutSnapshot | null> {
  const db = await getDatabase();
  const workoutRows = await db.getAllAsync<WorkoutRow>(
    `SELECT
      id,
      owner_id,
      remote_id,
      training_day_id,
      training_day_title,
      completed_at,
      duration_seconds,
      total_volume_kg,
      completed_sets,
      total_sets,
      exercise_count
    FROM completed_workouts
    WHERE id = ?
    LIMIT 1`,
    workoutId,
  );
  const workout = workoutRows[0];

  if (!workout) {
    return null;
  }

  const exerciseRows = await db.getAllAsync<WorkoutExerciseRow>(
    `SELECT
      id,
      remote_id,
      workout_id,
      exercise_id,
      name,
      muscle_group,
      planned_sets,
      completed_sets,
      volume_kg,
      position
    FROM completed_workout_exercises
    WHERE workout_id = ?
    ORDER BY position ASC, rowid ASC`,
    workoutId,
  );
  const exercises: CompletedWorkoutSnapshot['exercises'] = [];

  for (const exercise of exerciseRows) {
    const sets = await db.getAllAsync<WorkoutSetRow>(
      `SELECT id, remote_id, workout_exercise_id, set_index, weight_kg, reps, completed
       FROM completed_workout_sets
       WHERE workout_exercise_id = ?
       ORDER BY set_index ASC`,
      exercise.id,
    );

    exercises.push({ ...exercise, sets });
  }

  return { ...workout, exercises };
}

async function getCompletedWorkoutSnapshots(ownerId: string): Promise<CompletedWorkoutSnapshot[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ id: string }>('SELECT id FROM completed_workouts WHERE owner_id = ? ORDER BY completed_at ASC', ownerId);
  const snapshots: CompletedWorkoutSnapshot[] = [];

  for (const row of rows) {
    const snapshot = await getCompletedWorkoutSnapshot(row.id);

    if (snapshot) {
      snapshots.push(snapshot);
    }
  }

  return snapshots;
}

async function syncUnsyncedCompletedWorkouts(userId: string) {
  const snapshots = await getCompletedWorkoutSnapshots(getLocalOwnerId(userId));

  for (const snapshot of snapshots) {
    if (!snapshot.remote_id) {
      await syncCompletedWorkoutSnapshot(snapshot, userId);
    }
  }
}

async function syncCompletedWorkoutSnapshot(snapshot: CompletedWorkoutSnapshot, userId: string) {
  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('completed_workouts')
      .upsert(
        {
          id: snapshot.remote_id ?? undefined,
          local_id: snapshot.id,
          user_id: userId,
          training_day_id: snapshot.training_day_id,
          training_day_title: snapshot.training_day_title,
          completed_at: snapshot.completed_at,
          duration_seconds: snapshot.duration_seconds,
          total_sets: snapshot.total_sets,
          completed_sets: snapshot.completed_sets,
          total_volume_kg: snapshot.total_volume_kg,
          source: 'local',
          created_at: snapshot.completed_at,
          updated_at: snapshot.completed_at,
        },
        { onConflict: snapshot.remote_id ? 'id' : 'user_id,local_id' },
      )
      .select('id')
      .single(),
    'sync completed workout',
  );

  if (error) {
    throw error;
  }

  const remoteWorkoutId = data.id as string;
  const db = await getDatabase();
  await db.runAsync('UPDATE completed_workouts SET remote_id = ? WHERE id = ?', remoteWorkoutId, snapshot.id);

  await withSupabaseTimeout(supabase.from('completed_workout_exercises').delete().eq('workout_id', remoteWorkoutId), 'clear workout exercises');

  for (const exercise of snapshot.exercises) {
    const { data: exerciseData, error: exerciseError } = await withSupabaseTimeout(
      supabase
        .from('completed_workout_exercises')
        .insert({
          workout_id: remoteWorkoutId,
          exercise_id: exercise.exercise_id,
          exercise_name: exercise.name,
          muscle_group: exercise.muscle_group,
          planned_sets: exercise.planned_sets,
          completed_sets: exercise.completed_sets,
          volume_kg: exercise.volume_kg,
          position: exercise.position,
        })
        .select('id')
        .single(),
      'sync workout exercise',
    );

    if (exerciseError) {
      throw exerciseError;
    }

    const remoteExerciseId = exerciseData.id as string;
    await db.runAsync('UPDATE completed_workout_exercises SET remote_id = ? WHERE id = ?', remoteExerciseId, exercise.id);

    if (exercise.sets.length) {
      const { data: setRows, error: setError } = await withSupabaseTimeout(
        supabase
          .from('completed_workout_sets')
          .insert(
            exercise.sets.map((set) => ({
              workout_exercise_id: remoteExerciseId,
              set_index: set.set_index,
              weight_kg: set.weight_kg,
              reps: set.reps,
              completed: Boolean(set.completed),
            })),
          )
          .select('id, set_index'),
        'sync workout sets',
      );

      if (setError) {
        throw setError;
      }

      for (const remoteSet of (setRows ?? []) as { id: string; set_index: number }[]) {
        const localSet = exercise.sets.find((set) => set.set_index === remoteSet.set_index);

        if (localSet) {
          await db.runAsync('UPDATE completed_workout_sets SET remote_id = ? WHERE id = ?', remoteSet.id, localSet.id);
        }
      }
    }
  }
}

async function pullRemoteCompletedWorkouts(userId: string) {
  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('completed_workouts')
      .select('id, local_id, training_day_id, training_day_title, completed_at, duration_seconds, total_sets, completed_sets, total_volume_kg, source, created_at, updated_at')
      .eq('user_id', userId)
      .order('completed_at', { ascending: true }),
    'pull completed workouts',
  );

  if (error) {
    throw error;
  }

  for (const remoteWorkout of (data ?? []) as RemoteWorkoutRow[]) {
    const exists = await hasLocalWorkout(remoteWorkout.local_id, remoteWorkout.id, getLocalOwnerId(userId));

    if (!exists) {
      await saveRemoteWorkoutLocally(remoteWorkout, getLocalOwnerId(userId));
    }
  }
}

async function hasLocalWorkout(localId: string | null, remoteId: string, ownerId: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ id: string }>(
    'SELECT id FROM completed_workouts WHERE owner_id = ? AND (id = ? OR remote_id = ?) LIMIT 1',
    ownerId,
    localId ?? '',
    remoteId,
  );

  return rows.length > 0;
}

async function saveRemoteWorkoutLocally(remoteWorkout: RemoteWorkoutRow, ownerId: string) {
  const db = await getDatabase();
  const localWorkoutId = remoteWorkout.local_id ?? `remote-workout-${remoteWorkout.id}`;

  const { data: remoteExercises, error: exercisesError } = await withSupabaseTimeout(
    supabase
      .from('completed_workout_exercises')
      .select('id, workout_id, exercise_id, exercise_name, muscle_group, planned_sets, completed_sets, volume_kg, position')
      .eq('workout_id', remoteWorkout.id)
      .order('position', { ascending: true }),
    'pull workout exercises',
  );

  if (exercisesError) {
    throw exercisesError;
  }

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO completed_workouts (
        id, owner_id, remote_id, training_day_id, training_day_title, completed_at, duration_seconds,
        total_sets, completed_sets, total_volume_kg, exercise_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        owner_id = excluded.owner_id,
        remote_id = excluded.remote_id,
        training_day_id = excluded.training_day_id,
        training_day_title = excluded.training_day_title,
        completed_at = excluded.completed_at,
        duration_seconds = excluded.duration_seconds,
        total_sets = excluded.total_sets,
        completed_sets = excluded.completed_sets,
        total_volume_kg = excluded.total_volume_kg,
        exercise_count = excluded.exercise_count`,
      localWorkoutId,
      ownerId,
      remoteWorkout.id,
      remoteWorkout.training_day_id ?? localWorkoutId,
      remoteWorkout.training_day_title,
      remoteWorkout.completed_at,
      remoteWorkout.duration_seconds,
      remoteWorkout.total_sets,
      remoteWorkout.completed_sets,
      remoteWorkout.total_volume_kg,
      remoteExercises?.length ?? 0,
    );
  });

  for (const remoteExercise of (remoteExercises ?? []) as RemoteExerciseRow[]) {
    const localExerciseId = `${localWorkoutId}-${remoteExercise.exercise_id}-${remoteExercise.position}`;

    await db.runAsync(
      `INSERT OR IGNORE INTO completed_workout_exercises (
        id, remote_id, workout_id, exercise_id, name, muscle_group, planned_sets, completed_sets, volume_kg, position
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      localExerciseId,
      remoteExercise.id,
      localWorkoutId,
      remoteExercise.exercise_id,
      remoteExercise.exercise_name,
      remoteExercise.muscle_group ?? 'Другое',
      remoteExercise.planned_sets,
      remoteExercise.completed_sets,
      remoteExercise.volume_kg,
      remoteExercise.position,
    );

    const { data: remoteSets, error: setsError } = await withSupabaseTimeout(
      supabase
        .from('completed_workout_sets')
        .select('id, workout_exercise_id, set_index, weight_kg, reps, completed')
        .eq('workout_exercise_id', remoteExercise.id)
        .order('set_index', { ascending: true }),
      'pull workout sets',
    );

    if (setsError) {
      throw setsError;
    }

    for (const remoteSet of (remoteSets ?? []) as RemoteSetRow[]) {
      await db.runAsync(
        `INSERT OR IGNORE INTO completed_workout_sets (
          id, remote_id, workout_exercise_id, set_index, weight_kg, reps, completed
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        `${localExerciseId}-set-${remoteSet.set_index}`,
        remoteSet.id,
        localExerciseId,
        remoteSet.set_index,
        remoteSet.weight_kg,
        remoteSet.reps,
        remoteSet.completed ? 1 : 0,
      );
    }
  }
}

async function syncUnsyncedBodyWeights(userId: string) {
  const db = await getDatabase();
  const ownerId = getLocalOwnerId(userId);
  const rows = await db.getAllAsync<WeightRow>(
    'SELECT id, owner_id, remote_id, weight_kg, recorded_at, note FROM body_weight_entries WHERE owner_id = ? AND remote_id IS NULL ORDER BY recorded_at ASC',
    ownerId,
  );

  for (const row of rows) {
    await syncBodyWeightRow(row, userId);
  }
}

async function syncBodyWeightRow(row: WeightRow, userId: string) {
  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('body_weight_entries')
      .upsert(
        {
          id: row.remote_id ?? undefined,
          local_id: row.id,
          user_id: userId,
          weight_kg: row.weight_kg,
          recorded_at: row.recorded_at,
          note: row.note,
          created_at: row.recorded_at,
          updated_at: row.recorded_at,
        },
        { onConflict: row.remote_id ? 'id' : 'user_id,local_id' },
      )
      .select('id')
      .single(),
    'sync body weight',
  );

  if (error) {
    throw error;
  }

  const db = await getDatabase();
  await db.runAsync('UPDATE body_weight_entries SET remote_id = ? WHERE id = ?', data.id as string, row.id);
}

async function pullRemoteBodyWeights(userId: string) {
  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('body_weight_entries')
      .select('id, local_id, weight_kg, recorded_at, note, created_at, updated_at')
      .eq('user_id', userId)
      .order('recorded_at', { ascending: true }),
    'pull body weight entries',
  );

  if (error) {
    throw error;
  }

  const db = await getDatabase();

  for (const row of (data ?? []) as RemoteWeightRow[]) {
    const localId = row.local_id ?? `remote-weight-${row.id}`;
    const exists = await db.getAllAsync<{ id: string }>(
      'SELECT id FROM body_weight_entries WHERE owner_id = ? AND (id = ? OR remote_id = ?) LIMIT 1',
      getLocalOwnerId(userId),
      localId,
      row.id,
    );

    if (exists.length) {
      continue;
    }

    await db.runAsync(
      `INSERT INTO body_weight_entries (id, owner_id, remote_id, weight_kg, recorded_at, note)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         owner_id = excluded.owner_id,
         remote_id = excluded.remote_id,
         weight_kg = excluded.weight_kg,
         recorded_at = excluded.recorded_at,
         note = excluded.note`,
      localId,
      getLocalOwnerId(userId),
      row.id,
      row.weight_kg,
      row.recorded_at,
      row.note,
    );
  }
}

async function getSummary(ownerId: string): Promise<WorkoutSummary> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    workouts: number | null;
    totalTimeSeconds: number | null;
    totalVolumeKg: number | null;
  }>(
    `SELECT
      COUNT(*) AS workouts,
      COALESCE(SUM(duration_seconds), 0) AS totalTimeSeconds,
      COALESCE(SUM(total_volume_kg), 0) AS totalVolumeKg
    FROM completed_workouts
    WHERE owner_id = ?`,
    ownerId,
  );
  const row = rows[0];

  return {
    workouts: row?.workouts ?? 0,
    totalTimeSeconds: row?.totalTimeSeconds ?? 0,
    totalVolumeKg: row?.totalVolumeKg ?? 0,
  };
}

async function getRecentWorkouts(limit: number, ownerId: string): Promise<RecentWorkout[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<WorkoutRow>(
    `SELECT
      id,
      owner_id,
      remote_id,
      training_day_id,
      training_day_title,
      completed_at,
      duration_seconds,
      total_volume_kg,
      completed_sets,
      total_sets,
      exercise_count
    FROM completed_workouts
    WHERE owner_id = ?
    ORDER BY completed_at DESC
    LIMIT ?`,
    ownerId,
    limit,
  );

  return rows.map(mapWorkoutRow);
}

async function getBodyWeightEntries(ownerId: string): Promise<BodyWeightEntry[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<WeightRow>(
    `SELECT id, owner_id, remote_id, weight_kg, recorded_at, note
     FROM body_weight_entries
     WHERE owner_id = ?
     ORDER BY recorded_at ASC
     LIMIT 30`,
    ownerId,
  );

  return rows.map((row) => ({
    id: row.id,
    weightKg: row.weight_kg,
    recordedAt: row.recorded_at,
    note: row.note,
  }));
}

async function getMuscleFrequency(period: ReportPeriod, ownerId: string): Promise<MuscleFrequency[]> {
  const db = await getDatabase();
  const whereClause = getPeriodWhereClause(period);
  const rows = await db.getAllAsync<MuscleRow>(
    `SELECT
      muscle_group,
      COUNT(*) AS value
    FROM completed_workout_exercises
    WHERE workout_id IN (${whereClause || 'SELECT id FROM completed_workouts WHERE owner_id = ?'})
    GROUP BY muscle_group
    ORDER BY value DESC`,
    ownerId,
  );
  const values = new Map(rows.map((row) => [row.muscle_group, row.value]));
  const labels = Array.from(new Set([...DEFAULT_MUSCLES, ...rows.map((row) => row.muscle_group)]));

  return labels.map((label) => ({
    label,
    value: values.get(label) ?? 0,
  }));
}

function getPeriodWhereClause(period: ReportPeriod) {
  if (period === 'all') {
    return 'SELECT id FROM completed_workouts WHERE owner_id = ?';
  }

  const days = period === 'week' ? 7 : 30;
  const date = new Date();
  date.setDate(date.getDate() - days);

  return `SELECT id FROM completed_workouts WHERE owner_id = ? AND completed_at >= '${date.toISOString()}'`;
}

function mapWorkoutRow(workout: WorkoutRow): RecentWorkout {
  return {
    id: workout.id,
    date: formatShortDate(workout.completed_at),
    isoDate: workout.completed_at,
    title: workout.training_day_title,
    result: `${workout.completed_sets}/${workout.total_sets} подходов · ${Math.round(workout.total_volume_kg)} кг`,
    durationSeconds: workout.duration_seconds,
    totalVolumeKg: workout.total_volume_kg,
    completedSets: workout.completed_sets,
    totalSets: workout.total_sets,
  };
}

function buildCalendarDays(workouts: RecentWorkout[]): WorkoutCalendarDay[] {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  return Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1;
    const date = new Date(year, month, day);
    const dateKey = toDateKey(date);
    const dayWorkouts = workouts.filter((workout) => toDateKey(new Date(workout.isoDate)) === dateKey);

    return {
      date: dateKey,
      day,
      hasWorkout: dayWorkouts.length > 0,
      workoutIds: dayWorkouts.map((workout) => workout.id),
    };
  });
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(value));
}


