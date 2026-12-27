import type { Metadata } from 'next';
import { AdminTicketsClient } from '@/components/AdminTicketsClient';

export const metadata: Metadata = {
  title: 'Admin Support Inbox',
  robots: { index: false, follow: false },
};

export default function AdminTicketsPage() {
  return <AdminTicketsClient />;
}
