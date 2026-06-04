import { useEffect, useRef, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import { useOnboarding } from '@/context/onboarding-context';
import { applyRemoteAppProfile, loadRemoteAppProfile, saveRemoteAppProfile } from '@/lib/profile-sync';

function stringifyProfile(value: unknown) {
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

export function AppProfileSync() {
  const { user } = useAuth();
  const { isLoading, profile, updateProfile } = useOnboarding();
  const [remotePulledForUserId, setRemotePulledForUserId] = useState<string | null>(null);
  const lastPushedProfile = useRef('');
  const isPullingRemoteProfile = useRef(false);
  const latestProfile = useRef(profile);

  useEffect(() => {
    latestProfile.current = profile;
  }, [profile]);

  useEffect(() => {
    if (!user?.id) {
      setRemotePulledForUserId(null);
      lastPushedProfile.current = '';
      isPullingRemoteProfile.current = false;
      return;
    }

    if (isLoading || remotePulledForUserId === user.id || isPullingRemoteProfile.current) {
      return;
    }

    let isActive = true;
    isPullingRemoteProfile.current = true;

    loadRemoteAppProfile(user.id)
      .then(async (remoteProfile) => {
        if (!isActive) {
          return;
        }

        if (remoteProfile.onboardingProfile || remoteProfile.activeCycleId) {
          await applyRemoteAppProfile(remoteProfile, updateProfile);
          lastPushedProfile.current = stringifyProfile(remoteProfile.onboardingProfile ?? latestProfile.current);
        } else {
          await saveRemoteAppProfile(user.id, latestProfile.current);
          lastPushedProfile.current = stringifyProfile(latestProfile.current);
        }

        if (isActive) {
          setRemotePulledForUserId(user.id);
        }
      })
      .catch((error) => {
        console.warn('Failed to sync remote profile', error);
        setRemotePulledForUserId(user.id);
      })
      .finally(() => {
        isPullingRemoteProfile.current = false;
      });

    return () => {
      isActive = false;
    };
  }, [isLoading, remotePulledForUserId, updateProfile, user?.id]);

  useEffect(() => {
    if (!user?.id || isLoading || remotePulledForUserId !== user.id) {
      return;
    }

    const serializedProfile = stringifyProfile(profile);

    if (serializedProfile === lastPushedProfile.current) {
      return;
    }

    const timeoutId = setTimeout(() => {
      saveRemoteAppProfile(user.id, profile)
        .then(() => {
          lastPushedProfile.current = serializedProfile;
        })
        .catch((error) => {
          console.warn('Failed to push profile to Supabase', error);
        });
    }, 800);

    return () => clearTimeout(timeoutId);
  }, [isLoading, profile, remotePulledForUserId, user?.id]);

  return null;
}
