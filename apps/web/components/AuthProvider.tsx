'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import type { MasterProfile, PlanType, TrialStatus } from '@fresher-ats/shared';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase-browser';
import { UnifiedProfileProvider } from '@/components/UnifiedProfileProvider';

const UpgradeModal = dynamic(
  () => import('@/components/UpgradeModal').then((m) => m.UpgradeModal),
  { ssr: false }
);
const AuthModal = dynamic(
  () => import('@/components/AuthModal').then((m) => m.AuthModal),
  { ssr: false }
);

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  accessToken: string | null;
  mode: 'supabase' | 'local';
}

interface UpgradeModalState {
  open: boolean;
  reason?: string | null;
  message?: string | null;
}

interface AuthModalState {
  open: boolean;
  nextPath?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  creditsRemaining: number;
  plan: PlanType;
  planExpiresAt: string | null;
  isPaid: boolean;
  trial: TrialStatus | null;
  referralCode: string | null;
  totalReferrals: number;
  seededMasterProfile: MasterProfile | null;
  profileSeededForKey: string | null;
  isConfigured: boolean;
  signInWithGoogle: (nextPath?: string) => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  setCreditsRemaining: (count: number) => void;
  setTrial: (trial: TrialStatus | null) => void;
  refreshProfileMeta: () => Promise<void>;
  openUpgradeModal: (opts?: { reason?: string | null; message?: string | null }) => void;
  closeUpgradeModal: () => void;
  openAuthModal: (nextPath?: string) => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LOCAL_DEMO_USER: AuthUser = {
  id: 'local-demo-user',
  email: 'aarav.sharma@nit-demo.ac.in',
  fullName: 'Aarav Sharma',
  avatarUrl: null,
  accessToken: null,
  mode: 'local',
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [creditsRemaining, setCreditsRemaining] = useState<number>(3);
  const [plan, setPlan] = useState<PlanType>('free');
  const [planExpiresAt, setPlanExpiresAt] = useState<string | null>(null);
  const [isPaid, setIsPaid] = useState<boolean>(false);
  const [trial, setTrial] = useState<TrialStatus | null>(null);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [totalReferrals, setTotalReferrals] = useState<number>(0);
  const [seededMasterProfile, setSeededMasterProfile] = useState<MasterProfile | null>(null);
  const [profileSeededForKey, setProfileSeededForKey] = useState<string | null>(null);
  const [upgradeModal, setUpgradeModal] = useState<UpgradeModalState>({ open: false });
  const [authModal, setAuthModal] = useState<AuthModalState>({ open: false });

  useEffect(() => {
    if (!configured) {
      setUser(LOCAL_DEMO_USER);
      setLoading(false);
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser({
          id: session.user.id,
          email: session.user.email ?? '',
          fullName:
            (session.user.user_metadata?.full_name as string | undefined) ??
            (session.user.user_metadata?.name as string | undefined) ??
            'Candidate',
          avatarUrl: (session.user.user_metadata?.avatar_url as string | undefined) ?? null,
          accessToken: session.access_token,
          mode: 'supabase',
        });
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser({
          id: session.user.id,
          email: session.user.email ?? '',
          fullName:
            (session.user.user_metadata?.full_name as string | undefined) ??
            (session.user.user_metadata?.name as string | undefined) ??
            'Candidate',
          avatarUrl: (session.user.user_metadata?.avatar_url as string | undefined) ?? null,
          accessToken: session.access_token,
          mode: 'supabase',
        });
      } else {
        setUser(null);
        setTrial(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [configured]);

  const refreshProfileMeta = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.plan) setPlan(data.plan as PlanType);
      setPlanExpiresAt(data?.planExpiresAt ?? null);
      setIsPaid(Boolean(data?.isPaid));
      if (data?.trial) setTrial(data.trial as TrialStatus);
      if (typeof data?.freeCreditsRemaining === 'number') {
        setCreditsRemaining(data.freeCreditsRemaining);
      }
      if (data?.referralCode) setReferralCode(data.referralCode as string);
      if (typeof data?.totalReferrals === 'number') {
        setTotalReferrals(data.totalReferrals);
      }
      if (data?.profile) {
        setSeededMasterProfile(data.profile as MasterProfile);
      }
      setProfileSeededForKey(user.mode === 'local' ? 'local' : user.id);
    } catch {
      // Ignore transient fetch errors during initial render
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void refreshProfileMeta();
  }, [user, refreshProfileMeta]);

  const openUpgradeModal = useCallback(
    (opts?: { reason?: string | null; message?: string | null }) => {
      setUpgradeModal({
        open: true,
        reason: opts?.reason ?? null,
        message: opts?.message ?? null,
      });
    },
    []
  );

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModal((prev) => ({ ...prev, open: false }));
  }, []);

  const openAuthModal = useCallback((nextPath?: string) => {
    setAuthModal({ open: true, nextPath });
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModal((prev) => ({ ...prev, open: false }));
  }, []);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!configured) {
        setUser(LOCAL_DEMO_USER);
        return { ok: true };
      }
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        return { ok: false, error: 'Authentication service is unavailable.' };
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        return { ok: false, error: error.message };
      }
      if (data.session?.user) {
        const u = data.session.user;
        setUser({
          id: u.id,
          email: u.email ?? '',
          fullName:
            (u.user_metadata?.full_name as string | undefined) ??
            (u.user_metadata?.name as string | undefined) ??
            'Candidate',
          avatarUrl: (u.user_metadata?.avatar_url as string | undefined) ?? null,
          accessToken: data.session.access_token,
          mode: 'supabase',
        });
      }
      return { ok: true };
    },
    [configured]
  );

  const signInWithGoogle = async (nextPath?: string) => {
    if (!configured) {
      setUser(LOCAL_DEMO_USER);
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const redirectTo =
      nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
        ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
        : `${window.location.origin}/auth/callback`;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { prompt: 'select_account' },
      },
    });
  };

  const signOut = async () => {
    if (!configured) {
      setUser(LOCAL_DEMO_USER);
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setPlan('free');
    setIsPaid(false);
    setTrial(null);
    setCreditsRemaining(3);
    setSeededMasterProfile(null);
    setProfileSeededForKey(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        creditsRemaining,
        plan,
        planExpiresAt,
        isPaid,
        trial,
        referralCode,
        totalReferrals,
        seededMasterProfile,
        profileSeededForKey,
        isConfigured: configured,
        signInWithGoogle,
        signInWithPassword,
        signOut,
        setCreditsRemaining,
        setTrial,
        refreshProfileMeta,
        openUpgradeModal,
        closeUpgradeModal,
        openAuthModal,
        closeAuthModal,
      }}
    >
      <UnifiedProfileProvider>
        {children}
      </UnifiedProfileProvider>
      <UpgradeModal
        open={upgradeModal.open}
        reason={upgradeModal.reason}
        message={upgradeModal.message}
        onClose={closeUpgradeModal}
      />
      <AuthModal
        open={authModal.open}
        nextPath={authModal.nextPath}
        onClose={closeAuthModal}
      />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
