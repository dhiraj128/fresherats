import { redirect } from 'next/navigation';
import { isAdminEmail } from '@/lib/support-config';
import { isSupabaseServerConfigured, resolveAuthContext } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export default async function AdminIndexPage() {
  if (isSupabaseServerConfigured()) {
    const auth = await resolveAuthContext();
    if (!auth || !isAdminEmail(auth.email)) {
      redirect('/');
    }
  }
  redirect('/admin/tickets');
}
