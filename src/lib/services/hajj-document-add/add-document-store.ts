import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { PersonDocumentColumn } from './add-document-kinds';

// Card #683/#770: the writes of the organiser's documents. They run with the service role (an
// organiser may never set these columns, finding F7), and only after the service checked as the
// signed-in organiser that the registration is theirs. Errors never carry a path.

const ENSURE_DRAFT_RPC = 'rpc_ensure_hajj_registration_draft';
const REGISTRATION_NOT_FOUND = 'REGISTRATION_NOT_FOUND';

export interface AddDocumentTarget {
  registrationId: string;
  organizationId: string;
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

export interface PersonDocumentTarget extends AddDocumentTarget {
  personId: string;
  column: PersonDocumentColumn;
  path: string;
}

/** False when the person is no longer one of this registration. */
export async function setPersonDocument(target: PersonDocumentTarget): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_registration_persons')
    .update({ [target.column]: target.path })
    .eq('registration_id', target.registrationId)
    .eq('organization_id', target.organizationId)
    .eq('id', target.personId)
    .select('id');
  if (error) {
    throw failed('setting the document column', error);
  }
  return (data?.length ?? 0) > 0;
}

/** False when the registration was converted meanwhile: a converted one is never changed. */
export async function setNusukConfirmation(
  target: AddDocumentTarget & { path: string },
): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_registrations')
    .update({
      nusuk_confirmation_path: target.path,
      nusuk_confirmation_uploaded_at: new Date().toISOString(),
    })
    .eq('id', target.registrationId)
    .eq('organization_id', target.organizationId)
    .neq('status', 'converted')
    .select('id');
  if (error) {
    throw failed('setting the confirmation', error);
  }
  return (data?.length ?? 0) > 0;
}
