import type { TrainingCycleDay } from '@/data/training-cycle';

export type ReportPeriod = 'week' | 'month' | 'all';

export type CompletedSetMap = Record<string, boolean>;

export type SaveCompletedWorkoutInput = {
  day: TrainingCycleDay;
  completedSets: CompletedSetMap;
  durationSeconds: number;
  athleteLevel?: 'beginner' | 'intermediate' | 'advanced';
  adjustments?: WorkoutAdjustmentInput[];
};

export type WorkoutAdjustmentType = 'removed_exercise' | 'replaced_exercise' | 'added_set';

export type WorkoutAdjustmentInput = {
  type: WorkoutAdjustmentType;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  detail?: string;
};

export type WorkoutSummary = {
  workouts: number;
  totalTimeSeconds: number;
  totalVolumeKg: number;
};

export type MuscleFrequency = {
  label: string;
  value: number;
};

export type RecentWorkout = {
  id: string;
  date: string;
  isoDate: string;
  title: string;
  result: string;
  durationSeconds: number;
  totalVolumeKg: number;
  completedSets: number;
  totalSets: number;
};

export type WorkoutCalendarDay = {
  date: string;
  day: number;
  hasWorkout: boolean;
  workoutIds: string[];
};

export type BodyWeightEntry = {
  id: string;
  weightKg: number;
  recordedAt: string;
  note: string | null;
};

export type WorkoutExerciseDetail = {
  id: string;
  name: string;
  muscleGroup: string;
  plannedSets: number;
  completedSets: number;
  volumeKg: number;
  sets: {
    setIndex: number;
    weightKg: number;
    reps: number;
    completed: boolean;
  }[];
};

export type WorkoutDetail = RecentWorkout & {
  exercises: WorkoutExerciseDetail[];
};

export type WorkoutPerformanceInsight = {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  plannedSets: number;
  completedSets: number;
  performanceScore: number;
  currentWeightKg: number;
  nextWeightKg: number;
  estimatedOneRepMaxKg: number | null;
  recommendation: 'increase' | 'repeat' | 'decrease';
};

export type WorkoutAdjustmentInsight = WorkoutAdjustmentInput & {
  id: string;
};

export type StrengthProfileSummary = {
  pattern: string;
  label: string;
  estimatedOneRepMaxKg: number;
  confidence: number;
  updatedAt: string;
};

export type WorkoutReport = {
  summary: WorkoutSummary;
  muscleFrequency: Record<ReportPeriod, MuscleFrequency[]>;
  recentWorkouts: RecentWorkout[];
  allWorkouts: RecentWorkout[];
  calendarDays: WorkoutCalendarDay[];
  strengthProfiles: StrengthProfileSummary[];
  weightEntries: BodyWeightEntry[];
  weightPoints: number[];
};
