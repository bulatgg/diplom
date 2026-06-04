import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import AsyncStorage from 'expo-sqlite/kv-store';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const SUPABASE_FETCH_TIMEOUT_MS = 20000;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

const resolvedSupabaseUrl = supabaseUrl;
const resolvedSupabaseAnonKey = supabaseAnonKey;

async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SUPABASE_FETCH_TIMEOUT_MS);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export const supabase = createClient(resolvedSupabaseUrl, resolvedSupabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    detectSessionInUrl: false,
    persistSession: true,
    storage: AsyncStorage,
  },
  global: {
    fetch: fetchWithTimeout,
  },
});

export const supabaseConfig = {
  anonKey: resolvedSupabaseAnonKey,
  url: resolvedSupabaseUrl,
};

export async function checkSupabaseConnection(accessToken?: string | null) {
  const response = await fetchWithTimeout(`${resolvedSupabaseUrl}/rest/v1/custom_workouts?select=id&limit=1`, {
    // React Native's RequestInit typing is narrower than the runtime fetch implementation.
    // Headers works at runtime and keeps the Supabase REST diagnostic close to the app path.
    headers: {
      apikey: resolvedSupabaseAnonKey,
      Authorization: `Bearer ${accessToken ?? resolvedSupabaseAnonKey}`,
    } as unknown as RequestInit['headers'],
  });

  const responseText = await response.text();

  return {
    ok: response.ok,
    status: response.status,
    body: responseText.slice(0, 240),
  };
}
