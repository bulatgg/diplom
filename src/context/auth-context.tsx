import type { Session, User } from '@supabase/supabase-js';
import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { supabase } from '@/lib/supabase';

type RemoteProfile = {
  id: string;
  display_name: string | null;
};

type SignUpInput = {
  name: string;
  email: string;
  password: string;
};

type SignInInput = {
  email: string;
  password: string;
};

type AuthContextValue = {
  isAuthLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: RemoteProfile | null;
  signIn: (input: SignInInput) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const SUPABASE_TIMEOUT_MS = 20000;

async function withSupabaseTimeout<T>(promise: PromiseLike<T>, label: string) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${label} timeout`));
    }, SUPABASE_TIMEOUT_MS);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

async function loadProfile(userId: string) {
  const { data, error } = await withSupabaseTimeout(
    supabase.from('profiles').select('id, display_name').eq('id', userId).maybeSingle(),
    'load profile',
  );

  if (error) {
    throw error;
  }

  return data;
}

async function upsertProfile(user: User, displayName?: string) {
  const nameFromMetadata = typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name : null;
  const display_name = displayName?.trim() || nameFromMetadata || null;

  const { data, error } = await withSupabaseTimeout(
    supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          display_name,
        },
        { onConflict: 'id' },
      )
      .select('id, display_name')
      .single(),
    'save profile',
  );

  if (error) {
    throw error;
  }

  return data;
}

async function ensureProfile(user: User) {
  const existingProfile = await loadProfile(user.id);

  if (existingProfile) {
    return existingProfile;
  }

  return upsertProfile(user);
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<RemoteProfile | null>(null);
  const user = session?.user ?? null;

  const refreshProfile = useCallback(async () => {
    if (!session?.user) {
      setProfile(null);
      return;
    }

    const remoteProfile = await loadProfile(session.user.id);
    setProfile(remoteProfile);
  }, [session?.user]);

  useEffect(() => {
    let isMounted = true;

    async function bootstrapSession() {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (error) {
          throw error;
        }

        if (!isMounted) {
          return;
        }

        setSession(data.session);

        if (data.session?.user) {
          const remoteProfile = await ensureProfile(data.session.user);

          if (isMounted) {
            setProfile(remoteProfile);
          }
        }
      } catch (error) {
        console.warn('Failed to load Supabase session', error);
      } finally {
        if (isMounted) {
          setIsAuthLoading(false);
        }
      }
    }

    bootstrapSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);

      if (!nextSession?.user) {
        setProfile(null);
        return;
      }

      ensureProfile(nextSession.user)
        .then(setProfile)
        .catch((error) => {
          console.warn('Failed to refresh Supabase profile', error);
        });
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async ({ email, password }: SignInInput) => {
    const { data, error } = await withSupabaseTimeout(
      supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      }),
      'sign in',
    );

    if (error) {
      throw error;
    }

    setSession(data.session);

    if (data.user) {
      const remoteProfile = await ensureProfile(data.user);
      setProfile(remoteProfile);
    }
  }, []);

  const signUp = useCallback(async ({ name, email, password }: SignUpInput) => {
    const { data, error } = await withSupabaseTimeout(
      supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            display_name: name.trim(),
          },
        },
      }),
      'sign up',
    );

    if (error) {
      throw error;
    }

    if (!data.session || !data.user) {
      return { needsEmailConfirmation: true };
    }

    setSession(data.session);
    setProfile(await upsertProfile(data.user, name));

    return { needsEmailConfirmation: false };
  }, []);

  const signOut = useCallback(async () => {
    setSession(null);
    setProfile(null);

    const { error } = await withSupabaseTimeout(supabase.auth.signOut({ scope: 'local' }), 'sign out');

    if (error) {
      throw error;
    }

    setSession(null);
    setProfile(null);
  }, []);

  const value = useMemo(
    () => ({
      isAuthLoading,
      session,
      user,
      profile,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }),
    [isAuthLoading, profile, refreshProfile, session, signIn, signOut, signUp, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}

