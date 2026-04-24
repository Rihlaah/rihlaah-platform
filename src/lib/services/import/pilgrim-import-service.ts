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
  organisatieId: string;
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
  organisatieId: string;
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
  { key: 'voornaam', header: 'Voornaam', width: 12 },
  { key: 'achternaam', header: 'Achternaam', width: 15 },
  { key: 'geboortedatum', header: 'Geboortedatum', width: 12 },
  { key: 'nationaliteit', header: 'Nationaliteit', width: 12 },
  { key: 'geslacht', header: 'Geslacht', width: 8 },
  { key: 'voorkeurstaal', header: 'Voorkeurstaal', width: 15 },
  { key: 'email', header: 'Email', width: 20 },
  { key: 'mobiel', header: 'Mobiel', width: 12 },
  { key: 'adres', header: 'Adres', width: 20 },
  { key: 'postcode', header: 'Postcode', width: 10 },
  { key: 'woonplaats', header: 'Woonplaats', width: 15 },
  { key: 'noodcontact_relatie', header: 'Noodcontact Relatie', width: 15 },
  { key: 'noodcontact_naam', header: 'Noodcontact Naam', width: 15 },
  { key: 'noodcontact_mobiel', header: 'Noodcontact Mobiel', width: 15 },
  { key: 'paspoortnummer', header: 'Paspoortnummer', width: 12 },
  { key: 'paspoort_vervaldatum', header: 'Paspoort Vervaldatum', width: 15 },
  { key: 'visum_status', header: 'Visum Status', width: 12 },
  { key: 'visum_vervaldatum', header: 'Visum Vervaldatum', width: 15 },
  { key: 'medische_aandoeningen', header: 'Medische Aandoeningen', width: 20 },
  { key: 'rolstoel', header: 'Rolstoel', width: 8 },
  { key: 'booking_number', header: 'Booking Number', width: 15 },
  { key: 'co_bookers_together', header: 'Co-bookers Together', width: 18 },
  { key: 'room_type_booked', header: 'Room Type Booked', width: 15 },
];

const TEMPLATE_HEADERS = Object.fromEntries(TEMPLATE_COLUMNS.map((col) => [col.key, col.header]));

const TEMPLATE_EXAMPLE_ROWS = [
  {
    voornaam: 'Mohamed',
    achternaam: 'Ahmed',
    geboortedatum: '1985-03-15',
    nationaliteit: 'Nederlandse',
    geslacht: 'man',
    voorkeurstaal: 'Nederlands',
    email: 'mohamed.ahmed@email.com',
    mobiel: '0612345678',
    adres: 'Hoofdstraat 123',
    postcode: '1234AB',
    woonplaats: 'Amsterdam',
    noodcontact_relatie: 'Partner',
    noodcontact_naam: 'Fatima Ahmed',
    noodcontact_mobiel: '0687654321',
    paspoortnummer: 'NL1234567',
    paspoort_vervaldatum: '2028-12-31',
    visum_status: 'Geldig',
    visum_vervaldatum: '2026-06-30',
    medische_aandoeningen: 'Geen',
    rolstoel: 'nee',
    booking_number: 'BOOK001',
    co_bookers_together: 'ja',
    room_type_booked: '2-persoons',
  },
  {
    voornaam: 'Aisha',
    achternaam: 'Hassan',
    geboortedatum: '1990-07-22',
    nationaliteit: 'Nederlandse',
    geslacht: 'vrouw',
    voorkeurstaal: 'Arabisch (darija)',
    email: 'aisha.hassan@email.com',
    mobiel: '0698765432',
    adres: 'Kerkstraat 45',
    postcode: '5678CD',
    woonplaats: 'Rotterdam',
    noodcontact_relatie: 'Ouder',
    noodcontact_naam: 'Hassan Al-Mahmoud',
    noodcontact_mobiel: '0611122233',
    paspoortnummer: 'NL7654321',
    paspoort_vervaldatum: '2029-05-15',
    visum_status: 'Aangevraagd',
    visum_vervaldatum: '',
    medische_aandoeningen: 'Diabetes type 2',
    rolstoel: 'nee',
    booking_number: 'BOOK001',
    co_bookers_together: 'ja',
    room_type_booked: '2-persoons',
  },
  {
    voornaam: 'Omar',
    achternaam: 'El-Karim',
    geboortedatum: '1988-11-08',
    nationaliteit: 'Nederlandse',
    geslacht: 'man',
    voorkeurstaal: 'Engels',
    email: 'omar.elkarim@email.com',
    mobiel: '0644556677',
    adres: 'Marktplein 12',
    postcode: '9012EF',
    woonplaats: 'Utrecht',
    noodcontact_relatie: 'Broer/Zus',
    noodcontact_naam: 'Yusuf El-Karim',
    noodcontact_mobiel: '0688899900',
    paspoortnummer: 'NL9876543',
    paspoort_vervaldatum: '2027-09-20',
    visum_status: 'Geldig',
    visum_vervaldatum: '2025-12-31',
    medische_aandoeningen: 'Geen',
    rolstoel: 'nee',
    booking_number: 'BOOK002',
    co_bookers_together: 'nee',
    room_type_booked: '3-persoons',
  },
  {
    voornaam: 'Fatima',
    achternaam: 'Al-Rashid',
    geboortedatum: '1995-03-15',
    nationaliteit: 'Nederlandse',
    geslacht: 'vrouw',
    voorkeurstaal: 'Nederlands',
    email: 'fatima.alrashid@email.com',
    mobiel: '0611223344',
    adres: 'Hoofdstraat 78',
    postcode: '1234AB',
    woonplaats: 'Amsterdam',
    noodcontact_relatie: 'Partner',
    noodcontact_naam: 'Ahmed Al-Rashid',
    noodcontact_mobiel: '0655667788',
    paspoortnummer: 'NL1112223',
    paspoort_vervaldatum: '2028-08-10',
    visum_status: 'Geldig',
    visum_vervaldatum: '2026-06-30',
    medische_aandoeningen: 'Geen',
    rolstoel: 'nee',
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
  organisatieId: string;
  createdBy: string | null;
}): Record<string, unknown> {
  return {
    auth_user_id: params.authUserId,
    email: params.row.email,
    voornaam: params.row.voornaam,
    achternaam: params.row.achternaam,
    role: ['pilgrim'],
    organisatie_id: params.organisatieId,
    status: 'actief',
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
      organisatieId: context.organisatieId,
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
    mobiel: row.mobiel ?? null,
    adres: row.adres ?? null,
    postcode: row.postcode ?? null,
    woonplaats: row.woonplaats ?? null,
    noodcontact_relatie: row.noodcontact_relatie ?? null,
    noodcontact_naam: row.noodcontact_naam ?? null,
    noodcontact_mobiel: row.noodcontact_mobiel ?? null,
  };
}

