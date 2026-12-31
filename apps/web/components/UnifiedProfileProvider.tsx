'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  EMPTY_MASTER_PROFILE,
  type MasterProfile,
} from '@fresher-ats/shared';
import {
  normalizeUnifiedProfile,
  type UnifiedMasterProfile,
} from '@/lib/career-types';
import { useAuth } from '@/components/AuthProvider';

interface UnifiedProfileContextValue {
  profile: UnifiedMasterProfile;
  profileLoaded: boolean;
  savingProfile: boolean;
  lastSavedAt: string | null;
  profileError: string | null;
  refreshProfile: () => Promise<UnifiedMasterProfile>;
  saveProfile: (
    next: UnifiedMasterProfile
  ) => Promise<{ ok: boolean; error?: string; referralBonusAwarded?: boolean }>;
  setProfileLocal: (next: UnifiedMasterProfile) => void;
}

const UnifiedProfileContext = createContext<UnifiedProfileContextValue | null>(null);

export function UnifiedProfileProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    user,
    loading: authLoading,
    isConfigured,
    seededMasterProfile,
    profileSeededForKey,
    refreshProfileMeta,
  } = useAuth();
  const [profile, setProfile] = useState<UnifiedMasterProfile>(() =>
    normalizeUnifiedProfile(EMPTY_MASTER_PROFILE)
  );
  const [loadedForKey, setLoadedForKey] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const currentUserKey = !isConfigured ? 'local' : user?.id ?? 'anon';
  const profileLoaded = !authLoading && loadedForKey === currentUserKey;

  // Reuse AuthProvider's single /api/profile fetch — eliminates duplicate request waterfall
  useEffect(() => {
    if (authLoading) return;
    if (isConfigured && !user) {
      setProfile(normalizeUnifiedProfile(EMPTY_MASTER_PROFILE));
      setLoadedForKey('anon');
      return;
    }
    if (seededMasterProfile && profileSeededForKey === currentUserKey) {
      setProfile(normalizeUnifiedProfile(seededMasterProfile as Partial<UnifiedMasterProfile>));
      setLoadedForKey(currentUserKey);
    }
  }, [authLoading, isConfigured, user, seededMasterProfile, profileSeededForKey, currentUserKey]);

  const refreshProfile = useCallback(async (): Promise<UnifiedMasterProfile> => {
    const key = !isConfigured ? 'local' : user?.id ?? 'anon';
    if (isConfigured && !user) {
      const empty = normalizeUnifiedProfile(EMPTY_MASTER_PROFILE);
      setProfile(empty);
      setLoadedForKey('anon');
      return empty;
    }
    try {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      if (!res.ok) {
        setLoadedForKey(key);
        return profile;
      }
      const data = await res.json();
      const merged = normalizeUnifiedProfile(
        (data?.profile as Partial<UnifiedMasterProfile>) || EMPTY_MASTER_PROFILE
      );
      setProfile(merged);
      setProfileError(null);
      setLoadedForKey(key);
      return merged;
    } catch {
      setLoadedForKey(key);
      return profile;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConfigured, user]);

  const saveProfile = useCallback(
    async (
      next: UnifiedMasterProfile
    ): Promise<{ ok: boolean; error?: string; referralBonusAwarded?: boolean }> => {
      setSavingProfile(true);
      setProfileError(null);
      const normalized = normalizeUnifiedProfile(next);
      try {
        const res = await fetch('/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile: normalized as MasterProfile }),
        });
        const data = await res.json();
        if (!res.ok) {
          const msg = data?.error || 'Could not save profile.';
          setProfileError(msg);
          return { ok: false, error: msg };
        }
        const saved = normalizeUnifiedProfile(
          (data?.profile as Partial<UnifiedMasterProfile>) || normalized
        );
        setProfile(saved);
        setLastSavedAt(data?.updatedAt || new Date().toISOString());
        void refreshProfileMeta();
        return {
          ok: true,
          referralBonusAwarded: Boolean(data?.referralBonusAwarded),
        };
      } catch {
        const msg = 'Network error while saving profile.';
        setProfileError(msg);
        return { ok: false, error: msg };
      } finally {
        setSavingProfile(false);
      }
    },
    [refreshProfileMeta]
  );

  return (
    <UnifiedProfileContext.Provider
      value={{
        profile,
        profileLoaded,
        savingProfile,
        lastSavedAt,
        profileError,
        refreshProfile,
        saveProfile,
        setProfileLocal: setProfile,
      }}
    >
      {children}
    </UnifiedProfileContext.Provider>
  );
}

export function useUnifiedProfile() {
  const ctx = useContext(UnifiedProfileContext);
  if (!ctx) {
    throw new Error('useUnifiedProfile must be used inside UnifiedProfileProvider');
  }
  return ctx;
}
