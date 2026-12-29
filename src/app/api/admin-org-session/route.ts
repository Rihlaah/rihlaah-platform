import { NextResponse } from 'next/server';

import { z } from 'zod';

import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { uuidSchema } from '@/lib/validations';

import type { AdminOrgGrant } from '@/lib/admin-org-session/types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';

async function refuse(messageKey: string, status: number): Promise<NextResponse> {
  return NextResponse.json({ error: await serverMessage(messageKey) }, { status });
}

const startAdminOrgSessionSchema = z.object({ organizationId: uuidSchema });

interface AdminOrgSessionRow {
  session_id: string;
  organization_id: string;
  company_name: string;
  started_at?: string;
  expires_at: string;
}

function toGrant(row: AdminOrgSessionRow): AdminOrgGrant {
  return {
    sessionId: row.session_id,
    organizationId: row.organization_id,
    companyName: row.company_name,
    ...(row.started_at ? { startedAt: row.started_at } : {}),
    expiresAt: row.expires_at,
  };
}

async function requireAuthenticatedClient(): Promise<SupabaseClient | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }
  return supabase;
}

async function handleGet() {
  const supabase = await requireAuthenticatedClient();
  if (!supabase) {
    return await refuse('access.unauthorized', 401);
  }

  const { data, error } = await supabase.rpc('current_admin_org_session');
  if (error) {
    console.error('[admin-org-session] current_admin_org_session failed:', error);
    return await refuse('errors.internal', 500);
  }

  const rows = (data ?? []) as AdminOrgSessionRow[];
  const grant = rows.length > 0 ? toGrant(rows[0]) : null;
  return NextResponse.json({ grant });
}

function mapStartSessionError(
  code: string | undefined,
): { messageKey: string; status: number } | null {
  if (code === '42501') {
    return { messageKey: 'access.forbidden', status: 403 };
  }
  if (code === 'P0002') {
    return { messageKey: 'errors.organizationNotFound', status: 404 };
  }
  return null;
}

async function handlePost(request: NextRequest) {
  const supabase = await requireAuthenticatedClient();
  if (!supabase) {
    return await refuse('access.unauthorized', 401);
  }

  const body = await request.json().catch(() => null);
  const validation = startAdminOrgSessionSchema.safeParse(body);
  if (!validation.success) {
    return await refuse('errors.invalidRequestData', 400);
  }

  const ip = request.headers.get('x-real-ip');
  const userAgent = request.headers.get('user-agent');

  const { data, error } = await supabase.rpc('start_admin_org_session', {
    p_organization_id: validation.data.organizationId,
    p_ip: ip,
    p_user_agent: userAgent,
  });

  if (error) {
    const mapped = mapStartSessionError(error.code);
    if (mapped) {
      return await refuse(mapped.messageKey, mapped.status);
    }
    console.error('[admin-org-session] start_admin_org_session failed:', error);
    return await refuse('errors.internal', 500);
  }

  const rows = (data ?? []) as AdminOrgSessionRow[];
  if (rows.length === 0) {
    console.error('[admin-org-session] start_admin_org_session returned no row');
    return await refuse('errors.internal', 500);
  }

  return NextResponse.json({ grant: toGrant(rows[0]) });
}

async function handleDelete() {
  const supabase = await requireAuthenticatedClient();
  if (!supabase) {
    return await refuse('access.unauthorized', 401);
  }

  const { data, error } = await supabase.rpc('end_admin_org_session');
  if (error) {
    console.error('[admin-org-session] end_admin_org_session failed:', error);
    return await refuse('errors.internal', 500);
  }

  return NextResponse.json({ ended: (data as number) ?? 0 });
}

export const GET = withFailedRequestLog('/api/admin-org-session', handleGet);
export const POST = withFailedRequestLog('/api/admin-org-session', handlePost);
export const DELETE = withFailedRequestLog('/api/admin-org-session', handleDelete);
