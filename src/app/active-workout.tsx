import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useOnboarding } from '@/context/onboarding-context';
import { exercises } from '@/data/fitness';
import { findTrainingCycleDay, type TrainingCycleDay, type TrainingCycleExercise, type TrainingSetPlan } from '@/data/training-cycle';
import { loadLocalCustomWorkout } from '@/lib/custom-workouts';
import { getSimilarExerciseDbExercises, searchExerciseDbExercises } from '@/lib/exercise-db-api';
import { getEffectiveLevel, personalizeTrainingDay, type StrengthProfileMap } from '@/lib/training-algorithm';
import { loadExerciseProgressionWeights, loadStrengthProfiles, saveAndSyncCompletedWorkout } from '@/lib/workout-history';
import type { CustomWorkout } from '@/types/custom-workout';
import type { Exercise } from '@/types/fitness';
import type { WorkoutAdjustmentInput } from '@/types/workout-history';

type CompletedSets = Record<string, boolean>;
type ActiveTrainingSet = TrainingSetPlan & { localId: string };
type ActiveTrainingCycleExercise = Omit<TrainingCycleExercise, 'sets'> & {
  sets: ActiveTrainingSet[];
};

function formatTimer(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(restSeconds).padStart(2, '0')}`;
}

function getSetKey(exerciseId: string, setIndex: number) {
  return `${exerciseId}-${setIndex}`;
}

function createActiveExercises(exercises: TrainingCycleExercise[], progressionWeights = new Map<string, number>()): ActiveTrainingCycleExercise[] {
  return exercises.map((exercise) => ({
    ...exercise,
    sets: applyProgressionWeight(exercise, progressionWeights.get(exercise.id)).sets.map((set, index) => ({
        ...set,
        localId: `${exercise.id}-initial-${index}`,
      })),
  }));
}

function applyProgressionWeight(exercise: TrainingCycleExercise, nextWeight?: number): TrainingCycleExercise {
  const firstWeightedSet = exercise.sets.find((set) => set.weightKg > 0);

  if (!nextWeight || !firstWeightedSet?.weightKg) {
    return exercise;
  }

  const multiplier = nextWeight / firstWeightedSet.weightKg;

  return {
    ...exercise,
    sets: exercise.sets.map((set) => ({
      ...set,
      weightKg: set.weightKg > 0 ? Math.max(0, Math.round((set.weightKg * multiplier) / 0.5) * 0.5) : set.weightKg,
    })),
  };
}

function createCustomTrainingDay(workout: CustomWorkout): TrainingCycleDay {
  return {
    id: workout.id,
    dayNumber: 1,
    type: 'workout',
    title: workout.title,
    focus: 'Своя тренировка',
    durationMinutes: 45,
    exercises: workout.exercises.map((workoutExercise) => {
      const exercise = exercises.find((item) => item.id === workoutExercise.exerciseId);

      return {
        id: workoutExercise.exerciseId,
        name: exercise?.name ?? workoutExercise.exerciseId,
        muscleGroup: exercise?.muscleGroup ?? 'Своя тренировка',
        equipment: exercise?.equipment ?? 'По выбору',
        restSeconds: 90,
        sets: workoutExercise.sets.map((set) => ({
          weightKg: Number(set.weightKg) || 0,
          reps: Number(set.reps) || 0,
        })),
      };
    }),
  };
}

export default function ActiveWorkoutScreen() {
  const { user } = useAuth();
  const { profile } = useOnboarding();
  const params = useLocalSearchParams<{ cycleId?: string; dayId?: string; customWorkoutId?: string }>();
  const plannedWorkout = useMemo(
    () => findTrainingCycleDay(params.cycleId, params.dayId),
    [params.cycleId, params.dayId],
  );
  const [customTrainingDay, setCustomTrainingDay] = useState<TrainingCycleDay | undefined>();
  const [strengthProfiles, setStrengthProfiles] = useState<StrengthProfileMap>({});
  const personalizedPlannedDay = useMemo(
    () => personalizeTrainingDay(plannedWorkout.day, profile, strengthProfiles),
    [plannedWorkout.day, profile, strengthProfiles],
  );
  const trainingDay = customTrainingDay ?? personalizedPlannedDay;
  const headerTitle = customTrainingDay ? 'Моя тренировка' : plannedWorkout.cycle.title;
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [expandedExerciseId, setExpandedExerciseId] = useState<string | undefined>(trainingDay.exercises[0]?.id);
  const nextAddedSetId = useRef(0);
  const [activeExercises, setActiveExercises] = useState<ActiveTrainingCycleExercise[]>(() =>
    createActiveExercises(trainingDay.exercises),
  );
  const [completedSets, setCompletedSets] = useState<CompletedSets>({});
  const [isFinishing, setIsFinishing] = useState(false);
  const [actionExercise, setActionExercise] = useState<ActiveTrainingCycleExercise | undefined>();
  const [replaceExercise, setReplaceExercise] = useState<ActiveTrainingCycleExercise | undefined>();
  const [progressionWeights, setProgressionWeights] = useState<Map<string, number>>(new Map());
  const [workoutAdjustments, setWorkoutAdjustments] = useState<WorkoutAdjustmentInput[]>([]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setElapsedSeconds((current) => current + 1);
    }, 1000);

    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    let isActive = true;

    if (!params.customWorkoutId) {
      setCustomTrainingDay(undefined);
      return () => {
        isActive = false;
      };
    }

    loadLocalCustomWorkout(params.customWorkoutId, user?.id)
      .then((workout) => {
        if (!isActive) {
          return;
        }

        setCustomTrainingDay(workout ? createCustomTrainingDay(workout) : undefined);
      })
      .catch((error) => {
        console.warn('Failed to load custom workout', error);
      });

    return () => {
      isActive = false;
    };
  }, [params.customWorkoutId, user?.id]);

  useEffect(() => {
    let isActive = true;

    loadStrengthProfiles(user?.id)
      .then((profiles) => {
        if (isActive) {
          setStrengthProfiles(profiles);
        }
      })
      .catch((error) => console.warn('Failed to load strength profiles', error));

    return () => {
      isActive = false;
    };
  }, [user?.id]);

  useEffect(() => {
    nextAddedSetId.current = 0;
    setElapsedSeconds(0);
    setCompletedSets({});
    setWorkoutAdjustments([]);
    setExpandedExerciseId(trainingDay.exercises[0]?.id);
    setActiveExercises(createActiveExercises(trainingDay.exercises, progressionWeights));
  }, [progressionWeights, trainingDay.id, trainingDay.exercises]);

  useEffect(() => {
    let isActive = true;

    if (params.customWorkoutId) {
      setProgressionWeights(new Map());
      return () => {
        isActive = false;
      };
    }

    loadExerciseProgressionWeights(trainingDay.exercises.map((exercise) => exercise.id), user?.id)
      .then((weights) => {
        if (isActive) {
          setProgressionWeights(weights);
        }
      })
      .catch((error) => console.warn('Failed to load exercise progression weights', error));

    return () => {
      isActive = false;
    };
  }, [params.customWorkoutId, trainingDay.id, trainingDay.exercises, user?.id]);

  const totalSets = useMemo(
    () => activeExercises.reduce((sum, exercise) => sum + exercise.sets.length, 0),
    [activeExercises],
  );
  const completedCount = Object.values(completedSets).filter(Boolean).length;
  const totalVolume = activeExercises.reduce((sum, exercise) => {
    return (
      sum +
      exercise.sets.reduce((exerciseSum, set, index) => {
        return completedSets[getSetKey(exercise.id, index)] ? exerciseSum + set.weightKg * set.reps : exerciseSum;
      }, 0)
    );
  }, 0);

  function toggleSet(exerciseId: string, setIndex: number) {
    const key = getSetKey(exerciseId, setIndex);
    setCompletedSets((current) => ({ ...current, [key]: !current[key] }));
  }

  function markAllSets() {
    const nextCompletedSets: CompletedSets = {};
    activeExercises.forEach((exercise) => {
      exercise.sets.forEach((_, index) => {
        nextCompletedSets[getSetKey(exercise.id, index)] = true;
      });
    });
    setCompletedSets(nextCompletedSets);
  }

  async function finishWorkout() {
    if (isFinishing) {
      return;
    }

    setIsFinishing(true);

    let workoutId: string | undefined;
    const addedSetAdjustments = activeExercises.flatMap((exercise) =>
      exercise.sets
        .filter((set) => set.localId.includes('-added-'))
        .map<WorkoutAdjustmentInput>(() => ({
          type: 'added_set',
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          muscleGroup: exercise.muscleGroup,
          detail: 'Добавлен дополнительный подход во время тренировки',
        })),
    );

    try {
      workoutId = await saveAndSyncCompletedWorkout({
        day: {
          ...trainingDay,
          exercises: activeExercises,
        },
        completedSets,
        durationSeconds: elapsedSeconds,
        athleteLevel: getEffectiveLevel(profile),
        adjustments: [...workoutAdjustments, ...addedSetAdjustments],
      }, user?.id);
    } catch (error) {
      console.warn('Failed to save completed workout', error);
    }

    router.replace({
      pathname: '/workout-complete',
      params: {
        completed: String(completedCount),
        exercises: String(activeExercises.length),
        total: String(totalSets),
        title: trainingDay.title,
        workoutId,
        volume: String(totalVolume),
        duration: String(elapsedSeconds),
      },
    });
  }

  function removeExercise(exerciseId: string) {
    const removedExercise = activeExercises.find((exercise) => exercise.id === exerciseId);

    if (removedExercise) {
      setWorkoutAdjustments((current) => [
        ...current,
        {
          type: 'removed_exercise',
          exerciseId: removedExercise.id,
          exerciseName: removedExercise.name,
          muscleGroup: removedExercise.muscleGroup,
          detail: 'Упражнение удалено из текущей тренировки',
        },
      ]);
    }

    setActiveExercises((currentExercises) => {
      const nextExercises = currentExercises.filter((exercise) => exercise.id !== exerciseId);

      if (expandedExerciseId === exerciseId) {
        setExpandedExerciseId(nextExercises[0]?.id);
      }

      return nextExercises;
    });
    setCompletedSets((current) => {
      const nextCompletedSets: CompletedSets = {};

      Object.entries(current).forEach(([key, value]) => {
        if (!key.startsWith(`${exerciseId}-`)) {
          nextCompletedSets[key] = value;
        }
      });

      return nextCompletedSets;
    });
    setActionExercise(undefined);
  }

  function addSet(exerciseId: string) {
    setActiveExercises((currentExercises) =>
      currentExercises.map((exercise) => {
        if (exercise.id !== exerciseId) {
          return exercise;
        }

        const lastSet = exercise.sets[exercise.sets.length - 1];
        const nextSet = lastSet ? { ...lastSet } : { weightKg: 0, reps: 0, localId: '' };

        return {
          ...exercise,
          sets: [
            ...exercise.sets,
            {
              ...nextSet,
              localId: `${exercise.id}-added-${nextAddedSetId.current++}`,
            },
          ],
        };
      }),
    );
  }

  function replaceActiveExercise(oldExerciseId: string, nextExercise: Exercise) {
    const oldExercise = activeExercises.find((exercise) => exercise.id === oldExerciseId);

    if (oldExercise) {
      setWorkoutAdjustments((current) => [
        ...current,
        {
          type: 'replaced_exercise',
          exerciseId: oldExercise.id,
          exerciseName: oldExercise.name,
          muscleGroup: oldExercise.muscleGroup,
          detail: `Заменено на ${nextExercise.name}`,
        },
      ]);
    }

    setActiveExercises((currentExercises) =>
      currentExercises.map((exercise) => {
        if (exercise.id !== oldExerciseId) {
          return exercise;
        }

        return {
          ...exercise,
          id: nextExercise.id,
          name: nextExercise.name,
          muscleGroup: nextExercise.muscleGroup,
          equipment: nextExercise.equipment,
        };
      }),
    );
    setCompletedSets((current) => {
      const nextCompletedSets: CompletedSets = {};

      Object.entries(current).forEach(([key, value]) => {
        if (!key.startsWith(oldExerciseId + '-')) {
          nextCompletedSets[key] = value;
        }
      });

      return nextCompletedSets;
    });
    setExpandedExerciseId(nextExercise.id);
    setReplaceExercise(undefined);
  }

  function removeSet(exerciseId: string, setIndex: number) {
    setActiveExercises((currentExercises) =>
      currentExercises.map((exercise) => {
        if (exercise.id !== exerciseId) {
          return exercise;
        }

        return {
          ...exercise,
          sets: exercise.sets.filter((_, index) => index !== setIndex),
        };
      }),
    );
    setCompletedSets((current) => {
      const nextCompletedSets: CompletedSets = {};

      Object.entries(current).forEach(([key, value]) => {
        if (!key.startsWith(`${exerciseId}-`)) {
          nextCompletedSets[key] = value;
          return;
        }

        const rawIndex = Number(key.replace(`${exerciseId}-`, ''));

        if (Number.isNaN(rawIndex) || rawIndex === setIndex) {
          return;
        }

        const nextIndex = rawIndex > setIndex ? rawIndex - 1 : rawIndex;
        nextCompletedSets[getSetKey(exerciseId, nextIndex)] = value;
      });

      return nextCompletedSets;
    });
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={styles.headerTextWrapper}>
          <Text style={styles.headerCycleTitle}>{headerTitle}</Text>
          <Text style={styles.headerTitle}>День {trainingDay.dayNumber} - {trainingDay.title}</Text>
          <Text style={styles.timer}>{formatTimer(elapsedSeconds)} <Text style={styles.editIcon}>✎</Text></Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {activeExercises.map((exercise, exerciseIndex) => {
          const isExpanded = expandedExerciseId === exercise.id;
          const completedExerciseSets = exercise.sets.filter((_, setIndex) => completedSets[getSetKey(exercise.id, setIndex)]).length;

          return (
            <View key={exercise.id} style={styles.exerciseCard}>
              <Pressable
                style={styles.exerciseHeader}
                onPress={() => setExpandedExerciseId(isExpanded ? undefined : exercise.id)}>
                <Text style={styles.chevron}>{isExpanded ? '⌃' : '⌄'}</Text>
                <View style={styles.thumbnail}>
                  <Text style={styles.thumbnailText}>{exerciseIndex + 1}</Text>
                </View>
                <View style={styles.exerciseTitleWrapper}>
                  <Text style={styles.exerciseName}>{exercise.name}</Text>
                  <Text style={styles.exerciseProgress}>{completedExerciseSets}/{exercise.sets.length} выполнено</Text>
                </View>
                <Pressable
                  hitSlop={12}
                  style={styles.menuButton}
                  onPress={() => setActionExercise(exercise)}>
                  <Text style={styles.menuDots}>⋮</Text>
                </Pressable>
              </Pressable>

              {isExpanded ? (
                <View style={styles.setList}>
                  {exercise.sets.map((set, setIndex) => {
                    const completed = completedSets[getSetKey(exercise.id, setIndex)];

                    return (
                      <SwipeableSetRow
                        key={set.localId}
                        completed={completed}
                        reps={set.reps}
                        setNumber={setIndex + 1}
                        weightKg={set.weightKg}
                        onPress={() => toggleSet(exercise.id, setIndex)}
                        onDelete={() => removeSet(exercise.id, setIndex)}
                      />
                    );
                  })}
                  <Pressable style={styles.addSetButton} onPress={() => addSet(exercise.id)}>
                    <Text style={styles.addSetText}>+ Добавить комплекс</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      <ExerciseActionModal
        exercise={actionExercise}
        onClose={() => setActionExercise(undefined)}
        onShowTechnique={(exercise) => {
          setActionExercise(undefined);
          router.push({
            pathname: '/exercise-details',
            params: { id: exercise.id },
          });
        }}
        onReplace={(exercise) => {
          setActionExercise(undefined);
          setReplaceExercise(exercise);
        }}
        onRemove={removeExercise}
      />

      <ReplaceExerciseModal
        exercise={replaceExercise}
        onClose={() => setReplaceExercise(undefined)}
        onSelect={(nextExercise) => replaceExercise && replaceActiveExercise(replaceExercise.id, nextExercise)}
      />

      <View style={styles.bottomBar}>
        <Pressable style={styles.allButton} onPress={markAllSets}>
          <Text style={styles.allIcon}>☑</Text>
          <Text style={styles.allText}>ВСЕ</Text>
        </Pressable>
        <Pressable style={[styles.finishButton, isFinishing && styles.finishButtonDisabled]} onPress={finishWorkout}>
          <Text style={styles.finishButtonText}>{isFinishing ? 'СОХРАНЯЕМ...' : 'ЗАВЕРШИТЬ ТРЕНИРОВКУ'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function ExerciseActionModal({
  exercise,
  onClose,
  onShowTechnique,
  onReplace,
  onRemove,
}: {
  exercise?: ActiveTrainingCycleExercise;
  onClose: () => void;
  onShowTechnique: (exercise: ActiveTrainingCycleExercise) => void;
  onReplace: (exercise: ActiveTrainingCycleExercise) => void;
  onRemove: (exerciseId: string) => void;
}) {
  return (
    <Modal visible={Boolean(exercise)} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <Pressable style={styles.actionSheet} onPress={() => {}}>
          <View style={styles.modalHandle} />
          <Text style={styles.actionTitle}>{exercise?.name}</Text>
          <Text style={styles.actionSubtitle}>Выбери действие для этого упражнения</Text>

          {exercise ? (
            <>
              <ActionButton title="Как мне сделать" subtitle="Открыть экран с техникой, фото и видео" onPress={() => onShowTechnique(exercise)} />
              <ActionButton title="Заменить" subtitle="Открыть подбор похожих упражнений и каталог" onPress={() => onReplace(exercise)} />
              <ActionButton danger title="Удалить упражнение" subtitle="Удалить из текущей тренировки" onPress={() => onRemove(exercise.id)} />
            </>
          ) : null}

          <Pressable style={styles.cancelButton} onPress={onClose}>
            <Text style={styles.cancelButtonText}>Отмена</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ActionButton({
  title,
  subtitle,
  danger,
  onPress,
}: {
  title: string;
  subtitle: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.actionButton} onPress={onPress}>
      <View>
        <Text style={[styles.actionButtonTitle, danger && styles.actionButtonDanger]}>{title}</Text>
        <Text style={styles.actionButtonSubtitle}>{subtitle}</Text>
      </View>
      <Text style={[styles.actionArrow, danger && styles.actionButtonDanger]}>›</Text>
    </Pressable>
  );
}

function ReplaceExerciseModal({
  exercise,
  onClose,
  onSelect,
}: {
  exercise?: ActiveTrainingCycleExercise;
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
}) {
  const [query, setQuery] = useState('');
  const [similarExercises, setSimilarExercises] = useState<Exercise[]>([]);
  const [searchResults, setSearchResults] = useState<Exercise[]>([]);

  useEffect(() => {
    let isActive = true;

    if (!exercise) {
      setQuery('');
      setSimilarExercises([]);
      setSearchResults([]);
      return () => {
        isActive = false;
      };
    }

    getSimilarExerciseDbExercises(exercise.id, 5)
      .then((items) => {
        if (isActive) {
          setSimilarExercises(items);
        }
      })
      .catch((error) => console.warn('Failed to load replacement suggestions', error));

    return () => {
      isActive = false;
    };
  }, [exercise]);

  useEffect(() => {
    let isActive = true;
    const timeoutId = setTimeout(() => {
      searchExerciseDbExercises({ query, muscle: query.trim() ? 'Все' : exercise?.muscleGroup ?? 'Все', limit: 12, offset: 0 })
        .then((result) => {
          if (isActive) {
            setSearchResults(result.exercises.filter((item) => item.id !== exercise?.id));
          }
        })
        .catch((error) => console.warn('Failed to search replacement exercises', error));
    }, 250);

    return () => {
      isActive = false;
      clearTimeout(timeoutId);
    };
  }, [exercise?.id, exercise?.muscleGroup, query]);

  const candidates = query.trim() ? searchResults : similarExercises.length ? similarExercises : searchResults;

  return (
    <Modal visible={Boolean(exercise)} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <Pressable style={styles.replaceSheet} onPress={() => {}}>
          <View style={styles.modalHandle} />
          <Text style={styles.actionTitle}>Заменить упражнение</Text>
          <Text style={styles.actionSubtitle}>{exercise?.name}</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск замены"
            placeholderTextColor="#8A8A8A"
            style={styles.replaceSearchInput}
          />
          <ScrollView style={styles.replaceList} contentContainerStyle={styles.replaceListContent}>
            {candidates.map((candidate) => (
              <Pressable key={candidate.id} style={styles.replaceRow} onPress={() => onSelect(candidate)}>
                <View style={styles.replaceIcon}>
                  <Text style={styles.replaceIconText}>{candidate.name.charAt(0)}</Text>
                </View>
                <View style={styles.replaceTextWrapper}>
                  <Text style={styles.replaceTitle}>{candidate.name}</Text>
                  <Text style={styles.replaceMeta}>{candidate.muscleGroup} · {candidate.equipment}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable style={styles.cancelButton} onPress={onClose}>
            <Text style={styles.cancelButtonText}>Отмена</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function SwipeableSetRow({
  completed,
  reps,
  setNumber,
  weightKg,
  onPress,
  onDelete,
}: {
  completed?: boolean;
  reps: number;
  setNumber: number;
  weightKg: number;
  onPress: () => void;
  onDelete: () => void;
}) {
  const translateX = useRef(new Animated.Value(0)).current;
  const startX = useRef(0);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 8 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
      },
      onPanResponderGrant: () => {
        translateX.stopAnimation((value) => {
          startX.current = value;
        });
      },
      onPanResponderMove: (_, gestureState) => {
        const nextX = Math.min(0, Math.max(-112, startX.current + gestureState.dx));
        translateX.setValue(nextX);
      },
      onPanResponderRelease: (_, gestureState) => {
        const shouldDelete = gestureState.dx < -88 || startX.current + gestureState.dx < -104;

        if (shouldDelete) {
          onDelete();
          return;
        }

        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    }),
  ).current;

  return (
    <View style={styles.swipeRowShell}>
      <View style={styles.deleteReveal}>
        <Text style={styles.deleteRevealText}>Удалить</Text>
      </View>
      <Animated.View style={[styles.swipeForeground, { transform: [{ translateX }] }]} {...panResponder.panHandlers}>
        <Pressable onPress={onPress} style={[styles.setRow, completed && styles.setRowCompleted]}>
          <View style={[styles.setCircle, completed && styles.setCircleCompleted]}>
            {completed ? <Text style={styles.checkText}>✓</Text> : null}
          </View>
          <Text style={styles.setNumber}>{setNumber}</Text>
          <View style={styles.valueBox}>
            <Text style={styles.valueText}>{weightKg}</Text>
          </View>
          <Text style={styles.unitText}>КГ</Text>
          <View style={styles.valueBox}>
            <Text style={styles.valueText}>{reps}</Text>
          </View>
          <Text style={styles.unitText}>Повтор.</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F1F1F3',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: '#111111',
    fontSize: 44,
    lineHeight: 44,
    fontWeight: '500',
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    color: '#111111',
    fontSize: 18,
    fontWeight: '700',
  },
  headerCycleTitle: {
    color: '#6D6D6D',
    fontSize: 13,
    fontWeight: '800',
  },
  timer: {
    color: '#000000',
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '900',
  },
  editIcon: {
    color: '#8D8D8D',
    fontSize: 22,
  },
  content: {
    paddingBottom: 120,
    gap: Spacing.two,
  },
  exerciseCard: {
    overflow: 'hidden',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  chevron: {
    width: 28,
    color: '#8A8A8A',
    fontSize: 28,
    fontWeight: '900',
  },
  thumbnail: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#F4F4F4',
  },
  thumbnailText: {
    color: '#111111',
    fontSize: 24,
    fontWeight: '900',
  },
  exerciseTitleWrapper: {
    flex: 1,
  },
  exerciseName: {
    color: '#000000',
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '900',
  },
  exerciseProgress: {
    marginTop: 7,
    color: '#111111',
    fontSize: 18,
    fontWeight: '600',
  },
  menuDots: {
    color: '#111111',
    fontSize: 28,
    fontWeight: '900',
  },
  menuButton: {
    width: 38,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  setList: {
    gap: 10,
    marginTop: Spacing.three,
  },
  swipeRowShell: {
    overflow: 'hidden',
    borderRadius: 24,
    backgroundColor: '#D33A2C',
  },
  deleteReveal: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: Spacing.three,
    backgroundColor: '#D33A2C',
  },
  deleteRevealText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  swipeForeground: {
    borderRadius: 24,
    backgroundColor: '#F2F2F2',
  },
  setRow: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.three,
    borderRadius: 24,
    backgroundColor: '#F2F2F2',
  },
  setRowCompleted: {
    backgroundColor: '#EAF7E5',
  },
  setCircle: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#DADADA',
    backgroundColor: '#F6F6F6',
  },
  setCircleCompleted: {
    borderColor: '#39A852',
    backgroundColor: '#39A852',
  },
  checkText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  setNumber: {
    width: 30,
    color: '#000000',
    fontSize: 26,
    fontWeight: '900',
    textAlign: 'center',
  },
  valueBox: {
    minWidth: 78,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#E4E4E4',
  },
  valueText: {
    color: '#8F8F8F',
    fontSize: 26,
    fontWeight: '900',
  },
  unitText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '900',
  },
  addSetButton: {
    minHeight: 70,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#F2F2F2',
  },
  addSetText: {
    color: '#111111',
    fontSize: 20,
    fontWeight: '600',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    backgroundColor: '#F7F7F8',
    borderTopWidth: 1,
    borderTopColor: '#E1E1E1',
  },
  allButton: {
    width: 76,
    height: 70,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  allIcon: {
    color: '#111111',
    fontSize: 24,
    fontWeight: '900',
  },
  allText: {
    color: '#111111',
    fontSize: 12,
    fontWeight: '900',
  },
  finishButton: {
    flex: 1,
    minHeight: 70,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#3D4FE0',
  },
  finishButtonDisabled: {
    opacity: 0.65,
  },
  finishButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: Spacing.two,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  actionSheet: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
  },
  modalHandle: {
    width: 52,
    height: 5,
    alignSelf: 'center',
    borderRadius: 99,
    backgroundColor: '#D7D7D7',
  },
  actionTitle: {
    marginTop: Spacing.one,
    color: '#111111',
    fontSize: 24,
    fontWeight: '900',
  },
  actionSubtitle: {
    color: '#777777',
    fontSize: 14,
    fontWeight: '700',
  },
  actionButton: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: '#F2F2F2',
  },
  actionButtonTitle: {
    color: '#111111',
    fontSize: 17,
    fontWeight: '900',
  },
  actionButtonSubtitle: {
    marginTop: 3,
    color: '#777777',
    fontSize: 13,
    fontWeight: '700',
  },
  actionButtonDanger: {
    color: '#D33A2C',
  },
  actionArrow: {
    color: '#111111',
    fontSize: 30,
    fontWeight: '900',
  },
  cancelButton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.one,
    borderRadius: 18,
    backgroundColor: '#111111',
  },
  cancelButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  replaceSheet: {
    maxHeight: '86%',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
  },
  replaceSearchInput: {
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    borderRadius: 18,
    backgroundColor: '#F2F2F2',
    color: '#111111',
    fontSize: 16,
    fontWeight: '800',
  },
  replaceList: {
    maxHeight: 390,
  },
  replaceListContent: {
    gap: Spacing.two,
  },
  replaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: 18,
    backgroundColor: '#F2F2F2',
  },
  replaceIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#111111',
  },
  replaceIconText: {
    color: '#DFF5CB',
    fontSize: 18,
    fontWeight: '900',
  },
  replaceTextWrapper: {
    flex: 1,
  },
  replaceTitle: {
    color: '#111111',
    fontSize: 16,
    fontWeight: '900',
  },
  replaceMeta: {
    marginTop: 3,
    color: '#777777',
    fontSize: 12,
    fontWeight: '800',
  },
  techniqueCard: {
    padding: Spacing.three,
    borderRadius: 20,
    backgroundColor: '#F2F2F2',
  },
  techniqueText: {
    color: '#111111',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
  },
});
