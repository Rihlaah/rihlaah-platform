import ExcelJS from 'exceljs';

import { groupService, tripSettingsService, userService } from '@/lib/database';
import {
  excelDateToJSDate,
  normalizeBoolean,
  parseExcelFile,
  PilgrimImportValidationError,
  validateAllRows,
  validateFileType,
} from '@/lib/services/import/pilgrim-import-parser';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { PilgrimRowData, ValidatedRow } from '@/lib/services/import/pilgrim-import-parser';

export { PilgrimImportValidationError };

export class PilgrimImportError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
  ) {
    super(message);
    this.name = 'PilgrimImportError';
  }
}

interface ImportFormData {
  file: File;
  tripId: string;
  organizationId: string;
  createdByUserId: string | null;
}

interface ImportResult {
  success: Array<{ row: number; name: string; email: string }>;
  errors: Array<{ row: number; error: string }>;
}

interface ImportResponse {
  success: boolean;
  results: ImportResult;
  message: string;
  timing: { total: number; import: number; groupAssignment: number };
}

interface CreatedRecordIds {
  authUserIds: string[];
  userIds: string[];
  pilgrimIds: string[];
  linkIds: string[];
}

interface ExistingDataMaps {
  authUsersByEmail: Map<string, { id: string }>;
  usersByEmail: Map<string, { id: string; auth_user_id: string }>;
  pilgrimsByAuthUserId: Map<string, { id: string; auth_user_id: string }>;
  tripLinksByPilgrimId: Map<string, { id: string; pilgrim_id: string }>;
}

interface ImportContext {
  tripId: string;
  organizationId: string;
  createdBy: string | null;
  validatedRows: ValidatedRow[];
  existingData: ExistingDataMaps;
  createdIds: CreatedRecordIds;
  emailToAuthUserId: Map<string, string>;
  emailToPilgrimId: Map<string, string>;
}

const DEFAULT_MAX_GROUP_SIZE = 15;

// --- Template Generation ---

const TEMPLATE_COLUMNS: Array<{ key: string; header: string; width: number }> = [
  { key: 'first_name', header: 'FirstName', width: 12 },
  { key: 'last_name', header: 'LastName', width: 15 },
  { key: 'date_of_birth', header: 'DateOfBirth', width: 12 },
  { key: 'nationality', header: 'Nationality', width: 12 },
  { key: 'gender', header: 'Gender', width: 8 },
  { key: 'preferred_language', header: 'PreferredLanguage', width: 15 },
  { key: 'email', header: 'Email', width: 20 },
  { key: 'mobile', header: 'Mobile', width: 12 },
  { key: 'address', header: 'Address', width: 20 },
  { key: 'postal_code', header: 'PostalCode', width: 10 },
  { key: 'city', header: 'City', width: 15 },
  { key: 'emergency_contact_relationship', header: 'Noodcontact Relatie', width: 15 },
  { key: 'emergency_contact_name', header: 'Noodcontact Naam', width: 15 },
  { key: 'emergency_contact_mobile', header: 'Noodcontact Mobile', width: 15 },
  { key: 'passport_number', header: 'PassportNumber', width: 12 },
  { key: 'passport_expiry_date', header: 'Paspoort Vervaldatum', width: 15 },
  { key: 'visa_status', header: 'Visum Status', width: 12 },
  { key: 'visa_expiry_date', header: 'Visum Vervaldatum', width: 15 },
  { key: 'medical_conditions', header: 'Medische Aandoeningen', width: 20 },
  { key: 'wheelchair', header: 'Rolstoel', width: 8 },
  { key: 'booking_number', header: 'Booking Number', width: 15 },
  { key: 'co_bookers_together', header: 'Co-bookers Together', width: 18 },
  { key: 'room_type_booked', header: 'Room Type Booked', width: 15 },
];

const TEMPLATE_HEADERS = Object.fromEntries(TEMPLATE_COLUMNS.map((col) => [col.key, col.header]));

