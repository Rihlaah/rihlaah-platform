import { sendBrandedActivationEmail } from '@/lib/email';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const MAX_UPDATES_IN_RESPONSE = 50;
const MAX_ERRORS_IN_RESPONSE = 20;

export interface PilgrimStatusUpdateResult {
  success: boolean;
  date: string;
  totalUpdated: number;
  totalOrganizations: number;
  updates: StatusUpdateRecord[];
  errors: ErrorRecord[];
  duration: string;
}

interface StatusUpdateRecord {
  user_id: string;
  organization_id: string;
  oude_status: string;
  nieuwe_status: string;
}

interface ErrorRecord {
  organization_id: string;
  error: string;
}

interface OrganizationRecord {
  id: string;
  company_name: string;
}

interface PilgrimStatusRow {
  user_id: string;
  current_status: string;
  should_be_active_status: string;
}

interface UserRecord {
  email: string;
  first_name: string | null;
  auth_user_id: string;
}

interface PilgrimRecord {
  id: string;
}

interface TripRecord {
  id: string;
  trip_name: string;
  start_date: string;
}

interface TripPilgrimRow {
  trip: TripRecord | null;
}

interface StatusLogParams {
  userId: string;
  organizationId: string;
  oldStatus: string;
  newStatus: string;
  currentDateString: string;
}

function buildCurrentDateString(): string {
  const now = new Date();
  const localDate = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Amsterdam' }));
  return localDate.toISOString().split('T')[0];
}

async function fetchActiveOrganizations(): Promise<OrganizationRecord[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('id, company_name')
    .eq('status', 'active');

  if (error) {
    console.error('[PilgrimStatusUpdater] Error fetching organizations:', error);
    return null;
  }
  return (data as OrganizationRecord[]) ?? [];
}

async function fetchPilgrimsNeedingUpdate(
  organizationId: string,
  currentDateString: string,
): Promise<PilgrimStatusRow[]> {
  const { data, error } = await getSupabaseAdmin().rpc('get_pilgrims_with_trip_windows', {
    p_organization_id: organizationId,
    p_current_date: currentDateString,
  });

  if (error) {
    console.error(`[PilgrimStatusUpdater] Error for org ${organizationId}:`, error);
    return [];
  }
  return (data as PilgrimStatusRow[]) ?? [];
}

async function updateUserStatus(
  userId: string,
  organizationId: string,
  newStatus: string,
): Promise<boolean> {
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .eq('organization_id', organizationId);

  if (error) {
    console.error(`[PilgrimStatusUpdater] Update error for user ${userId}:`, error);
    return false;
  }
  return true;
}

async function logStatusUpdate(params: StatusLogParams): Promise<void> {
  const { userId, organizationId, oldStatus, newStatus, currentDateString } = params;

  const { error } = await getSupabaseAdmin()
    .from('pilgrim_status_updates_log')
    .insert({
      user_id: userId,
      organization_id: organizationId,
      oude_status: oldStatus,
      nieuwe_status: newStatus,
      reden: `Cronjob update voor datum ${currentDateString}`,
      update_type: 'cronjob',
    });

  if (error) {
    console.error(`[PilgrimStatusUpdater] Logging error for user ${userId}:`, error);
  }
}

async function fetchUserRecord(userId: string): Promise<UserRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('email, first_name, auth_user_id')
    .eq('id', userId)
    .single();

  if (error || !data?.email) {
    console.warn(
      `[PilgrimStatusUpdater] Could not fetch user data for activation email (user ${userId}):`,
      error,
    );
    return null;
  }
  return data as UserRecord;
}

async function fetchPilgrimRecord(
  authUserId: string,
  organizationId: string,
): Promise<PilgrimRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('id')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as PilgrimRecord;
}

async function fetchNextTripName(pilgrimId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select('trip:trips!inner(id, trip_name, start_date)')
    .eq('pilgrim_id', pilgrimId)
    .order('trip.start_date', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return 'je reis';
  }

  const row = data as unknown as TripPilgrimRow;
  return row.trip?.trip_name ?? 'je reis';
}

async function generateActivationLink(email: string): Promise<string | null> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://rihlaah.com';
  const redirectUrl = `${siteUrl}/reset-password`;

  const { data, error } = await getSupabaseAdmin().auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo: redirectUrl },
  });

  if (error || !data?.properties?.action_link) {
    console.error(`[PilgrimStatusUpdater] Error generating activation link:`, error);
    return null;
  }
  return data.properties.action_link;
}

