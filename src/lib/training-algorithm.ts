import type { TrainingCycle, TrainingCycleDay, TrainingCycleExercise, TrainingSetPlan } from '@/data/training-cycle';
import type { AthleteLevel, TrainingGoal, TrainingPlace } from '@/types/fitness';
import type { FitnessLevel, Gender, OnboardingGoal, OnboardingProfile, StrengthExercise } from '@/types/onboarding';

export type StrengthPattern = 'bench' | 'squat' | 'deadlift' | 'pull' | 'shoulder_press' | 'arms' | 'core' | 'cardio' | 'general';

export type CycleRecommendation = {
  cycle: TrainingCycle;
  score: number;
  tier: 'best' | 'good' | 'available';
  reasons: string[];
};

export type StrengthProfileMap = Partial<Record<StrengthPattern, {
  estimatedOneRepMax: number;
  confidence: number;
}>>;

export type ExercisePerformanceInput = {
  exercise: TrainingCycleExercise;
  completedSets: number;
};

export type ExercisePerformanceResult = {
  pattern: StrengthPattern;
  completionRatio: number;
  performanceScore: number;
  nextWeightKg: number;
  estimatedOneRepMax: number | null;
  recommendation: 'increase' | 'repeat' | 'decrease';
};

export type StrengthProgressPrediction = {
  pattern: StrengthPattern;
  currentOneRepMax: number;
  conservativeOneRepMax: number;
  predictedOneRepMax: number;
  optimisticOneRepMax: number;
  weeks: number;
  confidence: number;
};

const DEFAULT_WORKING_WEIGHTS: Record<Exclude<Gender, 'none'>, Record<FitnessLevel, Record<StrengthPattern, number>>> = {
  male: {
    beginner: {
      bench: 25,
      squat: 30,
      deadlift: 40,
      pull: 25,
      shoulder_press: 15,
      arms: 6,
      core: 0,
      cardio: 0,
      general: 12,
    },
    intermediate: {
      bench: 50,
      squat: 70,
      deadlift: 90,
      pull: 45,
      shoulder_press: 30,
      arms: 10,
      core: 0,
      cardio: 0,
      general: 20,
    },
    advanced: {
      bench: 90,
      squat: 120,
      deadlift: 150,
      pull: 75,
      shoulder_press: 50,
      arms: 16,
      core: 0,
      cardio: 0,
      general: 32,
    },
  },
  female: {
    beginner: {
      bench: 12.5,
      squat: 20,
      deadlift: 25,
      pull: 12.5,
      shoulder_press: 7.5,
      arms: 3,
      core: 0,
      cardio: 0,
      general: 6,
    },
    intermediate: {
      bench: 25,
      squat: 45,
      deadlift: 60,
      pull: 25,
      shoulder_press: 15,
      arms: 6,
      core: 0,
      cardio: 0,
      general: 12,
    },
    advanced: {
      bench: 45,
      squat: 80,
      deadlift: 100,
      pull: 42.5,
      shoulder_press: 27.5,
      arms: 10,
      core: 0,
      cardio: 0,
      general: 20,
    },
  },
};

const PATTERN_FROM_STRENGTH_EXERCISE: Record<StrengthExercise, StrengthPattern> = {
  bench: 'bench',
  squat: 'squat',
  deadlift: 'deadlift',
};

const RELATED_STRENGTH_COEFFICIENT: Partial<Record<StrengthPattern, Partial<Record<StrengthPattern, number>>>> = {
  bench: {
    shoulder_press: 0.45,
    arms: 0.16,
    general: 0.3,
  },
  squat: {
    deadlift: 0.85,
    general: 0.45,
  },
  deadlift: {
    pull: 0.45,
    squat: 0.7,
    general: 0.35,
  },
};

export function recommendTrainingCycles(profile: OnboardingProfile, cycles: TrainingCycle[]) {
  return cycles
    .map((cycle) => buildCycleRecommendation(cycle, profile))
    .sort((first, second) => second.score - first.score);
}

