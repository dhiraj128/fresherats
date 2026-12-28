import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from '@/lib/supabase-server';

function makeReferralCode(userId: string): string {
  return `FA-${crypto.createHash('md5').update(userId).digest('hex').slice(0, 8).toUpperCase()}`;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error_description') || searchParams.get('error');
  const cookieStore = await cookies();
  const refCode = (
    searchParams.get('ref') ||
    cookieStore.get('fresherats_ref')?.value ||
    ''
  )
    .trim()
    .toUpperCase();

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent(oauthError.slice(0, 180))}`
    );
  }

  if (!code) {
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent('Missing Google OAuth authorization code.')}`
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent('Supabase auth is not configured.')}`
    );
  }

  const { data: sessionData, error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError || !sessionData?.user) {
    return NextResponse.redirect(
      `${origin}/?authError=${encodeURIComponent(
        exchangeError?.message || 'Google sign-in failed. Please try again.'
      )}`
    );
  }

  const user = sessionData.user;
  const admin = createSupabaseAdminClient() ?? supabase;

  // Check if returning user vs new user
  const { data: existingProfile } = await admin
    .from('profiles')
    .select('user_id, master_profile, referral_code, referred_by')
    .eq('user_id', user.id)
    .maybeSingle();

  let referredByUserId: string | null = existingProfile?.referred_by ?? null;
  if (!existingProfile && refCode) {
    const { data: referrerRow } = await admin
      .from('profiles')
      .select('user_id')
      .eq('referral_code', refCode)
      .maybeSingle();
    if (referrerRow?.user_id && referrerRow.user_id !== user.id) {
      referredByUserId = referrerRow.user_id as string;
    }
  }

  const now = new Date().toISOString();
  if (!existingProfile) {
    await admin.from('profiles').upsert({
      user_id: user.id,
      full_name:
        (user.user_metadata?.full_name as string | undefined) ??
        (user.user_metadata?.name as string | undefined) ??
        'Candidate',
      email: user.email ?? '',
      master_profile: {},
      plan: 'free',
      free_credits_remaining: 3,
      referral_code: makeReferralCode(user.id),
      referred_by: referredByUserId,
      created_at: now,
      updated_at: now,
    });
  } else if (!existingProfile.referral_code) {
    await admin
      .from('profiles')
      .update({ referral_code: makeReferralCode(user.id), updated_at: now })
      .eq('user_id', user.id);
  }

  const hasSavedProfile =
    Boolean(existingProfile?.master_profile) &&
    Object.keys(existingProfile?.master_profile ?? {}).length > 0 &&
    Boolean((existingProfile?.master_profile as { basics?: { fullName?: string } })?.basics?.fullName);

  const requestedNext = searchParams.get('next');
  const safeNext =
    requestedNext && requestedNext.startsWith('/') && !requestedNext.startsWith('//')
      ? requestedNext
      : hasSavedProfile
        ? '/'
        : '/profile?welcome=1';

  const res = NextResponse.redirect(`${origin}${safeNext}`);
  if (refCode) {
    res.cookies.delete('fresherats_ref');
  }
  return res;
}
