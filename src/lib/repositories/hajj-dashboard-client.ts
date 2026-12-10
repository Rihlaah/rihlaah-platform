import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

// Card #683: browser side of the organiser Hajj dashboard. It calls the organiser API with the
// session token and the current organisation, the way the other organiser pages do.

const HTTP_UNAUTHORIZED = 401;

async function buildHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new HajjDashboardHttpError(HTTP_UNAUTHORIZED);
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${session.access_token}` };
  const organizationId = getCurrentOrganizationId();
  if (organizationId) {
    headers['X-Organization-Id'] = organizationId;
  }
  return headers;
}

export async function fetchHajjDashboard<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: await buildHeaders(), cache: 'no-store' });
  if (!response.ok) {
    throw new HajjDashboardHttpError(response.status);
  }
  return (await response.json()) as T;
}
