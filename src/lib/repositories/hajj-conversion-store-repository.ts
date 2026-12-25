import 'server-only';

import { throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #772: the stored files, document rows and pilgrim logins a conversion writes, with the
// service role. The files stay encrypted: they are copied within storage, never opened.

const BUCKET = 'pilgrim-documents';
const ALREADY_EXISTS_STATUS = '409';

function failed(action: string, error: { message: string }): Error {
  return new Error(`Hajj conversion: ${action} failed: ${error.message}`);
}

export function pilgrimDocumentUrl(path: string): string {
  return getSupabaseAdmin().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function copyStoredDocument(
  from: string,
  to: string,
): Promise<'copied' | 'exists' | 'failed'> {
  const { error } = await getSupabaseAdmin().storage.from(BUCKET).copy(from, to);
  if (!error) {
    return 'copied';
  }
  const { statusCode } = error as { statusCode?: string };
  if (statusCode === ALREADY_EXISTS_STATUS || error.message.includes('already exists')) {
    return 'exists';
  }
  console.error('[hajj-conversion] copying a document failed', error.message);
  return 'failed';
}

export async function removeStoredDocument(path: string): Promise<void> {
  await getSupabaseAdmin().storage.from(BUCKET).remove([path]);
}

export async function hasPilgrimDocument(document: {
  pilgrimId: string;
  url: string;
}): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrim_documents')
    .select('id')
    .eq('pilgrim_id', document.pilgrimId)
    .eq('document_url', document.url)
    .limit(1);
  if (error) {
    throw failed('reading the documents', error);
  }
  return (data?.length ?? 0) > 0;
}

export interface NewPilgrimDocument {
  pilgrimId: string;
  name: string;
  type: string;
  url: string;
}

export async function insertPilgrimDocument(document: NewPilgrimDocument): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from('pilgrim_documents').insert({
    pilgrim_id: document.pilgrimId,
    document_name: document.name,
    document_type: document.type,
    document_url: document.url,
    upload_date: new Date().toISOString(),
  });
  if (error) {
    console.error('[hajj-conversion] adding a document failed', error.message);
  }
  return !error;
}

export interface ConversionPilgrim {
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  auth_user_id: string | null;
}

export async function fetchConversionPilgrim(key: {
  pilgrimId: string;
  organizationId: string;
}): Promise<ConversionPilgrim | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('email, first_name, last_name, auth_user_id')
    .eq('id', key.pilgrimId)
    .eq('organization_id', key.organizationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the pilgrim', error);
  }
  return (data as ConversionPilgrim | null) ?? null;
}

/** A pilgrim that has a login keeps it. */
export async function linkPilgrimLogin(link: {
  pilgrimId: string;
  organizationId: string;
  authUserId: string;
}): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('pilgrims')
    .update({ auth_user_id: link.authUserId })
    .eq('id', link.pilgrimId)
    .eq('organization_id', link.organizationId)
    .is('auth_user_id', null);
  if (error) {
    throwIfAppDisabled(error);
    throw failed('linking the login', error);
  }
}
