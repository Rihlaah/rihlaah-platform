import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { sendActivationEmailForUser } from './pilgrim-status-updater';

// ============================================
// Types
// ============================================

export interface MissingActivationEmailResult {
  success: boolean;
  sent: number;
  failed: number;
  skipped: number;
  remaining: number;
  error?: string;
}

interface RunOptions {
  delayMs?: number;
}

interface EligibleUser {
  id: string;
  email: string;
  organizationId: string;
}

interface RawEligibleUserRow {
  id: string;
  email: string;
  organization_id: string;
}

// ============================================
// Constants
// ============================================

// Cron platforms enforce a serverless timeout — draining more than this in a
// single run risks a mid-run kill. The dedup check in mail_logs makes each
// run idempotent, so the remainder simply drains on the next daily run.
const MAX_EMAILS_PER_RUN = 100;

// Mirrors rihlaah-backend's cron-reminders pacing: avoid bursting the email
// provider when reconciling a backlog of pilgrims in one run.
const SEND_DELAY_MS = 2000;

// Pilgrim role literal — verified against getActiveCountByRole in
// src/lib/repositories/user-repository.ts:879-891 (users.role is a text[]).
const PILGRIM_ROLE = 'pilgrim';

// ============================================
// Delay helper (stubbable via RunOptions.delayMs in tests)
// ============================================

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================
// Eligible users — active status, never logged in, pilgrim role
// ============================================

async function fetchEligibleUsers(): Promise<EligibleUser[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, email, organization_id')
    .eq('status', 'active')
    .is('last_login', null)
    .contains('role', [PILGRIM_ROLE]);

  if (error) {
    return [];
  }

  return ((data ?? []) as RawEligibleUserRow[]).map((row) => ({
    id: row.id,
    email: row.email,
    organizationId: row.organization_id,
  }));
}

// ============================================
// Deduplication — already-mailed addresses
// ============================================

async function fetchAlreadyMailedEmailSet(emails: string[]): Promise<Set<string>> {
  if (!emails.length) {
    return new Set();
  }

  const { data } = await getSupabaseAdmin()
    .from('mail_logs')
    .select('recipient_email')
    .eq('category', 'account_activation')
    .in('recipient_email', emails);

  return new Set((data ?? []).map((row) => row.recipient_email));
}

// ============================================
// Public API
// ============================================

export async function sendMissingActivationEmails(
  options: RunOptions = {},
): Promise<MissingActivationEmailResult> {
  try {
    const delayMs = options.delayMs ?? SEND_DELAY_MS;

    const candidates = await fetchEligibleUsers();
    if (!candidates.length) {
      return { success: true, sent: 0, failed: 0, skipped: 0, remaining: 0 };
    }

    const alreadyMailed = await fetchAlreadyMailedEmailSet(
      candidates.map((candidate) => candidate.email),
    );

    const pending = candidates.filter((candidate) => !alreadyMailed.has(candidate.email));
    let skipped = candidates.length - pending.length;

    const toProcess = pending.slice(0, MAX_EMAILS_PER_RUN);
    const remaining = pending.length - toProcess.length;

    let sent = 0;
    let failed = 0;

    for (let index = 0; index < toProcess.length; index++) {
      const user = toProcess[index];

      try {
        const outcome = await sendActivationEmailForUser(user.id, user.organizationId);
        if (outcome === 'sent') {
          sent++;
        } else {
          skipped++;
        }
      } catch {
        failed++;
      }

      const isLastUser = index === toProcess.length - 1;
      if (!isLastUser) {
        await delay(delayMs);
      }
    }

    return { success: true, sent, failed, skipped, remaining };
  } catch (error) {
    return { success: false, sent: 0, failed: 0, skipped: 0, remaining: 0, error: String(error) };
  }
}
