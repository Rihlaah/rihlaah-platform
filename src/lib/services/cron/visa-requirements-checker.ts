import { checkerOutcomeFor, raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { getVisaAlertIssueText, pilgrimFullName } from '@/lib/visa/visa-board-logic';
import {
  buildVisaBoardTripUrl,
  VISA_ALERT_CATEGORY,
  VISA_ALERT_TITLE,
} from '@/lib/visa/visa-labels';

import { buildDateWindow } from './cron-date-utils';

import type { CheckerResult } from './overdue-payments-checker';
import type { VisaBoardRow } from '@/lib/types/visa-board';

const VISA_CHECK_WINDOW_DAYS = 14;

type VisaCheckOutcome = 'created' | 'updated' | 'resolved' | 'skipped' | 'ignored';

interface ExistingVisaAlert {
  id: string;
  message: string;
  action_link: string | null;
}

interface AlertContent {
  message: string;
  actionLink: string;
}

async function fetchVisaBoardRows(
  todayString: string,
  futureString: string,
): Promise<VisaBoardRow[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('visa_board')
    .select('*')
    .gt('trip_start_date', todayString)
    .lte('trip_start_date', futureString);

  if (error) {
    return null;
  }
  return (data as VisaBoardRow[] | null) ?? [];
}

async function findOpenVisaAlert(
  tripId: string,
  pilgrimId: string,
): Promise<ExistingVisaAlert | null> {
  const { data } = await getSupabaseAdmin()
    .from('org_alerts')
    .select('id, message, action_link')
    .eq('trip_id', tripId)
    .eq('pilgrim_id', pilgrimId)
    .eq('category', VISA_ALERT_CATEGORY)
    .eq('title', VISA_ALERT_TITLE)
    .eq('is_resolved', false)
    .maybeSingle();

  return (data as ExistingVisaAlert | null) ?? null;
}

function endWithPeriod(sentence: string): string {
  return sentence.endsWith('.') ? sentence : `${sentence}.`;
}

/** The alert text; exported so the trailing-period rule can be unit-tested directly. */
export function buildVisaAlertMessage(row: VisaBoardRow, issue: string): string {
  const intro = `Voor pelgrim ${pilgrimFullName(row)} is de visumstatus niet in orde voor reis: ${row.trip_name}.`;
  return `${intro} ${endWithPeriod(issue)}`;
}

function buildAlertContent(row: VisaBoardRow, issue: string): AlertContent {
  return {
    message: buildVisaAlertMessage(row, issue),
    actionLink: buildVisaBoardTripUrl(row.trip_id),
  };
}

async function insertVisaAlert(
  row: VisaBoardRow,
  content: AlertContent,
): Promise<'created' | 'skipped' | 'ignored'> {
  const outcome = await raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: row.organization_id,
    tripId: row.trip_id,
    pilgrimId: row.pilgrim_id,
    category: VISA_ALERT_CATEGORY,
    urgency: 'high',
    title: VISA_ALERT_TITLE,
    message: content.message,
    actionLink: content.actionLink,
  });
  return checkerOutcomeFor(outcome);
}

async function refreshVisaAlert(alertId: string, content: AlertContent): Promise<boolean> {
  const { error } = await getSupabaseAdmin()
    .from('org_alerts')
    .update({ message: content.message, action_link: content.actionLink })
    .eq('id', alertId);

  return !error;
}

async function resolveVisaAlert(alertId: string): Promise<boolean> {
  const { error } = await getSupabaseAdmin()
    .from('org_alerts')
    .update({ is_resolved: true, resolved_at: new Date().toISOString() })
    .eq('id', alertId);

  return !error;
}

async function handlePilgrimInOrder(existing: ExistingVisaAlert | null): Promise<VisaCheckOutcome> {
  if (!existing) {
    return 'ignored';
  }
  return (await resolveVisaAlert(existing.id)) ? 'resolved' : 'ignored';
}

async function handlePilgrimWithIssue(
  row: VisaBoardRow,
  existing: ExistingVisaAlert | null,
  issue: string,
): Promise<VisaCheckOutcome> {
  const content = buildAlertContent(row, issue);

  if (!existing) {
    return insertVisaAlert(row, content);
  }
  const isUnchanged =
    existing.message === content.message && existing.action_link === content.actionLink;
  if (isUnchanged) {
    return 'skipped';
  }
  return (await refreshVisaAlert(existing.id, content)) ? 'updated' : 'ignored';
}

async function processVisaBoardRow(row: VisaBoardRow): Promise<VisaCheckOutcome> {
  const issue = getVisaAlertIssueText(row);
  const existing = await findOpenVisaAlert(row.trip_id, row.pilgrim_id);

  if (issue === null) {
    return handlePilgrimInOrder(existing);
  }
  return handlePilgrimWithIssue(row, existing, issue);
}

async function safelyProcessRow(row: VisaBoardRow): Promise<VisaCheckOutcome> {
  try {
    return await processVisaBoardRow(row);
  } catch {
    return 'ignored';
  }
}

export async function checkVisaRequirements(): Promise<CheckerResult> {
  const { todayString, futureString } = buildDateWindow(VISA_CHECK_WINDOW_DAYS);

  const rows = await fetchVisaBoardRows(todayString, futureString);
  if (rows === null) {
    return { success: false, error: 'Failed to fetch visa board', alertsCreated: 0 };
  }

  const tally: Record<VisaCheckOutcome, number> = {
    created: 0,
    updated: 0,
    resolved: 0,
    skipped: 0,
    ignored: 0,
  };
  for (const row of rows) {
    tally[await safelyProcessRow(row)]++;
  }

  return {
    success: true,
    alertsCreated: tally.created,
    alertsSkipped: tally.skipped,
    alertsUpdated: tally.updated,
    alertsResolved: tally.resolved,
    checked: rows.length,
  };
}
