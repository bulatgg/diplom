import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppScreen } from '@/components/fitness/app-screen';
import { Card } from '@/components/fitness/card';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useOnboarding } from '@/context/onboarding-context';
import {
  getNextWorkoutDay,
  trainingCycleLibrary,
  type TrainingCycle,
  type TrainingCycleDay,
} from '@/data/training-cycle';
import { loadActiveCycleId, saveActiveCycleId } from '@/lib/cycle-preferences';
import { deleteAndSyncCustomWorkout, syncLocalCustomWorkouts } from '@/lib/custom-workouts';
import { saveRemoteAppProfile } from '@/lib/profile-sync';
import {
  addFavoriteSharedWorkout,
  loadFavoriteSharedWorkouts,
  loadSharedWorkoutCatalog,
  publishCustomWorkout,
  removeFavoriteSharedWorkout,
} from '@/lib/shared-workouts';
import {
  getEffectiveLevel,
  predictStrengthProgress,
  recommendTrainingCycles,
  type CycleRecommendation,
  type StrengthProgressPrediction,
  type StrengthProfileMap,
} from '@/lib/training-algorithm';
import { loadStrengthProfiles } from '@/lib/workout-history';
import type { CustomWorkout } from '@/types/custom-workout';
import type { SharedWorkout } from '@/types/shared-workout';

type HomeSegmentKey = 'main' | 'plans' | 'community' | 'predict';
type CommunitySegmentKey = 'catalog' | 'favorites';

const homeSegments: { key: HomeSegmentKey; title: string }[] = [
  { key: 'main', title: 'Главная' },
  { key: 'plans', title: 'Планы' },
  { key: 'community', title: 'Обмен' },
  { key: 'predict', title: 'Прогноз' },
];

function formatGoal(goal: string | null) {
  if (goal === 'gain_muscle') {
    return 'набор мышечной массы';
  }

  if (goal === 'lose_weight') {
    return 'похудеть';
  }

  return 'цель не выбрана';
}

function formatLevel(level: string | null) {
  if (level === 'beginner') {
    return 'новичок';
  }

  if (level === 'intermediate') {
    return 'продолжающий';
  }

  if (level === 'advanced') {
    return 'продвинутый';
  }

  return 'уровень не выбран';
}

function formatCycleGoal(goal: TrainingCycle['goal']) {
  const labels: Record<TrainingCycle['goal'], string> = {
    endurance: 'выносливость',
    fatLoss: 'похудение',
    muscle: 'масса',
    strength: 'сила',
  };

  return labels[goal];
}

function formatCyclePlace(place: TrainingCycle['place']) {
  return place === 'home' ? 'дом' : 'зал';
}

function formatCycleLevel(level: TrainingCycle['level']) {
  if (level === 'beginner') {
    return 'новичок';
  }

  if (level === 'intermediate') {
    return 'продолжающий';
  }

  return 'продвинутый';
}

function getDailyTip(goal: string | null) {
  if (goal === 'lose_weight') {
    return 'Сегодня фокус на регулярности: лучше стабильная тренировка на 70%, чем редкий максимум.';
  }

  if (goal === 'gain_muscle') {
    return 'Для набора массы держи прогрессию: добавляй вес или повторы постепенно, без резких скачков.';
  }

  return 'Перед рабочими подходами сделай разминку и пару легких разминочных сетов.';
}

function openWorkout(cycle: TrainingCycle, day: TrainingCycleDay) {
  if (day.type !== 'workout') {
    return;
  }

  router.push({
    pathname: '/active-workout',
    params: {
      cycleId: cycle.id,
      dayId: day.id,
    },
  });
}

function getCustomWorkoutVolume(workout: CustomWorkout) {
  return workout.exercises.reduce((sum, exercise) => {
    return (
      sum +
      exercise.sets.reduce((setSum, set) => {
        const weight = Number(set.weightKg) || 0;
        const reps = Number(set.reps) || 0;

        return setSum + weight * reps;
      }, 0)
    );
  }, 0);
}

