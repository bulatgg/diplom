import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppScreen } from '@/components/fitness/app-screen';
import { Card } from '@/components/fitness/card';
import { StatPill } from '@/components/fitness/stat-pill';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { getWorkoutDetail, getWorkoutReport, saveAndSyncBodyWeightEntry, syncWorkoutHistory } from '@/lib/workout-history';
import type { MuscleFrequency, RecentWorkout, ReportPeriod, StrengthProfileSummary, WorkoutDetail, WorkoutReport } from '@/types/workout-history';

const emptyReport: WorkoutReport = {
  summary: {
    workouts: 0,
    totalTimeSeconds: 0,
    totalVolumeKg: 0,
  },
  muscleFrequency: {
    week: [
      { label: 'Грудь', value: 0 },
      { label: 'Спина', value: 0 },
      { label: 'Ноги', value: 0 },
      { label: 'Плечи', value: 0 },
    ],
    month: [
      { label: 'Грудь', value: 0 },
      { label: 'Спина', value: 0 },
      { label: 'Ноги', value: 0 },
      { label: 'Плечи', value: 0 },
    ],
    all: [
      { label: 'Грудь', value: 0 },
      { label: 'Спина', value: 0 },
      { label: 'Ноги', value: 0 },
      { label: 'Плечи', value: 0 },
    ],
  },
  recentWorkouts: [],
  allWorkouts: [],
  calendarDays: [],
  strengthProfiles: [],
  weightEntries: [],
  weightPoints: [75, 74.6, 74.2, 73.9, 73.5, 73.1, 72.8],
};

const calendarGap = 6;

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours <= 0) {
    return `${minutes}м`;
  }

  return `${hours}ч ${minutes}м`;
}

function formatVolume(volumeKg: number) {
  return `${Math.round(volumeKg).toLocaleString('ru-RU')} кг`;
}

function formatCompactVolume(volumeKg: number) {
  if (volumeKg >= 10000) {
    return `${(volumeKg / 1000).toFixed(1).replace('.', ',')}к кг`;
  }

  return formatVolume(volumeKg);
}

function formatFullDate(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value));
}

function sanitizeWeight(value: string) {
  return value.replace(',', '.').replace(/[^0-9.]/g, '');
}