const TEMPLATE_EXAMPLE_ROWS = [
  {
    first_name: 'Mohamed',
    last_name: 'Ahmed',
    date_of_birth: '1985-03-15',
    nationality: 'Nederlandse',
    gender: 'male',
    preferred_language: 'Nederlands',
    email: 'mohamed.ahmed@email.com',
    mobile: '0612345678',
    address: 'Hoofdstraat 123',
    postal_code: '1234AB',
    city: 'Amsterdam',
    emergency_contact_relationship: 'Partner',
    emergency_contact_name: 'Fatima Ahmed',
    emergency_contact_mobile: '0687654321',
    passport_number: 'NL1234567',
    passport_expiry_date: '2028-12-31',
    visa_status: 'Valid',
    visa_expiry_date: '2026-06-30',
    medical_conditions: 'Geen',
    wheelchair: 'nee',
    booking_number: 'BOOK001',
    co_bookers_together: 'ja',
    room_type_booked: '2-persoons',
  },
  {
    first_name: 'Aisha',
    last_name: 'Hassan',
    date_of_birth: '1990-07-22',
    nationality: 'Nederlandse',
    gender: 'female',
    preferred_language: 'Arabisch (darija)',
    email: 'aisha.hassan@email.com',
    mobile: '0698765432',
    address: 'Kerkstraat 45',
    postal_code: '5678CD',
    city: 'Rotterdam',
    emergency_contact_relationship: 'Ouder',
    emergency_contact_name: 'Hassan Al-Mahmoud',
    emergency_contact_mobile: '0611122233',
    passport_number: 'NL7654321',
    passport_expiry_date: '2029-05-15',
    visa_status: 'Requested',
    visa_expiry_date: '',
    medical_conditions: 'Diabetes type 2',
    wheelchair: 'nee',
    booking_number: 'BOOK001',
    co_bookers_together: 'ja',
    room_type_booked: '2-persoons',
  },
  {
    first_name: 'Omar',
    last_name: 'El-Karim',
    date_of_birth: '1988-11-08',
    nationality: 'Nederlandse',
    gender: 'male',
    preferred_language: 'Engels',
    email: 'omar.elkarim@email.com',
    mobile: '0644556677',
    address: 'Marktplein 12',
    postal_code: '9012EF',
    city: 'Utrecht',
    emergency_contact_relationship: 'Broer/Zus',
    emergency_contact_name: 'Yusuf El-Karim',
    emergency_contact_mobile: '0688899900',
    passport_number: 'NL9876543',
    passport_expiry_date: '2027-09-20',
    visa_status: 'Valid',
    visa_expiry_date: '2025-12-31',
    medical_conditions: 'Geen',
    wheelchair: 'nee',
    booking_number: 'BOOK002',
    co_bookers_together: 'nee',
    room_type_booked: '3-persoons',
  },
  {
    first_name: 'Fatima',
    last_name: 'Al-Rashid',
    date_of_birth: '1995-03-15',
    nationality: 'Nederlandse',
    gender: 'female',
    preferred_language: 'Nederlands',
    email: 'fatima.alrashid@email.com',
    mobile: '0611223344',
    address: 'Hoofdstraat 78',
    postal_code: '1234AB',
    city: 'Amsterdam',
    emergency_contact_relationship: 'Partner',
    emergency_contact_name: 'Ahmed Al-Rashid',
    emergency_contact_mobile: '0655667788',
    passport_number: 'NL1112223',
    passport_expiry_date: '2028-08-10',
    visa_status: 'Valid',
    visa_expiry_date: '2026-06-30',
    medical_conditions: 'Geen',
    wheelchair: 'nee',
    booking_number: 'BOOK003',
    co_bookers_together: 'nee',
    room_type_booked: '1-persoons',
  },
];

function addColumnsToWorksheet(worksheet: ExcelJS.Worksheet): void {
  worksheet.columns = TEMPLATE_COLUMNS.map((col) => ({
    header: col.key,
    key: col.key,
    width: col.width,
  }));
}

export async function generateImportTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Pelgrims');

  addColumnsToWorksheet(worksheet);

  worksheet.addRow(TEMPLATE_HEADERS);
  TEMPLATE_EXAMPLE_ROWS.forEach((row) => worksheet.addRow(row));

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

// --- Data Pre-fetching ---

async function fetchExistingAuthUsers(emails: string[]): Promise<Map<string, { id: string }>> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('users').select('email, auth_user_id').in('email', emails);

  const map = new Map<string, { id: string }>();
  if (data) {
    for (const user of data) {
      if (user.email && user.auth_user_id) {
        map.set(user.email.toLowerCase(), { id: user.auth_user_id });
      }
    }
  }
  return map;
}

async function fetchExistingUsers(
  emails: string[],
): Promise<Map<string, { id: string; auth_user_id: string }>> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('id, auth_user_id, email')
    .in('email', emails);

  if (error) {
    throw new PilgrimImportError(`Error fetching existing users: ${error.message}`);
  }

  const map = new Map<string, { id: string; auth_user_id: string }>();
  if (data) {
    for (const user of data) {
      if (user.email) {
        map.set(user.email.toLowerCase(), {
          id: user.id,
          auth_user_id: user.auth_user_id,
        });
      }
    }
  }
  return map;
}

