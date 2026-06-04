import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppScreen } from '@/components/fitness/app-screen';
import { Card } from '@/components/fitness/card';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { exercises } from '@/data/fitness';
import { loadLocalCustomWorkout, saveAndSyncCustomWorkout, syncLocalCustomWorkouts } from '@/lib/custom-workouts';
import type { CustomWorkout, CustomWorkoutExercise, CustomWorkoutSet, SaveCustomWorkoutInput } from '@/types/custom-workout';
import type { Exercise } from '@/types/fitness';

type DraftSet = CustomWorkoutSet;
type DraftExercise = CustomWorkoutExercise;

const DEFAULT_WEIGHT = '20';
const DEFAULT_REPS = '10';

function createSet(exerciseId: string, index: number, weightKg = DEFAULT_WEIGHT, reps = DEFAULT_REPS): DraftSet {
  return {
    id: `${exerciseId}-set-${index}-${Date.now()}`,
    weightKg,
    reps,
  };
}

function createExerciseDraft(exerciseId: string): DraftExercise {
  return {
    exerciseId,
    sets: [createSet(exerciseId, 1), createSet(exerciseId, 2), createSet(exerciseId, 3)],
  };
}

function getExercise(exerciseId: string) {
  return exercises.find((exercise) => exercise.id === exerciseId);
}

function getExerciseName(exerciseId: string) {
  return getExercise(exerciseId)?.name ?? 'Упражнение';
}

function getExerciseVolume(exercise: DraftExercise) {
  return exercise.sets.reduce((sum, set) => sum + (Number(set.weightKg) || 0) * (Number(set.reps) || 0), 0);
}

function getWorkoutVolume(workout: Pick<CustomWorkout, 'exercises'>) {
  return workout.exercises.reduce((sum, exercise) => sum + getExerciseVolume(exercise), 0);
}

function sanitizeNumber(value: string) {
  return value.replace(',', '.').replace(/[^0-9.]/g, '');
}

export default function BuilderScreen() {
  const params = useLocalSearchParams<{ editWorkoutId?: string }>();
  const { user } = useAuth();
  const [editorVisible, setEditorVisible] = useState(false);
  const [savedWorkouts, setSavedWorkouts] = useState<CustomWorkout[]>([]);
  const [editingWorkout, setEditingWorkout] = useState<CustomWorkout | undefined>();

  useEffect(() => {
    let isActive = true;

    syncLocalCustomWorkouts(user?.id)
      .then((workouts) => {
        if (isActive) {
          setSavedWorkouts(workouts);
        }
      })
      .catch((error) => {
        console.warn('Failed to load local custom workouts', error);
      });

    return () => {
      isActive = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let isActive = true;

    if (!params.editWorkoutId) {
      return () => {
        isActive = false;
      };
    }

    loadLocalCustomWorkout(params.editWorkoutId, user?.id)
      .then((workout) => {
        if (!isActive || !workout) {
          return;
        }

        setEditingWorkout(workout);
        setEditorVisible(true);
      })
      .catch((error) => {
        console.warn('Failed to open workout editor', error);
      });

    return () => {
      isActive = false;
    };
  }, [params.editWorkoutId, user?.id]);

  function openCreateEditor() {
    setEditingWorkout(undefined);
    setEditorVisible(true);
  }

  async function saveWorkout(workout: SaveCustomWorkoutInput) {
    const savedWorkout = await saveAndSyncCustomWorkout(workout, user?.id);

    setSavedWorkouts((current) => {
      const withoutSavedWorkout = current.filter((item) => item.id !== savedWorkout.id);
      return [savedWorkout, ...withoutSavedWorkout];
    });
    setEditingWorkout(savedWorkout);
    setEditorVisible(false);
  }

  return (
    <AppScreen keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Создание тренировки</Text>
      <Text style={styles.subtitle}>
        Собери свою тренировку: открой пустой редактор, добавь упражнения из библиотеки и настрой каждый подход отдельно.
      </Text>

      <Card style={styles.heroCard}>
        <Text style={styles.cardEyebrow}>Конструктор</Text>
        <Text style={styles.cardTitle}>Новая тренировка</Text>
        <Text style={styles.text}>
          Добавь упражнения из библиотеки и настрой вес, повторы и подходы под свою тренировку.
        </Text>
        <Pressable style={styles.primaryButton} onPress={openCreateEditor}>
          <Text style={styles.primaryButtonText}>Создать</Text>
        </Pressable>
      </Card>

      {savedWorkouts.length ? (
        savedWorkouts.map((workout) => (
          <CreatedWorkoutCard
            key={workout.id}
            workout={workout}
            onEdit={() => {
              setEditingWorkout(workout);
              setEditorVisible(true);
            }}
          />
        ))
      ) : (
        <Card>
          <Text style={styles.cardTitle}>Нет созданных тренировок</Text>
          <Text style={styles.text}>Созданная тренировка появится здесь. Ее можно будет изменить, запустить или добавить в свой план.</Text>
        </Card>
      )}

      <WorkoutEditorModal
        initialWorkout={editingWorkout}
        visible={editorVisible}
        onClose={() => setEditorVisible(false)}
        onSave={saveWorkout}
      />
    </AppScreen>
  );
}

function CreatedWorkoutCard({ workout, onEdit }: { workout: CustomWorkout; onEdit: () => void }) {
  const totalSets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const totalVolume = getWorkoutVolume(workout);

  return (
    <Card style={styles.createdCard}>
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderText}>
          <Text style={styles.cardEyebrow}>{workout.remoteId ? 'Синхронизировано' : 'Локально'}</Text>
          <Text style={styles.cardTitle}>{workout.title}</Text>
        </View>
        <Pressable style={styles.editButton} onPress={onEdit}>
          <Text style={styles.editButtonText}>Изменить</Text>
        </Pressable>
      </View>

      <View style={styles.summaryRow}>
        <Text style={styles.summaryChip}>{workout.exercises.length} упр.</Text>
        <Text style={styles.summaryChip}>{totalSets} подходов</Text>
        <Text style={styles.summaryChip}>{Math.round(totalVolume)} кг</Text>
      </View>

      {workout.exercises.map((exercise) => (
        <View key={exercise.exerciseId} style={styles.createdExerciseRow}>
          <Text style={styles.createdExerciseName}>{getExerciseName(exercise.exerciseId)}</Text>
          <Text style={styles.createdExerciseMeta}>{exercise.sets.length} подхода · {Math.round(getExerciseVolume(exercise))} кг</Text>
        </View>
      ))}
    </Card>
  );
}

