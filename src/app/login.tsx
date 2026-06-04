import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const canSubmit = email.trim().length > 3 && password.length >= 6 && !isSubmitting;

  async function submitLogin() {
    if (!canSubmit) {
      return;
    }

    setIsSubmitting(true);
    setMessage(null);

    try {
      await signIn({ email, password });
      router.replace('/home');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Не получилось войти';
      setMessage(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.glow} />
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>‹</Text>
        </Pressable>
        <Text style={styles.eyebrow}>Sport Mentor</Text>
        <Text style={styles.title}>Вход в аккаунт</Text>
        <Text style={styles.subtitle}>Введи почту и пароль. После входа сразу откроется главный экран приложения.</Text>
      </View>

      <View style={styles.form}>
        <View style={styles.field}>
          <Text style={styles.label}>Почта</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="name@mail.com"
            placeholderTextColor="#7D8975"
            style={styles.input}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Пароль</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Минимум 6 символов"
            placeholderTextColor="#7D8975"
            style={styles.input}
          />
        </View>

        {message ? <Text style={styles.message}>{message}</Text> : null}

        <Pressable style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]} onPress={submitLogin}>
          <Text style={styles.submitButtonText}>{isSubmitting ? 'Входим...' : 'Войти'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    padding: Spacing.four,
    backgroundColor: '#17211A',
  },
  glow: {
    position: 'absolute',
    top: -110,
    right: -90,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: '#DFF5CB',
    opacity: 0.2,
  },
  header: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  backButtonText: {
    color: '#F8FFE9',
    fontSize: 38,
    lineHeight: 40,
    fontWeight: '500',
  },
  eyebrow: {
    color: '#B8C7B3',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    color: '#F8FFE9',
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '900',
  },
  subtitle: {
    color: '#B8C7B3',
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600',
  },
  form: {
    gap: Spacing.three,
    marginTop: Spacing.five,
  },
  field: {
    gap: Spacing.one,
  },
  label: {
    color: '#F8FFE9',
    fontSize: 14,
    fontWeight: '900',
  },
  input: {
    minHeight: 58,
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
    backgroundColor: '#F8FFE9',
    color: '#17211A',
    fontSize: 16,
    fontWeight: '800',
  },
  message: {
    color: '#FFD0C8',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '800',
  },
  submitButton: {
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#DFF5CB',
  },
  submitButtonDisabled: {
    opacity: 0.45,
  },
  submitButtonText: {
    color: '#17211A',
    fontSize: 16,
    fontWeight: '900',
  },
});