async function fetchExistingPilgrims(
  authUserIds: string[],
): Promise<Map<string, { id: string; auth_user_id: string }>> {
  const map = new Map<string, { id: string; auth_user_id: string }>();
  if (authUserIds.length === 0) {
    return map;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('pilgrims')
    .select('id, auth_user_id')
    .in('auth_user_id', authUserIds);

  if (error) {
    throw new PilgrimImportError(`Error fetching existing pilgrims: ${error.message}`);
  }

  if (data) {
    for (const pilgrim of data) {
      map.set(pilgrim.auth_user_id, {
        id: pilgrim.id,
        auth_user_id: pilgrim.auth_user_id,
      });
    }
  }
  return map;
}

async function fetchExistingTripLinks(params: {
  pilgrimIds: string[];
  tripId: string;
}): Promise<Map<string, { id: string; pilgrim_id: string }>> {
  const map = new Map<string, { id: string; pilgrim_id: string }>();
  if (params.pilgrimIds.length === 0) {
    return map;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('trip_pilgrims')
    .select('id, pilgrim_id')
    .eq('trip_id', params.tripId)
    .in('pilgrim_id', params.pilgrimIds);

  if (error) {
    throw new PilgrimImportError(`Error fetching existing trip links: ${error.message}`);
  }

  if (data) {
    for (const link of data) {
      map.set(link.pilgrim_id, {
        id: link.id,
        pilgrim_id: link.pilgrim_id,
      });
    }
  }
  return map;
}

async function prefetchAllExistingData(params: {
  emails: string[];
  tripId: string;
}): Promise<ExistingDataMaps> {
  const authUsersByEmail = await fetchExistingAuthUsers(params.emails);
  const usersByEmail = await fetchExistingUsers(params.emails);

  const existingAuthUserIds = Array.from(usersByEmail.values())
    .map((user) => user.auth_user_id)
    .filter(Boolean);

  const pilgrimsByAuthUserId = await fetchExistingPilgrims(existingAuthUserIds);

  const existingPilgrimIds = Array.from(pilgrimsByAuthUserId.values()).map((pilgrim) => pilgrim.id);

  const tripLinksByPilgrimId = await fetchExistingTripLinks({
    pilgrimIds: existingPilgrimIds,
    tripId: params.tripId,
  });

  return {
    authUsersByEmail,
    usersByEmail,
    pilgrimsByAuthUserId,
    tripLinksByPilgrimId,
  };
}

// --- Auth User Creation ---

interface AuthUserCacheEntry {
  users: Array<{ id: string; email?: string }> | null;
}

const AUTH_USER_BATCH_SIZE = 5;

async function lookupExistingAuthUser(params: {
  email: string;
  cache: AuthUserCacheEntry;
}): Promise<string> {
  if (!params.cache.users) {
    const supabase = getSupabaseAdmin();
    const { data } = await supabase.auth.admin.listUsers();
    params.cache.users = data?.users ?? [];
  }

  const found = params.cache.users.find((authUser) => authUser.email === params.email);

  if (!found) {
    throw new PilgrimImportError(`User ${params.email} exists but could not be found`);
  }

  return found.id;
}

async function createSingleAuthUser(params: {
  email: string;
  cache: AuthUserCacheEntry;
  createdIds: CreatedRecordIds;
  emailToAuthUserId: Map<string, string>;
}): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.admin.createUser({
    email: params.email,
    password: 'TempPassword123!',
    email_confirm: true,
  });

  if (error) {
    const isDuplicate =
      error.message.includes('already exists') || error.message.includes('already registered');

    if (isDuplicate) {
      const existingId = await lookupExistingAuthUser({
        email: params.email,
        cache: params.cache,
      });
      params.emailToAuthUserId.set(params.email.toLowerCase(), existingId);
      return existingId;
    }
    throw new PilgrimImportError(`Auth error for ${params.email}: ${error.message}`);
  }

  const authUserId = data.user.id;
  params.createdIds.authUserIds.push(authUserId);
  params.emailToAuthUserId.set(params.email.toLowerCase(), authUserId);
  return authUserId;
}

async function createAuthUsersInBatches(params: {
  emails: Array<{ email: string; rowNumber: number }>;
  createdIds: CreatedRecordIds;
  emailToAuthUserId: Map<string, string>;
}): Promise<void> {
  const cache: AuthUserCacheEntry = { users: null };

  for (let i = 0; i < params.emails.length; i += AUTH_USER_BATCH_SIZE) {
    const batch = params.emails.slice(i, i + AUTH_USER_BATCH_SIZE);

    await Promise.all(
      batch.map(({ email }) =>
        createSingleAuthUser({
          email,
          cache,
          createdIds: params.createdIds,
          emailToAuthUserId: params.emailToAuthUserId,
        }),
      ),
    );
  }
}

// --- User Record Creation ---

function buildUserRecord(params: {
  authUserId: string;
  row: PilgrimRowData;
  organizationId: string;
  createdBy: string | null;
}): Record<string, unknown> {
  return {
    auth_user_id: params.authUserId,
    email: params.row.email,
    first_name: params.row.first_name,
    last_name: params.row.last_name,
    role: ['pilgrim'],
    organization_id: params.organizationId,
    status: 'active',
    created_by: params.createdBy,
  };
}

async function batchCreateUserRecords(
  context: ImportContext,
  entries: Array<{ authUserId: string; row: PilgrimRowData }>,
): Promise<void> {
  if (entries.length === 0) {
    return;
  }

  const records = entries.map((entry) =>
    buildUserRecord({
      authUserId: entry.authUserId,
      row: entry.row,
      organizationId: context.organizationId,
      createdBy: context.createdBy,
    }),
  );

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .insert(records)
    .select('id, auth_user_id, email');

  if (error) {
    if (isDuplicateEmailError(error)) {
      throw new PilgrimImportError(DUPLICATE_EMAIL_MESSAGE);
    }
    throw new PilgrimImportError(`Batch user creation error: ${error.message}`);
  }

  if (data) {
    for (const user of data) {
      context.createdIds.userIds.push(user.id);
      if (user.email) {
        context.existingData.usersByEmail.set(user.email.toLowerCase(), {
          id: user.id,
          auth_user_id: user.auth_user_id,
        });
      }
    }
  }
}

// --- Pilgrim Record Creation ---

function buildPilgrimContactFields(row: PilgrimRowData): Record<string, unknown> {
  return {
    mobile: row.mobile ?? null,
    address: row.address ?? null,
    postal_code: row.postal_code ?? null,
    city: row.city ?? null,
    emergency_contact_relationship: row.emergency_contact_relationship ?? null,
    emergency_contact_name: row.emergency_contact_name ?? null,
    emergency_contact_mobile: row.emergency_contact_mobile ?? null,
  };
}

function buildPilgrimDocumentFields(row: PilgrimRowData): Record<string, unknown> {
  return {
    passport_number: row.passport_number ?? null,
    passport_expiry_date: excelDateToJSDate(row.passport_expiry_date),
    visa_status: row.visa_status ?? null,
    visa_expiry_date: excelDateToJSDate(row.visa_expiry_date),
    medical_conditions: row.medical_conditions ?? null,
    wheelchair: normalizeBoolean(row.wheelchair),
  };
}

function buildPilgrimRecord(params: {
  authUserId: string;
  row: PilgrimRowData;
  organizationId: string;
}): Record<string, unknown> {
  return {
    auth_user_id: params.authUserId,
    first_name: params.row.first_name,
    last_name: params.row.last_name,
    date_of_birth: excelDateToJSDate(params.row.date_of_birth),
    nationality: params.row.nationality ?? null,
    gender: params.row.gender?.toLowerCase() ?? null,
    preferred_language: params.row.preferred_language ?? null,
    email: params.row.email,
    ...buildPilgrimContactFields(params.row),
    ...buildPilgrimDocumentFields(params.row),
    organization_id: params.organizationId,
  };
}

const DUPLICATE_EMAIL_MESSAGE =
  'Een of meer e-mailadressen zijn al in gebruik binnen jouw organisatie. Controleer de Excel file en gebruik unieke e-mailadressen.';

function isDuplicateEmailError(error: { code?: string; message: string }): boolean {
  return (
    error.code === '23505' ||
    error.message.includes('duplicate key') ||
    error.message.includes('unique constraint') ||
    error.message.includes('unique_pilgrim_email_per_org') ||
    error.message.includes('unique_user_email_per_org')
  );
}

function indexCreatedPilgrims(
  context: ImportContext,
  pilgrims: Array<{ id: string; auth_user_id: string; email: string }>,
): void {
  for (const pilgrim of pilgrims) {
    context.createdIds.pilgrimIds.push(pilgrim.id);
    if (pilgrim.email) {
      context.emailToPilgrimId.set(pilgrim.email.toLowerCase(), pilgrim.id);
    }
    if (pilgrim.auth_user_id) {
      context.existingData.pilgrimsByAuthUserId.set(pilgrim.auth_user_id, {
        id: pilgrim.id,
        auth_user_id: pilgrim.auth_user_id,
      });
    }
  }
}

async function batchCreatePilgrimRecords(
  context: ImportContext,
  entries: Array<{ authUserId: string; row: PilgrimRowData }>,
): Promise<void> {
  if (entries.length === 0) {
    return;
  }

  const records = entries.map((entry) =>
    buildPilgrimRecord({
      authUserId: entry.authUserId,
      row: entry.row,
      organizationId: context.organizationId,
    }),
  );

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('pilgrims')
    .insert(records)
    .select('id, auth_user_id, email');

  if (error) {
    if (isDuplicateEmailError(error)) {
      throw new PilgrimImportError(DUPLICATE_EMAIL_MESSAGE);
    }
    throw new PilgrimImportError(`Batch pilgrim creation error: ${error.message}`);
  }

  if (data) {
    indexCreatedPilgrims(context, data);
  }
}

// --- Trip Link Operations ---

function buildTripLinkRecord(params: {
  tripId: string;
  pilgrimId: string;
  row: PilgrimRowData;
}): Record<string, unknown> {
  return {
    trip_id: params.tripId,
    pilgrim_id: params.pilgrimId,
    booking_number: params.row.booking_number ?? null,
    co_bookers_together: normalizeBoolean(params.row.co_bookers_together),
    room_type_booked: params.row.room_type_booked ?? null,
  };
}

async function batchCreateTripLinks(
  context: ImportContext,
  entries: Array<{ pilgrimId: string; row: PilgrimRowData }>,
): Promise<Array<{ id: string; pilgrim_id: string }>> {
  if (entries.length === 0) {
    return [];
  }

  const records = entries.map((entry) =>
    buildTripLinkRecord({
      tripId: context.tripId,
      pilgrimId: entry.pilgrimId,
      row: entry.row,
    }),
  );

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('trip_pilgrims')
    .insert(records)
    .select('id, pilgrim_id');

  if (error) {
    throw new PilgrimImportError(`Batch link creation error: ${error.message}`);
  }

  if (data) {
    for (const link of data) {
      context.createdIds.linkIds.push(link.id);
      context.existingData.tripLinksByPilgrimId.set(link.pilgrim_id, {
        id: link.id,
        pilgrim_id: link.pilgrim_id,
      });
    }
  }

  return data ?? [];
}

async function updatePilgrimStatusForLink(params: {
  pilgrimId: string;
  organizationId: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: pilgrimData } = await supabase
    .from('pilgrims')
    .select('auth_user_id')
    .eq('id', params.pilgrimId)
    .single();

  if (!pilgrimData?.auth_user_id) {
    return;
  }

  const { data: userRecord } = await supabase
    .from('users')
    .select('id')
    .eq('auth_user_id', pilgrimData.auth_user_id)
    .eq('organization_id', params.organizationId)
    .single();

  if (!userRecord?.id) {
    return;
  }

  await supabase.rpc('update_pilgrim_status_for_user', {
    p_user_id: userRecord.id,
    p_organization_id: params.organizationId,
  });
}

async function updateStatusForNewLinks(params: {
  links: Array<{ id: string; pilgrim_id: string }>;
  organizationId: string;
}): Promise<void> {
  for (const link of params.links) {
    try {
      await updatePilgrimStatusForLink({
        pilgrimId: link.pilgrim_id,
        organizationId: params.organizationId,
      });
    } catch {
      // Status update failures are non-critical
    }
  }
}

function buildTripLinkUpdateData(row: PilgrimRowData): Record<string, unknown> {
  const updateData: Record<string, unknown> = {};
  if (row.booking_number) {
    updateData.booking_number = row.booking_number;
  }
  if (row.co_bookers_together !== undefined) {
    updateData.co_bookers_together = normalizeBoolean(row.co_bookers_together);
  }
  if (row.room_type_booked) {
    updateData.room_type_booked = row.room_type_booked;
  }
  return updateData;
}

async function updateExistingTripLinks(
  updates: Array<{ linkId: string; row: PilgrimRowData }>,
): Promise<void> {
  const supabase = getSupabaseAdmin();

  for (const { linkId, row } of updates) {
    const updateData = buildTripLinkUpdateData(row);
    if (Object.keys(updateData).length > 0) {
      await supabase.from('trip_pilgrims').update(updateData).eq('id', linkId);
    }
  }
}

// --- Categorization ---

interface CategorizedActions {
  emailsNeedingAuthUsers: Array<{ email: string; rowNumber: number; row: PilgrimRowData }>;
  needingUserRecords: Array<{ authUserId: string; row: PilgrimRowData }>;
  needingPilgrimRecords: Array<{ authUserId: string; row: PilgrimRowData }>;
  needingTripLinks: Array<{ pilgrimId: string; row: PilgrimRowData }>;
  needingUpdates: Array<{ linkId: string; row: PilgrimRowData }>;
}

function categorizeRow(params: {
  row: PilgrimRowData;
  rowNumber: number;
  existingData: ExistingDataMaps;
  emailToAuthUserId: Map<string, string>;
  emailToPilgrimId: Map<string, string>;
  actions: CategorizedActions;
}): void {
  const emailLower = params.row.email.toLowerCase();
  const authUser = params.existingData.authUsersByEmail.get(emailLower);

  if (!authUser) {
    params.actions.emailsNeedingAuthUsers.push({
      email: params.row.email,
      rowNumber: params.rowNumber,
      row: params.row,
    });
    return;
  }

  params.emailToAuthUserId.set(emailLower, authUser.id);
  categorizeExistingAuthUser({
    authUserId: authUser.id,
    row: params.row,
    emailLower,
    existingData: params.existingData,
    emailToPilgrimId: params.emailToPilgrimId,
    actions: params.actions,
  });
}

function categorizeExistingAuthUser(params: {
  authUserId: string;
  row: PilgrimRowData;
  emailLower: string;
  existingData: ExistingDataMaps;
  emailToPilgrimId: Map<string, string>;
  actions: CategorizedActions;
}): void {
  const existingUser = params.existingData.usersByEmail.get(params.emailLower);

  if (!existingUser) {
    params.actions.needingUserRecords.push({
      authUserId: params.authUserId,
      row: params.row,
    });
  }

  const existingPilgrim = params.existingData.pilgrimsByAuthUserId.get(params.authUserId);

  if (!existingPilgrim) {
    params.actions.needingPilgrimRecords.push({
      authUserId: params.authUserId,
      row: params.row,
    });
    return;
  }

  params.emailToPilgrimId.set(params.emailLower, existingPilgrim.id);
  categorizePilgrimTripLink({
    pilgrimId: existingPilgrim.id,
    row: params.row,
    existingData: params.existingData,
    actions: params.actions,
  });
}

function categorizePilgrimTripLink(params: {
  pilgrimId: string;
  row: PilgrimRowData;
  existingData: ExistingDataMaps;
  actions: CategorizedActions;
}): void {
  const existingLink = params.existingData.tripLinksByPilgrimId.get(params.pilgrimId);

  if (!existingLink) {
    params.actions.needingTripLinks.push({
      pilgrimId: params.pilgrimId,
      row: params.row,
    });
    return;
  }

  const hasBookingData =
    params.row.booking_number ||
    params.row.co_bookers_together !== undefined ||
    params.row.room_type_booked;

  if (hasBookingData) {
    params.actions.needingUpdates.push({
      linkId: existingLink.id,
      row: params.row,
    });
  }
}

function categorizeAllRows(context: ImportContext): CategorizedActions {
  const actions: CategorizedActions = {
    emailsNeedingAuthUsers: [],
    needingUserRecords: [],
    needingPilgrimRecords: [],
    needingTripLinks: [],
    needingUpdates: [],
  };

  for (const { row, rowNumber } of context.validatedRows) {
    categorizeRow({
      row,
      rowNumber,
      existingData: context.existingData,
      emailToAuthUserId: context.emailToAuthUserId,
      emailToPilgrimId: context.emailToPilgrimId,
      actions,
    });
  }

  return actions;
}

// --- Post-Auth User Reconciliation ---

function addNewAuthUsersToRecords(params: {
  context: ImportContext;
  actions: CategorizedActions;
}): void {
  for (const entry of params.actions.emailsNeedingAuthUsers) {
    const emailLower = entry.email.toLowerCase();
    const authUserId = params.context.emailToAuthUserId.get(emailLower);

    if (!authUserId) {
      continue;
    }

    const hasUserRecord = params.context.existingData.usersByEmail.has(emailLower);

    if (!hasUserRecord) {
      const alreadyQueued = params.actions.needingUserRecords.some(
        (record) => record.row.email.toLowerCase() === emailLower,
      );
      if (!alreadyQueued) {
        params.actions.needingUserRecords.push({
          authUserId,
          row: entry.row,
        });
      }
    }

    const hasPilgrimRecord = params.context.existingData.pilgrimsByAuthUserId.has(authUserId);

    if (!hasPilgrimRecord) {
      const alreadyQueued = params.actions.needingPilgrimRecords.some(
        (record) => record.row.email.toLowerCase() === emailLower,
      );
      if (!alreadyQueued) {
        params.actions.needingPilgrimRecords.push({
          authUserId,
          row: entry.row,
        });
      }
    }
  }
}

// --- Collect Trip Links for New Pilgrims ---

function collectPilgrimIdsForNewLinks(
  context: ImportContext,
): Array<{ pilgrimId: string; row: PilgrimRowData }> {
  const entries: Array<{ pilgrimId: string; row: PilgrimRowData }> = [];

  for (const { row } of context.validatedRows) {
    const emailLower = row.email.toLowerCase();
    const authUserId = context.emailToAuthUserId.get(emailLower);

    if (!authUserId) {
      continue;
    }

    const pilgrimId =
      context.emailToPilgrimId.get(emailLower) ??
      context.existingData.pilgrimsByAuthUserId.get(authUserId)?.id;

    if (!pilgrimId) {
      continue;
    }

    const hasExistingLink = context.existingData.tripLinksByPilgrimId.has(pilgrimId);

    if (!hasExistingLink) {
      entries.push({ pilgrimId, row });
    }
  }

  return entries;
}

// --- Group Assignment ---

async function fetchMaxGroupSize(params: {
  tripId: string;
  organizationId: string;
}): Promise<number> {
  const supabase = getSupabaseAdmin();
  const { data: tripData } = await supabase
    .from('trips')
    .select('lead_guide_id, organization_id, max_group_size')
    .eq('id', params.tripId)
    .single();

  if (tripData?.max_group_size) {
    return tripData.max_group_size;
  }

  if (tripData?.organization_id) {
    try {
      return await tripSettingsService.getMaxGroepsgrootte(tripData.organization_id);
    } catch {
      // Fall through to default
    }
  }

  return DEFAULT_MAX_GROUP_SIZE;
}

async function autoAssignPilgrimsToGroups(params: {
  tripId: string;
  organizationId: string;
}): Promise<void> {
  const maxGroupSize = await fetchMaxGroupSize(params);

  const supabase = getSupabaseAdmin();
  const { data: allTripPilgrims } = await supabase
    .from('trip_pilgrims')
    .select('pilgrim_id')
    .eq('trip_id', params.tripId);

  if (!allTripPilgrims || allTripPilgrims.length === 0) {
    return;
  }

  const allPilgrimIds = allTripPilgrims.map((tp) => tp.pilgrim_id);

  await groupService.autoAssignPilgrimsWithBookingLogic(
    params.tripId,
    allPilgrimIds,
    maxGroupSize,
    true,
  );
}

async function assignGuideToFirstGroup(tripId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data: tripData } = await supabase
    .from('trips')
    .select('lead_guide_id')
    .eq('id', tripId)
    .single();

  if (!tripData?.lead_guide_id) {
    return;
  }

  const groups = await groupService.getByTripId(tripId, true);
  if (groups.length > 0) {
    await groupService.update(groups[0].id, { guide_id: tripData.lead_guide_id }, true);
  }
}

