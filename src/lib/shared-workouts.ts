import { supabase } from '@/lib/supabase';
import type { CustomWorkout } from '@/types/custom-workout';
import type { SharedWorkout, SharedWorkoutKind } from '@/types/shared-workout';

const SUPABASE_TIMEOUT_MS = 20000;

type SharedWorkoutRow = {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  payload_json: {
    kind?: SharedWorkoutKind;
    exercises?: SharedWorkout['exercises'];
  } | null;
  goal: string | null;
  level: string | null;
  place: string | null;
  likes_count: number;
  downloads_count: number;
  created_at: string;
  updated_at: string;
};

type FavoriteWorkoutRow = {
  shared_workout_id: string;
};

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

export async function loadSharedWorkoutCatalog(userId?: string | null) {
  const favoriteIds = userId ? await loadFavoriteIds(userId) : new Set<string>();

  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('shared_workouts')
      .select('id, owner_id, title, description, payload_json, goal, level, place, likes_count, downloads_count, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(50),
    'load shared workout catalog',
  );

  if (error) {
    throw error;
  }

  return ((data ?? []) as SharedWorkoutRow[]).map((row) => mapSharedWorkoutRow(row, favoriteIds));
}

export async function loadFavoriteSharedWorkouts(userId: string) {
  const favoriteIds = await loadFavoriteIds(userId);

  if (!favoriteIds.size) {
    return [];
  }

  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('shared_workouts')
      .select('id, owner_id, title, description, payload_json, goal, level, place, likes_count, downloads_count, created_at, updated_at')
      .in('id', [...favoriteIds])
      .order('created_at', { ascending: false }),
    'load favorite shared workouts',
  );

  if (error) {
    throw error;
  }

  return ((data ?? []) as SharedWorkoutRow[]).map((row) => mapSharedWorkoutRow(row, favoriteIds));
}

export async function publishCustomWorkout(workout: CustomWorkout, userId: string) {
  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('shared_workouts')
      .insert({
        owner_id: userId,
        custom_workout_id: workout.remoteId,
        title: workout.title,
        description: 'Пользовательская тренировка из конструктора Sport Mentor.',
        payload_json: {
          kind: 'single_workout',
          exercises: workout.exercises,
        },
      })
      .select('id, owner_id, title, description, payload_json, goal, level, place, likes_count, downloads_count, created_at, updated_at')
      .single(),
    'publish custom workout',
  );

  if (error) {
    throw error;
  }

  return mapSharedWorkoutRow(data as SharedWorkoutRow, new Set());
}

export async function addFavoriteSharedWorkout(userId: string, sharedWorkoutId: string) {
  const { error } = await withSupabaseTimeout(
    supabase.from('favorite_workouts').upsert(
      {
        user_id: userId,
        shared_workout_id: sharedWorkoutId,
      },
      { onConflict: 'user_id,shared_workout_id' },
    ),
    'add favorite shared workout',
  );

  if (error) {
    throw error;
  }
}

export async function removeFavoriteSharedWorkout(userId: string, sharedWorkoutId: string) {
  const { error } = await withSupabaseTimeout(
    supabase.from('favorite_workouts').delete().eq('user_id', userId).eq('shared_workout_id', sharedWorkoutId),
    'remove favorite shared workout',
  );

  if (error) {
    throw error;
  }
}

async function loadFavoriteIds(userId: string) {
  const { data, error } = await withSupabaseTimeout(
    supabase.from('favorite_workouts').select('shared_workout_id').eq('user_id', userId),
    'load favorite ids',
  );

  if (error) {
    throw error;
  }

  return new Set(((data ?? []) as FavoriteWorkoutRow[]).map((row) => row.shared_workout_id));
}

function mapSharedWorkoutRow(row: SharedWorkoutRow, favoriteIds: Set<string>): SharedWorkout {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    description: row.description,
    kind: row.payload_json?.kind ?? 'single_workout',
    exercises: row.payload_json?.exercises ?? [],
    goal: row.goal,
    level: row.level,
    place: row.place,
    likesCount: row.likes_count,
    downloadsCount: row.downloads_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isFavorite: favoriteIds.has(row.id),
  };
}
