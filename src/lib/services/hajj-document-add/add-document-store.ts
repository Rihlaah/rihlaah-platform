import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { MainBookerDocumentColumn } from './add-document-kinds';

// Card #683, "Document toevoegen": the only writes of the organiser dashboard. They run with the
// service role (an organiser may never set these columns, finding F7), and only after the service
// checked as the signed-in organiser that the registration is theirs. Errors never carry a path.

const ENSURE_DRAFT_RPC = 'rpc_ensure_hajj_registration_draft';
const REGISTRATION_NOT_FOUND = 'REGISTRATION_NOT_FOUND';
const PERSONS_TABLE = 'hajj_registration_persons';

export interface AddDocumentTarget {
  registrationId: string;
  organizationId: string;
}

interface ColumnTarget extends AddDocumentTarget {
  column: MainBookerDocumentColumn;
}

function failed(action: string, error: { code?: string }): Error {
  return new Error(`Hajj add document: ${action} failed (${error.code ?? 'no code'})`);
}

/**
 * The registration's own draft id; the RPC creates and links one atomically when there is none.
 * Null when the registration is not one of this organisation's (or the module is off).
 */
export async function ensureRegistrationDraft(
  registrationId: string,
  organizationId: string,
): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin().rpc(ENSURE_DRAFT_RPC, {
    p_registration_id: registrationId,
    p_organization_id: organizationId,
  });
  if (error?.message === REGISTRATION_NOT_FOUND) {
    return null;
  }
  if (error) {
    throw failed('ensuring the draft folder', error);
  }
  return typeof data === 'string' ? data : null;
}

/**
 * Sets the main booker's column in ONE statement that only matches while it is still empty, so of
 * two organisers at once exactly one wins. True when this call won.
 */
export async function claimMainBookerDocument(
  target: ColumnTarget & { path: string },
): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from(PERSONS_TABLE)
    .update({ [target.column]: target.path })
    .eq('registration_id', target.registrationId)
    .eq('organization_id', target.organizationId)
    .eq('is_main_applicant', true)
    .is(target.column, null)
    .select('id');
  if (error) {
    throw failed('claiming the document column', error);
  }
  return (data?.length ?? 0) > 0;
}

/** The main booker's current value of the column (a path; never sent to the browser). */
export async function readMainBookerDocumentPath(target: ColumnTarget): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from(PERSONS_TABLE)
    .select(target.column)
    .eq('registration_id', target.registrationId)
    .eq('organization_id', target.organizationId)
    .eq('is_main_applicant', true)
    .maybeSingle();
  if (error) {
    throw failed('reading the document column', error);
  }
  const row = data as Record<string, string | null> | null;
  return row?.[target.column] ?? null;
}