// --- Rollback ---

async function rollbackCreatedRecords(createdIds: CreatedRecordIds): Promise<void> {
  const supabase = getSupabaseAdmin();

  if (createdIds.linkIds.length > 0) {
    await supabase.from('trip_pilgrims').delete().in('id', createdIds.linkIds);
  }

  if (createdIds.pilgrimIds.length > 0) {
    await supabase.from('pilgrims').delete().in('id', createdIds.pilgrimIds);
  }

  if (createdIds.userIds.length > 0) {
    await supabase.from('users').delete().in('id', createdIds.userIds);
  }

  for (const authUserId of createdIds.authUserIds) {
    await supabase.auth.admin.deleteUser(authUserId);
  }
}

// --- Resolve Created-By User ---

async function resolveCreatedByUserId(params: {
  createdByUserId: string | null;
  accessToken: string | null;
}): Promise<string | null> {
  if (params.createdByUserId) {
    return params.createdByUserId;
  }

  if (!params.accessToken) {
    return null;
  }

  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );

  const {
    data: { user },
  } = await supabase.auth.getUser(params.accessToken);

  if (!user) {
    return null;
  }

  const dbUser = await userService.getById(user.id);
  return dbUser?.id ?? null;
}

// --- Build Success Results ---

function buildSuccessResults(validatedRows: ValidatedRow[]): ImportResult {
  return {
    success: validatedRows.map(({ row, rowNumber }) => ({
      row: rowNumber,
      name: `${row.first_name} ${row.last_name}`,
      email: row.email,
    })),
    errors: [],
  };
}

