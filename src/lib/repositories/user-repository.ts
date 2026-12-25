import { isPlatformLoginRow } from '@/lib/auth/login-app';
import {
  formatGuideName,
  GROUP_GUIDES_EMBED,
  type GroupGuideLink,
  guidesFromLinks,
} from '@/lib/helpers/group-guides';
import { isAppOrganizerOnly } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { supabase } from '@/lib/supabase/client';

import type { User, UserOrganization, UserWithOrganization } from '@/lib/types';

// Time constants for date boundary calculations
const MILLISECONDS_PER_DAY = 86400000;
const ISO_WEEK_THURSDAY_OFFSET = 4;
const DAYS_PER_WEEK = 7;
const DAYS_TO_END_OF_WEEK = 6;
const END_OF_DAY_HOUR = 23;
const END_OF_DAY_MINUTE_OR_SECOND = 59;
const END_OF_DAY_MILLISECOND = 999;
const DECEMBER_MONTH_INDEX = 11;
const LAST_DAY_OF_DECEMBER = 31;

const DUTCH_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mrt',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Okt',
  'Nov',
  'Dec',
];

type GroupData = {
  group_name: string | null;
  group_guides: GroupGuideLink[] | null;
};

type OrgRecord = { id: string; company_name: string };

// ─── Date helpers ────────────────────────────────────────────────────────────

function getMonthName(monthIndex: number): string {
  return DUTCH_MONTH_NAMES[monthIndex];
}

function getIsoWeekNumber(date: Date): number {
  const normalized = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const offset = ISO_WEEK_THURSDAY_OFFSET - (normalized.getUTCDay() || DAYS_PER_WEEK);
  normalized.setUTCDate(normalized.getUTCDate() + offset);
  const yearStart = new Date(Date.UTC(normalized.getUTCFullYear(), 0, 1));
  const daysDiff = (normalized.getTime() - yearStart.getTime()) / MILLISECONDS_PER_DAY;
  return Math.ceil((daysDiff + 1) / DAYS_PER_WEEK);
}

function setEndOfDay(date: Date): void {
  date.setHours(
    END_OF_DAY_HOUR,
    END_OF_DAY_MINUTE_OR_SECOND,
    END_OF_DAY_MINUTE_OR_SECOND,
    END_OF_DAY_MILLISECOND,
  );
}

function setStartOfDay(date: Date): void {
  date.setHours(0, 0, 0, 0);
}

function buildDayPeriod(
  now: Date,
  offset: number,
): { periodStart: Date; periodEnd: Date; label: string } {
  const periodStart = new Date(now);
  periodStart.setDate(now.getDate() - offset);
  setStartOfDay(periodStart);

  const periodEnd = new Date(periodStart);
  setEndOfDay(periodEnd);

  const label = `${periodStart.getDate()} ${getMonthName(periodStart.getMonth())}`;
  return { periodStart, periodEnd, label };
}

function buildWeekPeriod(
  now: Date,
  offset: number,
): { periodStart: Date; periodEnd: Date; label: string } {
  const targetDate = new Date(now);
  targetDate.setDate(now.getDate() - offset * DAYS_PER_WEEK);

  const dayOfWeek = targetDate.getDay() || DAYS_PER_WEEK;
  const periodStart = new Date(targetDate);
  periodStart.setDate(targetDate.getDate() - dayOfWeek + 1);
  setStartOfDay(periodStart);

  const periodEnd = new Date(periodStart);
  periodEnd.setDate(periodStart.getDate() + DAYS_TO_END_OF_WEEK);
  setEndOfDay(periodEnd);

  const label = `Week ${getIsoWeekNumber(periodStart)}`;
  return { periodStart, periodEnd, label };
}

function buildMonthPeriod(
  now: Date,
  offset: number,
): { periodStart: Date; periodEnd: Date; label: string } {
  const periodStart = new Date(now.getFullYear(), now.getMonth() - offset, 1);
  setStartOfDay(periodStart);

  const periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 0);
  setEndOfDay(periodEnd);

  const label = `${getMonthName(periodStart.getMonth())} ${periodStart.getFullYear()}`;
  return { periodStart, periodEnd, label };
}

