import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import React from 'react';
import { useColorScheme } from 'react-native';

import { AppProfileSync } from '@/components/app-profile-sync';
import { AuthProvider } from '@/context/auth-context';
import { OnboardingProvider } from '@/context/onboarding-context';

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <OnboardingProvider>
      <AuthProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <AppProfileSync />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="login" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="active-workout" />
            <Stack.Screen name="workout-complete" />
            <Stack.Screen name="exercise-details" />
          </Stack>
        </ThemeProvider>
      </AuthProvider>
    </OnboardingProvider>
  );
}
