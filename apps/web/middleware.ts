import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { corsPreflight } from '@/lib/cors';

const PLACEHOLDER_URL = 'https://your-project.supabase.co';
const PLACEHOLDER_ANON = 'your-anon-key';

export async function middleware(request: NextRequest) {
  // Immediately satisfy CORS preflight OPTIONS requests for chrome-extension://* origins
  if (request.method === 'OPTIONS' && request.nextUrl.pathname.startsWith('/api/')) {
    return corsPreflight(request);
  }

  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  // Capture ?ref=FA-... referral code for Google OAuth attribution
  const refParam = request.nextUrl.searchParams.get('ref')?.trim();
  if (refParam && /^FA-[A-Z0-9]{6,12}$/i.test(refParam)) {
    response.cookies.set('fresherats_ref', refParam.toUpperCase(), {
      httpOnly: false,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  const isConfigured =
    Boolean(supabaseUrl) &&
    Boolean(supabaseAnon) &&
    !supabaseUrl.includes(PLACEHOLDER_URL) &&
    supabaseAnon !== PLACEHOLDER_ANON &&
    supabaseUrl.startsWith('https://');

  if (!isConfigured) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: request.headers } });
        if (refParam && /^FA-[A-Z0-9]{6,12}$/i.test(refParam)) {
          response.cookies.set('fresherats_ref', refParam.toUpperCase(), {
            httpOnly: false,
            sameSite: 'lax',
            path: '/',
            maxAge: 60 * 60 * 24 * 30,
          });
        }
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Refresh auth session cookie if present (non-blocking for anonymous visitors)
  await supabase.auth.getUser().catch(() => null);

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|sitemap\\.xml|robots\\.txt|favicon\\.ico|icon(?:\\.png|\\.svg|-96\\.png|-192\\.png)|apple-icon\\.png|logo-512\\.png|opengraph-image\\.png|twitter-image\\.png|brand-mark\\.svg|downloads/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|xml|txt|zip)$).*)',
  ],
};