export function personalizeTrainingDay(day: TrainingCycleDay, profile: OnboardingProfile, strengthProfiles: StrengthProfileMap = {}): TrainingCycleDay {
  if (day.type !== 'workout') {
    return day;
  }

  return {
    ...day,
    exercises: day.exercises.map((exercise) => personalizeExercise(exercise, profile, strengthProfiles)),
  };
}

export function calculateExerciseWorkingWeight(exercise: TrainingCycleExercise, set: TrainingSetPlan, profile: OnboardingProfile, strengthProfiles: StrengthProfileMap = {}) {
  if (set.weightKg <= 0) {
    return 0;
  }

  const pattern = getExerciseStrengthPattern(exercise);
  const savedStrengthProfile = strengthProfiles[pattern];
  const strengthPattern = PATTERN_FROM_STRENGTH_EXERCISE[profile.strengthTest.exercise];
  const hasKnownOneRepMax = !profile.strengthTest.skipped && profile.strengthTest.estimatedOneRepMax > 0;
  const calculatedWeight = savedStrengthProfile?.estimatedOneRepMax
    ? savedStrengthProfile.estimatedOneRepMax * getIntensityByReps(set.reps)
    : hasKnownOneRepMax
    ? getWeightFromKnownStrength(profile.strengthTest.estimatedOneRepMax, strengthPattern, pattern, set.reps)
    : getDefaultWorkingWeight(profile, pattern);
  const baseWeight = calculatedWeight || getDefaultWorkingWeight(profile, pattern);

  if (!baseWeight) {
    return 0;
  }

  const goalMultiplier = getGoalLoadMultiplier(profile.goal);
  const roundedWeight = roundToStep(baseWeight * goalMultiplier, pattern === 'arms' || pattern === 'shoulder_press' ? 1 : 2.5);

  return Math.max(0, roundedWeight);
}

export function getEffectiveLevel(profile: OnboardingProfile): AthleteLevel {
  const declaredLevel = profile.fitnessLevel ?? 'beginner';
  const estimatedOneRepMax = profile.strengthTest.skipped ? 0 : profile.strengthTest.estimatedOneRepMax;

  if (!estimatedOneRepMax || !profile.weightKg) {
    return declaredLevel;
  }

  const ratio = estimatedOneRepMax / profile.weightKg;
  const gender = profile.gender === 'female' ? 'female' : 'male';
  const strengthLevel = getStrengthLevelByRatio(ratio, gender);

  return maxLevel(declaredLevel, strengthLevel);
}

export function analyzeExercisePerformance(input: ExercisePerformanceInput, level: AthleteLevel): ExercisePerformanceResult {
  const { exercise, completedSets } = input;
  const totalSets = exercise.sets.length;
  const completionRatio = totalSets ? completedSets / totalSets : 0;
  const performanceScore = Math.round(completionRatio * 100);
  const firstWorkingSet = exercise.sets.find((set) => set.weightKg > 0);
  const currentWeight = firstWorkingSet?.weightKg ?? 0;
  const pattern = getExerciseStrengthPattern(exercise);
  const recommendation = getPerformanceRecommendation(completionRatio);
  const nextWeightKg = calculateNextExerciseWeight(currentWeight, recommendation, level, pattern);
  const heaviestCompletedSet = completedSets > 0
    ? [...exercise.sets]
        .filter((set) => set.weightKg > 0)
        .sort((first, second) => second.weightKg * second.reps - first.weightKg * first.reps)[0]
    : undefined;

  return {
    pattern,
    completionRatio,
    performanceScore,
    nextWeightKg,
    estimatedOneRepMax: heaviestCompletedSet ? heaviestCompletedSet.weightKg * (1 + Math.min(heaviestCompletedSet.reps, 12) / 30) : null,
    recommendation,
  };
}

