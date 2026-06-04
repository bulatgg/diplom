import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { loadWorkoutAdjustmentInsights, loadWorkoutPerformanceInsights } from '@/lib/workout-history';
import type { WorkoutAdjustmentInsight, WorkoutPerformanceInsight } from '@/types/workout-history';

function formatDuration(rawSeconds: string | string[] | undefined) {
  const seconds = Number(Array.isArray(rawSeconds) ? rawSeconds[0] : rawSeconds) || 0;
  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;
  return `${minutes} мин ${restSeconds} сек`;
}

function getParamValue(value: string | string[] | undefined, fallback = '0') {
  return Array.isArray(value) ? value[0] ?? fallback : value ?? fallback;
}

export default function WorkoutCompleteScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams();
  const completed = getParamValue(params.completed);
  const exerciseCount = getParamValue(params.exercises);
  const title = getParamValue(params.title, 'Тренировка');
  const total = getParamValue(params.total);
  const volume = Number(getParamValue(params.volume));
  const workoutId = getParamValue(params.workoutId, '');
  const duration = formatDuration(params.duration);
  const [insights, setInsights] = useState<WorkoutPerformanceInsight[]>([]);
  const [adjustments, setAdjustments] = useState<WorkoutAdjustmentInsight[]>([]);

  useEffect(() => {
    let isActive = true;

    if (!workoutId) {
      return () => {
        isActive = false;
      };
    }

    Promise.all([
      loadWorkoutPerformanceInsights(workoutId, user?.id),
      loadWorkoutAdjustmentInsights(workoutId, user?.id),
    ])
      .then(([items, adjustmentItems]) => {
        if (isActive) {
          setInsights(items);
          setAdjustments(adjustmentItems);
        }
      })
      .catch((error) => console.warn('Failed to load workout result insights', error));

    return () => {
      isActive = false;
    };
  }, [user?.id, workoutId]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView style={styles.scroller} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeText}>✓</Text>
        </View>
        <Text style={styles.title}>Тренировка завершена</Text>
        <Text style={styles.subtitle}>{title}</Text>

        <View style={styles.statsGrid}>
          <ResultCard label="Время" value={duration} />
          <ResultCard label="Подходы" value={`${completed}/${total}`} />
          <ResultCard label="Объем" value={`${volume.toFixed(0)} кг`} />
          <ResultCard label="Упражнения" value={exerciseCount} />
        </View>

        <View style={styles.poseCard}>
          <Text style={styles.poseEyebrow}>Памп-чек</Text>
          <Text style={styles.poseTitle}>Хочешь оценить результат тренировки?</Text>
          <Text style={styles.poseText}>
            Выполни короткую проверку поз, чтобы оценить визуальный прогресс и качество пампа после занятия.
          </Text>
          <Pressable style={styles.poseButton} onPress={() => {}}>
            <Text style={styles.poseButtonText}>Посмотреть позы</Text>
          </Pressable>
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Что записали</Text>
          <Text style={styles.exerciseText}>
            Сохранены подходы, общий объем и результат выполнения. На следующей тренировке веса будут скорректированы по выполненным подходам.
          </Text>
        </View>

        {insights.length ? (
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Рекомендации на следующий раз</Text>
            {insights.map((insight) => (
              <PerformanceInsightRow key={insight.exerciseId} insight={insight} />
            ))}
          </View>
        ) : null}

        {adjustments.length ? (
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Изменения тренировки</Text>
            {adjustments.map((adjustment) => (
              <WorkoutAdjustmentRow key={adjustment.id} adjustment={adjustment} />
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Pressable style={styles.primaryButton} onPress={() => router.replace('/home')}>
          <Text style={styles.primaryButtonText}>На главную</Text>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => router.replace('/workouts')}>
          <Text style={styles.secondaryButtonText}>Посмотреть цикл</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function ResultCard({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.resultCard}>
      <Text style={styles.resultValue}>{value}</Text>
      <Text style={styles.resultLabel}>{label}</Text>
    </View>
  );
}

function PerformanceInsightRow({ insight }: { insight: WorkoutPerformanceInsight }) {
  const recommendationText = getRecommendationText(insight);

  return (
    <View style={styles.insightRow}>
      <View style={styles.insightHeader}>
        <Text style={styles.exerciseName}>{insight.exerciseName}</Text>
        <Text style={[styles.insightBadge, getRecommendationStyle(insight.recommendation)]}>{recommendationText.label}</Text>
      </View>
      <Text style={styles.exerciseText}>
        Выполнено {insight.completedSets}/{insight.plannedSets} · оценка {insight.performanceScore}%
      </Text>
      <Text style={styles.insightText}>{recommendationText.description}</Text>
    </View>
  );
}

function WorkoutAdjustmentRow({ adjustment }: { adjustment: WorkoutAdjustmentInsight }) {
  return (
    <View style={styles.insightRow}>
      <View style={styles.insightHeader}>
        <Text style={styles.exerciseName}>{adjustment.exerciseName}</Text>
        <Text style={[styles.insightBadge, styles.insightBadgeRepeat]}>{getAdjustmentLabel(adjustment.type)}</Text>
      </View>
      <Text style={styles.exerciseText}>{adjustment.muscleGroup}</Text>
      {adjustment.detail ? <Text style={styles.insightText}>{adjustment.detail}</Text> : null}
    </View>
  );
}

function getAdjustmentLabel(type: WorkoutAdjustmentInsight['type']) {
  if (type === 'removed_exercise') {
    return 'удалено';
  }

  if (type === 'replaced_exercise') {
    return 'замена';
  }

  return 'доп. подход';
}

function getRecommendationText(insight: WorkoutPerformanceInsight) {
  if (insight.recommendation === 'increase') {
    return {
      label: 'повысить',
      description: `Следующий вес: ${formatWeight(insight.nextWeightKg)} вместо ${formatWeight(insight.currentWeightKg)}.`,
    };
  }

  if (insight.recommendation === 'decrease') {
    return {
      label: 'снизить',
      description: `Лучше откатить до ${formatWeight(insight.nextWeightKg)}, чтобы техника не разваливалась.`,
    };
  }

  return {
    label: 'повторить',
    description: `Оставляем ${formatWeight(insight.currentWeightKg)} и закрепляем результат.`,
  };
}

function formatWeight(value: number) {
  return value > 0 ? `${value.toFixed(value % 1 === 0 ? 0 : 1)} кг` : 'свой вес';
}

function getRecommendationStyle(recommendation: WorkoutPerformanceInsight['recommendation']) {
  if (recommendation === 'increase') {
    return styles.insightBadgeIncrease;
  }

  if (recommendation === 'decrease') {
    return styles.insightBadgeDecrease;
  }

  return styles.insightBadgeRepeat;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#17211A',
  },
  scroller: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  footer: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    backgroundColor: '#17211A',
  },
  heroBadge: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginTop: Spacing.five,
    borderRadius: 46,
    backgroundColor: '#DFF5CB',
  },
  heroBadgeText: {
    color: '#17211A',
    fontSize: 46,
    fontWeight: '900',
  },
  title: {
    color: '#F8FFE9',
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '900',
    textAlign: 'center',
  },
  subtitle: {
    color: '#B8C7B3',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  resultCard: {
    width: '48%',
    minHeight: 96,
    justifyContent: 'space-between',
    padding: Spacing.three,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  resultValue: {
    color: '#F8FFE9',
    fontSize: 24,
    fontWeight: '900',
  },
  resultLabel: {
    color: '#B8C7B3',
    fontSize: 13,
    fontWeight: '800',
  },
  poseCard: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 28,
    backgroundColor: '#FFF4D6',
  },
  poseEyebrow: {
    color: '#6C792F',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  poseTitle: {
    color: '#17211A',
    fontSize: 22,
    fontWeight: '900',
  },
  poseText: {
    color: '#4F594C',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
  },
  poseButton: {
    alignSelf: 'flex-start',
    marginTop: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#17211A',
  },
  poseButtonText: {
    color: '#F8FFE9',
    fontSize: 15,
    fontWeight: '900',
  },
  summaryCard: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 28,
    backgroundColor: '#F8FFE9',
  },
  summaryTitle: {
    color: '#17211A',
    fontSize: 22,
    fontWeight: '900',
  },
  exerciseRow: {
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#DCE9CF',
  },
  exerciseName: {
    color: '#17211A',
    fontSize: 16,
    fontWeight: '900',
  },
  insightRow: {
    gap: 6,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#DCE9CF',
  },
  insightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  insightBadge: {
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  insightBadgeIncrease: {
    backgroundColor: '#DFF5CB',
    color: '#31551F',
  },
  insightBadgeRepeat: {
    backgroundColor: '#EAF1FF',
    color: '#2F5C8C',
  },
  insightBadgeDecrease: {
    backgroundColor: '#FCE7E4',
    color: '#D33A2C',
  },
  insightText: {
    color: '#17211A',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '800',
  },
  exerciseText: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 13,
    fontWeight: '700',
  },
  primaryButton: {
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#DFF5CB',
  },
  primaryButtonText: {
    color: '#17211A',
    fontSize: 16,
    fontWeight: '900',
  },
  secondaryButton: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  secondaryButtonText: {
    color: '#F8FFE9',
    fontSize: 15,
    fontWeight: '900',
  },
});
