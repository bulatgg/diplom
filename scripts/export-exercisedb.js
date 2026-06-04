const fs = require('node:fs/promises');
const path = require('node:path');

const ENDPOINTS = [
  'https://oss.exercisedb.dev/api/v1/exercises',
  'https://exercisedb-api.vercel.app/api/v1/exercises',
  'https://exercisedb-api.vercel.app/api/exercises',
];

const OUTPUT_DIR = path.join(process.cwd(), 'exports', 'exercisedb');
const JSON_OUTPUT_PATH = path.join(OUTPUT_DIR, 'exercisedb-for-translation.json');
const CSV_OUTPUT_PATH = path.join(OUTPUT_DIR, 'exercisedb-for-translation.csv');
const REQUEST_TIMEOUT_MS = 15000;
const REQUEST_DELAY_MS = 900;
const MAX_PAGES = 250;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function appendQueryParam(url, key, value) {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

function extractExerciseArray(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.data)) {
      return payload.data;
    }

    if (Array.isArray(payload.exercises)) {
      return payload.exercises;
    }

    if (Array.isArray(payload.results)) {
      return payload.results;
    }
  }

  return [];
}

function extractNextCursor(payload) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  return typeof payload.meta?.nextCursor === 'string' ? payload.meta.nextCursor : undefined;
}

function firstValue(value) {
  return Array.isArray(value) ? value.find((item) => String(item).trim().length > 0) : undefined;
}

function normalizeExercise(rawExercise) {
  const id = rawExercise.id ?? rawExercise.exerciseId ?? '';
  const originalName = String(rawExercise.name ?? '').trim();
  const bodyPart = firstValue(rawExercise.bodyParts) ?? rawExercise.bodyPart ?? '';
  const target = firstValue(rawExercise.targetMuscles) ?? rawExercise.target ?? bodyPart;
  const equipment = firstValue(rawExercise.equipments) ?? rawExercise.equipment ?? '';
  const secondaryMuscles = Array.isArray(rawExercise.secondaryMuscles) ? rawExercise.secondaryMuscles : [];
  const instructions = Array.isArray(rawExercise.instructions) ? rawExercise.instructions : [];

  return {
    id,
    originalName,
    ruName: '',
    bodyPart,
    ruBodyPart: '',
    target,
    ruTarget: '',
    equipment,
    ruEquipment: '',
    secondaryMuscles: secondaryMuscles.join('; '),
    ruSecondaryMuscles: '',
    overview: rawExercise.overview ?? rawExercise.description ?? '',
    ruOverview: '',
    instructions,
    ruInstructions: instructions.map(() => ''),
    gifUrl: rawExercise.gifUrl ?? '',
    imageUrl: rawExercise.imageUrl ?? '',
    videoUrl: rawExercise.videoUrl ?? '',
  };
}

function csvCell(value) {
  const text = Array.isArray(value) ? value.join('\n') : String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

function toTranslationCsv(exercises) {
  const maxInstructions = exercises.reduce((max, exercise) => Math.max(max, exercise.instructions.length), 0);
  const headers = [
    'id',
    'originalName',
    'ruName',
    'bodyPart',
    'ruBodyPart',
    'target',
    'ruTarget',
    'equipment',
    'ruEquipment',
    'secondaryMuscles',
    'ruSecondaryMuscles',
    'overview',
    'ruOverview',
    ...Array.from({ length: maxInstructions }, (_, index) => [`instruction${index + 1}`, `ruInstruction${index + 1}`]).flat(),
    'gifUrl',
    'imageUrl',
    'videoUrl',
  ];

  const rows = exercises.map((exercise) => [
    exercise.id,
    exercise.originalName,
    exercise.ruName,
    exercise.bodyPart,
    exercise.ruBodyPart,
    exercise.target,
    exercise.ruTarget,
    exercise.equipment,
    exercise.ruEquipment,
    exercise.secondaryMuscles,
    exercise.ruSecondaryMuscles,
    exercise.overview,
    exercise.ruOverview,
    ...Array.from({ length: maxInstructions }, (_, index) => [exercise.instructions[index] ?? '', exercise.ruInstructions[index] ?? '']).flat(),
    exercise.gifUrl,
    exercise.imageUrl,
    exercise.videoUrl,
  ]);

  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}

async function readExistingExercises() {
  try {
    const content = await fs.readFile(JSON_OUTPUT_PATH, 'utf8');
    const exercises = JSON.parse(content);
    return Array.isArray(exercises) ? exercises : [];
  } catch {
    return [];
  }
}

async function writeExportFiles(exercises) {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.writeFile(JSON_OUTPUT_PATH, `${JSON.stringify(exercises, null, 2)}\n`, 'utf8');
  await fs.writeFile(CSV_OUTPUT_PATH, `\uFEFF${toTranslationCsv(exercises)}`, 'utf8');
}

async function fetchAllFromEndpoint(endpoint, existingExercises = []) {
  const exercises = [...existingExercises];
  const seenIds = new Set(existingExercises.map((exercise) => exercise.id).filter(Boolean));
  const seenCursors = new Set();
  let nextCursor = existingExercises.at(-1)?.id;

  for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex += 1) {
    const pageUrl = nextCursor ? appendQueryParam(endpoint, 'after', nextCursor) : appendQueryParam(endpoint, 'limit', '25');
    console.log(`Loading page ${pageIndex + 1}: ${pageUrl}`);

    const response = await fetchWithTimeout(pageUrl);

    if (!response.ok && response.status === 429 && exercises.length > 0) {
      console.warn(`Rate limit reached. Saving partial export with ${exercises.length} exercises.`);
      break;
    }

    if (!response.ok) {
      throw new Error(`Request failed with ${response.status}`);
    }

    const payload = await response.json();
    const pageExercises = extractExerciseArray(payload);

    for (const rawExercise of pageExercises) {
      const normalizedExercise = normalizeExercise(rawExercise);

      if (!normalizedExercise.id || !normalizedExercise.originalName || seenIds.has(normalizedExercise.id)) {
        continue;
      }

      seenIds.add(normalizedExercise.id);
      exercises.push(normalizedExercise);
    }

    const nextPayloadCursor = extractNextCursor(payload);

    if (!nextPayloadCursor || seenCursors.has(nextPayloadCursor)) {
      break;
    }

    seenCursors.add(nextPayloadCursor);
    nextCursor = nextPayloadCursor;
    await sleep(REQUEST_DELAY_MS);
  }

  return exercises;
}

async function main() {
  let lastError;
  const existingExercises = await readExistingExercises();

  if (existingExercises.length) {
    console.log(`Found existing export with ${existingExercises.length} exercises. Resuming from ${existingExercises.at(-1)?.id}.`);
  }

  for (const endpoint of ENDPOINTS) {
    try {
      const exercises = await fetchAllFromEndpoint(endpoint, existingExercises);

      if (!exercises.length) {
        throw new Error('Endpoint returned empty exercise list');
      }

      await writeExportFiles(exercises);

      console.log(`Saved ${exercises.length} exercises`);
      console.log(JSON_OUTPUT_PATH);
      console.log(CSV_OUTPUT_PATH);
      return;
    } catch (error) {
      lastError = error;
      console.warn(`Endpoint failed: ${endpoint}`);
      console.warn(error);
    }
  }

  throw lastError ?? new Error('Failed to export ExerciseDB');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
