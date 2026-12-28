'use client';

import React, { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { AuthFormCard } from '@/components/AuthModal';
import { useAuth } from '@/components/AuthProvider';
import { Button } from '@/components/ui/button';

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  return raw;
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user && user.mode === 'supabase') {
      router.replace(nextPath);
    }
  }, [loading, user, nextPath, router]);

  if (!loading && user && user.mode === 'supabase') {
    return (
      <div className="glass-surface mx-auto max-w-md rounded-2xl border border-[#34D399]/35 p-7 text-center">
        <CheckCircle2 className="mx-auto mb-3 h-9 w-9 text-[#34D399]" />
        <h1 className="font-heading text-xl font-bold text-[#F8FAFC]">
          You&apos;re signed in
        </h1>
        <p className="mt-1 font-mono text-xs text-[#94A3B8]">{user.email}</p>
        <div className="mt-5 flex justify-center gap-2.5">
          <Button asChild variant="gradient" size="sm">
            <Link href={nextPath}>
              Continue <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/pricing">View Pricing</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <AuthFormCard
      nextPath={nextPath}
      onSuccess={() => {
        router.push(nextPath);
        router.refresh();
      }}
    />
  );
}

export default function LoginPage() {
  return (
    <main className="relative z-10 mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl items-center justify-center px-4 py-12 sm:px-6">
      <Suspense fallback={<div className="h-96 w-full max-w-md animate-pulse rounded-2xl bg-white/[0.04]" />}>
        <LoginPageContent />
      </Suspense>
    </main>
  );
}
