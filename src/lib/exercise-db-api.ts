import * as SQLite from 'expo-sqlite';

import { ALL_FILTER_VALUE, getEquipmentFilterTerms, getMuscleFilterTerms } from '@/lib/exercise-filter-groups';
import type { Exercise } from '@/types/fitness';

const DATABASE_NAME = 'diplom_sport_exercises.db';
const CATALOG_VERSION = 5;
const EXPECTED_TRANSLATION_COUNT = 1500;

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;
let initializePromise: Promise<void> | undefined;

const LOCAL_EXERCISEDB_MATCHES: Record<string, string[]> = {
  'barbell-row': ['barbell bent over row', 'barbell reverse grip bent over row'],
  'bench-press': ['barbell bench press', 'barbell wide bench press'],
  'biceps-curl': ['dumbbell biceps curl', 'dumbbell alternate biceps curl'],
  burpees: ['burpee'],
  crunches: ['crunch', 'floor crunch'],
  deadlift: ['barbell deadlift'],
  'dumbbell-bench-press': ['dumbbell bench press'],
  'hip-thrust': ['barbell hip thrust', 'hip thrust'],
  'kettlebell-swing': ['kettlebell swing'],
  'lat-pulldown': ['cable lat pulldown', 'cable pulldown'],
  'lateral-raise': ['dumbbell lateral raise'],
  'leg-press': ['sled 45 degrees leg press', 'lever seated leg press'],
  lunges: ['dumbbell lunge', 'bodyweight walking lunge'],
  plank: ['front plank', 'plank'],
  'pull-ups': ['pull-up', 'wide grip pull-up'],
  'push-ups': ['push-up'],
  'romanian-deadlift': ['barbell romanian deadlift', 'dumbbell romanian deadlift'],
  'seated-dumbbell-press': ['dumbbell seated shoulder press', 'dumbbell shoulder press'],
  squat: ['barbell full squat', 'barbell squat'],
  'triceps-pushdown': ['cable triceps pushdown'],
};

type ExerciseCatalogRow = {
  id: string;
  original_name: string;
  name: string;
  muscle_group: string;
  equipment: string;
  description: string;
  primary_muscles_json: string;
  secondary_muscles_json: string;
  technique_json: string;
  image_url: string | null;
  gif_url: string | null;
  place: Exercise['place'];
};

type SearchExerciseCatalogParams = {
  query?: string;
  muscle?: string;
  equipment?: string;
  place?: string;
  favoritesOnly?: boolean;
  limit?: number;
  offset?: number;
};

async function getDatabase() {
  if (!databasePromise) {
    databasePromise = openExerciseDatabase();
  }

  return databasePromise;
}

