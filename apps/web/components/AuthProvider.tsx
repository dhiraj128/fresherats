'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { PlanType } from '@fresher-ats/shared';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase-browser';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  accessToken: string | null;
  mode: 'supabase' | 'local';
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  creditsRemaining: number;
  plan: PlanType;
  planExpiresAt: string | null;
  isPaid: boolean;
  referralCode: string | null;
  totalReferrals: number;
  isConfigured: boolean;
  signInWithGoogle: (nextPath?: string) => Promise<void>;
  signOut: () => Promise<void>;
  setCreditsRemaining: (count: number) => void;
  refreshProfileMeta: () => Promise<void>;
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
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [totalReferrals, setTotalReferrals] = useState<number>(0);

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
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [configured]);

  const refreshProfileMeta = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch('/api/profile');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.plan) setPlan(data.plan as PlanType);
      setPlanExpiresAt(data?.planExpiresAt ?? null);
      setIsPaid(Boolean(data?.isPaid));
      if (typeof data?.freeCreditsRemaining === 'number') {
        setCreditsRemaining(data.freeCreditsRemaining);
      }
      if (data?.referralCode) setReferralCode(data.referralCode as string);
      if (typeof data?.totalReferrals === 'number') {
        setTotalReferrals(data.totalReferrals);
      }
    } catch {
      // Ignore transient fetch errors during initial render
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void refreshProfileMeta();
  }, [user, refreshProfileMeta]);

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
    setCreditsRemaining(3);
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
        referralCode,
        totalReferrals,
        isConfigured: configured,
        signInWithGoogle,
        signOut,
        setCreditsRemaining,
        refreshProfileMeta,
      }}
    >
      {children}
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
