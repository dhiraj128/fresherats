export type SupportCategory = 'bug' | 'payment' | 'feedback' | 'broken_job';
export type SupportTicketStatus = 'open' | 'resolved';

export interface SupportTicket {
  id: string;
  ticket_code: string;
  user_id: string | null;
  email: string;
  user_plan: string;
  category: SupportCategory;
  subject: string;
  message: string;
  payment_id: string | null;
  page_url: string | null;
  status: SupportTicketStatus;
  created_at: string;
}

export const SUPPORT_EMAIL =
  (process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? '').trim() || 'help.fresherats@gmail.com';

export const DEFAULT_ADMIN_EMAILS = [
  'dhrjk128@gmail.com',
  'dhirajkumar990536@gmail.com',
  'help.fresherats@gmail.com',
] as const;

export const SUPPORT_CATEGORIES: Array<{
  id: SupportCategory;
  label: string;
  shortLabel: string;
}> = [
  { id: 'bug', label: 'Bug / Extension', shortLabel: 'Bug' },
  { id: 'payment', label: 'Payment / Plan', shortLabel: 'Payment' },
  { id: 'feedback', label: 'Feedback / Idea', shortLabel: 'Feedback' },
  { id: 'broken_job', label: 'Broken Job', shortLabel: 'Broken Job' },
];

export function getAdminEmailSet(): Set<string> {
  const raw =
    process.env.ADMIN_EMAILS ||
    process.env.NEXT_PUBLIC_ADMIN_EMAILS ||
    DEFAULT_ADMIN_EMAILS.join(',');
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isAdminEmail(email?: string | null): boolean {
  const clean = (email ?? '').trim().toLowerCase();
  if (!clean) return false;
  return getAdminEmailSet().has(clean);
}
