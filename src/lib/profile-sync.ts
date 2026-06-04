import { loadActiveCycleId, saveActiveCycleId } from '@/lib/cycle-preferences';
import { supabase } from '@/lib/supabase';
import type { OnboardingProfile } from '@/types/onboarding';

const SUPABASE_TIMEOUT_MS = 20000;

export type RemoteAppProfile = {
  onboardingProfile: OnboardingProfile | null;
  activeCycleId: string | null;
};

type ProfileRow = {
  payload_json: {
    onboardingProfile?: OnboardingProfile;
    activeCycleId?: string;
  } | null;
};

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

export async function loadRemoteAppProfile(userId: string): Promise<RemoteAppProfile> {
  const { data, error } = await withSupabaseTimeout(
    supabase.from('profiles').select('payload_json').eq('id', userId).maybeSingle(),
    'load remote app profile',
  );

  if (error) {
    throw error;
  }

  const row = data as ProfileRow | null;

  return {
    onboardingProfile: row?.payload_json?.onboardingProfile ?? null,
    activeCycleId: row?.payload_json?.activeCycleId ?? null,
  };
}

export async function saveRemoteAppProfile(userId: string, onboardingProfile: OnboardingProfile, activeCycleId?: string | null) {
  const resolvedActiveCycleId = activeCycleId ?? (await loadActiveCycleId());
  const { error } = await withSupabaseTimeout(
    supabase.from('profiles').upsert(
      {
        id: userId,
        gender: onboardingProfile.gender,
        goal: onboardingProfile.goal,
        fitness_level: onboardingProfile.fitnessLevel,
        height_cm: onboardingProfile.heightCm,
        weight_kg: onboardingProfile.weightKg,
        target_weight_kg: onboardingProfile.targetWeightKg,
        training_place: onboardingProfile.trainingPlace,
        training_days_per_week: onboardingProfile.trainingDaysPerWeek,
        onboarding_completed: onboardingProfile.onboardingCompleted,
        payload_json: {
          onboardingProfile,
          activeCycleId: resolvedActiveCycleId,
          syncedAt: new Date().toISOString(),
        },
      },
      { onConflict: 'id' },
    ),
    'save remote app profile',
  );

  if (error) {
    throw error;
  }
}

export async function applyRemoteAppProfile(remoteProfile: RemoteAppProfile, updateProfile: (patch: Partial<OnboardingProfile>) => Promise<void>) {
  if (remoteProfile.onboardingProfile) {
    await updateProfile(remoteProfile.onboardingProfile);
  }

  if (remoteProfile.activeCycleId) {
    await saveActiveCycleId(remoteProfile.activeCycleId);
  }
}
