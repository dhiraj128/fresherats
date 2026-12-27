import { createBrowserClient } from '@supabase/ssr';

const PLACEHOLDER_URL = 'https://your-project.supabase.co';
const PLACEHOLDER_ANON = 'your-anon-key';

export function isSupabaseConfigured(): boolean {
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

export function createSupabaseBrowserClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
