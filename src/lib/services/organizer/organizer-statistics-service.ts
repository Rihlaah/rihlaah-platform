import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { authenticateOrganizer } from './organizer-auth';
import { OrganizerDatabaseError, OrganizerValidationError } from './organizer-service-errors';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface StatisticsInput {
  startDate: string;
  endDate: string;
  authHeader: string | null;
  organizationId?: string | null;
}

// -----------------------------------------------------------
// Validation
// -----------------------------------------------------------

function validateDateRange(startDate: string | null, endDate: string | null): void {
  if (!startDate || !endDate) {
    throw new OrganizerValidationError('start_date and end_date are required');
  }
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function getOrganizerStatistics(input: StatisticsInput): Promise<unknown> {
  validateDateRange(input.startDate, input.endDate);

  const { organizationId } = await authenticateOrganizer(input.authHeader, input.organizationId);

  const { data, error } = await getSupabaseAdmin().rpc('rpc_get_organizer_stats', {
    p_org_id: organizationId,
    p_start_date: input.startDate,
    p_end_date: input.endDate,
  });

  if (error) {
    throw new OrganizerDatabaseError(`Statistics query failed: ${error.message}`);
  }

  return data;
}