async function openExerciseDatabase() {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
  `);

  return db;
}

export async function initializeExerciseCatalog() {
  if (!initializePromise) {
    initializePromise = seedExerciseCatalogIfNeeded();
  }

  return initializePromise;
}

export async function searchExerciseDbExercises({
  query = '',
  muscle = ALL_FILTER_VALUE,
  equipment = ALL_FILTER_VALUE,
  place = ALL_FILTER_VALUE,
  favoritesOnly = false,
  limit = 30,
  offset = 0,
}: SearchExerciseCatalogParams) {
  await initializeExerciseCatalog();

  const db = await getDatabase();
  const where: string[] = [];
  const args: (number | string)[] = [];
  const normalizedQuery = normalizeSearchValue(query);
  const normalizedPlace = normalizeSearchValue(place);
  const muscleTerms = getMuscleFilterTerms(muscle).map(normalizeSearchValue).filter(Boolean);
  const equipmentTerms = getEquipmentFilterTerms(equipment).map(normalizeSearchValue).filter(Boolean);

  if (favoritesOnly) {
    where.push('id IN (SELECT exercise_id FROM favorite_exercises)');
  }

  if (normalizedQuery) {
    where.push('search_blob LIKE ?');
    args.push(`%${escapeLikePattern(normalizedQuery)}%`);
  }

  addSearchTermsFilter(where, args, 'muscle_search_blob', muscleTerms);
  addSearchTermsFilter(where, args, 'equipment_search_blob', equipmentTerms);

  if (place !== ALL_FILTER_VALUE) {
    if (normalizedPlace === 'дом') {
      where.push("place IN ('home', 'both')");
    } else if (normalizedPlace === 'зал') {
      where.push("place IN ('gym', 'both')");
    } else if (normalizedPlace === 'дом / зал') {
      where.push("place = 'both'");
    }
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await db.getFirstAsync<{ total: number }>(`SELECT COUNT(*) as total FROM exercise_catalog ${whereClause}`, ...args);
  const rows = await db.getAllAsync<ExerciseCatalogRow>(
    `SELECT
      id,
      original_name,
      name,
      muscle_group,
      equipment,
      description,
      primary_muscles_json,
      secondary_muscles_json,
      technique_json,
      image_url,
      gif_url,
      place
    FROM exercise_catalog
    ${whereClause}
    ORDER BY name COLLATE NOCASE ASC
    LIMIT ? OFFSET ?`,
    ...args,
    limit,
    offset,
  );

  return {
    exercises: rows.map(mapCatalogRowToExercise),
    total: totalRow?.total ?? 0,
  };
}

export async function fetchExerciseDbExercises() {
  const result = await searchExerciseDbExercises({ limit: 30, offset: 0 });
  return result.exercises;
}

export async function fetchExerciseDbExercise(exerciseId: string) {
  await initializeExerciseCatalog();

  const db = await getDatabase();
  const normalizedId = normalizeExerciseDbId(exerciseId);
  const row = await db.getFirstAsync<ExerciseCatalogRow>(
    `SELECT
      id,
      original_name,
      name,
      muscle_group,
      equipment,
      description,
      primary_muscles_json,
      secondary_muscles_json,
      technique_json,
      image_url,
      gif_url,
      place
    FROM exercise_catalog
    WHERE id = ?
    LIMIT 1`,
    normalizedId,
  );

  return row ? mapCatalogRowToExercise(row) : null;
}

export async function fetchExerciseDbMediaForLocalExercise(localExerciseId: string) {
  await initializeExerciseCatalog();

  const db = await getDatabase();
  const searchNames = LOCAL_EXERCISEDB_MATCHES[localExerciseId];

  if (!searchNames?.length) {
    return null;
  }

  const normalizedNames = searchNames.map(normalizeExerciseName);

  for (const normalizedName of normalizedNames) {
    const row = await db.getFirstAsync<ExerciseCatalogRow>(
      `SELECT
        id,
        original_name,
        name,
        muscle_group,
        equipment,
        description,
        primary_muscles_json,
        secondary_muscles_json,
        technique_json,
        image_url,
        gif_url,
        place
      FROM exercise_catalog
      WHERE normalized_original_name = ? OR normalized_original_name LIKE ?
      LIMIT 1`,
      normalizedName,
      `%${escapeLikePattern(normalizedName)}%`,
    );

    if (row) {
      return mapCatalogRowToExercise(row);
    }
  }

  return null;
}

export function findExerciseDbMediaForLocalExercise(localExerciseId: string, exercises: Exercise[]) {
  const searchNames = LOCAL_EXERCISEDB_MATCHES[localExerciseId];

  if (!searchNames?.length) {
    return null;
  }

  const normalizedSearchNames = searchNames.map(normalizeExerciseName);

  return (
    exercises.find((exercise) => exercise.originalName && normalizedSearchNames.includes(normalizeExerciseName(exercise.originalName))) ??
    exercises.find((exercise) => normalizedSearchNames.includes(normalizeExerciseName(exercise.name))) ??
    exercises.find((exercise) => normalizedSearchNames.some((searchName) => normalizeExerciseName(exercise.originalName ?? exercise.name).includes(searchName))) ??
    null
  );
}

export async function toggleFavoriteExercise(exerciseId: string) {
  await initializeExerciseCatalog();

  const db = await getDatabase();
  const normalizedId = normalizeExerciseDbId(exerciseId);
  const existing = await db.getFirstAsync<{ exercise_id: string }>('SELECT exercise_id FROM favorite_exercises WHERE exercise_id = ? LIMIT 1', normalizedId);

  if (existing) {
    await db.runAsync('DELETE FROM favorite_exercises WHERE exercise_id = ?', normalizedId);
    return false;
  }

  await db.runAsync('INSERT OR REPLACE INTO favorite_exercises (exercise_id, created_at) VALUES (?, ?)', normalizedId, new Date().toISOString());
  return true;
}

export async function getFavoriteExerciseIds(exerciseIds?: string[]) {
  await initializeExerciseCatalog();

  const db = await getDatabase();

  if (exerciseIds?.length) {
    const normalizedIds = exerciseIds.map(normalizeExerciseDbId);
    const placeholders = normalizedIds.map(() => '?').join(', ');
    const rows = await db.getAllAsync<{ exercise_id: string }>(`SELECT exercise_id FROM favorite_exercises WHERE exercise_id IN (${placeholders})`, ...normalizedIds);
    return new Set(rows.map((row) => `exercisedb-${row.exercise_id}`));
  }

  const rows = await db.getAllAsync<{ exercise_id: string }>('SELECT exercise_id FROM favorite_exercises');
  return new Set(rows.map((row) => `exercisedb-${row.exercise_id}`));
}

export async function getSimilarExerciseDbExercises(exerciseId: string, limit = 6) {
  const exercise = await fetchExerciseDbExercise(exerciseId);

  if (!exercise) {
    return [];
  }

  const result = await searchExerciseDbExercises({ muscle: exercise.muscleGroup, equipment: exercise.equipment, limit: limit + 4, offset: 0 });
  const similar = result.exercises.filter((item) => item.id !== exercise.id);

  if (similar.length >= limit) {
    return similar.slice(0, limit);
  }

  const fallback = await searchExerciseDbExercises({ muscle: exercise.muscleGroup, limit: limit + 4, offset: 0 });
  return [...similar, ...fallback.exercises.filter((item) => item.id !== exercise.id && !similar.some((known) => known.id === item.id))].slice(0, limit);
}

export function isExerciseDbExerciseId(exerciseId?: string | null) {
  return Boolean(exerciseId?.startsWith('exercisedb-'));
}

async function seedExerciseCatalogIfNeeded() {
  const db = await getDatabase();

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS exercise_catalog_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exercise_catalog (
      id TEXT PRIMARY KEY NOT NULL,
      original_name TEXT NOT NULL,
      normalized_original_name TEXT NOT NULL,
      name TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      equipment TEXT NOT NULL,
      description TEXT NOT NULL,
      primary_muscles_json TEXT NOT NULL,
      secondary_muscles_json TEXT NOT NULL,
      technique_json TEXT NOT NULL,
      image_url TEXT,
      gif_url TEXT,
      place TEXT NOT NULL,
      search_blob TEXT NOT NULL,
      muscle_search_blob TEXT NOT NULL,
      equipment_search_blob TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_exercise_catalog_name ON exercise_catalog (name);
    CREATE INDEX IF NOT EXISTS idx_exercise_catalog_original_name ON exercise_catalog (normalized_original_name);

    CREATE TABLE IF NOT EXISTS favorite_exercises (
      exercise_id TEXT PRIMARY KEY NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  await ensureColumn('exercise_catalog', 'equipment_search_blob', "TEXT NOT NULL DEFAULT ''");

  const versionRow = await db.getFirstAsync<{ value: string }>('SELECT value FROM exercise_catalog_meta WHERE key = ?', 'version');
  const countRow = await db.getFirstAsync<{ total: number }>('SELECT COUNT(*) as total FROM exercise_catalog');
  const hasFreshCatalog = versionRow?.value === String(CATALOG_VERSION) && (countRow?.total ?? 0) >= EXPECTED_TRANSLATION_COUNT;

  if (hasFreshCatalog) {
    return;
  }

  const { exerciseDbTranslations } = await import('@/data/exercisedb-translations');
  const entries = Object.entries(exerciseDbTranslations);

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM exercise_catalog');

    for (const [id, translation] of entries) {
      const muscleGroup = translation.target ?? translation.bodyPart ?? 'Другое';
      const equipment = translation.equipment ?? 'Не указано';
      const description = translation.overview ?? `Упражнение на группу мышц: ${muscleGroup}. Оборудование: ${equipment}.`;
      const secondaryMuscles = translation.secondaryMuscles ?? [];
      const technique = translation.instructions ?? [];
      const place = getExercisePlace(equipment);
      const name = translation.name ?? translation.originalName;
      const primaryMuscles = [muscleGroup];
      const searchBlob = normalizeSearchValue([
        name,
        translation.originalName,
        muscleGroup,
        equipment,
        description,
        ...secondaryMuscles,
        ...technique,
      ].join(' '));
      const muscleSearchBlob = normalizeSearchValue([translation.bodyPart, muscleGroup, ...secondaryMuscles].filter(Boolean).join(' '));

      await db.runAsync(
        `INSERT INTO exercise_catalog (
          id,
          original_name,
          normalized_original_name,
          name,
          muscle_group,
          equipment,
          description,
          primary_muscles_json,
          secondary_muscles_json,
          technique_json,
          image_url,
          gif_url,
          place,
          search_blob,
          muscle_search_blob,
          equipment_search_blob
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        translation.originalName,
        normalizeExerciseName(translation.originalName),
        name,
        muscleGroup,
        equipment,
        description,
        JSON.stringify(primaryMuscles),
        JSON.stringify(secondaryMuscles),
        JSON.stringify(technique),
        normalizeMediaUrl(translation.imageUrl ?? translation.gifUrl) ?? null,
        normalizeMediaUrl(translation.gifUrl) ?? null,
        place,
        searchBlob,
        muscleSearchBlob,
        normalizeSearchValue(equipment),
      );
    }

    await db.runAsync('INSERT OR REPLACE INTO exercise_catalog_meta (key, value) VALUES (?, ?)', 'version', String(CATALOG_VERSION));
  });
}

