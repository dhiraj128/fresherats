import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

const PLACEHOLDER_URL = 'https://your-project.supabase.co';
const PLACEHOLDER_ANON = 'your-anon-key';
const PLACEHOLDER_SERVICE = 'your-service-role-key';

export function isSupabaseServerConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  return (
    Boolean(url) &&
    Boolean(anon) &&
    !url.includes(PLACEHOLDER_URL) &&
    anon !== PLACEHOLDER_ANON &&
    url.startsWith('https://')
  );
}

export function isSupabaseAdminConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  return (
    Boolean(url) &&
    Boolean(serviceKey) &&
    !url.includes(PLACEHOLDER_URL) &&
    serviceKey !== PLACEHOLDER_SERVICE &&
    url.startsWith('https://')
  );
}

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Safe to ignore when called from a Server Component
          }
        },
      },
    }
  );
}

export function createSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

/**
 * Cookie-free public anon client strictly for cacheable ISR SEO routes (sitemap, public job pages).
 * Avoids calling `cookies()`, so Next.js can serve true Edge-cached ISR responses.
 */
export function createSupabasePublicClient(): SupabaseClient | null {
  if (!isSupabaseServerConfigured()) {
    return null;
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

export interface AuthContext {
  mode: 'supabase' | 'local';
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  supabase: SupabaseClient | null;
}

/**
 * Resolves the authenticated user via Supabase cookies OR Bearer JWT (used by Chrome Extension).
 * Falls back cleanly to a local demo user when Supabase credentials are not configured yet.
 */
export async function resolveAuthContext(request?: Request): Promise<AuthContext | null> {
  if (!isSupabaseServerConfigured()) {
    return {
      mode: 'local',
      userId: 'local-demo-user',
      email: 'aarav.sharma@nit-demo.ac.in',
      fullName: 'Aarav Sharma',
      avatarUrl: null,
      supabase: null,
    };
  }

  // Support Bearer token forwarded by the Chrome Extension Side Panel
  const authHeader = request?.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      const client = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        }
      );
      const {
        data: { user },
      } = await client.auth.getUser(token);
      if (user) {
        return {
          mode: 'supabase',
          userId: user.id,
          email: user.email ?? '',
          fullName:
            (user.user_metadata?.full_name as string | undefined) ??
            (user.user_metadata?.name as string | undefined) ??
            'Candidate',
          avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
          supabase: client,
        };
      }
    }
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  return {
    mode: 'supabase',
    userId: user.id,
    email: user.email ?? '',
    fullName:
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      'Candidate',
    avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
    supabase,
  };
}
