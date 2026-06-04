import { getLocalDatabase } from '@/lib/local-database';
import { supabase } from '@/lib/supabase';
import type { CustomWorkout, SaveCustomWorkoutInput } from '@/types/custom-workout';

const LOCAL_SOURCE = 'local';
const GUEST_OWNER_ID = 'guest';
const SUPABASE_TIMEOUT_MS = 20000;

let initializePromise: Promise<void> | undefined;

type CustomWorkoutRow = {
  id: string;
  owner_id: string;
  remote_id: string | null;
  title: string;
  payload_json: string;
  source: CustomWorkout['source'];
  created_at: string;
  updated_at: string;
};

type RemoteCustomWorkoutRow = {
  id: string;
  local_id: string | null;
  title: string;
  payload_json: {
    exercises?: CustomWorkout['exercises'];
  } | null;
  source: CustomWorkout['source'];
  created_at: string;
  updated_at: string;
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

const getDatabase = getLocalDatabase;

async function initializeCustomWorkouts() {
  if (!initializePromise) {
    initializePromise = initializeCustomWorkoutTables();
  }

  return initializePromise;
}

async function initializeCustomWorkoutTables() {
  const db = await getDatabase();

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS custom_workouts (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NOT NULL DEFAULT 'guest',
      remote_id TEXT,
      title TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'local',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  await ensureColumn('custom_workouts', 'remote_id', 'TEXT');
  await ensureColumn('custom_workouts', 'owner_id', `TEXT NOT NULL DEFAULT '${GUEST_OWNER_ID}'`);
}

async function ensureColumn(tableName: string, columnName: string, columnDefinition: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tableName})`);
  const hasColumn = rows.some((row) => row.name === columnName);

  if (!hasColumn) {
    await db.execAsync(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
  }
}

export async function loadLocalCustomWorkouts(ownerId?: string | null) {
  await initializeCustomWorkouts();

  const db = await getDatabase();
  const resolvedOwnerId = getLocalOwnerId(ownerId);
  const rows = await db.getAllAsync<CustomWorkoutRow>(
    `SELECT id, owner_id, remote_id, title, payload_json, source, created_at, updated_at
     FROM custom_workouts
     WHERE source = ? AND owner_id = ?
     ORDER BY updated_at DESC`,
    LOCAL_SOURCE,
    resolvedOwnerId,
  );

  return rows.map(mapWorkoutRow).filter(Boolean) as CustomWorkout[];
}

export async function loadLocalCustomWorkout(workoutId: string, ownerId?: string | null) {
  await initializeCustomWorkouts();

  const db = await getDatabase();
  const resolvedOwnerId = getLocalOwnerId(ownerId);
  const rows = await db.getAllAsync<CustomWorkoutRow>(
    `SELECT id, owner_id, remote_id, title, payload_json, source, created_at, updated_at
     FROM custom_workouts
     WHERE id = ? AND source = ? AND owner_id = ?
     LIMIT 1`,
    workoutId,
    LOCAL_SOURCE,
    resolvedOwnerId,
  );

  return rows[0] ? mapWorkoutRow(rows[0]) : null;
}

export async function saveLocalCustomWorkout(input: SaveCustomWorkoutInput, ownerId?: string | null) {
  await initializeCustomWorkouts();

  const now = new Date().toISOString();
  const id = input.id ?? `custom-workout-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const resolvedOwnerId = getLocalOwnerId(ownerId);

  return persistLocalCustomWorkout({
    id,
    ownerId: resolvedOwnerId,
    remoteId: input.remoteId ?? null,
    title: input.title,
    exercises: input.exercises,
    source: input.source ?? LOCAL_SOURCE,
    createdAt: now,
    updatedAt: now,
  });
}

export async function saveAndSyncCustomWorkout(input: SaveCustomWorkoutInput, userId?: string | null) {
  const savedWorkout = await saveLocalCustomWorkout(input, userId);

  if (!userId) {
    return savedWorkout;
  }

  try {
    return await upsertRemoteCustomWorkout(savedWorkout, userId);
  } catch (error) {
    console.warn('Failed to sync custom workout', error);
    return savedWorkout;
  }
}

export async function deleteLocalCustomWorkout(workoutId: string, ownerId?: string | null) {
  await initializeCustomWorkouts();

  const db = await getDatabase();
  await db.runAsync('DELETE FROM custom_workouts WHERE id = ? AND source = ? AND owner_id = ?', workoutId, LOCAL_SOURCE, getLocalOwnerId(ownerId));
}

export async function deleteAndSyncCustomWorkout(workout: CustomWorkout, userId?: string | null) {
  await deleteLocalCustomWorkout(workout.id, userId);

  if (!userId || !workout.remoteId) {
    return;
  }

  const { error } = await withSupabaseTimeout(
    supabase.from('custom_workouts').delete().eq('id', workout.remoteId).eq('user_id', userId),
    'delete custom workout',
  );

  if (error) {
    console.warn('Failed to delete remote custom workout', error);
  }
}