// --- Main Orchestrator ---

async function executeImportPipeline(context: ImportContext): Promise<ImportResult> {
  const actions = categorizeAllRows(context);

  await createAuthUsersInBatches({
    emails: actions.emailsNeedingAuthUsers.map(({ email, rowNumber }) => ({
      email,
      rowNumber,
    })),
    createdIds: context.createdIds,
    emailToAuthUserId: context.emailToAuthUserId,
  });

  addNewAuthUsersToRecords({ context, actions });

  await batchCreateUserRecords(context, actions.needingUserRecords);
  await batchCreatePilgrimRecords(context, actions.needingPilgrimRecords);

  const pilgrimIdsForLinks = collectPilgrimIdsForNewLinks(context);
  const newLinks = await batchCreateTripLinks(context, pilgrimIdsForLinks);

  await updateStatusForNewLinks({
    links: newLinks,
    organizationId: context.organizationId,
  });

  await updateExistingTripLinks(actions.needingUpdates);

  return buildSuccessResults(context.validatedRows);
}

function validateImportFormData(formData: ImportFormData): void {
  if (!formData.file) {
    throw new PilgrimImportValidationError('Geen bestand geupload');
  }

  if (!formData.tripId || !formData.organizationId) {
    throw new PilgrimImportValidationError('Trip ID en Organization ID zijn verplicht');
  }

  validateFileType(formData.file.name);
}