export function predictStrengthProgress(pattern: StrengthPattern, currentOneRepMax: number, level: AthleteLevel, weeks: number, confidence = 0.4): StrengthProgressPrediction {
  const safeWeeks = clamp(weeks, 1, 12);
  const normalizedConfidence = clamp(confidence, 0.15, 1);
  const weeklyGrowth: Record<AthleteLevel, number> = {
    beginner: 0.018,
    intermediate: 0.009,
    advanced: 0.0035,
  };
  const monthlyCap: Record<AthleteLevel, number> = {
    beginner: 0.12,
    intermediate: 0.07,
    advanced: 0.035,
  };
  const rawGrowth = weeklyGrowth[level] * safeWeeks * (0.75 + normalizedConfidence * 0.25);
  const cappedGrowth = Math.min(rawGrowth, monthlyCap[level] * (safeWeeks / 4));
  const predictedOneRepMax = currentOneRepMax * (1 + cappedGrowth);

  return {
    pattern,
    currentOneRepMax,
    conservativeOneRepMax: Math.max(currentOneRepMax, currentOneRepMax * (1 + cappedGrowth * 0.55)),
    predictedOneRepMax,
    optimisticOneRepMax: currentOneRepMax * (1 + cappedGrowth * 1.2),
    weeks: safeWeeks,
    confidence: normalizedConfidence,
  };
}

function buildCycleRecommendation(cycle: TrainingCycle, profile: OnboardingProfile): CycleRecommendation {
  let score = 0;
  const reasons: string[] = [];
  const goal = mapOnboardingGoal(profile.goal);
  const place = mapOnboardingPlace(profile.trainingPlace);
  const effectiveLevel = getEffectiveLevel(profile);
  const cycleEquipment = cycle.equipment.length ? cycle.equipment.map(normalizeEquipment) : getCycleEquipment(cycle);

  if (goal && cycle.goal === goal) {
    score += 30;
    reasons.push('совпадает с целью');
  }

  if (place && isPlaceCompatible(cycle.place, place)) {
    score += 20;
    reasons.push('подходит по месту');
  }

  const equipmentScore = getEquipmentScore(profile.equipment, cycleEquipment);
  score += equipmentScore;

  if (equipmentScore >= 20) {
    reasons.push('хватает оборудования');
  } else if (equipmentScore >= 10) {
    reasons.push('часть оборудования подходит');
  }

  if (cycle.compatibleLevels.includes(effectiveLevel)) {
    score += 15;
    reasons.push('подходит по уровню');
  } else if (isNearbyLevel(cycle.level, effectiveLevel)) {
    score += 8;
    reasons.push('близко к текущему уровню');
  }

  if (cycle.daysPerWeek <= profile.trainingDaysPerWeek) {
    score += 10;
    reasons.push('попадает в график');
  } else if (cycle.daysPerWeek === profile.trainingDaysPerWeek + 1) {
    score += 4;
  }

  const muscleScore = getMuscleFocusScore(profile.muscleGroups, cycle);
  score += muscleScore;

  if (muscleScore > 0) {
    reasons.push('учитывает выбранные зоны');
  }

  return {
    cycle,
    score,
    tier: score >= 65 ? 'best' : score >= 40 ? 'good' : 'available',
    reasons: reasons.length ? reasons : ['можно использовать как общий шаблон'],
  };
}

function personalizeExercise(exercise: TrainingCycleExercise, profile: OnboardingProfile, strengthProfiles: StrengthProfileMap): TrainingCycleExercise {
  return {
    ...exercise,
    sets: exercise.sets.map((set) => ({
      ...set,
      weightKg: calculateExerciseWorkingWeight(exercise, set, profile, strengthProfiles),
    })),
  };
}

function getWeightFromKnownStrength(oneRepMax: number, knownPattern: StrengthPattern, targetPattern: StrengthPattern, reps: number) {
  if (knownPattern === targetPattern) {
    return oneRepMax * getIntensityByReps(reps);
  }

  const coefficient = RELATED_STRENGTH_COEFFICIENT[knownPattern]?.[targetPattern];

  if (!coefficient) {
    return 0;
  }

  return oneRepMax * coefficient;
}

