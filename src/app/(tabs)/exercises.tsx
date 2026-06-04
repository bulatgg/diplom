import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Card } from '@/components/fitness/card';
import { Spacing } from '@/constants/theme';
import { ALL_FILTER_VALUE, EQUIPMENT_FILTERS, MUSCLE_FILTERS, PLACE_FILTERS } from '@/lib/exercise-filter-groups';
import { getFavoriteExerciseIds, searchExerciseDbExercises, toggleFavoriteExercise } from '@/lib/exercise-db-api';
import type { Exercise } from '@/types/fitness';

const PAGE_SIZE = 30;
const SEARCH_DEBOUNCE_MS = 250;

type ExerciseListItem =
  | { type: 'header'; id: string; letter: string }
  | { type: 'exercise'; id: string; exercise: Exercise };

function getFirstLetter(name: string) {
  return name.trim().charAt(0).toLocaleUpperCase('ru-RU');
}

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

  return 'любой уровень';
}

function buildListItems(exercises: Exercise[]) {
  const items: ExerciseListItem[] = [];
  let currentLetter = '';

  for (const exercise of exercises) {
    const letter = getFirstLetter(exercise.name);

    if (letter !== currentLetter) {
      currentLetter = letter;
      items.push({ type: 'header', id: `header-${letter}`, letter });
    }

    items.push({ type: 'exercise', id: exercise.id, exercise });
  }

  return items;
}

function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [delayMs, value]);

  return debouncedValue;
}

