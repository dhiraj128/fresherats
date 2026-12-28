import type { StudentReview } from '@fresher-ats/shared';
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  isSupabaseServerConfigured,
} from '@/lib/supabase-server';

export async function loadApprovedStudentReviews(): Promise<{
  reviews: StudentReview[];
  count: number;
  averageRating: number;
}> {
  if (!isSupabaseServerConfigured()) {
    return { reviews: [], count: 0, averageRating: 0 };
  }

  const supabase =
    createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  if (!supabase) {
    return { reviews: [], count: 0, averageRating: 0 };
  }

  const { data, error } = await supabase
    .from('student_reviews')
    .select('id, display_name, role_tag, rating, comment, created_label, created_at')
    .eq('is_approved', true)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error || !data) {
    return { reviews: [], count: 0, averageRating: 0 };
  }

  const reviews = data as StudentReview[];
  const count = reviews.length;
  const averageRating =
    count > 0
      ? Math.round(
          (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / count) * 10
        ) / 10
      : 0;

  return { reviews, count, averageRating };
}
