import { NextResponse } from 'next/server';

import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { AdminPickerOrganization } from '@/lib/admin-org-session/types';

const UNAUTHORIZED = { error: 'Unauthorized' };
const FORBIDDEN = { error: 'Forbidden' };
const INTERNAL_ERROR = { error: 'Internal server error' };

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
    return NextResponse.json(UNAUTHORIZED, { status: 401 });
  }

  const { data, error } = await supabase.rpc('list_organizations_for_admin_picker');
  if (error) {
    if (error.code === '42501') {
      return NextResponse.json(FORBIDDEN, { status: 403 });
    }
    console.error('[admin-org-session/organizations] rpc failed:', error);
    return NextResponse.json(INTERNAL_ERROR, { status: 500 });
  }

  const rows = (data ?? []) as AdminPickerOrganizationRow[];
  return NextResponse.json({ organizations: rows.map(toPickerOrganization) });
}
