import * as SQLite from 'expo-sqlite';

const DATABASE_NAME = 'diplom_sport.db';

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

export async function getLocalDatabase() {
  if (!databasePromise) {
    databasePromise = openLocalDatabase();
  }

  return databasePromise;
}

async function openLocalDatabase() {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  return db;
}