function buildYearPeriod(
  now: Date,
  offset: number,
): { periodStart: Date; periodEnd: Date; label: string } {
  const periodStart = new Date(now.getFullYear() - offset, 0, 1);
  setStartOfDay(periodStart);

  const periodEnd = new Date(periodStart.getFullYear(), DECEMBER_MONTH_INDEX, LAST_DAY_OF_DECEMBER);
  setEndOfDay(periodEnd);

  const label = `${periodStart.getFullYear()}`;
  return { periodStart, periodEnd, label };
}

function buildPeriodBoundaries(
  now: Date,
  offset: number,
  periodType: 'day' | 'week' | 'month' | 'year',
): { periodStart: Date; periodEnd: Date; label: string } {
  if (periodType === 'day') {
    return buildDayPeriod(now, offset);
  }
  if (periodType === 'week') {
    return buildWeekPeriod(now, offset);
  }
  if (periodType === 'month') {
    return buildMonthPeriod(now, offset);
  }
  return buildYearPeriod(now, offset);
}

// ─── Join normalisation helpers ───────────────────────────────────────────────

function normaliseOrganizationFromJoinResult(raw: unknown): OrgRecord | null {
  if (!raw) {
    return null;
  }
  if (Array.isArray(raw)) {
    return raw.length > 0 ? (raw[0] as OrgRecord) : null;
  }
  return raw as OrgRecord;
}

function normaliseCreatorFromJoinResult(
  raw: unknown,
): { id: string; first_name?: string; last_name?: string } | null {
  if (!raw) {
    return null;
  }
  if (Array.isArray(raw)) {
    return raw.length > 0
      ? (raw[0] as { id: string; first_name?: string; last_name?: string })
      : null;
  }
  return raw as { id: string; first_name?: string; last_name?: string };
}

// ─── Organization fetch helpers ────────────────────────────────────────────────

async function fetchOrganizationDirectly(organizationId: string): Promise<OrgRecord | null> {
  const results = await Promise.allSettled([
    supabase
      .from('organizations')
      .select('id, company_name')
      .eq('id', organizationId)
      .maybeSingle(),
  ]);

  if (results[0].status !== 'fulfilled') {
    return null;
  }

  const { data, error } = results[0].value;
  if (error) {
    return null;
  }

  return data;
}

async function fetchOrganizationViaAdmin(organizationId: string): Promise<OrgRecord | null> {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from('organizations')
      .select('id, company_name')
      .eq('id', organizationId)
      .maybeSingle();

    if (error) {
      return null;
    }

    return data;
  } catch {
    return null;
  }
}

async function fetchOrganizationViaApi(organizationId: string): Promise<OrgRecord | null> {
  try {
    const response = await fetch(`/api/organisaties/${organizationId}`);
    if (!response.ok) {
      return null;
    }
    return response.json() as Promise<OrgRecord>;
  } catch {
    return null;
  }
}

// id + company_name of the caller's own organizations, readable for every
// member, also a marketer that may not read `organizations` (card #186).
async function fetchOwnOrganizationName(organizationId: string): Promise<OrgRecord | null> {
  const { data, error } = await supabase
    .from('my_organizations_view')
    .select('id, company_name')
    .eq('id', organizationId)
    .maybeSingle();
  return error ? null : (data as OrgRecord | null);
}

async function fetchOrganizationWithFallback(organizationId: string): Promise<OrgRecord | null> {
  if (typeof window === 'undefined') {
    return fetchOrganizationViaAdmin(organizationId);
  }
  return (
    (await fetchOwnOrganizationName(organizationId)) ?? fetchOrganizationViaApi(organizationId)
  );
}

// ─── Relational data helpers ──────────────────────────────────────────────────

