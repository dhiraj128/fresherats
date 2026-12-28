import { NextResponse } from 'next/server';
import type { StudentReview } from '@fresher-ats/shared';
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  isSupabaseServerConfigured,
  resolveAuthContext,
} from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { reviews: [], count: 0, averageRating: 0 },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const supabase = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return NextResponse.json(
      { error: 'Database unavailable.' },
      { status: 500 }
    );
  }

  const { data, error } = await supabase
    .from('student_reviews')
    .select('id, display_name, role_tag, rating, comment, created_label, created_at')
    .eq('is_approved', true)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const reviews = (data ?? []) as StudentReview[];
  const count = reviews.length;
  const averageRating =
    count > 0
      ? Math.round(
          (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / count) * 10
        ) / 10
      : 0;

  return NextResponse.json(
    { reviews, count, averageRating },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'Please sign in with Google to submit a review.' },
      { status: 401 }
    );
  }

  let body: {
    displayName?: string;
    roleTag?: string;
    rating?: number;
    comment?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const displayName = (body.displayName ?? auth.fullName ?? '').trim().slice(0, 60);
  const roleTag = (body.roleTag ?? '').trim().slice(0, 50);
  const comment = (body.comment ?? '').trim();
  const rating = Number(body.rating);

  if (!displayName || displayName.length < 2) {
    return NextResponse.json(
      { error: 'Please enter your display name (min 2 characters).' },
      { status: 400 }
    );
  }
  if (!roleTag || roleTag.length < 2) {
    return NextResponse.json(
      { error: 'Please add your batch or role tag (e.g., B.Tech CSE \'26).' },
      { status: 400 }
    );
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: 'Rating must be an integer between 1 and 5.' },
      { status: 400 }
    );
  }
  if (comment.length < 10 || comment.length > 600) {
    return NextResponse.json(
      { error: 'Review comment must be between 10 and 600 characters.' },
      { status: 400 }
    );
  }

  if (auth.mode === 'local' || !isSupabaseServerConfigured()) {
    const localReview: StudentReview = {
      id: `local-rev-${Date.now()}`,
      display_name: displayName,
      role_tag: roleTag,
      rating,
      comment,
      created_label: 'Just now',
      created_at: new Date().toISOString(),
    };
    return NextResponse.json({ review: localReview }, { status: 201 });
  }

  const db = createSupabaseAdminClient() ?? auth.supabase;
  if (!db) {
    return NextResponse.json({ error: 'Database unavailable.' }, { status: 500 });
  }

  const { data, error } = await db
    .from('student_reviews')
    .insert({
      user_id: auth.userId,
      display_name: displayName,
      role_tag: roleTag,
      rating,
      comment,
      created_label: 'Just now',
      is_approved: true,
    })
    .select('id, display_name, role_tag, rating, comment, created_label, created_at')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ review: data as StudentReview }, { status: 201 });
}
