import { useRouter, type Href } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppScreen } from '@/components/fitness/app-screen';
import { Card } from '@/components/fitness/card';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useOnboarding } from '@/context/onboarding-context';
import { calculateBmi, getBmiStatus, getWeightDeltaText } from '@/lib/body-metrics';
import { checkSupabaseConnection } from '@/lib/supabase';

function formatGoal(goal: string | null) {
  if (goal === 'gain_muscle') {
    return 'Набор мышечной массы';
  }

  if (goal === 'lose_weight') {
    return 'Похудеть';
  }

  return 'Не выбрано';
}

function formatLevel(level: string | null) {
  if (level === 'beginner') {
    return 'Новичок';
  }

  if (level === 'intermediate') {
    return 'Продолжающий';
  }

  if (level === 'advanced') {
    return 'Продвинутый';
  }

  return 'Не выбрано';
}

export default function ProfileScreen() {
  const router = useRouter();
  const { profile: onboardingProfile, resetOnboarding } = useOnboarding();
  const { profile: authProfile, session, user, signOut } = useAuth();
  const [logoutMessage, setLogoutMessage] = useState<string | null>(null);
  const [supabaseMessage, setSupabaseMessage] = useState<string | null>(null);
  const [isCheckingSupabase, setIsCheckingSupabase] = useState(false);
  const displayName = authProfile?.display_name || 'Спортсмен';
  const bmi = calculateBmi(onboardingProfile.weightKg, onboardingProfile.heightCm);
  const profileRows = [
    ['Цель', formatGoal(onboardingProfile.goal)],
    ['Уровень', formatLevel(onboardingProfile.fitnessLevel)],
    ['Место', onboardingProfile.trainingPlace ?? 'Не выбрано'],
    ['Рост', `${onboardingProfile.heightCm} см`],
    ['Вес', `${onboardingProfile.weightKg} кг`],
    ['Тренировки', `${onboardingProfile.trainingDaysPerWeek} раза в неделю`],
  ];

  async function replayOnboarding() {
    await resetOnboarding();
    router.replace('/onboarding' as Href);
  }

  async function logout() {
    setLogoutMessage(null);

    try {
      await signOut();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Не получилось выйти из аккаунта';
      setLogoutMessage(errorMessage);
    }
  }

  async function testSupabase() {
    setIsCheckingSupabase(true);
    setSupabaseMessage(null);

    try {
      const result = await checkSupabaseConnection(session?.access_token);
      setSupabaseMessage(result.ok ? `Supabase OK: ${result.status}` : `Supabase ответил ${result.status}: ${result.body}`);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Не удалось проверить Supabase';
      setSupabaseMessage(`Нет ответа от Supabase: ${errorMessage}`);
    } finally {
      setIsCheckingSupabase(false);
    }
  }

  return (
    <AppScreen keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Профиль</Text>
      <Text style={styles.subtitle}>
        Здесь хранятся данные спортсмена, которые влияют на планы, историю и синхронизацию между устройствами.
      </Text>

      <Card style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>SM</Text>
        </View>
        <Text style={styles.name}>{displayName}</Text>
        <Text style={styles.caption}>{user?.email ?? 'Профиль на устройстве'}</Text>
      </Card>

      {!user ? <RegisterCard /> : null}

      <Card style={styles.weightGoalCard}>
        <Text style={styles.cardEyebrow}>Цель веса</Text>
        <Text style={styles.weightGoalValue}>
          {onboardingProfile.weightKg} кг → {onboardingProfile.targetWeightKg} кг
        </Text>
        <Text style={styles.cardText}>{getWeightDeltaText(onboardingProfile.weightKg, onboardingProfile.targetWeightKg)}</Text>
        <Text style={styles.weightGoalMeta}>ИМТ: {bmi.toFixed(1)} · {getBmiStatus(bmi)}</Text>
      </Card>

      <Card>
        <Text style={styles.cardTitle}>Параметры</Text>
        {profileRows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text style={styles.rowLabel}>{label}</Text>
            <Text style={styles.rowValue}>{value}</Text>
          </View>
        ))}
        <Pressable style={styles.resetButton} onPress={replayOnboarding}>
          <Text style={styles.resetButtonText}>Пройти анкету заново</Text>
        </Pressable>
        {user ? (
          <>
            {supabaseMessage ? <Text style={styles.formMessage}>{supabaseMessage}</Text> : null}
            <Pressable style={styles.checkSupabaseButton} onPress={testSupabase}>
              <Text style={styles.checkSupabaseButtonText}>{isCheckingSupabase ? 'Проверяем...' : 'Проверить Supabase'}</Text>
            </Pressable>
            {logoutMessage ? <Text style={styles.formMessage}>{logoutMessage}</Text> : null}
            <Pressable style={styles.logoutButton} onPress={logout}>
              <Text style={styles.logoutButtonText}>Выйти из аккаунта</Text>
            </Pressable>
          </>
        ) : null}
      </Card>
    </AppScreen>
  );
}