export default function ExercisesScreen() {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'catalog' | 'favorites'>('catalog');
  const [activeMuscle, setActiveMuscle] = useState(ALL_FILTER_VALUE);
  const [activeEquipment, setActiveEquipment] = useState(ALL_FILTER_VALUE);
  const [activePlace, setActivePlace] = useState(ALL_FILTER_VALUE);
  const [filterVisible, setFilterVisible] = useState(false);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const hasMore = exercises.length < total;

  const loadFirstPage = useCallback(() => {
    let isActive = true;

    setIsLoading(true);
    searchExerciseDbExercises({ query: debouncedQuery, muscle: activeMuscle, equipment: activeEquipment, place: activePlace, favoritesOnly: activeTab === 'favorites', limit: PAGE_SIZE, offset: 0 })
      .then((result) => {
        if (isActive) {
          setExercises(result.exercises);
          setTotal(result.total);
        }
      })
      .catch((error) => {
        console.warn('Failed to load exercise catalog', error);

        if (isActive) {
          setExercises([]);
          setTotal(0);
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [activeEquipment, activeMuscle, activePlace, activeTab, debouncedQuery]);

  useEffect(() => loadFirstPage(), [loadFirstPage]);

  function loadMore() {
    if (isLoadingMore || isLoading || !hasMore) {
      return;
    }

    setIsLoadingMore(true);
    searchExerciseDbExercises({ query: debouncedQuery, muscle: activeMuscle, equipment: activeEquipment, place: activePlace, favoritesOnly: activeTab === 'favorites', limit: PAGE_SIZE, offset: exercises.length })
      .then((result) => {
        setExercises((currentExercises) => [...currentExercises, ...result.exercises]);
        setTotal(result.total);
      })
      .catch((error) => {
        console.warn('Failed to load more exercises', error);
      })
      .finally(() => {
        setIsLoadingMore(false);
      });
  }

  useEffect(() => {
    let isActive = true;

    getFavoriteExerciseIds(exercises.map((exercise) => exercise.id))
      .then((ids) => {
        if (isActive) {
          setFavoriteIds(ids);
        }
      })
      .catch((error) => console.warn('Failed to load favorite exercises', error));

    return () => {
      isActive = false;
    };
  }, [exercises]);

  function toggleFavorite(exerciseId: string) {
    toggleFavoriteExercise(exerciseId)
      .then((isFavorite) => {
        setFavoriteIds((current) => {
          const next = new Set(current);

          if (isFavorite) {
            next.add(exerciseId);
          } else {
            next.delete(exerciseId);
          }

          return next;
        });

        if (!isFavorite && activeTab === 'favorites') {
          setExercises((current) => current.filter((exercise) => exercise.id !== exerciseId));
          setTotal((current) => Math.max(0, current - 1));
        }
      })
      .catch((error) => console.warn('Failed to toggle favorite exercise', error));
  }

  const listItems = useMemo(() => buildListItems(exercises), [exercises]);
  const activeFilterCount = [activeMuscle, activeEquipment, activePlace].filter((value) => value !== ALL_FILTER_VALUE).length;

  return (
    <>
    <FlatList
      data={listItems}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      initialNumToRender={12}
      maxToRenderPerBatch={10}
      windowSize={7}
      removeClippedSubviews
      ListHeaderComponent={(
        <View style={styles.headerContent}>
          <Text style={styles.title}>Упражнения</Text>
          <Text style={styles.subtitle}>
            Упражнения взяты из русской базы ExerciseDB и открываются порциями для быстрого поиска.
          </Text>

          <Card style={styles.statusCard}>
            <Text style={styles.statusTitle}>{isLoading ? 'Загружаем каталог' : 'Каталог готов'}</Text>
            <Text style={styles.statusText}>Найдено {total} упражнений. На экране загружено {exercises.length}.</Text>
          </Card>

          <View style={styles.tabRow}>
            <Pressable style={[styles.tabButton, activeTab === 'catalog' && styles.tabButtonActive]} onPress={() => setActiveTab('catalog')}>
              <Text style={[styles.tabText, activeTab === 'catalog' && styles.tabTextActive]}>Каталог</Text>
            </Pressable>
            <Pressable style={[styles.tabButton, activeTab === 'favorites' && styles.tabButtonActive]} onPress={() => setActiveTab('favorites')}>
              <Text style={[styles.tabText, activeTab === 'favorites' && styles.tabTextActive]}>Избранное</Text>
            </Pressable>
          </View>

          <View style={styles.searchRow}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Поиск упражнения"
              placeholderTextColor="#8A9284"
              style={styles.searchInput}
            />
            <Pressable style={styles.filterButton} onPress={() => setFilterVisible(true)}>
              <Text style={styles.filterButtonText}>Фильтр{activeFilterCount ? ` · ${activeFilterCount}` : ''}</Text>
            </Pressable>
          </View>
        </View>
      )}
      renderItem={({ item }) => {
        if (item.type === 'header') {
          return (
            <View style={styles.letterBadge}>
              <Text style={styles.letterText}>{item.letter}</Text>
            </View>
          );
        }

        return <ExerciseRow exercise={item.exercise} isFavorite={favoriteIds.has(item.exercise.id)} onToggleFavorite={() => toggleFavorite(item.exercise.id)} />;
      }}
      ListFooterComponent={(
        <View style={styles.footer}>
          {hasMore ? (
            <Pressable style={[styles.loadMoreButton, isLoadingMore && styles.loadMoreButtonDisabled]} onPress={loadMore}>
              <Text style={styles.loadMoreText}>{isLoadingMore ? 'Загружаем...' : 'Показать еще'}</Text>
            </Pressable>
          ) : null}
          {!isLoading && !listItems.length ? (
            <Card>
              <Text style={styles.emptyTitle}>Ничего не найдено</Text>
              <Text style={styles.emptyText}>Попробуй изменить запрос или выбрать другую группу мышц.</Text>
            </Card>
          ) : null}
        </View>
      )}
    />
    <FilterModal
      visible={filterVisible}
      muscle={activeMuscle}
      equipment={activeEquipment}
      place={activePlace}
      onClose={() => setFilterVisible(false)}
      onReset={() => {
        setActiveMuscle(ALL_FILTER_VALUE);
        setActiveEquipment(ALL_FILTER_VALUE);
        setActivePlace(ALL_FILTER_VALUE);
      }}
      onChangeMuscle={setActiveMuscle}
      onChangeEquipment={setActiveEquipment}
      onChangePlace={setActivePlace}
    />
    </>
  );
}

function ExerciseRow({ exercise, isFavorite, onToggleFavorite }: { exercise: Exercise; isFavorite: boolean; onToggleFavorite: () => void }) {
  return (
    <Pressable
      onPress={() => {
        router.push({
          pathname: '/exercise-details',
          params: { id: exercise.id },
        });
      }}>
      <Card style={styles.exerciseCard}>
        <View style={styles.cardHeader}>
          <View style={styles.exerciseIcon}>
            <Text style={styles.exerciseIconText}>{getFirstLetter(exercise.name)}</Text>
          </View>
          <View style={styles.cardTitleWrapper}>
            <Text style={styles.exerciseName}>{exercise.name}</Text>
            <Text style={styles.exerciseMeta}>
              {exercise.muscleGroup} · {exercise.equipment} · {formatDifficulty(exercise.difficulty)}
            </Text>
          </View>
          <Pressable hitSlop={10} style={styles.favoriteButton} onPress={onToggleFavorite}>
            <Text style={[styles.favoriteText, isFavorite && styles.favoriteTextActive]}>{isFavorite ? '★' : '☆'}</Text>
          </Pressable>
        </View>
        <Text style={styles.exerciseDescription} numberOfLines={2}>{exercise.description}</Text>
      </Card>
    </Pressable>
  );
}

function FilterModal({
  visible,
  muscle,
  equipment,
  place,
  onClose,
  onReset,
  onChangeMuscle,
  onChangeEquipment,
  onChangePlace,
}: {
  visible: boolean;
  muscle: string;
  equipment: string;
  place: string;
  onClose: () => void;
  onReset: () => void;
  onChangeMuscle: (value: string) => void;
  onChangeEquipment: (value: string) => void;
  onChangePlace: (value: string) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <Pressable style={styles.filterSheet} onPress={() => {}}>
          <View style={styles.modalHandle} />
          <Text style={styles.filterTitle}>Фильтр</Text>
          <FilterSection title="Группа мышц" values={MUSCLE_FILTERS} activeValue={muscle} onChange={onChangeMuscle} />
          <FilterSection title="Инвентарь" values={EQUIPMENT_FILTERS} activeValue={equipment} onChange={onChangeEquipment} />
          <FilterSection title="Место" values={PLACE_FILTERS} activeValue={place} onChange={onChangePlace} />
          <View style={styles.filterActions}>
            <Pressable style={styles.resetButton} onPress={onReset}>
              <Text style={styles.resetButtonText}>Сбросить</Text>
            </Pressable>
            <Pressable style={styles.applyButton} onPress={onClose}>
              <Text style={styles.applyButtonText}>Применить</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function FilterSection({ title, values, activeValue, onChange }: { title: string; values: string[]; activeValue: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.filterSection}>
      <Text style={styles.filterSectionTitle}>{title}</Text>
      <View style={styles.filterRow}>
        {values.map((value) => {
          const selected = value === activeValue;
          return (
            <Pressable key={value} style={[styles.filterChip, selected && styles.filterChipActive]} onPress={() => onChange(value)}>
              <Text style={[styles.filterChipText, selected && styles.filterChipTextActive]}>{value}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.two,
    padding: Spacing.three,
    paddingBottom: 110,
    backgroundColor: '#F1F1F3',
  },
  headerContent: {
    gap: Spacing.three,
  },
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
  statusCard: {
    gap: Spacing.one,
    backgroundColor: '#F6FFC9',
  },
  statusTitle: {
    color: '#17211A',
    fontSize: 18,
    fontWeight: '900',
  },
  statusText: {
    color: '#4F594C',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  tabRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  tabButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  tabButtonActive: {
    backgroundColor: '#17211A',
  },
  tabText: {
    color: '#5F695B',
    fontSize: 15,
    fontWeight: '900',
  },
  tabTextActive: {
    color: '#F8FFE9',
  },
  searchRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  filterButton: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
    backgroundColor: '#17211A',
  },
  filterButtonText: {
    color: '#F8FFE9',
    fontSize: 14,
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
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  filterChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D6',
  },
  filterChipActive: {
    backgroundColor: '#17211A',
    borderColor: '#17211A',
  },
  filterChipText: {
    color: '#5F695B',
    fontSize: 13,
    fontWeight: '900',
  },
  filterChipTextActive: {
    color: '#F8FFE9',
  },
  letterBadge: {
    alignSelf: 'flex-start',
    minWidth: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
    borderRadius: 22,
    backgroundColor: '#DFF5CB',
  },
  letterText: {
    color: '#17211A',
    fontSize: 22,
    fontWeight: '900',
  },
  exerciseCard: {
    gap: Spacing.two,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  exerciseIcon: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#17211A',
  },
  exerciseIconText: {
    color: '#DFF5CB',
    fontSize: 24,
    fontWeight: '900',
  },
  cardTitleWrapper: {
    flex: 1,
  },
  favoriteButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#F6FFC9',
  },
  favoriteText: {
    color: '#9AA18A',
    fontSize: 24,
    fontWeight: '900',
  },
  favoriteTextActive: {
    color: '#E0A100',
  },
  exerciseName: {
    color: '#17211A',
    fontSize: 21,
    fontWeight: '900',
  },
  exerciseMeta: {
    marginTop: 3,
    color: '#66705F',
    fontSize: 13,
    fontWeight: '800',
  },
  exerciseDescription: {
    color: '#4F594C',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
  },
  footer: {
    gap: Spacing.two,
  },
  loadMoreButton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#17211A',
  },
  loadMoreButtonDisabled: {
    opacity: 0.7,
  },
  loadMoreText: {
    color: '#F8FFE9',
    fontSize: 16,
    fontWeight: '900',
  },
  emptyTitle: {
    color: '#17211A',
    fontSize: 20,
    fontWeight: '900',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: Spacing.two,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  filterSheet: {
    maxHeight: '86%',
    gap: Spacing.three,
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
  filterTitle: {
    color: '#17211A',
    fontSize: 26,
    fontWeight: '900',
  },
  filterSection: {
    gap: Spacing.two,
  },
  filterSectionTitle: {
    color: '#17211A',
    fontSize: 16,
    fontWeight: '900',
  },
  filterActions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  resetButton: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#F1F1F3',
  },
  resetButtonText: {
    color: '#17211A',
    fontSize: 15,
    fontWeight: '900',
  },
  applyButton: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: '#17211A',
  },
  applyButtonText: {
    color: '#F8FFE9',
    fontSize: 15,
    fontWeight: '900',
  },
  emptyText: {
    marginTop: Spacing.one,
    color: '#60685D',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
});