export default function ReportScreen() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [report, setReport] = useState<WorkoutReport>(emptyReport);
  const [historyVisible, setHistoryVisible] = useState(false);
  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const [selectedWorkout, setSelectedWorkout] = useState<WorkoutDetail | null>(null);

  const refreshReport = useCallback(() => {
    return getWorkoutReport(user?.id)
      .then(setReport)
      .catch((error) => {
        console.warn('Failed to load workout report', error);
      });
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      syncWorkoutHistory(user?.id)
        .then(() => getWorkoutReport(user?.id))
        .then((nextReport) => {
          if (isActive) {
            setReport(nextReport);
          }
        })
        .catch((error) => {
          console.warn('Failed to load workout report', error);
        });

      return () => {
        isActive = false;
      };
    }, [user?.id]),
  );

  function openWorkout(workoutId: string) {
    getWorkoutDetail(workoutId)
      .then(setSelectedWorkout)
      .catch((error) => {
        console.warn('Failed to load workout detail', error);
      });
  }

  return (
    <AppScreen>
      <Text style={styles.title}>Отчет</Text>
      <Text style={styles.subtitle}>Аналитика тренировок: объем, мышцы, история занятий, календарь и динамика веса.</Text>

      <View style={styles.statsRow}>
        <StatPill label="тренировок" value={String(report.summary.workouts)} />
        <StatPill label="общее время" value={formatDuration(report.summary.totalTimeSeconds)} />
        <StatPill label="общий объем" value={formatCompactVolume(report.summary.totalVolumeKg)} />
      </View>

      <Card>
        <View style={styles.cardHeaderCompact}>
          <View>
            <Text style={styles.cardTitle}>Силовой профиль</Text>
            <Text style={styles.chartSubtitle}>Расчетные 1ПМ по движениям из завершенных тренировок</Text>
          </View>
        </View>
        {report.strengthProfiles.length ? (
          report.strengthProfiles.map((profile) => <StrengthProfileRow key={profile.pattern} profile={profile} />)
        ) : (
          <Text style={styles.emptyText}>Заверши тренировку с рабочими весами, и здесь появятся жим, присед, тяга и другие паттерны.</Text>
        )}
      </Card>

      <Card style={styles.muscleCard}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Частота мышц</Text>
          <PeriodSwitcher value={period} onChange={setPeriod} />
        </View>
        <View style={styles.bodyMapRow}>
          <MuscleBody values={report.muscleFrequency[period]} />
          <View style={styles.muscleLegend}>
            {report.muscleFrequency[period].map((item) => (
              <View key={item.label} style={styles.legendRow}>
                <Text style={styles.legendLabel}>{item.label}</Text>
                <Text style={styles.legendValue}>{item.value} раз</Text>
              </View>
            ))}
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.cardHeaderCompact}>
          <Text style={styles.cardTitle}>История тренировок</Text>
          <Pressable style={styles.linkButton} onPress={() => setHistoryVisible(true)}>
            <Text style={styles.linkButtonText}>Смотреть все</Text>
          </Pressable>
        </View>
        {report.recentWorkouts.length > 0 ? (
          report.recentWorkouts.map((workout) => <WorkoutRow key={workout.id} workout={workout} onPress={() => openWorkout(workout.id)} />)
        ) : (
          <Text style={styles.emptyText}>Закончи первую тренировку, и она появится здесь.</Text>
        )}
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Календарь тренировок</Text>
        <Text style={styles.chartSubtitle}>Дни с тренировками подсвечены зеленым</Text>
        <CalendarGrid days={report.calendarDays} onSelectWorkout={openWorkout} />
      </Card>

      <Card>
        <View style={styles.cardHeaderCompact}>
          <View>
            <Text style={styles.cardTitle}>Запись веса</Text>
            <Text style={styles.chartSubtitle}>Динамика последних записей</Text>
          </View>
          <Pressable style={styles.linkButton} onPress={() => setWeightModalVisible(true)}>
            <Text style={styles.linkButtonText}>Записать</Text>
          </Pressable>
        </View>
        <WeightMountainChart points={report.weightPoints} />
        <View style={styles.weightFooter}>
          <Text style={styles.weightText}>{report.weightPoints[0]?.toFixed(1)} кг</Text>
          <Text style={styles.weightText}>{report.weightPoints[report.weightPoints.length - 1]?.toFixed(1)} кг</Text>
        </View>
        {report.weightEntries.length ? (
          <Text style={styles.lastWeightText}>Последняя запись: {report.weightEntries[report.weightEntries.length - 1]?.weightKg.toFixed(1)} кг</Text>
        ) : (
          <Text style={styles.emptyText}>Добавь первую запись веса, чтобы график начал показывать динамику.</Text>
        )}
      </Card>

      <HistoryModal
        visible={historyVisible}
        workouts={report.allWorkouts}
        onClose={() => setHistoryVisible(false)}
        onOpenWorkout={openWorkout}
      />
      <WeightEntryModal
        visible={weightModalVisible}
        onClose={() => setWeightModalVisible(false)}
        onSave={(weightKg, note) => {
          saveAndSyncBodyWeightEntry(weightKg, note, user?.id)
            .then(() => refreshReport())
            .then(() => setWeightModalVisible(false))
            .catch((error) => console.warn('Failed to save body weight', error));
        }}
      />
      <WorkoutDetailModal workout={selectedWorkout} onClose={() => setSelectedWorkout(null)} />
    </AppScreen>
  );
}

function WorkoutRow({ workout, onPress }: { workout: RecentWorkout; onPress: () => void }) {
  return (
    <Pressable style={styles.workoutRow} onPress={onPress}>
      <View style={styles.dateBadge}>
        <Text style={styles.dateText}>{workout.date}</Text>
      </View>
      <View style={styles.workoutInfo}>
        <Text style={styles.workoutTitle}>{workout.title}</Text>
        <Text style={styles.workoutResult}>{workout.result} · {formatDuration(workout.durationSeconds)}</Text>
      </View>
    </Pressable>
  );
}

function StrengthProfileRow({ profile }: { profile: StrengthProfileSummary }) {
  return (
    <View style={styles.strengthRow}>
      <View>
        <Text style={styles.strengthTitle}>{profile.label}</Text>
        <Text style={styles.strengthMeta}>уверенность {Math.round(profile.confidence * 100)}%</Text>
      </View>
      <Text style={styles.strengthValue}>{profile.estimatedOneRepMaxKg.toFixed(1)} кг</Text>
    </View>
  );
}

