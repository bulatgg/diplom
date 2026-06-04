import { Link } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppScreen } from '@/components/fitness/app-screen';
import { Card } from '@/components/fitness/card';
import { Spacing } from '@/constants/theme';
import { trainingCycle } from '@/data/training-cycle';

export default function WorkoutsScreen() {
  return (
    <AppScreen>
      <Text style={styles.title}>Планы тренировок</Text>
      <Text style={styles.subtitle}>
        Текущий цикл на {trainingCycle.weeks} недели. План адаптируется под анкету, уровень подготовки и историю тренировок.
      </Text>

      <Card style={styles.cycleCard}>
        <Text style={styles.eyebrow}>Активный цикл</Text>
        <Text style={styles.cycleTitle}>{trainingCycle.title}</Text>
        <Text style={styles.description}>{trainingCycle.description}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.metaBadge}>{trainingCycle.daysPerWeek} дн/нед</Text>
          <Text style={styles.metaBadge}>{trainingCycle.weeks} недели</Text>
          <Text style={styles.metaBadge}>зал</Text>
        </View>
        <Link href="/active-workout" asChild>
          <Pressable style={styles.startButton}>
            <Text style={styles.startButtonText}>Начать день 1</Text>
          </Pressable>
        </Link>
      </Card>

      {trainingCycle.days.map((day) => (
        <Card key={day.id} style={styles.dayCard}>
          <View style={styles.dayHeader}>
            <View style={styles.dayNumber}>
              <Text style={styles.dayNumberText}>{day.dayNumber}</Text>
            </View>
            <View style={styles.dayTitleWrapper}>
              <Text style={styles.dayTitle}>{day.title}</Text>
              <Text style={styles.dayFocus}>{day.focus}</Text>
            </View>
          </View>

          <View style={styles.exerciseList}>
            {day.exercises.map((exercise) => (
              <View key={exercise.id} style={styles.exerciseRow}>
                <Text style={styles.exerciseName}>{exercise.name}</Text>
                <Text style={styles.exerciseParams}>
                  {exercise.sets.length} подхода · {exercise.equipment} · отдых {exercise.restSeconds}с
                </Text>
              </View>
            ))}
          </View>
        </Card>
      ))}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    color: '#17211A',
    fontSize: 34,
    fontWeight: '900',
  },
  subtitle: {
    color: '#60685D',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
  },
  cycleCard: {
    gap: Spacing.two,
    backgroundColor: '#F6FFC9',
  },
  eyebrow: {
    color: '#6C792F',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  cycleTitle: {
    color: '#17211A',
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '900',
  },
  description: {
    color: '#4F594C',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  metaBadge: {
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#E7F6D3',
    color: '#45582D',
    fontSize: 12,
    fontWeight: '900',
  },
  startButton: {
    alignSelf: 'flex-start',
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 13,
    borderRadius: 999,
    backgroundColor: '#17211A',
  },
  startButtonText: {
    color: '#F8FFE9',
    fontWeight: '900',
  },
  dayCard: {
    gap: Spacing.three,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  dayNumber: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#17211A',
  },
  dayNumberText: {
    color: '#DFF5CB',
    fontSize: 24,
    fontWeight: '900',
  },
  dayTitleWrapper: {
    flex: 1,
  },
  dayTitle: {
    color: '#17211A',
    fontSize: 21,
    fontWeight: '900',
  },
  dayFocus: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 13,
    fontWeight: '800',
  },
  exerciseList: {
    gap: Spacing.two,
  },
  exerciseRow: {
    padding: Spacing.two,
    borderRadius: 16,
    backgroundColor: '#F7F4EC',
  },
  exerciseName: {
    color: '#17211A',
    fontWeight: '900',
  },
  exerciseParams: {
    marginTop: 3,
    color: '#687064',
    fontSize: 13,
    fontWeight: '600',
  },
});