function getDefaultWorkingWeight(profile: OnboardingProfile, pattern: StrengthPattern) {
  const gender = profile.gender === 'female' ? 'female' : 'male';
  const level = profile.fitnessLevel ?? 'beginner';
  const referenceWeight = gender === 'female' ? 60 : 75;
  const bodyWeightFactor = clamp(profile.weightKg / referenceWeight, 0.75, 1.25);

  return DEFAULT_WORKING_WEIGHTS[gender][level][pattern] * bodyWeightFactor;
}

export function getExerciseStrengthPattern(exercise: TrainingCycleExercise): StrengthPattern {
  const text = `${exercise.id} ${exercise.name} ${exercise.muscleGroup}`.toLocaleLowerCase('ru-RU');

  if (text.includes('bench') || text.includes('жим леж') || text.includes('груд')) {
    return 'bench';
  }

  if (text.includes('squat') || text.includes('присед') || text.includes('leg-press') || text.includes('ног')) {
    return 'squat';
  }

  if (text.includes('deadlift') || text.includes('станов') || text.includes('тяга')) {
    return text.includes('barbell-row') || text.includes('тяга штанги') ? 'pull' : 'deadlift';
  }

  if (text.includes('row') || text.includes('pull') || text.includes('подтяг') || text.includes('спин')) {
    return 'pull';
  }

  if (text.includes('press') || text.includes('плеч') || text.includes('над головой')) {
    return 'shoulder_press';
  }

  if (text.includes('biceps') || text.includes('triceps') || text.includes('бицеп') || text.includes('трицеп') || text.includes('рук')) {
    return 'arms';
  }

  if (text.includes('plank') || text.includes('crunch') || text.includes('пресс') || text.includes('корпус')) {
    return 'core';
  }

  if (text.includes('burpee') || text.includes('кардио')) {
    return 'cardio';
  }

  return 'general';
}

function calculateNextExerciseWeight(currentWeight: number, recommendation: ExercisePerformanceResult['recommendation'], level: AthleteLevel, pattern: StrengthPattern) {
  if (currentWeight <= 0) {
    return 0;
  }

  const step = pattern === 'arms' || pattern === 'shoulder_press' ? 1 : 2.5;
  const increaseMultiplier: Record<AthleteLevel, number> = {
    beginner: 1.05,
    intermediate: 1.025,
    advanced: 1.01,
  };

  if (recommendation === 'increase') {
    return Math.max(currentWeight + step, roundToStep(currentWeight * increaseMultiplier[level], step));
  }

  if (recommendation === 'decrease') {
    return Math.max(step, roundToStep(currentWeight * 0.95, step));
  }

  return currentWeight;
}

function getPerformanceRecommendation(completionRatio: number): ExercisePerformanceResult['recommendation'] {
  if (completionRatio >= 1) {
    return 'increase';
  }

  if (completionRatio >= 0.85) {
    return 'repeat';
  }

  return 'decrease';
}

function getIntensityByReps(reps: number) {
  if (reps <= 4) {
    return 0.8;
  }

  if (reps <= 6) {
    return 0.75;
  }

  if (reps <= 8) {
    return 0.7;
  }

  if (reps <= 12) {
    return 0.62;
  }

  return 0.52;
}

function getGoalLoadMultiplier(goal: OnboardingGoal | null) {
  if (goal === 'lose_weight') {
    return 0.9;
  }

  return 1;
}

function mapOnboardingGoal(goal: OnboardingGoal | null): TrainingGoal | null {
  if (goal === 'gain_muscle') {
    return 'muscle';
  }

  if (goal === 'lose_weight') {
    return 'fatLoss';
  }

  return null;
}

function mapOnboardingPlace(place: OnboardingProfile['trainingPlace']): TrainingPlace | 'mixed' | null {
  if (place === 'home' || place === 'gym' || place === 'mixed') {
    return place;
  }

  return null;
}