async function fetchRelatedDataForUser(userData: {
  organization_id?: string;
  created_by?: string;
}): Promise<{
  organization: OrgRecord | null;
  created_by_user: { id: string; first_name?: string; last_name?: string } | null;
}> {
  const [orgResult, creatorResult] = await Promise.allSettled([
    userData.organization_id
      ? supabase
          .from('organizations')
          .select('id, company_name')
          .eq('id', userData.organization_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    userData.created_by
      ? supabase
          .from('users')
          .select('id, first_name, last_name')
          .eq('id', userData.created_by)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const organization =
    orgResult.status === 'fulfilled' && orgResult.value.data ? orgResult.value.data : null;
  const created_by_user =
    creatorResult.status === 'fulfilled' && creatorResult.value.data
      ? creatorResult.value.data
      : null;

  return { organization, created_by_user };
}

async function buildUserWithJoin(
  authUserId: string,
  organizationId?: string | null,
): Promise<UserWithOrganization | null> {
  let query = supabase
    .from('users')
    .select(
      `
      *,
      organization:organizations(id, company_name),
      created_by_user:users!created_by(id, first_name, last_name)
    `,
    )
    .eq('auth_user_id', authUserId);
  if (organizationId) {
    query = query.eq('organization_id', organizationId);
  }
  const { data, error } = await query.limit(1).maybeSingle();

  if (error || !data) {
    return null;
  }

  let organization = normaliseOrganizationFromJoinResult(data.organization);
  if (!organization && data.organization_id) {
    organization = await fetchOrganizationDirectly(data.organization_id);
  }

  const created_by_user = normaliseCreatorFromJoinResult(data.created_by_user);

  return { ...data, organization, created_by_user } as UserWithOrganization;
}

async function buildUserWithFallbackJoins(simpleData: {
  organization_id?: string;
  created_by?: string;
  [key: string]: unknown;
}): Promise<UserWithOrganization> {
  try {
    const { organization, created_by_user } = await fetchRelatedDataForUser(simpleData);
    return { ...simpleData, organization, created_by_user } as UserWithOrganization;
  } catch {
    return simpleData as unknown as UserWithOrganization;
  }
}

// ─── Admin org-session grant fallback (card #281) ──────────────────────────
// An admin has no org-scoped `users` row; when a grant is active it is
// synthesized here so the rest of the app sees a normal organizer user.

interface CurrentAdminOrgSessionRow {
  session_id: string;
  organization_id: string;
  company_name: string;
  expires_at: string;
}

async function fetchCurrentAdminOrgGrant(): Promise<CurrentAdminOrgSessionRow | null> {
  const { data, error } = await supabase.rpc('current_admin_org_session');
  if (error || !data || (data as unknown[]).length === 0) {
    return null;
  }
  return (data as CurrentAdminOrgSessionRow[])[0];
}

// The admin's own row has organization_id IS NULL; fall back to any row on
// the account if that lookup somehow misses (defensive -- should not happen).
async function fetchAdminOwnRow(authUserId: string): Promise<Record<string, unknown> | null> {
  const { data: orgLessRow } = await supabase
    .from('users')
    .select('*')
    .eq('auth_user_id', authUserId)
    .is('organization_id', null)
    .maybeSingle();
  if (orgLessRow) {
    return orgLessRow;
  }

  const { data: fallbackRows } = await supabase
    .from('users')
    .select('*')
    .eq('auth_user_id', authUserId)
    .limit(1);
  return fallbackRows?.[0] ?? null;
}

function isOrgLessAdminRow(user: UserWithOrganization): boolean {
  return !user.organization_id && user.role.includes('admin');
}

/**
 * An admin's own `users` row has no organization. When the caller asked for
 * no specific organization (header / default lookups) and that admin holds an
 * active org grant (#281), the grant identity must win over the bare admin row
 * — otherwise the organizer UI sees `role: ['admin']` and bounces the session.
 */
async function preferAdminGrantUser(
  user: UserWithOrganization,
  authUserId: string,
  organizationId?: string | null,
): Promise<UserWithOrganization> {
  if (organizationId || !isOrgLessAdminRow(user)) {
    return user;
  }
  return (await resolveAdminGrantUser(authUserId, null)) ?? user;
}

async function resolveAdminGrantUser(
  authUserId: string,
  organizationId?: string | null,
): Promise<UserWithOrganization | null> {
  const grant = await fetchCurrentAdminOrgGrant();
  if (!grant) {
    return null;
  }
  if (organizationId && organizationId !== grant.organization_id) {
    return null;
  }

  const adminRow = await fetchAdminOwnRow(authUserId);
  if (!adminRow) {
    return null;
  }

  const userWithJoins = await buildUserWithFallbackJoins({
    ...adminRow,
    organization_id: grant.organization_id,
    role: ['organizer'],
  });

  return {
    ...userWithJoins,
    admin_grant: {
      sessionId: grant.session_id,
      organizationId: grant.organization_id,
      companyName: grant.company_name,
      expiresAt: grant.expires_at,
    },
  };
}

async function buildOrganizationEntry(
  organizationId: string,
  role: unknown,
  status: unknown,
): Promise<UserOrganization> {
  const { data: orgData, error: orgError } = await supabase
    .from('organizations')
    .select('id, company_name')
    .eq('id', organizationId)
    .maybeSingle();

  const resolvedOrganization =
    !orgError && orgData ? orgData : await fetchOrganizationWithFallback(organizationId);

  return {
    organization_id: organizationId,
    role: role as UserOrganization['role'],
    status: status as UserOrganization['status'],
    organization: resolvedOrganization,
  };
}

// ─── Storage path helpers ─────────────────────────────────────────────────────

function extractFilePathFromUrl(url: string, bucketName: string): string | null {
  if (!url) {
    return null;
  }

  try {
    return extractPathByFormat(url, bucketName);
  } catch {
    return null;
  }
}

function extractPathByFormat(url: string, bucketName: string): string | null {
  const publicPath = `/public/${bucketName}/`;
  const publicIndex = url.indexOf(publicPath);
  if (publicIndex !== -1) {
    return url.substring(publicIndex + publicPath.length);
  }

  const signedPath = extractSignedPath(url, bucketName);
  if (signedPath !== null) {
    return signedPath;
  }

  return extractBucketOrRelativePath(url, bucketName);
}

function extractSignedPath(url: string, bucketName: string): string | null {
  const signPath = `/sign/${bucketName}/`;
  const signIndex = url.indexOf(signPath);
  if (signIndex === -1) {
    return null;
  }

  const pathWithQuery = url.substring(signIndex + signPath.length);
  const queryIndex = pathWithQuery.indexOf('?');
  return queryIndex !== -1 ? pathWithQuery.substring(0, queryIndex) : pathWithQuery;
}

function extractBucketOrRelativePath(url: string, bucketName: string): string {
  const bucketPath = `${bucketName}/`;
  const bucketIndex = url.indexOf(bucketPath);

  if (bucketIndex !== -1) {
    const pathAfterBucket = url.substring(bucketIndex + bucketPath.length);
    const queryIndex = pathAfterBucket.indexOf('?');
    return queryIndex !== -1 ? pathAfterBucket.substring(0, queryIndex) : pathAfterBucket;
  }

  const queryIndex = url.indexOf('?');
  return queryIndex !== -1 ? url.substring(0, queryIndex) : url;
}

async function deleteStorageBucket(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  bucketName: string,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) {
    return;
  }

  await supabaseAdmin.storage.from(bucketName).remove(paths);
}

// ─── Pilgrim storage helpers ──────────────────────────────────────────────────

async function collectPilgrimDocumentPaths(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  pilgrimId: string,
): Promise<string[]> {
  const { data: documents, error } = await supabaseAdmin
    .from('pilgrim_documents')
    .select('document_url')
    .eq('pilgrim_id', pilgrimId);

  if (error || !documents) {
    return [];
  }

  return documents
    .filter((doc) => Boolean(doc.document_url))
    .map((doc) => extractFilePathFromUrl(doc.document_url, 'pilgrim-documents'))
    .filter((filePath): filePath is string => filePath !== null);
}

async function collectPilgrimNoteAttachmentPaths(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  pilgrimId: string,
): Promise<string[]> {
  const { data: notes, error } = await supabaseAdmin
    .from('pilgrim_notes')
    .select('attachment_urls')
    .eq('pilgrim_id', pilgrimId);

  if (error) {
    return [];
  }

  if (!notes) {
    return [];
  }

  return notes.flatMap((note) => extractAttachmentPaths(note.attachment_urls));
}

function extractAttachmentPaths(attachmentUrls: unknown): string[] {
  if (!Array.isArray(attachmentUrls)) {
    return [];
  }

  return attachmentUrls
    .filter((url): url is string => typeof url === 'string' && url.length > 0)
    .map((url) => extractFilePathFromUrl(url, 'note-attachments'))
    .filter((filePath): filePath is string => filePath !== null);
}

async function collectPilgrimFilePaths(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  pilgrimId: string,
  profilePhotoUrl: string | null,
): Promise<string[]> {
  const photoPaths = profilePhotoUrl
    ? [extractFilePathFromUrl(profilePhotoUrl, 'pilgrim-photos')].filter(
        (filePath): filePath is string => filePath !== null,
      )
    : [];

  const documentPaths = await collectPilgrimDocumentPaths(supabaseAdmin, pilgrimId);
  const notePaths = await collectPilgrimNoteAttachmentPaths(supabaseAdmin, pilgrimId);

  return [...photoPaths, ...documentPaths, ...notePaths];
}

async function deletePilgrimStorageFiles(authUserId: string): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();

  try {
    const { data: pilgrim, error: pilgrimError } = await supabaseAdmin
      .from('pilgrims')
      .select('id, profile_photo_url')
      .eq('auth_user_id', authUserId)
      .single();

    if (pilgrimError || !pilgrim) {
      return;
    }

    const filePaths = await collectPilgrimFilePaths(
      supabaseAdmin,
      pilgrim.id,
      pilgrim.profile_photo_url,
    );

    const pilgrimPhotoPaths = filePaths.filter((filePath) =>
      filePath.startsWith('profile-photos/'),
    );
    const pilgrimDocPaths = filePaths.filter((filePath) =>
      filePath.startsWith('pilgrim-documents/'),
    );
    const noteAttachmentPaths = filePaths.filter(
      (filePath) =>
        !filePath.startsWith('profile-photos/') && !filePath.startsWith('pilgrim-documents/'),
    );

    await deleteStorageBucket(supabaseAdmin, 'pilgrim-photos', pilgrimPhotoPaths);
    await deleteStorageBucket(supabaseAdmin, 'pilgrim-documents', pilgrimDocPaths);
    await deleteStorageBucket(supabaseAdmin, 'note-attachments', noteAttachmentPaths);
  } catch {
    // intentionally ignored
  }
}

// ─── Guide storage helpers ────────────────────────────────────────────────────

async function collectGuideDocumentPaths(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  guideId: string,
): Promise<string[]> {
  const { data: documents, error } = await supabaseAdmin
    .from('guide_documents')
    .select('document_url')
    .eq('guide_id', guideId);

  if (error || !documents) {
    return [];
  }

  return documents
    .filter((doc) => Boolean(doc.document_url))
    .map((doc) => extractFilePathFromUrl(doc.document_url, 'guide-documents'))
    .filter((filePath): filePath is string => filePath !== null);
}

async function deleteGuideStorageFiles(authUserId: string): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();

  try {
    const { data: guide, error: guideError } = await supabaseAdmin
      .from('guides')
      .select('id, profile_photo_url')
      .eq('auth_user_id', authUserId)
      .single();

    if (guideError || !guide) {
      return;
    }

    const photoPaths = guide.profile_photo_url
      ? [extractFilePathFromUrl(guide.profile_photo_url, 'guide-photos')].filter(
          (filePath): filePath is string => filePath !== null,
        )
      : [];

    const documentPaths = await collectGuideDocumentPaths(supabaseAdmin, guide.id);
    const filePaths = [...photoPaths, ...documentPaths];

    const guidePhotoPaths = filePaths.filter((filePath) => filePath.startsWith('profile-photos/'));
    const guideDocPaths = filePaths.filter((filePath) => filePath.startsWith('guide-documents/'));

    await deleteStorageBucket(supabaseAdmin, 'guide-photos', guidePhotoPaths);
    await deleteStorageBucket(supabaseAdmin, 'guide-documents', guideDocPaths);
  } catch {
    // intentionally ignored
  }
}