function RegisterCard() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const canSubmit = name.trim().length > 1 && email.trim().length > 3 && password.length >= 6 && !isSubmitting;

  async function submitRegistration() {
    if (!canSubmit) {
      return;
    }

    setIsSubmitting(true);
    setMessage(null);

    try {
      const result = await signUp({ name, email, password });

      if (result.needsEmailConfirmation) {
        setMessage('Аккаунт создан. Если Supabase просит подтверждение, проверь почту и потом войди через стартовый экран.');
      } else {
        setMessage('Аккаунт создан, профиль подключен.');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Не получилось зарегистрироваться';
      setMessage(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card style={styles.registerCard}>
      <Text style={styles.cardEyebrow}>Supabase</Text>
      <Text style={styles.cardTitle}>Регистрация</Text>
      <Text style={styles.cardText}>Создай аккаунт, чтобы синхронизировать тренировки, историю и вес между устройствами.</Text>

      <View style={styles.field}>
        <Text style={styles.inputLabel}>Имя</Text>
        <TextInput value={name} onChangeText={setName} placeholder="Например: Артем" placeholderTextColor="#8A9284" style={styles.input} />
      </View>

      <View style={styles.field}>
        <Text style={styles.inputLabel}>Почта</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="name@mail.com"
          placeholderTextColor="#8A9284"
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.inputLabel}>Пароль</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Минимум 6 символов"
          placeholderTextColor="#8A9284"
          style={styles.input}
        />
      </View>

      {message ? <Text style={styles.formMessage}>{message}</Text> : null}

      <Pressable style={[styles.registerButton, !canSubmit && styles.registerButtonDisabled]} onPress={submitRegistration}>
        <Text style={styles.registerButtonText}>{isSubmitting ? 'Создаем...' : 'Зарегистрироваться'}</Text>
      </Pressable>
    </Card>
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
  profileCard: {
    alignItems: 'center',
    backgroundColor: '#17211A',
  },
  avatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6FFC9',
  },
  avatarText: {
    color: '#17211A',
    fontSize: 28,
    fontWeight: '900',
  },
  name: {
    marginTop: Spacing.two,
    color: '#F8FFE9',
    fontSize: 24,
    fontWeight: '900',
  },
  caption: {
    color: '#B8C7B3',
    fontWeight: '700',
  },
  registerCard: {
    gap: Spacing.two,
    backgroundColor: '#FFF4D6',
  },
  weightGoalCard: {
    gap: Spacing.two,
    backgroundColor: '#F6FFC9',
  },
  weightGoalValue: {
    color: '#17211A',
    fontSize: 30,
    fontWeight: '900',
  },
  weightGoalMeta: {
    color: '#66705F',
    fontSize: 13,
    fontWeight: '900',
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
    marginBottom: Spacing.two,
  },
  cardText: {
    color: '#4F594C',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  field: {
    gap: Spacing.one,
  },
  inputLabel: {
    color: '#17211A',
    fontSize: 13,
    fontWeight: '900',
  },
  input: {
    minHeight: 54,
    paddingHorizontal: Spacing.three,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D6',
    color: '#17211A',
    fontSize: 16,
    fontWeight: '800',
  },
  formMessage: {
    color: '#45582D',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '800',
  },
  registerButton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.one,
    borderRadius: 999,
    backgroundColor: '#17211A',
  },
  registerButtonDisabled: {
    opacity: 0.45,
  },
  registerButtonText: {
    color: '#F8FFE9',
    fontWeight: '900',
  },
  row: {
    gap: 3,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE9DE',
  },
  rowLabel: {
    color: '#687064',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  rowValue: {
    color: '#17211A',
    fontSize: 16,
    fontWeight: '900',
  },
  resetButton: {
    alignItems: 'center',
    marginTop: Spacing.three,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: '#17211A',
  },
  resetButtonText: {
    color: '#F8FFE9',
    fontWeight: '900',
  },
  logoutButton: {
    alignItems: 'center',
    marginTop: Spacing.two,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: '#FCE7E4',
  },
  checkSupabaseButton: {
    alignItems: 'center',
    marginTop: Spacing.two,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: '#E7F6D3',
  },
  checkSupabaseButtonText: {
    color: '#45582D',
    fontWeight: '900',
  },
  logoutButtonText: {
    color: '#D33A2C',
    fontWeight: '900',
  },
});
