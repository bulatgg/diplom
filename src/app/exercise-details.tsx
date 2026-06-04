import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/fitness/card';
import { Spacing } from '@/constants/theme';
import { exercises } from '@/data/fitness';
import { fetchExerciseDbExercise, fetchExerciseDbMediaForLocalExercise, getSimilarExerciseDbExercises, isExerciseDbExerciseId } from '@/lib/exercise-db-api';
import type { Exercise } from '@/types/fitness';

function formatDifficulty(difficulty?: Exercise['difficulty']) {
  if (difficulty === 'beginner') {
    return 'Новичок';
  }

  if (difficulty === 'intermediate') {
    return 'Продолжающий';
  }

  if (difficulty === 'advanced') {
    return 'Продвинутый';
  }

  return 'Любой уровень';
}

function formatPlace(place: Exercise['place']) {
  if (place === 'both') {
    return 'Дом / зал';
  }

  return place === 'home' ? 'Дом' : 'Зал';
}

function getParamValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function ExerciseDetailsScreen() {
  const params = useLocalSearchParams();
  const exerciseId = getParamValue(params.id);
  const [apiExercise, setApiExercise] = useState<Exercise | null>(null);
  const [localMediaExercise, setLocalMediaExercise] = useState<Exercise | null>(null);
  const [isLoadingApiExercise, setIsLoadingApiExercise] = useState(false);
  const [similarExercises, setSimilarExercises] = useState<Exercise[]>([]);
  const localExercise = exercises.find((item) => item.id === exerciseId);
  const exercise = apiExercise ?? localExercise;
  const mediaUrl = exercise?.gifUrl ?? exercise?.imageUrl ?? localMediaExercise?.gifUrl ?? localMediaExercise?.imageUrl;

  useEffect(() => {
    let isActive = true;

    if (!isExerciseDbExerciseId(exerciseId)) {
      setApiExercise(null);
      return () => {
        isActive = false;
      };
    }

    setIsLoadingApiExercise(true);
    fetchExerciseDbExercise(exerciseId ?? '')
      .then((nextExercise) => {
        if (isActive) {
          setApiExercise(nextExercise);
        }
      })
      .catch((error) => {
        console.warn('Failed to load ExerciseDB exercise', error);
      })
      .finally(() => {
        if (isActive) {
          setIsLoadingApiExercise(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [exerciseId]);

  useEffect(() => {
    let isActive = true;

    if (!exerciseId || isExerciseDbExerciseId(exerciseId)) {
      setLocalMediaExercise(null);
      return () => {
        isActive = false;
      };
    }

    fetchExerciseDbMediaForLocalExercise(exerciseId)
      .then((nextExercise) => {
        if (isActive) {
          setLocalMediaExercise(nextExercise);
        }
      })
      .catch((error) => {
        console.warn('Failed to load local exercise media from ExerciseDB', error);
      });

    return () => {
      isActive = false;
    };
  }, [exerciseId]);

  useEffect(() => {
    let isActive = true;

    if (!exercise?.id || !isExerciseDbExerciseId(exercise.id)) {
      setSimilarExercises([]);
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
      .catch((error) => console.warn('Failed to load similar exercises', error));

    return () => {
      isActive = false;
    };
  }, [exercise?.id]);

  if (!exercise) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>‹</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Упражнение</Text>
        </View>
        <Card>
          <Text style={styles.title}>{isLoadingApiExercise ? 'Загружаем упражнение' : 'Не нашли упражнение'}</Text>
          <Text style={styles.description}>
            {isLoadingApiExercise
              ? 'Данные упражнения взяты из русской базы ExerciseDB.'
              : 'Упражнение не найдено в локальной библиотеке.'}
          </Text>
        </Card>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Как мне сделать</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {mediaUrl ? (
          <View style={styles.mediaCard}>
            <Image source={{ uri: mediaUrl }} style={styles.mediaImage} resizeMode="contain" />
          </View>
        ) : (
          <View style={styles.mediaPlaceholder}>
            <Text style={styles.mediaIcon}>▶</Text>
            <Text style={styles.mediaTitle}>Видео упражнения</Text>
            <Text style={styles.mediaText}>GIF для этого упражнения не найден. Техника выполнения доступна ниже.</Text>
          </View>
        )}

        <Card style={styles.infoCard}>
          <Text style={styles.sourceLabel}>{exercise.source === 'exercisedb' ? 'ExerciseDB RU' : 'Локальная база'}</Text>
          <Text style={styles.title}>{exercise.name}</Text>
          <Text style={styles.description}>{exercise.description}</Text>
          <View style={styles.chipRow}>
            <Text style={styles.chip}>{exercise.muscleGroup}</Text>
            <Text style={styles.chip}>{exercise.equipment}</Text>
            <Text style={styles.chip}>{formatDifficulty(exercise.difficulty)}</Text>
            <Text style={styles.chip}>{formatPlace(exercise.place)}</Text>
          </View>
        </Card>

        <DetailBlock title="Основные мышцы" items={exercise.primaryMuscles ?? [exercise.muscleGroup]} />
        <DetailBlock title="Дополнительные мышцы" items={exercise.secondaryMuscles ?? []} />
        <DetailBlock title="Как выполнять" items={exercise.technique ?? []} ordered />
        <DetailBlock title="Частые ошибки" items={exercise.mistakes ?? []} danger />
        <SimilarExercises exercises={similarExercises} />
      </ScrollView>
    </SafeAreaView>
  );
}

function DetailBlock({
  title,
  items,
  ordered,
  danger,
}: {
  title: string;
  items: string[];
  ordered?: boolean;
  danger?: boolean;
}) {
  if (!items.length) {
    return null;
  }

  return (
    <Card style={styles.detailCard}>
      <Text style={styles.detailTitle}>{title}</Text>
      {items.map((item, index) => (
        <View key={`${item}-${index}`} style={styles.detailRow}>
          <Text style={[styles.detailMarker, danger && styles.detailMarkerDanger]}>{ordered ? index + 1 : '•'}</Text>
          <Text style={styles.detailText}>{item}</Text>
        </View>
      ))}
    </Card>
  );
}

function SimilarExercises({ exercises }: { exercises: Exercise[] }) {
  if (!exercises.length) {
    return null;
  }

  return (
    <Card style={styles.detailCard}>
      <Text style={styles.detailTitle}>Похожие упражнения</Text>
      {exercises.map((exercise) => (
        <Pressable
          key={exercise.id}
          style={styles.similarRow}
          onPress={() => {
            router.push({ pathname: '/exercise-details', params: { id: exercise.id } });
          }}>
          <View style={styles.similarIcon}>
            <Text style={styles.similarIconText}>{exercise.name.charAt(0)}</Text>
          </View>
          <View style={styles.similarTextWrapper}>
            <Text style={styles.similarTitle}>{exercise.name}</Text>
            <Text style={styles.similarMeta}>{exercise.muscleGroup} · {exercise.equipment}</Text>
          </View>
        </Pressable>
      ))}
    </Card>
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
    paddingVertical: Spacing.two,
  },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonText: {
    color: '#111111',
    fontSize: 44,
    lineHeight: 44,
    fontWeight: '500',
  },
  headerTitle: {
    color: '#111111',
    fontSize: 20,
    fontWeight: '900',
  },
  content: {
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.four,
  },
  mediaCard: {
    minHeight: 240,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  mediaImage: {
    width: '100%',
    height: 240,
  },
  mediaPlaceholder: {
    minHeight: 210,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    borderRadius: 30,
    backgroundColor: '#17211A',
  },
  mediaIcon: {
    color: '#DFF5CB',
    fontSize: 46,
    fontWeight: '900',
  },
  mediaTitle: {
    color: '#F8FFE9',
    fontSize: 24,
    fontWeight: '900',
  },
  mediaText: {
    maxWidth: 260,
    color: '#B8C7B3',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  infoCard: {
    gap: Spacing.two,
  },
  sourceLabel: {
    color: '#6C792F',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  title: {
    color: '#17211A',
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '900',
  },
  description: {
    color: '#4F594C',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    overflow: 'hidden',
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#DFF5CB',
    color: '#17211A',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '900',
  },
  detailCard: {
    gap: Spacing.two,
  },
  detailTitle: {
    color: '#17211A',
    fontSize: 20,
    fontWeight: '900',
  },
  detailRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  detailMarker: {
    width: 24,
    color: '#39A852',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
  detailMarkerDanger: {
    color: '#D33A2C',
  },
  similarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 8,
  },
  similarIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#17211A',
  },
  similarIconText: {
    color: '#DFF5CB',
    fontSize: 18,
    fontWeight: '900',
  },
  similarTextWrapper: {
    flex: 1,
  },
  similarTitle: {
    color: '#17211A',
    fontSize: 16,
    fontWeight: '900',
  },
  similarMeta: {
    marginTop: 2,
    color: '#66705F',
    fontSize: 12,
    fontWeight: '800',
  },
  detailText: {
    flex: 1,
    color: '#4F594C',
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '700',
  },
});
