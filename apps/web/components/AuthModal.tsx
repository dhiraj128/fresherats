'use client';

import React, { useEffect, useState } from 'react';
import { X, Mail, Lock, Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/AuthProvider';

interface AuthFormCardProps {
  nextPath?: string;
  onSuccess?: () => void;
  onClose?: () => void;
  isModal?: boolean;
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.34-2.04 3.06v2.54h3.3c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.18-2.08H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.75-2.46l-3.3-2.54c-.91.61-2.08.97-3.45.97-2.66 0-4.91-1.79-5.72-4.2H2.87v2.62A10 10 0 0 0 12 22z"
      />
      <path
        fill="#FBBC05"
        d="M6.28 13.77a5.98 5.98 0 0 1 0-3.54V7.61H2.87a10 10 0 0 0 0 8.78l3.41-2.62z"
      />
      <path
        fill="#4285F4"
        d="M12 6.03c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.74 2 12 2A10 10 0 0 0 2.87 7.61l3.41 2.62c.81-2.41 3.06-4.2 5.72-4.2z"
      />
    </svg>
  );
}

export function AuthFormCard({
  nextPath,
  onSuccess,
  onClose,
  isModal = false,
}: AuthFormCardProps) {
  const { signInWithGoogle, signInWithPassword, isConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle(nextPath);
    } catch {
      setError('Could not launch Google sign-in. Please try again.');
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setEmailLoading(true);
    try {
      const res = await signInWithPassword(trimmedEmail, password);
      if (!res.ok) {
        setError(res.error || 'Invalid email or password.');
        return;
      }
      onSuccess?.();
    } finally {
      setEmailLoading(false);
    }
  };

  return (
    <div
      className={`glass-surface relative w-full max-w-md rounded-2xl border border-[rgba(99,102,241,0.4)] p-6 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.85)] sm:p-7 ${
        isModal ? '' : 'mx-auto'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-[#F8FAFC]"
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}

      <div className="mb-6 flex flex-col items-center text-center">
        <span className="brand-gradient-bg mb-3 flex h-11 w-11 items-center justify-center rounded-xl text-sm font-bold text-[#F8FAFC] shadow-aurora-glow">
          FA
        </span>
        <h2 className="font-heading text-xl font-bold text-[#F8FAFC]">
          Sign in to FresherATS
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
          Access your 14-day free trial, tailored ATS resumes, and direct-ATS job tracker.
        </p>
      </div>

      {/* Primary OAuth CTA */}
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={googleLoading || emailLoading}
        onClick={() => void handleGoogle()}
        data-testid="auth-continue-google"
        className="h-11 w-full justify-center gap-2.5 border-[rgba(255,255,255,0.16)] bg-[#0F1322] text-sm font-semibold text-[#F8FAFC] hover:border-[rgba(99,102,241,0.55)] hover:bg-[#171C33]"
      >
        {googleLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <GoogleIcon />
        )}
        Continue with Google
      </Button>

      <div className="my-5 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
        <span className="h-px flex-1 bg-[rgba(255,255,255,0.09)]" />
        <span>or continue with email</span>
        <span className="h-px flex-1 bg-[rgba(255,255,255,0.09)]" />
      </div>

      {/* Email + Password form wired to supabase.auth.signInWithPassword */}
      <form onSubmit={handleEmailSubmit} className="space-y-3.5" data-testid="auth-email-form">
        {error ? (
          <div
            role="alert"
            data-testid="auth-error"
            className="flex items-start gap-2 rounded-lg border border-[#F43F5E]/40 bg-[#4C0519]/40 px-3 py-2.5 text-xs text-[#FDA4AF]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div>
          <label
            htmlFor={isModal ? 'modal-auth-email' : 'page-auth-email'}
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]"
          >
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              id={isModal ? 'modal-auth-email' : 'page-auth-email'}
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@college.edu"
              className="dark-input h-10 w-full rounded-lg pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={isModal ? 'modal-auth-password' : 'page-auth-password'}
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              id={isModal ? 'modal-auth-password' : 'page-auth-password'}
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="dark-input h-10 w-full rounded-lg pl-9 pr-10 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#F8FAFC]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          variant="gradient"
          size="lg"
          disabled={emailLoading || googleLoading || !isConfigured}
          data-testid="auth-email-submit"
          className="h-11 w-full"
        >
          {emailLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing in...
            </>
          ) : (
            'Sign in with Email'
          )}
        </Button>
      </form>

      <p className="mt-4 text-center text-[11px] leading-relaxed text-[#64748B]">
        Every new account includes a 14-day free trial (3 AI tailored resumes &amp; 3
        auto-applies). Zero auto-debit.
      </p>
    </div>
  );
}

interface AuthModalProps {
  open: boolean;
  nextPath?: string;
  onClose: () => void;
}

export function AuthModal({ open, nextPath, onClose }: AuthModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to FresherATS"
      data-testid="auth-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <AuthFormCard
        isModal
        nextPath={nextPath}
        onClose={onClose}
        onSuccess={onClose}
      />
    </div>
  );
}
