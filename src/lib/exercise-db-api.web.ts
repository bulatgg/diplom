import { exercises as localExercises } from '@/data/fitness';
import { exerciseDbTranslations } from '@/data/exercisedb-translations';
import { ALL_FILTER_VALUE, getEquipmentFilterTerms, getMuscleFilterTerms } from '@/lib/exercise-filter-groups';
import type { Exercise } from '@/types/fitness';

type SearchExerciseCatalogParams = {
  query?: string;
  muscle?: string;
  equipment?: string;
  place?: string;
  favoritesOnly?: boolean;
  limit?: number;
  offset?: number;
};

const favoriteExerciseIds = new Set<string>();

const webExerciseCatalog: Exercise[] = Object.entries(exerciseDbTranslations)
  .map(([id, translation]) => {
    const muscleGroup = translation.target ?? translation.bodyPart ?? 'Другое';
    const equipment = translation.equipment ?? 'Не указано';
    const name = translation.name ?? translation.originalName;

    return {
      id: `exercisedb-${id}`,
      name,
      originalName: translation.originalName,
      muscleGroup,
      equipment,
      description: translation.overview ?? `Упражнение на группу мышц: ${muscleGroup}. Оборудование: ${equipment}.`,
      primaryMuscles: [muscleGroup],
      secondaryMuscles: translation.secondaryMuscles ?? [],
      technique: translation.instructions ?? [],
      imageUrl: normalizeMediaUrl(translation.imageUrl ?? translation.gifUrl),
      gifUrl: normalizeMediaUrl(translation.gifUrl),
      source: 'exercisedb',
      place: getExercisePlace(equipment),
    } satisfies Exercise;
  })
  .sort((first, second) => first.name.localeCompare(second.name, 'ru-RU'));

export async function initializeExerciseCatalog() {}

export async function searchExerciseDbExercises({
  query = '',
  muscle = ALL_FILTER_VALUE,
  equipment = ALL_FILTER_VALUE,
  place = ALL_FILTER_VALUE,
  favoritesOnly = false,
  limit = 30,
  offset = 0,
}: SearchExerciseCatalogParams) {
  const normalizedQuery = normalizeSearchValue(query);
  const muscleTerms = getMuscleFilterTerms(muscle).map(normalizeSearchValue).filter(Boolean);
  const equipmentTerms = getEquipmentFilterTerms(equipment).map(normalizeSearchValue).filter(Boolean);
  const normalizedPlace = normalizeSearchValue(place);

  const filtered = webExerciseCatalog.filter((exercise) => {
    if (favoritesOnly && !favoriteExerciseIds.has(exercise.id)) {
      return false;
    }

    if (normalizedQuery && !getSearchBlob(exercise).includes(normalizedQuery)) {
      return false;
    }

    if (muscleTerms.length && !muscleTerms.some((term) => getMuscleBlob(exercise).includes(term))) {
      return false;
    }

    if (equipmentTerms.length && !equipmentTerms.some((term) => normalizeSearchValue(exercise.equipment).includes(term))) {
      return false;
    }

    if (place !== ALL_FILTER_VALUE) {
      if (normalizedPlace === 'дом' && !['home', 'both'].includes(exercise.place)) {
        return false;
      }

      if (normalizedPlace === 'зал' && !['gym', 'both'].includes(exercise.place)) {
        return false;
      }

      if (normalizedPlace === 'дом / зал' && exercise.place !== 'both') {
        return false;
      }
    }

    return true;
  });

  return {
    exercises: filtered.slice(offset, offset + limit),
    total: filtered.length,
  };
}

export async function fetchExerciseDbExercises() {
  const result = await searchExerciseDbExercises({ limit: 30, offset: 0 });
  return result.exercises;
}

export async function fetchExerciseDbExercise(exerciseId: string) {
  const normalizedId = normalizeExerciseDbId(exerciseId);
  return webExerciseCatalog.find((exercise) => normalizeExerciseDbId(exercise.id) === normalizedId) ?? null;
}

export async function fetchExerciseDbMediaForLocalExercise(localExerciseId: string) {
  const localExercise = localExercises.find((exercise) => exercise.id === localExerciseId);

  if (!localExercise) {
    return null;
  }

  return (
    webExerciseCatalog.find((exercise) => normalizeSearchValue(exercise.name).includes(normalizeSearchValue(localExercise.name))) ??
    webExerciseCatalog.find((exercise) => normalizeSearchValue(exercise.muscleGroup).includes(normalizeSearchValue(localExercise.muscleGroup))) ??
    null
  );
}

export function findExerciseDbMediaForLocalExercise(localExerciseId: string, exercises: Exercise[]) {
  const localExercise = localExercises.find((exercise) => exercise.id === localExerciseId);

  if (!localExercise) {
    return null;
  }

  return exercises.find((exercise) => normalizeSearchValue(exercise.name).includes(normalizeSearchValue(localExercise.name))) ?? null;
}

export async function toggleFavoriteExercise(exerciseId: string) {
  if (favoriteExerciseIds.has(exerciseId)) {
    favoriteExerciseIds.delete(exerciseId);
    return false;
  }

  favoriteExerciseIds.add(exerciseId);
  return true;
}

export async function getFavoriteExerciseIds(exerciseIds?: string[]) {
  if (!exerciseIds?.length) {
    return new Set(favoriteExerciseIds);
  }

  return new Set(exerciseIds.filter((exerciseId) => favoriteExerciseIds.has(exerciseId)));
}

export async function getSimilarExerciseDbExercises(exerciseId: string, limit = 6) {
  const exercise = await fetchExerciseDbExercise(exerciseId);

  if (!exercise) {
    return [];
  }

  return webExerciseCatalog
    .filter((item) => item.id !== exercise.id && item.muscleGroup === exercise.muscleGroup)
    .slice(0, limit);
}

export function isExerciseDbExerciseId(exerciseId?: string | null) {
  return Boolean(exerciseId?.startsWith('exercisedb-'));
}

function getSearchBlob(exercise: Exercise) {
  return normalizeSearchValue([
    exercise.name,
    exercise.originalName,
    exercise.muscleGroup,
    exercise.equipment,
    exercise.description,
    ...(exercise.secondaryMuscles ?? []),
    ...(exercise.technique ?? []),
  ].filter(Boolean).join(' '));
}

function getMuscleBlob(exercise: Exercise) {
  return normalizeSearchValue([
    exercise.muscleGroup,
    ...(exercise.primaryMuscles ?? []),
    ...(exercise.secondaryMuscles ?? []),
  ].join(' '));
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

function normalizeSearchValue(value?: string) {
  return (value ?? '').trim().toLocaleLowerCase('ru-RU').replace(/\s+/g, ' ');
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
