import { getLocalDatabase } from '@/lib/local-database';

const ACTIVE_CYCLE_KEY = 'activeCycleId';

const getDatabase = getLocalDatabase;
let initializePromise: Promise<void> | undefined;

async function initializeCyclePreferences() {
  if (!initializePromise) {
    initializePromise = initializeCyclePreferenceTables();
  }

  return initializePromise;
}

async function initializeCyclePreferenceTables() {
  const db = await getDatabase();

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS app_preferences (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export async function loadActiveCycleId() {
  await initializeCyclePreferences();

  const db = await getDatabase();
  const rows = await db.getAllAsync<{ value: string }>(
    'SELECT value FROM app_preferences WHERE key = ? LIMIT 1',
    ACTIVE_CYCLE_KEY,
  );

  return rows[0]?.value ?? null;
}

export async function saveActiveCycleId(cycleId: string) {
  await initializeCyclePreferences();

  const db = await getDatabase();

  await db.runAsync(
    `INSERT INTO app_preferences (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = excluded.updated_at`,
    ACTIVE_CYCLE_KEY,
    cycleId,
    new Date().toISOString(),
  );
}
