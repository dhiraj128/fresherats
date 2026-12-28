import fs from 'node:fs';
import path from 'node:path';
import type {
  ApplicationRecord,
  ApplicationStatus,
  MasterProfile,
  ProfileRecord,
  TailoredResume,
} from '@fresher-ats/shared';
import type { SupportCategory, SupportTicket, SupportTicketStatus } from './support-config';
import { SAMPLE_APPLICATIONS, SAMPLE_MASTER_PROFILE } from './sample-data';

interface LocalDbState {
  profile: ProfileRecord;
  applications: ApplicationRecord[];
  usageLogs: Array<{ id: string; action: string; jobId: string | null; createdAt: string }>;
  supportTickets?: SupportTicket[];
}

const DATA_DIR = path.resolve(process.cwd(), '.fresher-ats-local-data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');

function defaultState(): LocalDbState {
  const now = new Date().toISOString();
  return {
    profile: {
      user_id: 'local-demo-user',
      full_name: SAMPLE_MASTER_PROFILE.basics.fullName,
      email: SAMPLE_MASTER_PROFILE.basics.email,
      master_profile: SAMPLE_MASTER_PROFILE,
      plan: 'free',
      plan_expires_at: null,
      free_credits_remaining: 3,
      referral_code: 'FA-DEMO2026',
      referral_bonus_awarded: false,
      total_referrals: 0,
      created_at: now,
      updated_at: now,
    },
    applications: SAMPLE_APPLICATIONS,
    usageLogs: [],
    supportTickets: [],
  };
}

function readState(): LocalDbState {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const initial = defaultState();
      writeState(initial);
      return initial;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as LocalDbState;
    if (typeof parsed.profile.free_credits_remaining !== 'number') {
      parsed.profile.free_credits_remaining = 3;
    }
    return parsed;
  } catch {
    return defaultState();
  }
}

function writeState(state: LocalDbState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only environments
  }
}

export function getLocalProfile(): ProfileRecord {
  return readState().profile;
}

export function saveLocalProfile(masterProfile: MasterProfile): ProfileRecord {
  const state = readState();
  state.profile = {
    ...state.profile,
    full_name: masterProfile.basics.fullName || state.profile.full_name,
    email: masterProfile.basics.email || state.profile.email,
    master_profile: masterProfile,
    updated_at: new Date().toISOString(),
  };
  writeState(state);
  return state.profile;
}

export function decrementLocalFreeCredit(): number {
  const state = readState();
  const next = Math.max(0, (state.profile.free_credits_remaining ?? 3) - 1);
  state.profile.free_credits_remaining = next;
  writeState(state);
  return next;
}

export function incrementLocalFreeCredit(): number {
  const state = readState();
  const next = (state.profile.free_credits_remaining ?? 0) + 1;
  state.profile.free_credits_remaining = next;
  writeState(state);
  return next;
}

export function countLocalUsage(action: string): number {
  return readState().usageLogs.filter((u) => u.action === action).length;
}

export function addLocalSupportTicket(params: {
  ticketCode: string;
  userId: string | null;
  email: string;
  userPlan: string;
  category: SupportCategory;
  subject: string;
  message: string;
  paymentId: string | null;
  pageUrl: string | null;
}): SupportTicket {
  const state = readState();
  const ticket: SupportTicket = {
    id: `tkt-${Date.now()}`,
    ticket_code: params.ticketCode,
    user_id: params.userId,
    email: params.email,
    user_plan: params.userPlan,
    category: params.category,
    subject: params.subject,
    message: params.message,
    payment_id: params.paymentId,
    page_url: params.pageUrl,
    status: 'open',
    created_at: new Date().toISOString(),
  };
  state.supportTickets = [ticket, ...(state.supportTickets ?? [])];
  writeState(state);
  return ticket;
}

export function listLocalSupportTickets(): SupportTicket[] {
  return [...(readState().supportTickets ?? [])].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export function updateLocalSupportTicketStatus(
  id: string,
  status: SupportTicketStatus
): SupportTicket | null {
  const state = readState();
  const tickets = state.supportTickets ?? [];
  const idx = tickets.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  tickets[idx] = { ...tickets[idx], status };
  state.supportTickets = tickets;
  writeState(state);
  return tickets[idx];
}

export function listLocalApplications(): ApplicationRecord[] {
  return readState().applications.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export function addLocalApplication(params: {
  jobId: string | null;
  companyName: string;
  jobTitle: string;
  applyUrl: string;
  tailored: TailoredResume;
}): ApplicationRecord {
  const state = readState();
  const now = new Date().toISOString();
  const record: ApplicationRecord = {
    id: `app-${Date.now()}`,
    user_id: 'local-demo-user',
    job_id: params.jobId,
    company_name: params.companyName,
    job_title: params.jobTitle,
    apply_url: params.applyUrl,
    tailored_resume: params.tailored,
    ats_score_before: params.tailored.atsScoreBefore,
    ats_score_after: params.tailored.atsScoreAfter,
    status: 'saved',
    cold_email_draft: params.tailored.coldEmailDraft,
    created_at: now,
    updated_at: now,
  };
  state.applications.unshift(record);
  writeState(state);
  return record;
}

export function updateLocalApplicationStatus(
  id: string,
  status: ApplicationStatus
): ApplicationRecord | null {
  const state = readState();
  const idx = state.applications.findIndex((a) => a.id === id);
  if (idx === -1) return null;
  state.applications[idx] = {
    ...state.applications[idx],
    status,
    updated_at: new Date().toISOString(),
  };
  writeState(state);
  return state.applications[idx];
}

export function recordLocalUsage(action: string, jobId: string | null): void {
  const state = readState();
  state.usageLogs.push({
    id: `usage-${Date.now()}`,
    action,
    jobId,
    createdAt: new Date().toISOString(),
  });
  writeState(state);
}