function HistoryModal({
  visible,
  workouts,
  onClose,
  onOpenWorkout,
}: {
  visible: boolean;
  workouts: RecentWorkout[];
  onClose: () => void;
  onOpenWorkout: (workoutId: string) => void;
}) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalSafeArea}>
        <View style={styles.modalHeader}>
          <Pressable style={styles.modalBackButton} onPress={onClose}>
            <Text style={styles.modalBackText}>‹</Text>
          </Pressable>
          <View>
            <Text style={styles.modalTitle}>История тренировок</Text>
            <Text style={styles.modalSubtitle}>{workouts.length} записей</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
          {workouts.length ? (
            workouts.map((workout) => <WorkoutRow key={workout.id} workout={workout} onPress={() => onOpenWorkout(workout.id)} />)
          ) : (
            <Card>
              <Text style={styles.emptyText}>Завершенные тренировки появятся в истории.</Text>
            </Card>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

function WeightEntryModal({
  visible,
  onClose,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  onSave: (weightKg: number, note?: string) => void;
}) {
  const [weight, setWeight] = useState('');
  const [note, setNote] = useState('');
  const weightNumber = Number(weight);
  const canSave = weightNumber > 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.weightModalOverlay}>
        <View style={styles.weightModalCard}>
          <View style={styles.modalHandle} />
          <Text style={styles.modalTitle}>Записать вес</Text>
          <TextInput
            value={weight}
            onChangeText={(value) => setWeight(sanitizeWeight(value))}
            keyboardType="numeric"
            placeholder="Например: 74.5"
            style={styles.weightInput}
          />
          <TextInput value={note} onChangeText={setNote} placeholder="Заметка, если нужно" style={styles.noteInput} />
          <Pressable style={[styles.saveWeightButton, !canSave && styles.saveWeightButtonDisabled]} onPress={() => canSave && onSave(weightNumber, note)}>
            <Text style={styles.saveWeightButtonText}>Сохранить</Text>
          </Pressable>
          <Pressable style={styles.cancelWeightButton} onPress={onClose}>
            <Text style={styles.cancelWeightButtonText}>Отмена</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function WorkoutDetailModal({ workout, onClose }: { workout: WorkoutDetail | null; onClose: () => void }) {
  return (
    <Modal visible={Boolean(workout)} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalSafeArea}>
        <View style={styles.modalHeader}>
          <Pressable style={styles.modalBackButton} onPress={onClose}>
            <Text style={styles.modalBackText}>‹</Text>
          </Pressable>
          <View style={styles.modalTitleWrapper}>
            <Text style={styles.modalTitle}>{workout?.title}</Text>
            <Text style={styles.modalSubtitle}>{workout ? formatFullDate(workout.isoDate) : ''}</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
          {workout ? (
            <>
              <View style={styles.statsRow}>
                <StatPill label="время" value={formatDuration(workout.durationSeconds)} />
                <StatPill label="подходы" value={`${workout.completedSets}/${workout.totalSets}`} />
                <StatPill label="объем" value={formatVolume(workout.totalVolumeKg)} />
              </View>
              {workout.exercises.map((exercise) => (
                <Card key={exercise.id} style={styles.detailExerciseCard}>
                  <Text style={styles.workoutTitle}>{exercise.name}</Text>
                  <Text style={styles.workoutResult}>{exercise.completedSets}/{exercise.plannedSets} подходов · {Math.round(exercise.volumeKg)} кг</Text>
                  {exercise.sets.map((set) => (
                    <View key={`${exercise.id}-${set.setIndex}`} style={styles.detailSetRow}>
                      <Text style={styles.detailSetIndex}>{set.setIndex}</Text>
                      <Text style={styles.detailSetText}>{set.weightKg} кг x {set.reps}</Text>
                      <Text style={[styles.detailSetStatus, set.completed && styles.detailSetStatusDone]}>{set.completed ? 'готово' : 'пропуск'}</Text>
                    </View>
                  ))}
                </Card>
              ))}
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const calendarWeekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function CalendarGrid({ days, onSelectWorkout }: { days: WorkoutReport['calendarDays']; onSelectWorkout: (workoutId: string) => void }) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const firstDate = days[0] ? new Date(days[0].date) : null;
  const monthTitle = firstDate
    ? firstDate.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '')
    : 'Календарь';
  const firstWeekdayIndex = firstDate ? (firstDate.getDay() + 6) % 7 : 0;
  const leadingEmptyDays = Array.from({ length: firstWeekdayIndex }, (_, index) => ({ type: 'empty' as const, id: `empty-start-${index}` }));
  const dayCells = days.map((day) => ({ type: 'day' as const, id: day.date, day }));
  const cells = [...leadingEmptyDays, ...dayCells];
  const trailingEmptyCount = (7 - (cells.length % 7)) % 7;
  const calendarCells = [
    ...cells,
    ...Array.from({ length: trailingEmptyCount }, (_, index) => ({ type: 'empty' as const, id: `empty-end-${index}` })),
  ];
  const calendarRows = Array.from({ length: Math.ceil(calendarCells.length / 7) }, (_, index) =>
    calendarCells.slice(index * 7, index * 7 + 7),
  );

  return (
    <View style={styles.calendarShell}>
      <View style={styles.calendarHeader}>
        <Text style={styles.calendarTitle}>{monthTitle}</Text>
        <Text style={styles.calendarLegend}>● текущий день</Text>
      </View>

      <View style={styles.calendarWeekRow}>
        {calendarWeekdays.map((weekday) => (
          <Text key={weekday} style={styles.calendarWeekday}>{weekday}</Text>
        ))}
      </View>

      <View style={styles.calendarGrid}>
        {calendarRows.map((row, rowIndex) => (
          <View key={`week-${rowIndex}`} style={styles.calendarRow}>
            {row.map((cell) => {
              if (cell.type === 'empty') {
                return <View key={cell.id} style={styles.calendarEmptyDay} />;
              }

              const isPressable = Boolean(cell.day.workoutIds[0]);
              const isToday = cell.day.date === todayKey;

              return (
                <Pressable
                  key={cell.id}
                  disabled={!isPressable}
                  style={[styles.calendarDay, cell.day.hasWorkout && styles.calendarDayActive, isToday && styles.calendarDayToday]}
                  onPress={() => cell.day.workoutIds[0] && onSelectWorkout(cell.day.workoutIds[0])}>
                  <Text style={[styles.calendarDayText, cell.day.hasWorkout && styles.calendarDayTextActive]}>{cell.day.day}</Text>
                  {isToday ? <View style={[styles.calendarWorkoutDot, cell.day.hasWorkout && styles.calendarWorkoutDotActive]} /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

function PeriodSwitcher({ value, onChange }: { value: ReportPeriod; onChange: (period: ReportPeriod) => void }) {
  const options: { value: ReportPeriod; label: string }[] = [
    { value: 'week', label: 'Неделя' },
    { value: 'month', label: 'Месяц' },
    { value: 'all', label: 'Все время' },
  ];

  return (
    <View style={styles.periodSwitcher}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable key={option.value} onPress={() => onChange(option.value)} style={[styles.periodChip, selected && styles.periodChipActive]}>
            <Text style={[styles.periodText, selected && styles.periodTextActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MuscleBody({ values }: { values: MuscleFrequency[] }) {
  const getIntensity = (label: string) => Math.min(1, (values.find((item) => item.label === label)?.value ?? 0) / 10);
  const colorFor = (label: string) => `rgba(57, 168, 82, ${0.22 + getIntensity(label) * 0.65})`;

  return (
    <View style={styles.bodyFigure}>
      <View style={styles.head} />
      <View style={styles.shoulders}>
        <View style={[styles.arm, { backgroundColor: colorFor('Плечи') }]} />
        <View style={[styles.torso, { backgroundColor: colorFor('Грудь') }]} />
        <View style={[styles.arm, { backgroundColor: colorFor('Плечи') }]} />
      </View>
      <View style={[styles.backBlock, { backgroundColor: colorFor('Спина') }]} />
      <View style={styles.legsRow}>
        <View style={[styles.leg, { backgroundColor: colorFor('Ноги') }]} />
        <View style={[styles.leg, { backgroundColor: colorFor('Ноги') }]} />
      </View>
    </View>
  );
}

function WeightMountainChart({ points }: { points: number[] }) {
  const max = Math.max(...points);
  const min = Math.min(...points);
  const chartWidth = 280;
  const chartHeight = 140;
  const stepX = chartWidth / Math.max(1, points.length - 1);

  return (
    <View style={styles.chartArea}>
      <View style={styles.chartLineBase} />
      {points.map((point, index) => {
        const left = index * stepX;
        const bottom = ((point - min) / (max - min || 1)) * (chartHeight - 36) + 24;
        const nextPoint = points[index + 1];
        const nextBottom = nextPoint === undefined ? 0 : ((nextPoint - min) / (max - min || 1)) * (chartHeight - 36) + 24;
        const rotate = nextPoint === undefined ? 0 : Math.atan2(bottom - nextBottom, stepX) * (180 / Math.PI);

        return (
          <View key={`${point}-${index}`}>
            <View style={[styles.chartPoint, { left, bottom }]} />
            {nextPoint !== undefined ? (
              <View
                style={[
                  styles.chartSegment,
                  {
                    left,
                    bottom,
                    width: stepX + 4,
                    transform: [{ rotate: `${-rotate}deg` }],
                  },
                ]}
              />
            ) : null}
          </View>
        );
      })}
    </View>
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
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  muscleCard: {
    gap: Spacing.three,
  },
  cardHeader: {
    gap: Spacing.two,
  },
  cardHeaderCompact: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  cardTitle: {
    color: '#17211A',
    fontSize: 22,
    fontWeight: '900',
  },
  periodSwitcher: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  periodChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#F1F0EA',
  },
  periodChipActive: {
    backgroundColor: '#17211A',
  },
  periodText: {
    color: '#66705F',
    fontWeight: '900',
  },
  periodTextActive: {
    color: '#F8FFE9',
  },
  bodyMapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  bodyFigure: {
    width: 124,
    minHeight: 230,
    alignItems: 'center',
    padding: Spacing.two,
    borderRadius: 30,
    backgroundColor: '#F7F4EC',
  },
  head: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#DCE9CF',
  },
  shoulders: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    marginTop: Spacing.two,
  },
  arm: {
    width: 24,
    height: 78,
    borderRadius: 14,
  },
  torso: {
    width: 48,
    height: 86,
    borderRadius: 20,
  },
  backBlock: {
    width: 42,
    height: 36,
    marginTop: 5,
    borderRadius: 16,
  },
  legsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 5,
  },
  leg: {
    width: 28,
    height: 82,
    borderRadius: 14,
  },
  muscleLegend: {
    flex: 1,
    gap: Spacing.two,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE9DE',
  },
  legendLabel: {
    color: '#4F594C',
    fontWeight: '800',
  },
  legendValue: {
    color: '#17211A',
    fontWeight: '900',
  },
  linkButton: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#E7F6D3',
  },
  linkButtonText: {
    color: '#45582D',
    fontSize: 12,
    fontWeight: '900',
  },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE9DE',
  },
  dateBadge: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#17211A',
  },
  dateText: {
    color: '#F8FFE9',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  workoutInfo: {
    flex: 1,
  },
  workoutTitle: {
    color: '#17211A',
    fontSize: 16,
    fontWeight: '900',
  },
  workoutResult: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 13,
    fontWeight: '700',
  },
  strengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#E7E2D6',
  },
  strengthTitle: {
    color: '#17211A',
    fontSize: 17,
    fontWeight: '900',
  },
  strengthMeta: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 12,
    fontWeight: '800',
  },
  strengthValue: {
    color: '#17211A',
    fontSize: 20,
    fontWeight: '900',
  },
  emptyText: {
    color: '#66705F',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  chartSubtitle: {
    marginTop: Spacing.one,
    color: '#66705F',
    fontSize: 13,
    fontWeight: '700',
  },
  calendarShell: {
    marginTop: Spacing.three,
    padding: Spacing.two,
    borderRadius: 28,
    backgroundColor: '#F7F4EC',
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.one,
    marginBottom: Spacing.two,
  },
  calendarTitle: {
    color: '#17211A',
    fontSize: 18,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  calendarLegend: {
    color: '#66705F',
    fontSize: 12,
    fontWeight: '900',
  },
  calendarWeekRow: {
    flexDirection: 'row',
    gap: calendarGap,
    marginBottom: 6,
  },
  calendarWeekday: {
    flex: 1,
    color: '#8A9284',
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  calendarGrid: {
    gap: calendarGap,
  },
  calendarRow: {
    flexDirection: 'row',
    gap: calendarGap,
  },
  calendarEmptyDay: {
    flex: 1,
    aspectRatio: 1,
  },
  calendarDay: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EEE9DE',
  },
  calendarDayActive: {
    backgroundColor: '#17211A',
    borderColor: '#17211A',
  },
  calendarDayToday: {
    borderColor: '#39A852',
    borderWidth: 2,
  },
  calendarDayText: {
    color: '#66705F',
    fontSize: 14,
    lineHeight: 16,
    fontWeight: '900',
  },
  calendarDayTextActive: {
    color: '#DFF5CB',
  },
  calendarWorkoutDot: {
    position: 'absolute',
    bottom: 6,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#39A852',
  },
  calendarWorkoutDotActive: {
    backgroundColor: '#DFF5CB',
  },
  chartArea: {
    height: 180,
    alignSelf: 'stretch',
    marginTop: Spacing.three,
    borderRadius: 26,
    backgroundColor: '#F7F4EC',
    overflow: 'hidden',
  },
  chartLineBase: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 28,
    height: 1,
    backgroundColor: '#D8D1C4',
  },
  chartPoint: {
    position: 'absolute',
    width: 14,
    height: 14,
    marginLeft: -7,
    marginBottom: -7,
    borderRadius: 7,
    backgroundColor: '#17211A',
    zIndex: 2,
  },
  chartSegment: {
    position: 'absolute',
    height: 4,
    marginBottom: -2,
    borderRadius: 4,
    backgroundColor: '#39A852',
    transformOrigin: 'left center',
  },
  weightFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.two,
  },
  weightText: {
    color: '#66705F',
    fontSize: 13,
    fontWeight: '900',
  },
  lastWeightText: {
    marginTop: Spacing.two,
    color: '#17211A',
    fontSize: 14,
    fontWeight: '900',
  },
  modalSafeArea: {
    flex: 1,
    backgroundColor: '#F1F1F3',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  modalBackButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackText: {
    color: '#111111',
    fontSize: 44,
    lineHeight: 44,
    fontWeight: '500',
  },
  modalTitleWrapper: {
    flex: 1,
  },
  modalTitle: {
    color: '#111111',
    fontSize: 24,
    fontWeight: '900',
  },
  modalSubtitle: {
    marginTop: 2,
    color: '#66705F',
    fontSize: 13,
    fontWeight: '800',
  },
  modalContent: {
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.four,
  },
  weightModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: Spacing.two,
    backgroundColor: 'rgba(23, 33, 26, 0.45)',
  },
  weightModalCard: {
    gap: Spacing.two,
    padding: Spacing.four,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
  },
  modalHandle: {
    width: 54,
    height: 5,
    alignSelf: 'center',
    borderRadius: 99,
    backgroundColor: '#D7D7D7',
  },
  weightInput: {
    minHeight: 58,
    paddingHorizontal: Spacing.three,
    borderRadius: 18,
    backgroundColor: '#F2F2F2',
    color: '#111111',
    fontSize: 24,
    fontWeight: '900',
  },
  noteInput: {
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    borderRadius: 18,
    backgroundColor: '#F2F2F2',
    color: '#111111',
    fontSize: 15,
    fontWeight: '700',
  },
  saveWeightButton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#17211A',
  },
  saveWeightButtonDisabled: {
    opacity: 0.45,
  },
  saveWeightButtonText: {
    color: '#F8FFE9',
    fontSize: 16,
    fontWeight: '900',
  },
  cancelWeightButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelWeightButtonText: {
    color: '#66705F',
    fontSize: 15,
    fontWeight: '900',
  },
  detailExerciseCard: {
    gap: Spacing.two,
  },
  detailSetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: 14,
    backgroundColor: '#F7F4EC',
  },
  detailSetIndex: {
    width: 28,
    color: '#17211A',
    fontWeight: '900',
    textAlign: 'center',
  },
  detailSetText: {
    flex: 1,
    color: '#4F594C',
    fontWeight: '800',
  },
  detailSetStatus: {
    color: '#A46A60',
    fontSize: 12,
    fontWeight: '900',
  },
  detailSetStatusDone: {
    color: '#39A852',
  },
});