function isPlaceCompatible(cyclePlace: TrainingPlace, profilePlace: TrainingPlace | 'mixed') {
  return profilePlace === 'mixed' || cyclePlace === profilePlace;
}

function getCycleEquipment(cycle: TrainingCycle) {
  return [...new Set(cycle.days.flatMap((day) => day.exercises.map((exercise) => normalizeEquipment(exercise.equipment))))].filter(Boolean);
}

function getEquipmentScore(profileEquipment: string[], cycleEquipment: string[]) {
  if (!cycleEquipment.length || profileEquipment.includes('Все')) {
    return 20;
  }

  const normalizedProfileEquipment = profileEquipment.map(normalizeEquipment);
  const compatibleCount = cycleEquipment.filter((item) => normalizedProfileEquipment.some((profileItem) => isEquipmentCompatible(profileItem, item))).length;

  if (compatibleCount === cycleEquipment.length) {
    return 20;
  }

  if (compatibleCount > 0) {
    return 10;
  }

  return 0;
}

function normalizeEquipment(value: string) {
  const normalized = value.toLocaleLowerCase('ru-RU');

  if (normalized.includes('без') || normalized.includes('собственный') || normalized.includes('коврик')) {
    return 'bodyweight';
  }

  if (normalized.includes('штан')) {
    return 'barbell';
  }

  if (normalized.includes('гантел')) {
    return 'dumbbell';
  }

  if (normalized.includes('тренаж') || normalized.includes('блок')) {
    return 'machine';
  }

  if (normalized.includes('гир')) {
    return 'kettlebell';
  }

  if (normalized.includes('резин') || normalized.includes('лент')) {
    return 'band';
  }

  return normalized.trim();
}

function isEquipmentCompatible(profileEquipment: string, cycleEquipment: string) {
  if (cycleEquipment === 'bodyweight') {
    return true;
  }

  if (profileEquipment === cycleEquipment) {
    return true;
  }

  return profileEquipment === 'machine' && cycleEquipment === 'machine';
}

function getMuscleFocusScore(selectedMuscles: string[], cycle: TrainingCycle) {
  if (!selectedMuscles.length || selectedMuscles.includes('Все тело')) {
    return 5;
  }

  const muscles = cycle.focusMuscles.length
    ? cycle.focusMuscles
    : cycle.days.flatMap((day) => day.exercises.map((exercise) => exercise.muscleGroup));
  const cycleMuscles = new Set(muscles.map((muscle) => muscle.toLocaleLowerCase('ru-RU')));
  const matched = selectedMuscles.filter((muscle) => cycleMuscles.has(muscle.toLocaleLowerCase('ru-RU'))).length;

  return matched ? Math.min(5, matched * 2) : 0;
}

function getStrengthLevelByRatio(ratio: number, gender: Exclude<Gender, 'none'>): FitnessLevel {
  if (gender === 'female') {
    if (ratio >= 0.75) {
      return 'advanced';
    }

    if (ratio >= 0.4) {
      return 'intermediate';
    }

    return 'beginner';
  }

  if (ratio >= 1.25) {
    return 'advanced';
  }

  if (ratio >= 0.75) {
    return 'intermediate';
  }

  return 'beginner';
}

function maxLevel(first: FitnessLevel, second: FitnessLevel): FitnessLevel {
  const values: Record<FitnessLevel, number> = {
    beginner: 1,
    intermediate: 2,
    advanced: 3,
  };

  return values[first] >= values[second] ? first : second;
}

function isNearbyLevel(cycleLevel: AthleteLevel, effectiveLevel: AthleteLevel) {
  const values: Record<AthleteLevel, number> = {
    beginner: 1,
    intermediate: 2,
    advanced: 3,
  };

  return Math.abs(values[cycleLevel] - values[effectiveLevel]) === 1;
}

function roundToStep(value: number, step: number) {
  return Math.round(value / step) * step;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