async function sendActivationEmailForUser(userId: string, organizationId: string): Promise<void> {
  const user = await fetchUserRecord(userId);
  if (!user) {
    return;
  }

  const pilgrim = await fetchPilgrimRecord(user.auth_user_id, organizationId);
  const tripName = pilgrim ? await fetchNextTripName(pilgrim.id) : 'je reis';

  const activationLink = await generateActivationLink(user.email);
  if (!activationLink) {
    return;
  }

  const { branding, error: brandingError } = await getOrganizationBranding(organizationId);
  if (brandingError) {
    console.warn(
      `[PilgrimStatusUpdater] Could not load branding for org ${organizationId}: ${brandingError}`,
    );
  }

  const result = await sendBrandedActivationEmail({
    to: user.email,
    firstName: user.first_name ?? 'Beste klant',
    tripName,
    activationLink,
    branding,
    ccOrganization: true,
    organizationId: organizationId,
  });

  if (!result.success) {
    console.error(
      `[PilgrimStatusUpdater] Failed to send activation email to ${user.email}:`,
      result.error,
    );
  }
}

async function processPilgrimStatusUpdate(
  pilgrim: PilgrimStatusRow,
  organizationId: string,
  currentDateString: string,
): Promise<StatusUpdateRecord | null> {
  const isActivation =
    pilgrim.current_status !== 'active' && pilgrim.should_be_active_status === 'active';

  const updated = await updateUserStatus(
    pilgrim.user_id,
    organizationId,
    pilgrim.should_be_active_status,
  );
  if (!updated) {
    return null;
  }

  await logStatusUpdate({
    userId: pilgrim.user_id,
    organizationId,
    oldStatus: pilgrim.current_status,
    newStatus: pilgrim.should_be_active_status,
    currentDateString,
  });

  if (isActivation) {
    try {
      await sendActivationEmailForUser(pilgrim.user_id, organizationId);
    } catch (emailError: unknown) {
      console.error(
        `[PilgrimStatusUpdater] Error sending activation email for user ${pilgrim.user_id} (non-critical):`,
        emailError,
      );
    }
  }

  return {
    user_id: pilgrim.user_id,
    organization_id: organizationId,
    oude_status: pilgrim.current_status,
    nieuwe_status: pilgrim.should_be_active_status,
  };
}

async function processOrganization(
  org: OrganizationRecord,
  currentDateString: string,
): Promise<{ updates: StatusUpdateRecord[]; errors: ErrorRecord[] }> {
  const updates: StatusUpdateRecord[] = [];
  const errors: ErrorRecord[] = [];

  const pilgrims = await fetchPilgrimsNeedingUpdate(org.id, currentDateString);
  if (pilgrims.length === 0) {
    return { updates, errors };
  }

  for (const pilgrim of pilgrims) {
    if (pilgrim.current_status === pilgrim.should_be_active_status) {
      continue;
    }

    try {
      const record = await processPilgrimStatusUpdate(pilgrim, org.id, currentDateString);
      if (record) {
        updates.push(record);
      } else {
        errors.push({
          organization_id: org.id,
          error: `Update failed for user ${pilgrim.user_id}`,
        });
      }
    } catch (userError: unknown) {
      const message = userError instanceof Error ? userError.message : 'Unknown error';
      errors.push({
        organization_id: org.id,
        error: `Exception for user ${pilgrim.user_id}: ${message}`,
      });
    }
  }

  return { updates, errors };
}

export async function runPilgrimStatusUpdater(): Promise<PilgrimStatusUpdateResult> {
  const startTime = Date.now();
  const currentDateString = buildCurrentDateString();

  const organizations = await fetchActiveOrganizations();
  if (!organizations) {
    throw new Error('Failed to fetch active organizations');
  }

  if (organizations.length === 0) {
    return {
      success: true,
      date: currentDateString,
      totalUpdated: 0,
      totalOrganizations: 0,
      updates: [],
      errors: [],
      duration: `${Date.now() - startTime}ms`,
    };
  }

  const allUpdates: StatusUpdateRecord[] = [];
  const allErrors: ErrorRecord[] = [];

  for (const org of organizations) {
    try {
      const { updates, errors } = await processOrganization(org, currentDateString);
      allUpdates.push(...updates);
      allErrors.push(...errors);
    } catch (orgError: unknown) {
      const message = orgError instanceof Error ? orgError.message : 'Unknown error';
      allErrors.push({ organization_id: org.id, error: message });
    }
  }

  return {
    success: true,
    date: currentDateString,
    totalUpdated: allUpdates.length,
    totalOrganizations: organizations.length,
    updates: allUpdates.slice(0, MAX_UPDATES_IN_RESPONSE),
    errors: allErrors.slice(0, MAX_ERRORS_IN_RESPONSE),
    duration: `${Date.now() - startTime}ms`,
  };
}
