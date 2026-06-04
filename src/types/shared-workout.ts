import type { CustomWorkoutExercise } from '@/types/custom-workout';

export type SharedWorkoutKind = 'single_workout' | 'training_plan';

export type SharedWorkout = {
  id: string;
  ownerId: string;
  title: string;
  description: string | null;
  kind: SharedWorkoutKind;
  exercises: CustomWorkoutExercise[];
  goal: string | null;
  level: string | null;
  place: string | null;
  likesCount: number;
  downloadsCount: number;
  createdAt: string;
  updatedAt: string;
  isFavorite: boolean;
};
