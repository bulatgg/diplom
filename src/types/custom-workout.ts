export type CustomWorkoutSet = {
  id: string;
  weightKg: string;
  reps: string;
};

export type CustomWorkoutExercise = {
  exerciseId: string;
  sets: CustomWorkoutSet[];
};

export type CustomWorkoutSource = 'local' | 'favorite' | 'shared';

export type CustomWorkout = {
  id: string;
  ownerId: string;
  remoteId: string | null;
  title: string;
  exercises: CustomWorkoutExercise[];
  source: CustomWorkoutSource;
  createdAt: string;
  updatedAt: string;
};

export type SaveCustomWorkoutInput = {
  id?: string;
  remoteId?: string | null;
  title: string;
  exercises: CustomWorkoutExercise[];
  source?: CustomWorkoutSource;
};