export default function HomeScreen() {
  const { profile } = useOnboarding();
  const { user } = useAuth();
  const [activeSegment, setActiveSegment] = useState<HomeSegmentKey>('main');
  const [activeCycleId, setActiveCycleId] = useState(trainingCycleLibrary[0].id);
  const [localCustomWorkouts, setLocalCustomWorkouts] = useState<CustomWorkout[]>([]);
  const [sharedWorkouts, setSharedWorkouts] = useState<SharedWorkout[]>([]);
  const [favoriteSharedWorkouts, setFavoriteSharedWorkouts] = useState<SharedWorkout[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityMessage, setCommunityMessage] = useState<string | null>(null);
  const [strengthProfiles, setStrengthProfiles] = useState<StrengthProfileMap>({});
  const contentOpacity = useRef(new Animated.Value(1)).current;
  const contentTranslateX = useRef(new Animated.Value(0)).current;
  const activeCycle = useMemo(
    () => trainingCycleLibrary.find((cycle) => cycle.id === activeCycleId) ?? trainingCycleLibrary[0],
    [activeCycleId],
  );
  const recommendedCycles = useMemo(() => recommendTrainingCycles(profile, trainingCycleLibrary), [profile]);
  const nextDay = getNextWorkoutDay(activeCycle);
  useEffect(() => {
    let isActive = true;

    loadActiveCycleId()
      .then((storedCycleId) => {
        const cycleExists = trainingCycleLibrary.some((cycle) => cycle.id === storedCycleId);

        if (isActive && storedCycleId && cycleExists) {
          setActiveCycleId(storedCycleId);
        }
      })
      .catch((error) => {
        console.warn('Failed to load active cycle id', error);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const refreshSharedWorkouts = useCallback(async (isActive = true) => {
    setCommunityLoading(true);

    try {
      const [catalog, favorites] = await Promise.all([
        loadSharedWorkoutCatalog(user?.id),
        user?.id ? loadFavoriteSharedWorkouts(user.id) : Promise.resolve([]),
      ]);

      if (isActive) {
        setSharedWorkouts(catalog);
        setFavoriteSharedWorkouts(favorites);
      }
    } catch (error) {
      console.warn('Failed to load shared workouts', error);

      if (isActive) {
        setCommunityMessage('Не удалось загрузить каталог. Проверь VPN или подключение к Supabase.');
      }
    } finally {
      if (isActive) {
        setCommunityLoading(false);
      }
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      loadActiveCycleId()
        .then((storedCycleId) => {
          const cycleExists = trainingCycleLibrary.some((cycle) => cycle.id === storedCycleId);

          if (isActive && storedCycleId && cycleExists) {
            setActiveCycleId(storedCycleId);
          }
        })
        .catch((error) => {
          console.warn('Failed to refresh active cycle id', error);
        });

      syncLocalCustomWorkouts(user?.id)
        .then((workouts) => {
          if (isActive) {
            setLocalCustomWorkouts(workouts);
          }
        })
        .catch((error) => {
          console.warn('Failed to load local custom workouts', error);
        });

      refreshSharedWorkouts(isActive);

      loadStrengthProfiles(user?.id)
        .then((profiles) => {
          if (isActive) {
            setStrengthProfiles(profiles);
          }
        })
        .catch((error) => console.warn('Failed to load strength profiles for prediction', error));

      return () => {
        isActive = false;
      };
    }, [refreshSharedWorkouts, user?.id]),
  );

  useEffect(() => {
    contentOpacity.setValue(0);
    contentTranslateX.setValue(18);

    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(contentTranslateX, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [activeSegment, contentOpacity, contentTranslateX]);

  function selectCycle(cycleId: string) {
    setActiveCycleId(cycleId);
    saveActiveCycleId(cycleId).catch((error) => {
      console.warn('Failed to save active cycle id', error);
    });

    if (user?.id) {
      saveRemoteAppProfile(user.id, profile, cycleId).catch((error) => {
        console.warn('Failed to sync active cycle id', error);
      });
    }
  }

  async function deleteCustomWorkout(workoutId: string) {
    const workout = localCustomWorkouts.find((item) => item.id === workoutId);

    if (workout) {
      await deleteAndSyncCustomWorkout(workout, user?.id);
    }

    setLocalCustomWorkouts((current) => current.filter((workout) => workout.id !== workoutId));
  }

  async function publishWorkout(workout: CustomWorkout) {
    if (!user?.id) {
      setCommunityMessage('Чтобы опубликовать тренировку, сначала войди в аккаунт.');
      return;
    }

    setCommunityMessage('Публикуем тренировку...');

    try {
      await publishCustomWorkout(workout, user.id);
      await refreshSharedWorkouts();
      setCommunityMessage('Тренировка опубликована в каталоге.');
      setActiveSegment('community');
    } catch (error) {
      console.warn('Failed to publish workout', error);
      setCommunityMessage('Не получилось опубликовать тренировку. Проверь подключение к Supabase.');
    }
  }

  async function toggleFavorite(sharedWorkout: SharedWorkout) {
    if (!user?.id) {
      setCommunityMessage('Чтобы добавлять в избранное, сначала войди в аккаунт.');
      return;
    }

    try {
      if (sharedWorkout.isFavorite) {
        await removeFavoriteSharedWorkout(user.id, sharedWorkout.id);
      } else {
        await addFavoriteSharedWorkout(user.id, sharedWorkout.id);
      }

      await refreshSharedWorkouts();
      setCommunityMessage(sharedWorkout.isFavorite ? 'Убрали из избранного.' : 'Добавили в избранное.');
    } catch (error) {
      console.warn('Failed to update favorite workout', error);
      setCommunityMessage('Не получилось обновить избранное. Проверь подключение к Supabase.');
    }
  }

  return (
    <AppScreen>
      <View style={styles.topBar}>
        <Text style={styles.screenTitle}>Тренировки</Text>
      </View>

      <View style={styles.segmentShell}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.segmentRow}>
          {homeSegments.map((segment) => (
            <HomeSegment
              key={segment.key}
              title={segment.title}
              active={activeSegment === segment.key}
              onPress={() => setActiveSegment(segment.key)}
            />
          ))}
        </ScrollView>
      </View>

      <Animated.View
        key={activeSegment}
        style={[
          styles.segmentPage,
          {
            opacity: contentOpacity,
            transform: [{ translateX: contentTranslateX }],
          },
        ]}>
        {activeSegment === 'main' ? (
          <MainPage activeCycle={activeCycle} nextDay={nextDay} profile={profile} />
        ) : null}

        {activeSegment === 'plans' ? (
          <PlansPage
            activeCycle={activeCycle}
            activeCycleId={activeCycleId}
            localCustomWorkouts={localCustomWorkouts}
            recommendedCycles={recommendedCycles}
            onDeleteCustomWorkout={deleteCustomWorkout}
            onPublishCustomWorkout={publishWorkout}
            onSelectCycle={selectCycle}
          />
        ) : null}
        {activeSegment === 'community' ? (
          <CommunityPage
            favoriteWorkouts={favoriteSharedWorkouts}
            isLoading={communityLoading}
            message={communityMessage}
            sharedWorkouts={sharedWorkouts}
            userId={user?.id}
            onRefresh={refreshSharedWorkouts}
            onToggleFavorite={toggleFavorite}
          />
        ) : null}
        {activeSegment === 'predict' ? <PredictPage profile={profile} strengthProfiles={strengthProfiles} /> : null}
      </Animated.View>
    </AppScreen>
  );
}

function MainPage({
  activeCycle,
  nextDay,
  profile,
}: {
  activeCycle: TrainingCycle;
  nextDay: TrainingCycleDay;
  profile: ReturnType<typeof useOnboarding>['profile'];
}) {
  const workoutDays = activeCycle.days.filter((day) => day.type === 'workout').length;
  const [previewVisible, setPreviewVisible] = useState(false);

  return (
    <>
      <View style={styles.hero}>
        <Text style={styles.kicker}>Sport Mentor</Text>
        <Text style={styles.title}>Привет, спортсмен</Text>
        <Text style={styles.subtitle}>
          Цель: {formatGoal(profile.goal)} · Уровень: {formatLevel(profile.fitnessLevel)}
        </Text>
      </View>

      <Card style={styles.todayCard}>
        <Text style={styles.cardEyebrow}>Активный цикл</Text>
        <Text style={styles.todayTitle}>{activeCycle.title}</Text>
        <Text style={styles.cardText}>{activeCycle.description}</Text>
        <View style={styles.workoutMetaRow}>
          <Text style={styles.workoutMeta}>30 дней</Text>
          <Text style={styles.workoutMeta}>{workoutDays} тренировок</Text>
          <Text style={styles.workoutMeta}>{formatCyclePlace(activeCycle.place)}</Text>
        </View>

        <Pressable style={styles.todayTaskCard} onPress={() => openWorkout(activeCycle, nextDay)}>
          <Text style={styles.todayTaskLabel}>Ближайший тренировочный день</Text>
          <Text style={styles.todayTaskTitle}>День {nextDay.dayNumber}: {nextDay.title}</Text>
          <Text style={styles.cardText}>{nextDay.focus}</Text>
        </Pressable>

        <Pressable style={styles.primaryButton} onPress={() => openWorkout(activeCycle, nextDay)}>
          <Text style={styles.primaryButtonText}>Начать тренировку</Text>
        </Pressable>
        <Pressable style={styles.outlineButton} onPress={() => setPreviewVisible(true)}>
          <Text style={styles.outlineButtonText}>Смотреть цикл</Text>
        </Pressable>
      </Card>

      <Card style={styles.tipCard}>
        <Text style={styles.cardEyebrow}>Совет дня</Text>
        <Text style={styles.tipText}>{getDailyTip(profile.goal)}</Text>
      </Card>

      <CyclePreviewModal cycle={activeCycle} visible={previewVisible} onClose={() => setPreviewVisible(false)} />
    </>
  );
}

function HomeSegment({
  title,
  active,
  onPress,
}: {
  title: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.segmentChip, active && styles.segmentChipActive]}>
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{title}</Text>
    </Pressable>
  );
}

function PlansPage({
  activeCycle,
  activeCycleId,
  localCustomWorkouts,
  recommendedCycles,
  onDeleteCustomWorkout,
  onPublishCustomWorkout,
  onSelectCycle,
}: {
  activeCycle: TrainingCycle;
  activeCycleId: string;
  localCustomWorkouts: CustomWorkout[];
  recommendedCycles: CycleRecommendation[];
  onDeleteCustomWorkout: (workoutId: string) => void;
  onPublishCustomWorkout: (workout: CustomWorkout) => void;
  onSelectCycle: (cycleId: string) => void;
}) {
  const otherCycles = recommendedCycles.filter((recommendation) => recommendation.cycle.id !== activeCycleId);
  const [previewCycle, setPreviewCycle] = useState<TrainingCycle | null>(null);

  return (
    <>
      <Card style={styles.segmentInfoCard}>
        <Text style={styles.cardEyebrow}>Готовые программы</Text>
        <Text style={styles.todayTitle}>Циклы под цель, уровень и место</Text>
        <Text style={styles.cardText}>
          Выбери программу на 30 дней: приложение учитывает анкету, доступное оборудование и историю тренировок.
        </Text>
      </Card>

      <Text style={styles.sectionTitle}>Выбранный цикл</Text>
      <CyclePlanCard cycle={activeCycle} selected onPreview={() => setPreviewCycle(activeCycle)} />

      <Text style={styles.sectionTitle}>Мои тренировки</Text>
      {localCustomWorkouts.length ? (
        localCustomWorkouts.map((workout) => (
          <LocalWorkoutCard
            key={workout.id}
            workout={workout}
            onDelete={() => onDeleteCustomWorkout(workout.id)}
            onEdit={() => {
              router.push({
                pathname: '/builder',
                params: { editWorkoutId: workout.id },
              });
            }}
            onPublish={() => onPublishCustomWorkout(workout)}
          />
        ))
      ) : (
        <Card>
          <Text style={styles.cardTitle}>Нет своих тренировок</Text>
          <Text style={styles.cardText}>Создай тренировку в конструкторе, и она появится здесь в твоем списке.</Text>
        </Card>
      )}

      <Text style={styles.sectionTitle}>Подходит под анкету</Text>
      {otherCycles.map((recommendation, index) => (
        <CyclePlanCard
          key={recommendation.cycle.id}
          cycle={recommendation.cycle}
          recommendation={recommendation}
          recommended={index === 0}
          onPreview={() => setPreviewCycle(recommendation.cycle)}
          onSelect={() => onSelectCycle(recommendation.cycle.id)}
        />
      ))}
      <CyclePreviewModal cycle={previewCycle} visible={Boolean(previewCycle)} onClose={() => setPreviewCycle(null)} />
    </>
  );
}

function LocalWorkoutCard({
  workout,
  onDelete,
  onEdit,
  onPublish,
}: {
  workout: CustomWorkout;
  onDelete: () => void;
  onEdit: () => void;
  onPublish: () => void;
}) {
  const totalSets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const totalVolume = getCustomWorkoutVolume(workout);

  return (
    <Card style={styles.localWorkoutCard}>
      <Text style={styles.cardEyebrow}>моя тренировка</Text>
      <Text style={styles.todayTitle}>{workout.title}</Text>
      <Text style={styles.cardText}>
        Тренировка сохранена в твоем профиле. Ее можно запустить, изменить или опубликовать в общий каталог.
      </Text>
      <View style={styles.workoutMetaRow}>
        <Text style={styles.workoutMeta}>{workout.exercises.length} упр.</Text>
        <Text style={styles.workoutMeta}>{totalSets} подходов</Text>
        <Text style={styles.workoutMeta}>{Math.round(totalVolume)} кг</Text>
        <Text style={styles.workoutMeta}>{workout.remoteId ? 'Синхронизировано' : 'На устройстве'}</Text>
      </View>
      <View style={styles.localWorkoutActions}>
        <Pressable
          style={styles.secondaryButton}
          onPress={() => {
            router.push({
              pathname: '/active-workout',
              params: { customWorkoutId: workout.id },
            });
          }}>
          <Text style={styles.secondaryButtonText}>Начать</Text>
        </Pressable>
        <Pressable style={styles.editLocalButton} onPress={onEdit}>
          <Text style={styles.editLocalButtonText}>Изменить</Text>
        </Pressable>
        <Pressable style={styles.publishLocalButton} onPress={onPublish}>
          <Text style={styles.publishLocalButtonText}>Опубликовать</Text>
        </Pressable>
        <Pressable style={styles.deleteLocalButton} onPress={onDelete}>
          <Text style={styles.deleteLocalButtonText}>Удалить</Text>
        </Pressable>
      </View>
    </Card>
  );
}

function CyclePlanCard({
  cycle,
  selected,
  recommended,
  recommendation,
  onPreview,
  onSelect,
}: {
  cycle: TrainingCycle;
  selected?: boolean;
  recommended?: boolean;
  recommendation?: CycleRecommendation;
  onPreview?: () => void;
  onSelect?: () => void;
}) {
  const workoutDays = cycle.days.filter((day) => day.type === 'workout').length;
  const recommendationLabel = recommendation
    ? recommendation.tier === 'best'
      ? 'лучше всего'
      : recommendation.tier === 'good'
        ? 'хорошо подходит'
        : 'доступный вариант'
    : null;

  return (
    <Card style={[styles.cyclePlanCard, selected && styles.selectedCycleCard]}>
      <Text style={styles.cardEyebrow}>{selected ? 'активный план' : recommended ? 'рекомендация' : 'план тренировок'}</Text>
      <Text style={styles.todayTitle}>{cycle.title}</Text>
      <Text style={styles.cardText}>{cycle.description}</Text>
      {recommendation ? (
        <View style={styles.recommendationBox}>
          <Text style={styles.recommendationTitle}>
            {recommendationLabel} · {recommendation.score} баллов
          </Text>
          <Text style={styles.recommendationText}>{recommendation.reasons.slice(0, 3).join(' · ')}</Text>
        </View>
      ) : null}
      <View style={styles.workoutMetaRow}>
        <Text style={styles.workoutMeta}>{cycle.durationDays} дней</Text>
        <Text style={styles.workoutMeta}>{workoutDays} тренировок</Text>
        <Text style={styles.workoutMeta}>{formatCyclePlace(cycle.place)}</Text>
        <Text style={styles.workoutMeta}>{formatCycleLevel(cycle.level)}</Text>
        <Text style={styles.workoutMeta}>{formatCycleGoal(cycle.goal)}</Text>
      </View>
      <View style={styles.planDetailsBox}>
        <Text style={styles.planDetailsText}>Фокус: {cycle.focusMuscles.slice(0, 4).join(', ')}</Text>
        <Text style={styles.planDetailsText}>Инвентарь: {cycle.equipment.slice(0, 4).join(', ')}</Text>
        <Text style={styles.planDetailsText}>Подходит: {cycle.recommendedFor.slice(0, 2).join(', ')}</Text>
      </View>
      <View style={styles.planActions}>
        <Pressable style={styles.outlineButton} onPress={onPreview}>
          <Text style={styles.outlineButtonText}>Смотреть цикл</Text>
        </Pressable>
        {!selected ? (
          <Pressable style={styles.secondaryButton} onPress={onSelect}>
            <Text style={styles.secondaryButtonText}>Выбрать цикл</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

function CyclePreviewModal({
  cycle,
  visible,
  onClose,
}: {
  cycle: TrainingCycle | null;
  visible: boolean;
  onClose: () => void;
}) {
  if (!cycle) {
    return null;
  }

  const workoutDays = cycle.days.filter((day) => day.type === 'workout').length;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.previewSafeArea}>
        <View style={styles.previewHeader}>
          <View style={styles.previewHeaderText}>
            <Text style={styles.cardEyebrow}>Просмотр цикла</Text>
            <Text style={styles.previewTitle}>{cycle.title}</Text>
            <Text style={styles.previewSubtitle}>
              {cycle.durationDays} дней · {workoutDays} тренировок · {formatCyclePlace(cycle.place)} · {formatCycleLevel(cycle.level)}
            </Text>
          </View>
          <Pressable style={styles.previewCloseButton} onPress={onClose}>
            <Text style={styles.previewCloseText}>×</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.previewContent} showsVerticalScrollIndicator={false}>
          <Card style={styles.previewSummaryCard}>
            <Text style={styles.cardTitle}>О программе</Text>
            <Text style={styles.cardText}>{cycle.description}</Text>
            <View style={styles.workoutMetaRow}>
              {cycle.tags.map((tag) => (
                <Text key={tag} style={styles.workoutMeta}>{tag}</Text>
              ))}
            </View>
          </Card>

          {cycle.days.map((day) => (
            <CyclePreviewDay key={day.id} cycle={cycle} day={day} onClose={onClose} />
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

function CyclePreviewDay({
  cycle,
  day,
  onClose,
}: {
  cycle: TrainingCycle;
  day: TrainingCycleDay;
  onClose: () => void;
}) {
  const isWorkout = day.type === 'workout';

  return (
    <Card style={[styles.previewDayCard, !isWorkout && styles.previewRestCard]}>
      <View style={styles.previewDayHeader}>
        <View style={[styles.previewDayBadge, isWorkout ? styles.previewDayBadgeWorkout : styles.previewDayBadgeRest]}>
          <Text style={[styles.previewDayBadgeText, isWorkout && styles.previewDayBadgeTextWorkout]}>{day.dayNumber}</Text>
        </View>
        <View style={styles.previewDayText}>
          <Text style={styles.previewDayTitle}>{day.title}</Text>
          <Text style={styles.previewDayFocus}>{day.focus}</Text>
        </View>
        <Text style={styles.previewDayDuration}>{day.durationMinutes} мин</Text>
      </View>

      {isWorkout ? (
        <>
          <View style={styles.previewExerciseList}>
            {day.exercises.map((exercise) => (
              <View key={exercise.id} style={styles.previewExerciseRow}>
                <Text style={styles.previewExerciseName}>{exercise.name}</Text>
                <Text style={styles.previewExerciseMeta}>
                  {exercise.sets.length} подхода · {exercise.equipment} · отдых {exercise.restSeconds}с
                </Text>
              </View>
            ))}
          </View>
          <Pressable
            style={styles.previewStartButton}
            onPress={() => {
              onClose();
              openWorkout(cycle, day);
            }}>
            <Text style={styles.previewStartButtonText}>Начать этот день</Text>
          </Pressable>
        </>
      ) : (
        <Text style={styles.previewRestText}>День восстановления: прогулка, растяжка или легкая активность по самочувствию.</Text>
      )}
    </Card>
  );
}

function CommunityPage({
  favoriteWorkouts,
  isLoading,
  message,
  sharedWorkouts,
  userId,
  onRefresh,
  onToggleFavorite,
}: {
  favoriteWorkouts: SharedWorkout[];
  isLoading: boolean;
  message: string | null;
  sharedWorkouts: SharedWorkout[];
  userId?: string | null;
  onRefresh: () => void;
  onToggleFavorite: (workout: SharedWorkout) => void;
}) {
  const [activeCommunitySegment, setActiveCommunitySegment] = useState<CommunitySegmentKey>('catalog');
  const visibleWorkouts = activeCommunitySegment === 'catalog' ? sharedWorkouts : favoriteWorkouts;

  return (
    <>
      <Card style={styles.segmentInfoCard}>
        <Text style={styles.cardEyebrow}>Обмен тренировками</Text>
        <Text style={styles.todayTitle}>Каталог и избранное</Text>
        <Text style={styles.cardText}>
          Здесь можно смотреть опубликованные тренировки других пользователей и сохранять понравившиеся в избранное.
        </Text>
      </Card>

      <View style={styles.communityTabs}>
        <CommunitySegment
          active={activeCommunitySegment === 'catalog'}
          title="Каталог планов"
          onPress={() => setActiveCommunitySegment('catalog')}
        />
        <CommunitySegment
          active={activeCommunitySegment === 'favorites'}
          title="Избранное"
          onPress={() => setActiveCommunitySegment('favorites')}
        />
      </View>

      {message ? (
        <Card style={styles.messageCard}>
          <Text style={styles.cardText}>{message}</Text>
        </Card>
      ) : null}

      {!userId ? (
        <Card>
          <Text style={styles.cardTitle}>Нужен аккаунт</Text>
          <Text style={styles.cardText}>Каталог можно смотреть без входа, но добавление в избранное и публикация тренировок работают после авторизации.</Text>
        </Card>
      ) : null}

      <Card style={styles.planStubCard}>
        <Text style={styles.cardEyebrow}>каталог</Text>
        <Text style={styles.cardTitle}>Планы на несколько дней</Text>
        <Text style={styles.cardText}>
          В этом разделе собраны тренировки, которыми пользователи делятся с сообществом.
        </Text>
      </Card>

      <View style={styles.cardHeaderCompact}>
        <Text style={styles.sectionTitle}>{activeCommunitySegment === 'catalog' ? 'Каталог' : 'Избранное'}</Text>
        <Pressable style={styles.refreshButton} onPress={onRefresh}>
          <Text style={styles.refreshButtonText}>{isLoading ? 'Загрузка...' : 'Обновить'}</Text>
        </Pressable>
      </View>

      {visibleWorkouts.length ? (
        visibleWorkouts.map((workout) => (
          <SharedWorkoutCard key={workout.id} workout={workout} onToggleFavorite={() => onToggleFavorite(workout)} />
        ))
      ) : (
        <Card>
          <Text style={styles.cardTitle}>{activeCommunitySegment === 'catalog' ? 'Каталог пустой' : 'В избранном пусто'}</Text>
          <Text style={styles.cardText}>
            {activeCommunitySegment === 'catalog'
              ? 'Опубликуй свою тренировку из вкладки "Планы", и она появится здесь.'
              : 'Добавь тренировку из каталога, чтобы она появилась в этом списке.'}
          </Text>
        </Card>
      )}
    </>
  );
}

function CommunitySegment({
  active,
  title,
  onPress,
}: {
  active: boolean;
  title: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.communityTab, active && styles.communityTabActive]}>
      <Text style={[styles.communityTabText, active && styles.communityTabTextActive]}>{title}</Text>
    </Pressable>
  );
}

function SharedWorkoutCard({ workout, onToggleFavorite }: { workout: SharedWorkout; onToggleFavorite: () => void }) {
  const totalSets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);

  return (
    <Card style={styles.sharedWorkoutCard}>
      <Text style={styles.cardEyebrow}>{workout.kind === 'training_plan' ? 'план тренировок' : 'разовая тренировка'}</Text>
      <Text style={styles.todayTitle}>{workout.title}</Text>
      <Text style={styles.cardText}>{workout.description ?? 'Описание не добавлено.'}</Text>
      <View style={styles.workoutMetaRow}>
        <Text style={styles.workoutMeta}>{workout.exercises.length} упр.</Text>
        <Text style={styles.workoutMeta}>{totalSets} подходов</Text>
        <Text style={styles.workoutMeta}>{workout.downloadsCount} сохранений</Text>
      </View>
      <Pressable style={workout.isFavorite ? styles.deleteLocalButton : styles.secondaryButton} onPress={onToggleFavorite}>
        <Text style={workout.isFavorite ? styles.deleteLocalButtonText : styles.secondaryButtonText}>
          {workout.isFavorite ? 'Убрать из избранного' : 'В избранное'}
        </Text>
      </Pressable>
    </Card>
  );
}

function PredictPage({
  profile,
  strengthProfiles,
}: {
  profile: ReturnType<typeof useOnboarding>['profile'];
  strengthProfiles: StrengthProfileMap;
}) {
  const effectiveLevel = getEffectiveLevel(profile);
  const predictions = Object.entries(strengthProfiles)
    .filter(([, strengthProfile]) => strengthProfile?.estimatedOneRepMax)
    .map(([pattern, strengthProfile]) =>
      predictStrengthProgress(
        pattern as StrengthProgressPrediction['pattern'],
        strengthProfile?.estimatedOneRepMax ?? 0,
        effectiveLevel,
        2,
        strengthProfile?.confidence ?? 0.4,
      ),
    );
  const fallbackPrediction = !predictions.length && !profile.strengthTest.skipped && profile.strengthTest.estimatedOneRepMax > 0
    ? predictStrengthProgress(profile.strengthTest.exercise, profile.strengthTest.estimatedOneRepMax, effectiveLevel, 2, 0.35)
    : null;
  const visiblePredictions = fallbackPrediction ? [fallbackPrediction] : predictions;

  return (
    <>
      <Card style={styles.segmentInfoCard}>
        <Text style={styles.cardEyebrow}>Прогноз силы</Text>
        <Text style={styles.todayTitle}>Прогноз на 2 недели</Text>
        <Text style={styles.cardText}>
          Прогноз строится по истории тренировок и силовому профилю. Чем больше завершенных занятий, тем выше уверенность расчета.
        </Text>
      </Card>

      {visiblePredictions.length ? (
        visiblePredictions.map((prediction) => (
          <StrengthPredictionCard key={prediction.pattern} prediction={prediction} />
        ))
      ) : (
        <Card>
          <Text style={styles.cardTitle}>Недостаточно данных</Text>
          <Text style={styles.cardText}>
            Заверши одну-две тренировки или укажи 1ПМ в анкете, и здесь появится прогноз по жиму, приседу, тяге и другим движениям.
          </Text>
        </Card>
      )}
    </>
  );
}

function StrengthPredictionCard({ prediction }: { prediction: StrengthProgressPrediction }) {
  return (
    <Card style={styles.predictionCard}>
      <Text style={styles.cardEyebrow}>{formatStrengthPattern(prediction.pattern)}</Text>
      <Text style={styles.todayTitle}>{prediction.predictedOneRepMax.toFixed(1)} кг</Text>
      <Text style={styles.cardText}>
        Сейчас примерно {prediction.currentOneRepMax.toFixed(1)} кг. Реалистичный диапазон через {prediction.weeks} недели:
        {' '}
        {prediction.conservativeOneRepMax.toFixed(1)}-{prediction.optimisticOneRepMax.toFixed(1)} кг.
      </Text>
      <View style={styles.workoutMetaRow}>
        <Text style={styles.workoutMeta}>уверенность {Math.round(prediction.confidence * 100)}%</Text>
        <Text style={styles.workoutMeta}>без резких скачков</Text>
      </View>
    </Card>
  );
}

function formatStrengthPattern(pattern: StrengthProgressPrediction['pattern']) {
  const labels: Record<StrengthProgressPrediction['pattern'], string> = {
    arms: 'руки',
    bench: 'жимовой паттерн',
    cardio: 'кардио',
    core: 'корпус',
    deadlift: 'тяговая сила',
    general: 'общая сила',
    pull: 'тяга спины',
    shoulder_press: 'жим над головой',
    squat: 'присед',
  };

  return labels[pattern];
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  screenTitle: {
    color: '#17211A',
    fontSize: 24,
    fontWeight: '900',
  },
  segmentShell: {
    marginTop: Spacing.one,
    padding: 5,
    borderRadius: 26,
    backgroundColor: '#EEF0E9',
    borderWidth: 1,
    borderColor: '#E2E7DA',
    overflow: 'visible',
  },
  segmentRow: {
    gap: 6,
    paddingRight: Spacing.two,
  },
  segmentChip: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: 21,
  },
  segmentChipActive: {
    backgroundColor: '#17211A',
  },
  segmentText: {
    color: '#66705F',
    fontSize: 14,
    fontWeight: '900',
  },
  segmentTextActive: {
    color: '#F8FFE9',
  },
  segmentPage: {
    gap: Spacing.three,
  },
  hero: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  kicker: {
    color: '#62724A',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    color: '#17211A',
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '900',
  },
  subtitle: {
    color: '#60685D',
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '500',
  },
  todayCard: {
    gap: Spacing.three,
    backgroundColor: '#F6FFC9',
  },
  cardEyebrow: {
    color: '#6C792F',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  todayTitle: {
    color: '#17211A',
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '900',
  },
  cardHeaderCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  cardTitle: {
    color: '#17211A',
    fontSize: 22,
    fontWeight: '900',
  },
  cardText: {
    color: '#4F594C',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
  },
  workoutMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  workoutMeta: {
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#E7F6D3',
    color: '#45582D',
    fontSize: 12,
    fontWeight: '900',
  },
  todayTaskCard: {
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
  },
  todayTaskLabel: {
    color: '#66705F',
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  todayTaskTitle: {
    color: '#17211A',
    fontSize: 19,
    fontWeight: '900',
  },
  primaryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#17211A',
  },
  primaryButtonText: {
    color: '#F8FFE9',
    fontWeight: '800',
  },
  secondaryButton: {
    alignSelf: 'flex-start',
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#17211A',
  },
  secondaryButtonText: {
    color: '#F8FFE9',
    fontWeight: '900',
  },
  outlineButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E2C4',
  },
  outlineButtonText: {
    color: '#17211A',
    fontWeight: '900',
  },
  segmentInfoCard: {
    backgroundColor: '#F6FFC9',
  },
  sectionTitle: {
    color: '#17211A',
    fontSize: 24,
    fontWeight: '900',
  },
  cyclePlanCard: {
    gap: Spacing.two,
  },
  recommendationBox: {
    gap: 4,
    padding: Spacing.two,
    borderRadius: 18,
    backgroundColor: '#EEF8DE',
  },
  recommendationTitle: {
    color: '#17211A',
    fontSize: 14,
    fontWeight: '900',
  },
  recommendationText: {
    color: '#55604F',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  planDetailsBox: {
    gap: 5,
    padding: Spacing.two,
    borderRadius: 18,
    backgroundColor: '#F4F5F1',
  },
  planDetailsText: {
    color: '#55604F',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  selectedCycleCard: {
    backgroundColor: '#F6FFC9',
  },
  planActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  previewSafeArea: {
    flex: 1,
    backgroundColor: '#F1F1F3',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.two,
    backgroundColor: '#F6FFC9',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE9CF',
  },
  previewHeaderText: {
    flex: 1,
  },
  previewTitle: {
    marginTop: 4,
    color: '#17211A',
    fontSize: 28,
    lineHeight: 33,
    fontWeight: '900',
  },
  previewSubtitle: {
    marginTop: 6,
    color: '#55604F',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '800',
  },
  previewCloseButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: '#17211A',
  },
  previewCloseText: {
    color: '#F8FFE9',
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '800',
  },
  previewContent: {
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.five,
  },
  previewSummaryCard: {
    gap: Spacing.two,
    backgroundColor: '#FFFFFF',
  },
  previewDayCard: {
    gap: Spacing.two,
  },
  previewRestCard: {
    backgroundColor: '#F7F3EA',
  },
  previewDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  previewDayBadge: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  previewDayBadgeWorkout: {
    backgroundColor: '#17211A',
  },
  previewDayBadgeRest: {
    backgroundColor: '#E7E2D6',
  },
  previewDayBadgeText: {
    color: '#66705F',
    fontSize: 18,
    fontWeight: '900',
  },
  previewDayBadgeTextWorkout: {
    color: '#DFF5CB',
  },
  previewDayText: {
    flex: 1,
  },
  previewDayTitle: {
    color: '#17211A',
    fontSize: 18,
    fontWeight: '900',
  },
  previewDayFocus: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  previewDayDuration: {
    color: '#66705F',
    fontSize: 12,
    fontWeight: '900',
  },
  previewExerciseList: {
    gap: Spacing.one,
  },
  previewExerciseRow: {
    paddingVertical: Spacing.two,
    borderTopWidth: 1,
    borderTopColor: '#EEE9DE',
  },
  previewExerciseName: {
    color: '#17211A',
    fontSize: 15,
    fontWeight: '900',
  },
  previewExerciseMeta: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 12,
    fontWeight: '700',
  },
  previewStartButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: '#17211A',
  },
  previewStartButtonText: {
    color: '#F8FFE9',
    fontSize: 13,
    fontWeight: '900',
  },
  previewRestText: {
    color: '#66705F',
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '700',
  },
  localWorkoutCard: {
    gap: Spacing.two,
    backgroundColor: '#FFF4D6',
  },
  localWorkoutActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  editLocalButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#E7F6D3',
  },
  editLocalButtonText: {
    color: '#45582D',
    fontWeight: '900',
  },
  publishLocalButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#DCEBFF',
  },
  publishLocalButtonText: {
    color: '#2F5C8C',
    fontWeight: '900',
  },
  deleteLocalButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#FCE7E4',
  },
  deleteLocalButtonText: {
    color: '#D33A2C',
    fontWeight: '900',
  },
  communityTabs: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  communityTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#F4F5F6',
  },
  communityTabActive: {
    backgroundColor: '#17211A',
  },
  communityTabText: {
    color: '#5D7484',
    fontSize: 14,
    fontWeight: '900',
  },
  communityTabTextActive: {
    color: '#F8FFE9',
  },
  messageCard: {
    backgroundColor: '#EAF4FF',
  },
  planStubCard: {
    backgroundColor: '#F1F0EA',
  },
  refreshButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#E7F6D3',
  },
  refreshButtonText: {
    color: '#45582D',
    fontSize: 13,
    fontWeight: '900',
  },
  sharedWorkoutCard: {
    gap: Spacing.two,
  },
  predictionCard: {
    gap: Spacing.two,
    backgroundColor: '#F8FFE9',
  },
  tipCard: {
    backgroundColor: '#FFF4D6',
  },
  tipText: {
    color: '#4F594C',
    fontSize: 17,
    lineHeight: 25,
    fontWeight: '800',
  },
});
