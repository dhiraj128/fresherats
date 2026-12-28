import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminTicketsClient } from '@/components/AdminTicketsClient';
import { isAdminEmail } from '@/lib/support-config';
import { isSupabaseServerConfigured, resolveAuthContext } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin Support Inbox',
  robots: { index: false, follow: false },
};

export default async function AdminTicketsPage() {
  if (isSupabaseServerConfigured()) {
    const auth = await resolveAuthContext();
    if (!auth || !isAdminEmail(auth.email)) {
      redirect('/');
    }
  }
  return <AdminTicketsClient />;
}