// ─── Pilgrim group helpers ────────────────────────────────────────────────────

async function findPilgrimId(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  authUserId: string,
): Promise<string | null> {
  const { data: pilgrim, error } = await supabaseAdmin
    .from('pilgrims')
    .select('id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error) {
    return null;
  }

  return pilgrim?.id ?? null;
}

async function findGroupForPilgrim(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  pilgrimId: string,
): Promise<GroupData | null> {
  const { data: groupPilgrim, error } = await supabaseAdmin
    .from('group_pilgrims')
    .select(
      `
      group:groups(
        id,
        group_name,
        ${GROUP_GUIDES_EMBED}
      )
    `,
    )
    .eq('pilgrim_id', pilgrimId)
    .maybeSingle();

  if (error || !groupPilgrim?.group) {
    return null;
  }

  return groupPilgrim.group as unknown as GroupData;
}

// Card #610: every guide of the group, comma-separated (null when none).
function buildGuideNameFromGroup(group: GroupData): string | null {
  const names = guidesFromLinks(group.group_guides)
    .map(formatGuideName)
    .filter((name) => name.length > 0)
    .sort((first, second) => first.localeCompare(second));
  return names.length > 0 ? names.join(', ') : null;
}

// ─── Repository ───────────────────────────────────────────────────────────────