export async function syncLocalCustomWorkouts(userId?: string | null) {
  const localWorkouts = await loadLocalCustomWorkouts(userId);

  if (!userId) {
    return localWorkouts;
  }

  try {
    const { data, error } = await withSupabaseTimeout(
      supabase
        .from('custom_workouts')
        .select('id, local_id, title, payload_json, source, created_at, updated_at')
        .eq('user_id', userId)
        .eq('source', LOCAL_SOURCE),
      'load custom workouts',
    );

    if (error) {
      throw error;
    }

    let mergedWorkouts = [...localWorkouts];
    const remoteWorkouts = ((data ?? []) as RemoteCustomWorkoutRow[]).map(mapRemoteWorkoutRow).filter(Boolean) as CustomWorkout[];

    for (const localWorkout of localWorkouts) {
      const remoteMatch = remoteWorkouts.find((remoteWorkout) => remoteWorkout.id === localWorkout.id || remoteWorkout.remoteId === localWorkout.remoteId);

      if (!remoteMatch) {
        const syncedWorkout = await upsertRemoteCustomWorkout({ ...localWorkout, remoteId: null }, userId);
        mergedWorkouts = replaceWorkout(mergedWorkouts, syncedWorkout);
        continue;
      }

      const localIsNewer = new Date(localWorkout.updatedAt).getTime() >= new Date(remoteMatch.updatedAt).getTime();
      const mergedWorkout = localIsNewer
        ? await upsertRemoteCustomWorkout(localWorkout, userId)
        : await persistLocalCustomWorkout({ ...remoteMatch, ownerId: getLocalOwnerId(userId) });
      mergedWorkouts = replaceWorkout(mergedWorkouts, mergedWorkout);
    }

    for (const remoteWorkout of remoteWorkouts) {
      const localMatch = mergedWorkouts.find((localWorkout) => localWorkout.id === remoteWorkout.id || localWorkout.remoteId === remoteWorkout.remoteId);

      if (!localMatch) {
        const savedRemoteWorkout = await persistLocalCustomWorkout({ ...remoteWorkout, ownerId: getLocalOwnerId(userId) });
        mergedWorkouts = replaceWorkout(mergedWorkouts, savedRemoteWorkout);
      }
    }

    return mergedWorkouts.sort((first, second) => new Date(second.updatedAt).getTime() - new Date(first.updatedAt).getTime());
  } catch (error) {
    console.warn('Failed to sync local custom workouts', error);
    return localWorkouts;
  }
}

async function persistLocalCustomWorkout(workout: CustomWorkout) {
  await initializeCustomWorkouts();

  const db = await getDatabase();
  const payload = JSON.stringify({ exercises: workout.exercises });

  await db.runAsync(
    `INSERT INTO custom_workouts (id, owner_id, remote_id, title, payload_json, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       owner_id = excluded.owner_id,
       remote_id = excluded.remote_id,
       title = excluded.title,
       payload_json = excluded.payload_json,
       source = excluded.source,
       updated_at = excluded.updated_at`,
    workout.id,
    workout.ownerId,
    workout.remoteId,
    workout.title,
    payload,
    workout.source,
    workout.createdAt,
    workout.updatedAt,
  );

  return workout;
}

async function upsertRemoteCustomWorkout(workout: CustomWorkout, userId: string) {
  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('custom_workouts')
      .upsert(
        {
          id: workout.remoteId ?? undefined,
          local_id: workout.id,
          user_id: userId,
          title: workout.title,
          payload_json: { exercises: workout.exercises },
          source: workout.source,
          is_public: false,
          created_at: workout.createdAt,
          updated_at: workout.updatedAt,
        },
        { onConflict: workout.remoteId ? 'id' : 'user_id,local_id' },
      )
      .select('id, local_id, title, payload_json, source, created_at, updated_at')
      .single(),
    'save custom workout',
  );

  if (error) {
    if (workout.remoteId && isRowLevelSecurityError(error)) {
      return upsertRemoteCustomWorkout({ ...workout, remoteId: null }, userId);
    }

    throw error;
  }

  const remoteWorkout = mapRemoteWorkoutRow(data as RemoteCustomWorkoutRow);

  if (!remoteWorkout) {
    return workout;
  }

  return persistLocalCustomWorkout({ ...remoteWorkout, ownerId: getLocalOwnerId(userId) });
}

function isRowLevelSecurityError(error: unknown) {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === '42501',
  );
}

function replaceWorkout(workouts: CustomWorkout[], workout: CustomWorkout) {
  const filteredWorkouts = workouts.filter((item) => item.id !== workout.id && item.remoteId !== workout.remoteId);

  return [workout, ...filteredWorkouts];
}

function getLocalOwnerId(userId?: string | null) {
  return userId ?? GUEST_OWNER_ID;
}

function mapWorkoutRow(row: CustomWorkoutRow): CustomWorkout | null {
  try {
    const payload = JSON.parse(row.payload_json) as Pick<CustomWorkout, 'exercises'>;

    return {
      id: row.id,
      ownerId: row.owner_id ?? GUEST_OWNER_ID,
      remoteId: row.remote_id,
      title: row.title,
      exercises: payload.exercises ?? [],
      source: row.source,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

function mapRemoteWorkoutRow(row: RemoteCustomWorkoutRow): CustomWorkout | null {
  const localId = row.local_id ?? `remote-custom-workout-${row.id}`;

  return {
    id: localId,
    ownerId: GUEST_OWNER_ID,
    remoteId: row.id,
    title: row.title,
    exercises: row.payload_json?.exercises ?? [],
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