function mapCatalogRowToExercise(row: ExerciseCatalogRow): Exercise {
  return {
    id: `exercisedb-${row.id}`,
    name: row.name,
    originalName: row.original_name,
    muscleGroup: row.muscle_group,
    equipment: row.equipment,
    description: row.description,
    primaryMuscles: parseJsonList(row.primary_muscles_json, [row.muscle_group]),
    secondaryMuscles: parseJsonList(row.secondary_muscles_json),
    technique: parseJsonList(row.technique_json),
    imageUrl: row.image_url ?? undefined,
    gifUrl: row.gif_url ?? undefined,
    source: 'exercisedb',
    place: row.place,
  };
}

function parseJsonList(value: string, fallback: string[] = []) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : fallback;
  } catch {
    return fallback;
  }
}

function getExercisePlace(equipment: string): Exercise['place'] {
  const normalizedEquipment = equipment.toLocaleLowerCase('ru-RU');

  if (normalizedEquipment.includes('собственный вес') || normalizedEquipment.includes('без оборудования')) {
    return 'home';
  }

  return 'both';
}

function normalizeExerciseDbId(exerciseId: string) {
  return exerciseId.replace(/^exercisedb-/, '');
}

function addSearchTermsFilter(where: string[], args: (number | string)[], columnName: string, terms: string[]) {
  const uniqueTerms = [...new Set(terms)];

  if (!uniqueTerms.length) {
    return;
  }

  where.push(`(${uniqueTerms.map(() => `${columnName} LIKE ?`).join(' OR ')})`);
  args.push(...uniqueTerms.map((term) => `%${escapeLikePattern(term)}%`));
}

function normalizeSearchValue(value: string) {
  return value.trim().toLocaleLowerCase('ru-RU').replace(/\s+/g, ' ');
}

function normalizeExerciseName(value: string) {
  return value.trim().toLocaleLowerCase('en-US').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeLikePattern(value: string) {
  return value.replace(/[%_]/g, (symbol) => `\${symbol}`);
}

function normalizeMediaUrl(value?: string) {
  if (!value) {
    return undefined;
  }

  if (value.startsWith('http')) {
    return value;
  }

  return `https://cdn.exercisedb.dev/media/w/images/${value.replace(/^\/+/, '')}`;
}

async function ensureColumn(tableName: string, columnName: string, columnDefinition: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tableName})`);
  const hasColumn = rows.some((row) => row.name === columnName);

  if (!hasColumn) {
    await db.execAsync(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
  }
}