export const userService = {
  async getAll(): Promise<UserWithOrganization[]> {
    const { data: simpleData, error: simpleError } = await supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false });

    if (simpleError) {
      throw new Error(`Database error: ${simpleError.message}`);
    }

    const { data, error } = await supabase
      .from('users')
      .select(
        `
          *,
          organization:organizations(id, company_name),
          created_by_user:users!created_by(id, first_name, last_name, role)
        `,
      )
      .order('created_at', { ascending: false });

    if (error) {
      return simpleData as UserWithOrganization[];
    }

    return data as UserWithOrganization[];
  },

  async getById(
    authUserId: string,
    organizationId?: string | null,
  ): Promise<UserWithOrganization | null> {
    const userWithJoin = await buildUserWithJoin(authUserId, organizationId);
    if (userWithJoin) {
      return preferAdminGrantUser(userWithJoin, authUserId, organizationId);
    }

    let query = supabase.from('users').select('*').eq('auth_user_id', authUserId);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }
    const { data: simpleData, error: simpleError } = await query.limit(1).maybeSingle();

    if (simpleError) {
      throw new Error(`Database error: ${simpleError.message}`);
    }

    if (!simpleData) {
      return resolveAdminGrantUser(authUserId, organizationId);
    }

    const user = await buildUserWithFallbackJoins(simpleData);
    return preferAdminGrantUser(user, authUserId, organizationId);
  },

  async getUserByAuthIdAndOrganization(
    authUserId: string,
    organizationId: string,
  ): Promise<UserWithOrganization | null> {
    const { data: simpleData, error: simpleError } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (simpleError) {
      throw new Error(`Database error: ${simpleError.message}`);
    }

    if (!simpleData) {
      return resolveAdminGrantUser(authUserId, organizationId);
    }

    return buildUserWithFallbackJoins(simpleData);
  },

  async getUserOrganizations(authUserId: string): Promise<UserOrganization[]> {
    const { data, error } = await supabase
      .from('users')
      .select('organization_id, role, status, login_app_id')
      .eq('auth_user_id', authUserId)
      .eq('status', 'active')
      .not('organization_id', 'is', null);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    // Card #817: rows of an app login are no choice on the platform, and neither
    // is a row that only exists for the app organizer role.
    const platformRows = (data ?? [])
      .filter(isPlatformLoginRow)
      .filter((row) => !isAppOrganizerOnly(row.role ?? []));

    const organizationPromises = platformRows.map(async (user) => {
      try {
        return await buildOrganizationEntry(user.organization_id, user.role, user.status);
      } catch {
        return {
          organization_id: user.organization_id,
          role: user.role as UserOrganization['role'],
          status: user.status as UserOrganization['status'],
          organization: null,
        };
      }
    });

    return Promise.all(organizationPromises);
  },

  async getPilgrimGroupAndGuide(
    authUserId: string,
  ): Promise<{ groupName: string | null; guideName: string | null }> {
    try {
      const supabaseAdmin = getSupabaseAdmin();

      const pilgrimId = await findPilgrimId(supabaseAdmin, authUserId);
      if (!pilgrimId) {
        return { groupName: null, guideName: null };
      }

      const group = await findGroupForPilgrim(supabaseAdmin, pilgrimId);
      if (!group) {
        return { groupName: null, guideName: null };
      }

      return {
        groupName: group.group_name ?? null,
        guideName: buildGuideNameFromGroup(group),
      };
    } catch {
      return { groupName: null, guideName: null };
    }
  },

  async update(id: string, updates: Partial<User>): Promise<User> {
    const { data, error } = await supabase
      .from('users')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as User;
  },

  async updateStatus(id: string, status: 'active' | 'inactive' | 'pending'): Promise<User> {
    const { data, error } = await supabase
      .from('users')
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as User;
  },

  async delete(id: string): Promise<void> {
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('email, auth_user_id, role')
      .eq('id', id)
      .single();

    if (fetchError) {
      throw new Error(`Database error: ${fetchError.message}`);
    }

    if (!user) {
      throw new Error('User not found');
    }

    if (user.auth_user_id) {
      try {
        await deletePilgrimStorageFiles(user.auth_user_id);
        await deleteGuideStorageFiles(user.auth_user_id);
      } catch {
        // intentionally ignored
      }
    }

    const { error: deleteError } = await supabase.from('users').delete().eq('id', id);

    if (deleteError) {
      throw new Error(`Database error: ${deleteError.message}`);
    }
  },

  async getActiveCountByRole(role: 'organizer' | 'pilgrim'): Promise<number> {
    const { count, error } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .contains('role', [role])
      .eq('status', 'active');

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return count ?? 0;
  },

  async getPilgrimActivityData(
    periods = DAYS_PER_WEEK,
    periodType: 'day' | 'week' | 'month' | 'year' = 'week',
  ): Promise<{ week: string; count: number; weekStart: string; weekEnd: string }[]> {
    const { data, error } = await supabase
      .from('users')
      .select('created_at, status')
      .contains('role', ['pilgrim'])
      .eq('status', 'active')
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    const now = new Date();
    const periodData = [];

    for (let i = periods - 1; i >= 0; i--) {
      const { periodStart, periodEnd, label } = buildPeriodBoundaries(now, i, periodType);

      const countUpToThisPeriod = data.filter((user) => {
        return new Date(user.created_at) <= periodEnd;
      }).length;

      periodData.push({
        week: label,
        count: countUpToThisPeriod,
        weekStart: periodStart.toISOString().split('T')[0],
        weekEnd: periodEnd.toISOString().split('T')[0],
      });
    }

    return periodData;
  },

  deletePilgrimStorageFiles,
  deleteGuideStorageFiles,
};