async function parseAndValidateFile(file: File): Promise<ValidatedRow[]> {
  const bytes = await file.arrayBuffer();
  const data = await parseExcelFile(bytes);
  return validateAllRows(data);
}

function buildImportContext(params: {
  formData: ImportFormData;
  createdBy: string | null;
  validatedRows: ValidatedRow[];
  existingData: ExistingDataMaps;
}): ImportContext {
  return {
    tripId: params.formData.tripId,
    organizationId: params.formData.organizationId,
    createdBy: params.createdBy,
    validatedRows: params.validatedRows,
    existingData: params.existingData,
    createdIds: {
      authUserIds: [],
      userIds: [],
      pilgrimIds: [],
      linkIds: [],
    },
    emailToAuthUserId: new Map(),
    emailToPilgrimId: new Map(),
  };
}

async function executeWithRollback(context: ImportContext): Promise<ImportResult> {
  try {
    return await executeImportPipeline(context);
  } catch (error) {
    await rollbackCreatedRecords(context.createdIds);
    throw error;
  }
}

export async function importPilgrims(params: {
  formData: ImportFormData;
  accessToken: string | null;
}): Promise<ImportResponse> {
  const startTime = Date.now();
  validateImportFormData(params.formData);

  const validatedRows = await parseAndValidateFile(params.formData.file);

  const createdBy = await resolveCreatedByUserId({
    createdByUserId: params.formData.createdByUserId,
    accessToken: params.accessToken,
  });

  const allEmails = validatedRows.map(({ row }) => row.email);
  const existingData = await prefetchAllExistingData({
    emails: allEmails,
    tripId: params.formData.tripId,
  });

  const context = buildImportContext({
    formData: params.formData,
    createdBy,
    validatedRows,
    existingData,
  });

  const results = await executeWithRollback(context);
  const importTime = Date.now() - startTime;
  const groupAssignmentStart = Date.now();

  const { tripId, organizationId } = params.formData;
  await autoAssignPilgrimsToGroups({ tripId, organizationId });
  await assignGuideToFirstGroup(tripId);

  const groupAssignmentTime = Date.now() - groupAssignmentStart;
  const totalTime = Date.now() - startTime;

  return {
    success: true,
    results,
    message: `${results.success.length} pelgrims succesvol geimporteerd en toegewezen aan groepen`,
    timing: {
      total: totalTime,
      import: importTime,
      groupAssignment: groupAssignmentTime,
    },
  };
}