function buildPilgrimDocumentFields(row: PilgrimRowData): Record<string, unknown> {
  return {
    paspoortnummer: row.paspoortnummer ?? null,
    paspoort_vervaldatum: excelDateToJSDate(row.paspoort_vervaldatum),
    visum_status: row.visum_status ?? null,
    visum_vervaldatum: excelDateToJSDate(row.visum_vervaldatum),
    medische_aandoeningen: row.medische_aandoeningen ?? null,
    rolstoel: normalizeBoolean(row.rolstoel),
  };
}

function buildPilgrimRecord(params: {
  authUserId: string;
  row: PilgrimRowData;
  organisatieId: string;
}): Record<string, unknown> {
  return {
    auth_user_id: params.authUserId,
    voornaam: params.row.voornaam,
    achternaam: params.row.achternaam,
    geboortedatum: excelDateToJSDate(params.row.geboortedatum),
    nationaliteit: params.row.nationaliteit ?? null,
    geslacht: params.row.geslacht?.toLowerCase() ?? null,
    voorkeurstaal: params.row.voorkeurstaal ?? null,
    email: params.row.email,
    ...buildPilgrimContactFields(params.row),
    ...buildPilgrimDocumentFields(params.row),
    organisatie_id: params.organisatieId,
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
      organisatieId: context.organisatieId,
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
  organisatieId: string;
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
    .eq('organisatie_id', params.organisatieId)
    .single();

  if (!userRecord?.id) {
    return;
  }

  await supabase.rpc('update_pilgrim_status_for_user', {
    p_user_id: userRecord.id,
    p_organisatie_id: params.organisatieId,
  });
}

async function updateStatusForNewLinks(params: {
  links: Array<{ id: string; pilgrim_id: string }>;
  organisatieId: string;
}): Promise<void> {
  for (const link of params.links) {
    try {
      await updatePilgrimStatusForLink({
        pilgrimId: link.pilgrim_id,
        organisatieId: params.organisatieId,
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
  organisatieId: string;
}): Promise<number> {
  const supabase = getSupabaseAdmin();
  const { data: tripData } = await supabase
    .from('trips')
    .select('begeleider_id, organisatie_id, max_groepsgrootte')
    .eq('id', params.tripId)
    .single();

  if (tripData?.max_groepsgrootte) {
    return tripData.max_groepsgrootte;
  }

  if (tripData?.organisatie_id) {
    try {
      return await tripSettingsService.getMaxGroepsgrootte(tripData.organisatie_id);
    } catch {
      // Fall through to default
    }
  }

  return DEFAULT_MAX_GROUP_SIZE;
}

async function autoAssignPilgrimsToGroups(params: {
  tripId: string;
  organisatieId: string;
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
    .select('begeleider_id')
    .eq('id', tripId)
    .single();

  if (!tripData?.begeleider_id) {
    return;
  }

  const groups = await groupService.getByTripId(tripId, true);
  if (groups.length > 0) {
    await groupService.update(groups[0].id, { guide_id: tripData.begeleider_id }, true);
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
      name: `${row.voornaam} ${row.achternaam}`,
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
    organisatieId: context.organisatieId,
  });

  await updateExistingTripLinks(actions.needingUpdates);

  return buildSuccessResults(context.validatedRows);
}

function validateImportFormData(formData: ImportFormData): void {
  if (!formData.file) {
    throw new PilgrimImportValidationError('Geen bestand geupload');
  }

  if (!formData.tripId || !formData.organisatieId) {
    throw new PilgrimImportValidationError('Trip ID en Organisatie ID zijn verplicht');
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
    organisatieId: params.formData.organisatieId,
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

  const { tripId, organisatieId } = params.formData;
  await autoAssignPilgrimsToGroups({ tripId, organisatieId });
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