function WorkoutEditorModal({
  initialWorkout,
  visible,
  onClose,
  onSave,
}: {
  initialWorkout?: CustomWorkout;
  visible: boolean;
  onClose: () => void;
  onSave: (workout: SaveCustomWorkoutInput) => Promise<void>;
}) {
  const [pickerVisible, setPickerVisible] = useState(false);
  const [title, setTitle] = useState(initialWorkout?.title ?? 'Моя тренировка');
  const [draftExercises, setDraftExercises] = useState<DraftExercise[]>(initialWorkout?.exercises ?? []);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const canSave = title.trim().length > 0 && draftExercises.length > 0 && !isSaving;

  useEffect(() => {
    if (!visible) {
      return;
    }

    setTitle(initialWorkout?.title ?? 'Моя тренировка');
    setDraftExercises(initialWorkout?.exercises ?? []);
    setIsSaving(false);
    setSaveMessage(null);
  }, [initialWorkout, visible]);

  function addExercise(exercise: Exercise) {
    setDraftExercises((current) => {
      if (current.some((item) => item.exerciseId === exercise.id)) {
        return current;
      }

      return [...current, createExerciseDraft(exercise.id)];
    });
    setPickerVisible(false);
  }

  function removeExercise(exerciseId: string) {
    setDraftExercises((current) => current.filter((exercise) => exercise.exerciseId !== exerciseId));
  }

  function addSet(exerciseId: string) {
    setDraftExercises((current) =>
      current.map((exercise) => {
        if (exercise.exerciseId !== exerciseId) {
          return exercise;
        }

        const lastSet = exercise.sets[exercise.sets.length - 1];

        return {
          ...exercise,
          sets: [...exercise.sets, createSet(exerciseId, exercise.sets.length + 1, lastSet?.weightKg, lastSet?.reps)],
        };
      }),
    );
  }

  function removeSet(exerciseId: string, setId: string) {
    setDraftExercises((current) =>
      current.map((exercise) => {
        if (exercise.exerciseId !== exerciseId) {
          return exercise;
        }

        return {
          ...exercise,
          sets: exercise.sets.filter((set) => set.id !== setId),
        };
      }),
    );
  }

  function updateSet(exerciseId: string, setId: string, field: 'weightKg' | 'reps', value: string) {
    setDraftExercises((current) =>
      current.map((exercise) => {
        if (exercise.exerciseId !== exerciseId) {
          return exercise;
        }

        return {
          ...exercise,
          sets: exercise.sets.map((set) => (set.id === setId ? { ...set, [field]: sanitizeNumber(value) } : set)),
        };
      }),
    );
  }

  async function saveWorkout() {
    if (!canSave) {
      return;
    }

    setIsSaving(true);
    setSaveMessage(null);

    try {
      await onSave({
        id: initialWorkout?.id,
        remoteId: initialWorkout?.remoteId,
        title: title.trim(),
        exercises: draftExercises,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Не получилось сохранить тренировку';
      setSaveMessage(errorMessage);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalSafeArea}>
        <View style={styles.modalHeader}>
          <Pressable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>‹</Text>
          </Pressable>
          <View style={styles.modalHeaderText}>
            <Text style={styles.modalTitle}>Редактор тренировки</Text>
            <Text style={styles.modalSubtitle}>Упражнений: {draftExercises.length}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.fieldBlock}>
            <Text style={styles.inputLabel}>Название</Text>
            <TextInput value={title} onChangeText={setTitle} placeholder="Например: Грудь и трицепс" style={styles.titleInput} />
          </View>

          <Pressable style={styles.addExerciseButton} onPress={() => setPickerVisible(true)}>
            <Text style={styles.addExerciseButtonText}>+ Добавить упражнение</Text>
          </Pressable>

          {draftExercises.length ? (
            draftExercises.map((draftExercise) => (
              <DraftExerciseCard
                key={draftExercise.exerciseId}
                draftExercise={draftExercise}
                onAddSet={() => addSet(draftExercise.exerciseId)}
                onOpenDetails={() => {
                  router.push({ pathname: '/exercise-details', params: { id: draftExercise.exerciseId } });
                }}
                onRemoveExercise={() => removeExercise(draftExercise.exerciseId)}
                onRemoveSet={(setId) => removeSet(draftExercise.exerciseId, setId)}
                onUpdateSet={(setId, field, value) => updateSet(draftExercise.exerciseId, setId, field, value)}
              />
            ))
          ) : (
            <Card style={styles.emptyEditorCard}>
              <Text style={styles.cardTitle}>Пустая тренировка</Text>
              <Text style={styles.text}>Нажми “Добавить упражнение”, выбери движение из списка, а потом настрой подходы.</Text>
            </Card>
          )}
        </ScrollView>

        <View style={styles.modalFooter}>
          {saveMessage ? <Text style={styles.saveMessage}>{saveMessage}</Text> : null}
          <Pressable style={[styles.saveButton, !canSave && styles.saveButtonDisabled]} onPress={saveWorkout}>
            <Text style={styles.saveButtonText}>{isSaving ? 'Сохраняем...' : 'Сохранить тренировку'}</Text>
          </Pressable>
        </View>

        <ExercisePickerModal
          selectedIds={draftExercises.map((exercise) => exercise.exerciseId)}
          visible={pickerVisible}
          onClose={() => setPickerVisible(false)}
          onSelect={addExercise}
        />
      </View>
    </Modal>
  );
}

function DraftExerciseCard({
  draftExercise,
  onAddSet,
  onOpenDetails,
  onRemoveExercise,
  onRemoveSet,
  onUpdateSet,
}: {
  draftExercise: DraftExercise;
  onAddSet: () => void;
  onOpenDetails: () => void;
  onRemoveExercise: () => void;
  onRemoveSet: (setId: string) => void;
  onUpdateSet: (setId: string, field: 'weightKg' | 'reps', value: string) => void;
}) {
  const exercise = getExercise(draftExercise.exerciseId);

  return (
    <Card style={styles.draftExerciseCard}>
      <View style={styles.exerciseEditorHeader}>
        <Pressable style={styles.exerciseEditorTitleBlock} onPress={onOpenDetails}>
          <Text style={styles.exerciseEditorName}>{exercise?.name ?? 'Упражнение'}</Text>
          <Text style={styles.exerciseEditorMeta}>{exercise?.muscleGroup} · {exercise?.equipment}</Text>
          <Text style={styles.detailsHint}>Открыть справку</Text>
        </Pressable>
        <Pressable style={styles.removeExerciseButton} onPress={onRemoveExercise}>
          <Text style={styles.removeExerciseText}>Удалить</Text>
        </Pressable>
      </View>

      {draftExercise.sets.map((set, index) => (
        <View key={set.id} style={styles.setEditorRow}>
          <Text style={styles.setEditorIndex}>{index + 1}</Text>
          <SetInput label="Вес" value={set.weightKg} suffix="кг" onChangeText={(value) => onUpdateSet(set.id, 'weightKg', value)} />
          <SetInput label="Повт." value={set.reps} onChangeText={(value) => onUpdateSet(set.id, 'reps', value)} />
          <Pressable style={styles.removeSetButton} onPress={() => onRemoveSet(set.id)}>
            <Text style={styles.removeSetText}>×</Text>
          </Pressable>
        </View>
      ))}

      <Pressable style={styles.addSetButton} onPress={onAddSet}>
        <Text style={styles.addSetText}>+ Добавить подход</Text>
      </Pressable>
    </Card>
  );
}

function ExercisePickerModal({
  selectedIds,
  visible,
  onClose,
  onSelect,
}: {
  selectedIds: string[];
  visible: boolean;
  onClose: () => void;
  onSelect: (exercise: Exercise) => void;
}) {
  const [query, setQuery] = useState('');
  const filteredExercises = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('ru-RU');

    return exercises
      .filter((exercise) => exercise.name.toLocaleLowerCase('ru-RU').includes(normalizedQuery))
      .sort((first, second) => first.name.localeCompare(second.name, 'ru-RU'));
  }, [query]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalSafeArea}>
        <View style={styles.modalHeader}>
          <Pressable style={styles.closeButton} onPress={onClose}>
            <Text style={styles.closeButtonText}>‹</Text>
          </Pressable>
          <View style={styles.modalHeaderText}>
            <Text style={styles.modalTitle}>Выбор упражнения</Text>
            <Text style={styles.modalSubtitle}>Нажми на упражнение, чтобы добавить</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск упражнения"
            placeholderTextColor="#8A9284"
            style={styles.searchInput}
          />

          {filteredExercises.map((exercise) => {
            const selected = selectedIds.includes(exercise.id);

            return (
              <View key={exercise.id} style={[styles.exerciseOption, selected && styles.exerciseOptionSelected]}>
                <Pressable style={styles.exerciseOptionMain} onPress={() => onSelect(exercise)} disabled={selected}>
                  <View style={[styles.checkBox, selected && styles.checkBoxSelected]}>
                    {selected ? <Text style={styles.checkBoxText}>✓</Text> : null}
                  </View>
                  <View style={styles.exerciseOptionText}>
                    <Text style={styles.exerciseOptionName}>{exercise.name}</Text>
                    <Text style={styles.exerciseOptionMeta}>{exercise.muscleGroup} · {exercise.equipment}</Text>
                  </View>
                </Pressable>
                <Pressable
                  style={styles.detailsButton}
                  onPress={() => {
                    router.push({ pathname: '/exercise-details', params: { id: exercise.id } });
                  }}>
                  <Text style={styles.detailsButtonText}>Справка</Text>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

function SetInput({
  label,
  value,
  suffix,
  onChangeText,
}: {
  label: string;
  value: string;
  suffix?: string;
  onChangeText: (value: string) => void;
}) {
  return (
    <View style={styles.setInputWrapper}>
      <Text style={styles.setInputLabel}>{label}</Text>
      <View style={styles.setInputBox}>
        <TextInput value={value} onChangeText={onChangeText} keyboardType="numeric" style={styles.setInput} />
        {suffix ? <Text style={styles.setInputSuffix}>{suffix}</Text> : null}
      </View>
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
  heroCard: {
    gap: Spacing.two,
    backgroundColor: '#FFF4D6',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cardHeaderText: {
    flex: 1,
  },
  cardEyebrow: {
    color: '#6C792F',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  cardTitle: {
    color: '#17211A',
    fontSize: 22,
    fontWeight: '900',
  },
  text: {
    color: '#4F594C',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  primaryButton: {
    alignSelf: 'flex-start',
    marginTop: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: 13,
    borderRadius: 999,
    backgroundColor: '#17211A',
  },
  primaryButtonText: {
    color: '#F8FFE9',
    fontSize: 16,
    fontWeight: '900',
  },
  createdCard: {
    gap: Spacing.three,
  },
  editButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#E7F6D3',
  },
  editButtonText: {
    color: '#45582D',
    fontSize: 13,
    fontWeight: '900',
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  summaryChip: {
    overflow: 'hidden',
    paddingHorizontal: Spacing.three,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#17211A',
    color: '#F8FFE9',
    fontSize: 12,
    fontWeight: '900',
  },
  createdExerciseRow: {
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE9DE',
  },
  createdExerciseName: {
    color: '#17211A',
    fontSize: 16,
    fontWeight: '900',
  },
  createdExerciseMeta: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 13,
    fontWeight: '700',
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
  closeButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    color: '#111111',
    fontSize: 44,
    lineHeight: 44,
    fontWeight: '500',
  },
  modalHeaderText: {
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
    paddingHorizontal: Spacing.three,
    paddingBottom: 120,
  },
  fieldBlock: {
    gap: Spacing.one,
  },
  inputLabel: {
    color: '#17211A',
    fontSize: 14,
    fontWeight: '900',
  },
  titleInput: {
    minHeight: 56,
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D6',
    color: '#17211A',
    fontSize: 16,
    fontWeight: '800',
  },
  addExerciseButton: {
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: '#17211A',
  },
  addExerciseButtonText: {
    color: '#F8FFE9',
    fontSize: 16,
    fontWeight: '900',
  },
  emptyEditorCard: {
    gap: Spacing.two,
    backgroundColor: '#FFF4D6',
  },
  draftExerciseCard: {
    gap: Spacing.three,
  },
  exerciseEditorHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  exerciseEditorTitleBlock: {
    flex: 1,
  },
  exerciseEditorName: {
    color: '#17211A',
    fontSize: 20,
    fontWeight: '900',
  },
  exerciseEditorMeta: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 13,
    fontWeight: '700',
  },
  detailsHint: {
    marginTop: Spacing.one,
    color: '#416C8D',
    fontSize: 12,
    fontWeight: '900',
  },
  removeExerciseButton: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FCE7E4',
  },
  removeExerciseText: {
    color: '#D33A2C',
    fontSize: 12,
    fontWeight: '900',
  },
  setEditorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: 18,
    backgroundColor: '#F2F2F2',
  },
  setEditorIndex: {
    width: 30,
    color: '#111111',
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },
  setInputWrapper: {
    flex: 1,
    gap: 3,
  },
  setInputLabel: {
    color: '#66705F',
    fontSize: 11,
    fontWeight: '900',
  },
  setInputBox: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  setInput: {
    flex: 1,
    color: '#111111',
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
  },
  setInputSuffix: {
    color: '#66705F',
    fontSize: 12,
    fontWeight: '900',
  },
  removeSetButton: {
    width: 34,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#FCE7E4',
  },
  removeSetText: {
    color: '#D33A2C',
    fontSize: 22,
    fontWeight: '900',
  },
  addSetButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#E7F6D3',
  },
  addSetText: {
    color: '#45582D',
    fontSize: 15,
    fontWeight: '900',
  },
  searchInput: {
    minHeight: 54,
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D6',
    color: '#17211A',
    fontSize: 16,
    fontWeight: '700',
  },
  exerciseOption: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D6',
  },
  exerciseOptionSelected: {
    borderColor: '#17211A',
    backgroundColor: '#F8FFE9',
    opacity: 0.68,
  },
  exerciseOptionMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  checkBox: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#D6D1C8',
  },
  checkBoxSelected: {
    borderColor: '#17211A',
    backgroundColor: '#17211A',
  },
  checkBoxText: {
    color: '#F8FFE9',
    fontSize: 16,
    fontWeight: '900',
  },
  exerciseOptionText: {
    flex: 1,
  },
  exerciseOptionName: {
    color: '#17211A',
    fontSize: 17,
    fontWeight: '900',
  },
  exerciseOptionMeta: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 12,
    fontWeight: '700',
  },
  detailsButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#E7F6D3',
  },
  detailsButtonText: {
    color: '#45582D',
    fontSize: 12,
    fontWeight: '900',
  },
  modalFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: Spacing.three,
    backgroundColor: '#F7F7F8',
    borderTopWidth: 1,
    borderTopColor: '#E1E1E1',
  },
  saveMessage: {
    marginBottom: Spacing.two,
    color: '#D33A2C',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  saveButton: {
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#3D4FE0',
  },
  saveButtonDisabled: {
    opacity: 0.45,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
});
