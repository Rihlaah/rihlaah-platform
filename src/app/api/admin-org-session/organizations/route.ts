import { NextResponse } from 'next/server';

import { serverMessage } from '@/lib/i18n/server/server-messages';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { AdminPickerOrganization } from '@/lib/admin-org-session/types';

async function refuse(messageKey: string, status: number): Promise<NextResponse> {
  return NextResponse.json({ error: await serverMessage(messageKey) }, { status });
}

interface AdminPickerOrganizationRow {
  id: string;
  company_name: string;
  status: string;
}

function toPickerOrganization(row: AdminPickerOrganizationRow): AdminPickerOrganization {
  return { id: row.id, companyName: row.company_name, status: row.status };
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return await refuse('access.unauthorized', 401);
  }

  const { data, error } = await supabase.rpc('list_organizations_for_admin_picker');
  if (error) {
    if (error.code === '42501') {
      return await refuse('access.forbidden', 403);
    }
    console.error('[admin-org-session/organizations] rpc failed:', error);
    return await refuse('errors.internal', 500);
  }

  const rows = (data ?? []) as AdminPickerOrganizationRow[];
  return NextResponse.json({ organizations: rows.map(toPickerOrganization) });
}
