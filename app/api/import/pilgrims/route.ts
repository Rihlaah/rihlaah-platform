import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';
import * as XLSX from 'xlsx';

import { groupService, tripSettingsService, userService } from '@/lib/database';

import type { NextRequest} from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string;

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.error('❌ Missing Supabase environment variables');
  throw new Error('Supabase configuration missing');
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Helper function to convert Excel date to JS date
function excelDateToJSDate(excelDate: number | string): string | null {
  if (!excelDate) {return null;}

  if (typeof excelDate === 'string') {
    // Check for YYYY-MM-DD format
    if (/^\d{4}-\d{2}-\d{2}$/.test(excelDate)) {
      return excelDate;
    }

    // Check for DD-MM-YYYY format (common in European Excel)
    const ddmmyyyyMatch = excelDate.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (ddmmyyyyMatch) {
      const [, day, month, year] = ddmmyyyyMatch;
      return `${year}-${month}-${day}`;
    }

    // Check for DD/MM/YYYY format
    const ddmmyyyySlashMatch = excelDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (ddmmyyyySlashMatch) {
      const [, day, month, year] = ddmmyyyySlashMatch;
      return `${year}-${month}-${day}`;
    }

    // Try to parse as date string (for other formats)
    const parsed = new Date(excelDate);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0];
    }

    return null;
  }

  // Excel dates are number of days since 1900-01-01
  if (typeof excelDate === 'number' && excelDate > 0) {
    const date = new Date((excelDate - 25569) * 86400 * 1000);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }
  }

  return null;
}

// Helper function to normalize boolean values
function normalizeBoolean(value: any): boolean {
  if (typeof value === 'boolean') {return value;}
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim();
    return lower === 'ja' || lower === 'yes' || lower === 'true' || lower === '1';
  }
  return false;
}

export async function GET() {
  try {
    console.log('📥 Template download requested');

    // Create template data with headers and example rows
    const templateData = [
      // Headers
      {
        voornaam: 'Voornaam',
        achternaam: 'Achternaam',
        geboortedatum: 'Geboortedatum',
        nationaliteit: 'Nationaliteit',
        geslacht: 'Geslacht',
        voorkeurstaal: 'Voorkeurstaal',
        email: 'Email',
        mobiel: 'Mobiel',
        adres: 'Adres',
        postcode: 'Postcode',
        woonplaats: 'Woonplaats',
        noodcontact_relatie: 'Noodcontact Relatie',
        noodcontact_naam: 'Noodcontact Naam',
        noodcontact_mobiel: 'Noodcontact Mobiel',
        paspoortnummer: 'Paspoortnummer',
        paspoort_vervaldatum: 'Paspoort Vervaldatum',
        visum_status: 'Visum Status',
        visum_vervaldatum: 'Visum Vervaldatum',
        medische_aandoeningen: 'Medische Aandoeningen',
        rolstoel: 'Rolstoel',
        booking_number: 'Booking Number',
        co_bookers_together: 'Co-bookers Together',
        room_type_booked: 'Room Type Booked',
      },
      // Example row 1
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
      // Example row 2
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
      // Example row 3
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
      // Example row 4 - Single room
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

    // Create workbook
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(templateData);

    // Set column widths
    const columnWidths = [
      { wch: 12 }, // voornaam
      { wch: 15 }, // achternaam
      { wch: 12 }, // geboortedatum
      { wch: 12 }, // nationaliteit
      { wch: 8 }, // geslacht
      { wch: 15 }, // voorkeurstaal
      { wch: 20 }, // email
      { wch: 12 }, // mobiel
      { wch: 20 }, // adres
      { wch: 10 }, // postcode
      { wch: 15 }, // woonplaats
      { wch: 15 }, // noodcontact_relatie
      { wch: 15 }, // noodcontact_naam
      { wch: 15 }, // noodcontact_mobiel
      { wch: 12 }, // paspoortnummer
      { wch: 15 }, // paspoort_vervaldatum
      { wch: 12 }, // visum_status
      { wch: 15 }, // visum_vervaldatum
      { wch: 20 }, // medische_aandoeningen
      { wch: 8 }, // rolstoel
      { wch: 15 }, // booking_number
      { wch: 18 }, // co_bookers_together
      { wch: 15 }, // room_type_booked
    ];
    worksheet['!cols'] = columnWidths;

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pelgrims');

    // Generate Excel file buffer
    const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    // Return file as response
    return new NextResponse(excelBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="pelgrims-import-template.xlsx"',
        'Content-Length': excelBuffer.length.toString(),
      },
    });
  } catch (error) {
    console.error('❌ Template generation error:', error);
    return NextResponse.json(
      {
        error: 'Kon template niet genereren',
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  try {
    console.log('📥 Pilgrim import API called');

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const tripId = formData.get('tripId') as string;
    const organisatieId = formData.get('organisatieId') as string;
    const createdByUserId = formData.get('createdByUserId') as string | null;

    console.log('Form data:', {
      hasFile: !!file,
      fileName: file?.name,
      tripId,
      organisatieId,
      createdByUserId,
    });

    // Get current user ID if not provided
    let createdBy: string | null = null;
    if (createdByUserId) {
      createdBy = createdByUserId;
    } else {
      // Try to get from authorization header
      const authHeader = request.headers.get('authorization');
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const accessToken = authHeader.substring(7);
        const supabase = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        );
        const {
          data: { user },
        } = await supabase.auth.getUser(accessToken);
        if (user) {
          const dbUser = await userService.getById(user.id);
          if (dbUser) {
            createdBy = dbUser.id;
          }
        }
      }
    }

    console.log('Import created by user ID:', createdBy);

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!tripId || !organisatieId) {
      return NextResponse.json(
        { error: 'Trip ID en Organisatie ID zijn verplicht' },
        { status: 400 },
      );
    }

    // Validate file type
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      return NextResponse.json(
        {
          error: 'Alleen Excel bestanden (.xlsx, .xls) zijn toegestaan',
        },
        { status: 400 },
      );
    }

    // Read file
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Parse Excel
    console.log('📊 Parsing Excel file...');
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet);

    console.log(`📋 Found ${data.length} rows`);

    if (data.length === 0) {
      return NextResponse.json(
        {
          error: 'Het bestand bevat geen data',
        },
        { status: 400 },
      );
    }

    // First pass: Validate ALL rows before making any database changes
    console.log('🔍 Step 1: Validating all rows...');
    const validatedRows: any[] = [];

    for (let i = 0; i < data.length; i++) {
      const row: any = data[i];
      const rowNumber = i + 2;

      // Validate required fields
      if (!row.voornaam || !row.achternaam || !row.email) {
        return NextResponse.json(
          {
            error: `Rij ${rowNumber}: Voornaam, achternaam en email zijn verplicht`,
            row: rowNumber,
          },
          { status: 400 },
        );
      }

      // Validate email format
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
        return NextResponse.json(
          {
            error: `Rij ${rowNumber}: Ongeldig e-mailadres`,
            row: rowNumber,
          },
          { status: 400 },
        );
      }

      validatedRows.push({ row, rowNumber });
    }

    console.log(`✅ All ${validatedRows.length} rows validated successfully`);

    // Second pass: Batch pre-fetch all existing data
    console.log('💾 Step 2: Pre-fetching existing data...');
    const allEmails = validatedRows.map(({ row }) => row.email);

    // Pre-fetch all auth users (1 query instead of N queries)
    // OPTIMIZATION: Instead of listing ALL users, we'll try to create users and catch duplicates
    // But first, let's check existing users by email in public.users table which is faster
    const listUsersStart = Date.now();
    console.log('📥 Checking existing auth users via public.users table...');

    // First check public.users table (much faster than listing all auth users)
    const { data: existingUsersWithAuth, error: usersWithAuthError } = await supabaseAdmin
      .from('users')
      .select('email, auth_user_id')
      .in('email', allEmails);

    const authUsersByEmail = new Map<string, { id: string }>();
    if (existingUsersWithAuth) {
      for (const user of existingUsersWithAuth) {
        if (user.email && user.auth_user_id) {
          authUsersByEmail.set(user.email.toLowerCase(), { id: user.auth_user_id });
        }
      }
    }

    // For emails not found in public.users, we'll handle them during creation
    // This avoids the slow listUsers() call which fetches ALL auth users
    // We'll catch "User already exists" errors during creation instead
    const emailsToCheck = allEmails.filter((email) => !authUsersByEmail.has(email.toLowerCase()));
    console.log(
      `📊 Found ${authUsersByEmail.size} existing auth users via public.users, will check ${emailsToCheck.length} remaining emails during creation`,
    );

    const listUsersTime = Date.now() - listUsersStart;
    console.log(`⏱️ Auth user check took ${listUsersTime}ms`);
    console.log(`✅ Found ${authUsersByEmail.size} existing auth users`);

    // Pre-fetch all existing users by email (batch query)
    const { data: existingUsers, error: usersError } = await supabaseAdmin
      .from('users')
      .select('id, auth_user_id, email')
      .in('email', allEmails);

    if (usersError) {
      throw new Error(`Error fetching existing users: ${usersError.message}`);
    }
    const usersByEmail = new Map<string, { id: string; auth_user_id: string }>();
    if (existingUsers) {
      for (const user of existingUsers) {
        if (user.email) {
          usersByEmail.set(user.email.toLowerCase(), {
            id: user.id,
            auth_user_id: user.auth_user_id,
          });
        }
      }
    }
    console.log(`✅ Found ${usersByEmail.size} existing users`);

    // Pre-fetch all existing pilgrims by auth_user_id (will update after auth user creation)
    const existingAuthUserIds = Array.from(usersByEmail.values())
      .map((u) => u.auth_user_id)
      .filter(Boolean);
    const pilgrimsByAuthUserId = new Map<string, { id: string; auth_user_id: string }>();
    if (existingAuthUserIds.length > 0) {
      const { data: existingPilgrims, error: pilgrimsError } = await supabaseAdmin
        .from('pilgrims')
        .select('id, auth_user_id')
        .in('auth_user_id', existingAuthUserIds);

      if (pilgrimsError) {
        throw new Error(`Error fetching existing pilgrims: ${pilgrimsError.message}`);
      }
      if (existingPilgrims) {
        for (const pilgrim of existingPilgrims) {
          pilgrimsByAuthUserId.set(pilgrim.auth_user_id, {
            id: pilgrim.id,
            auth_user_id: pilgrim.auth_user_id,
          });
        }
      }
    }
    console.log(`✅ Found ${pilgrimsByAuthUserId.size} existing pilgrims`);

    // Pre-fetch all existing trip_pilgrim links (batch query)
    const existingPilgrimIds = Array.from(pilgrimsByAuthUserId.values()).map((p) => p.id);
    const tripLinksByPilgrimId = new Map<string, { id: string; pilgrim_id: string }>();
    if (existingPilgrimIds.length > 0) {
      const { data: existingLinks, error: linksError } = await supabaseAdmin
        .from('trip_pilgrims')
        .select('id, pilgrim_id')
        .eq('trip_id', tripId)
        .in('pilgrim_id', existingPilgrimIds);

      if (linksError) {
        throw new Error(`Error fetching existing trip links: ${linksError.message}`);
      }
      if (existingLinks) {
        for (const link of existingLinks) {
          tripLinksByPilgrimId.set(link.pilgrim_id, { id: link.id, pilgrim_id: link.pilgrim_id });
        }
      }
    }
    console.log(`✅ Found ${tripLinksByPilgrimId.size} existing trip links`);

    // Third pass: Categorize pilgrims and prepare batch operations
    console.log('📊 Step 3: Categorizing pilgrims...');
    const results = {
      success: [] as any[],
      errors: [] as any[],
    };

    const createdAuthUserIds: string[] = [];
    const createdUserIds: string[] = [];
    const createdPilgrimIds: string[] = [];
    const createdLinkIds: string[] = [];

    // Track which emails need new auth users
    const emailsNeedingAuthUsers: Array<{ email: string; rowNumber: number; row: any }> = [];
    // Track which emails need new user records
    const authUserIdsNeedingUserRecords: Array<{
      authUserId: string;
      email: string;
      rowNumber: number;
      row: any;
    }> = [];
    // Track which auth user IDs need new pilgrim records
    const authUserIdsNeedingPilgrimRecords: Array<{
      authUserId: string;
      email: string;
      rowNumber: number;
      row: any;
    }> = [];
    // Track which pilgrim IDs need new trip links
    const pilgrimIdsNeedingTripLinks: Array<{ pilgrimId: string; rowNumber: number; row: any }> =
      [];
    // Track which trip links need updates
    const tripLinksNeedingUpdates: Array<{
      linkId: string;
      pilgrimId: string;
      rowNumber: number;
      row: any;
    }> = [];

    // Map to store auth_user_id for each email (for reference during processing)
    const emailToAuthUserId = new Map<string, string>();
    // Map to store pilgrim_id for each email (for reference during processing)
    const emailToPilgrimId = new Map<string, string>();

    try {
      // Categorize all rows
      for (const { row, rowNumber } of validatedRows) {
        const emailLower = row.email.toLowerCase();

        // Check auth user
        const authUserId: string | undefined = authUsersByEmail.get(emailLower)?.id;
        if (!authUserId) {
          emailsNeedingAuthUsers.push({ email: row.email, rowNumber, row });
        } else {
          emailToAuthUserId.set(emailLower, authUserId);
        }

        // If we have authUserId, check user record
        if (authUserId) {
          const existingUser = usersByEmail.get(emailLower);
          if (!existingUser) {
            authUserIdsNeedingUserRecords.push({ authUserId, email: row.email, rowNumber, row });
          }

          // Check pilgrim record
          const existingPilgrim = pilgrimsByAuthUserId.get(authUserId);
          if (!existingPilgrim) {
            authUserIdsNeedingPilgrimRecords.push({ authUserId, email: row.email, rowNumber, row });
          } else {
            emailToPilgrimId.set(emailLower, existingPilgrim.id);

            // Check trip link
            const existingLink = tripLinksByPilgrimId.get(existingPilgrim.id);
            if (!existingLink) {
              pilgrimIdsNeedingTripLinks.push({ pilgrimId: existingPilgrim.id, rowNumber, row });
            } else {
              // Check if update is needed
              if (
                row.booking_number ||
                row.co_bookers_together !== undefined ||
                row.room_type_booked
              ) {
                tripLinksNeedingUpdates.push({
                  linkId: existingLink.id,
                  pilgrimId: existingPilgrim.id,
                  rowNumber,
                  row,
                });
              }
              // Remove from createdPilgrimIds if already linked (don't reassign to groups)
              // Will be handled later
            }
          }
        }
      }

      console.log(`📊 Categorization complete:`);
      console.log(`  - ${emailsNeedingAuthUsers.length} need auth users`);
      console.log(`  - ${authUserIdsNeedingUserRecords.length} need user records`);
      console.log(`  - ${authUserIdsNeedingPilgrimRecords.length} need pilgrim records`);
      console.log(`  - ${pilgrimIdsNeedingTripLinks.length} need trip links`);
      console.log(`  - ${tripLinksNeedingUpdates.length} need updates`);

      // Step 4: Create auth users in parallel batches (max 5 at a time)
      const authUsersStart = Date.now();
      console.log('🔐 Step 4: Creating auth users...');
      const BATCH_SIZE = 5;

      // Cache for listUsers() results (to avoid calling it multiple times)
      let cachedAuthUsersList: any[] | null = null;
      const getAuthUserByEmail = async (email: string) => {
        if (!cachedAuthUsersList) {
          console.log(`📥 Fetching auth users list for duplicate check...`);
          const { data: allUsers } = await supabaseAdmin.auth.admin.listUsers();
          cachedAuthUsersList = allUsers?.users || [];
        }
        return cachedAuthUsersList.find((u) => u.email === email);
      };

      for (let i = 0; i < emailsNeedingAuthUsers.length; i += BATCH_SIZE) {
        const batch = emailsNeedingAuthUsers.slice(i, i + BATCH_SIZE);
        const batchStart = Date.now();
        console.log(
          `Creating auth users batch ${Math.floor(i / BATCH_SIZE) + 1} (${batch.length} users)...`,
        );

        const authUserPromises = batch.map(async ({ email, rowNumber }) => {
          try {
            const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
              email,
              password: 'TempPassword123!',
              email_confirm: true,
            });

            if (authError) {
              // Check if user already exists (duplicate email error)
              if (
                authError.message.includes('already exists') ||
                authError.message.includes('already registered')
              ) {
                // User exists, we need to find their ID
                // Use cached listUsers() result to avoid multiple calls
                console.log(`⚠️ User ${email} already exists, looking up ID...`);
                const existingUser = await getAuthUserByEmail(email);
                if (existingUser) {
                  emailToAuthUserId.set(email.toLowerCase(), existingUser.id);
                  return { email, authUserId: existingUser.id, rowNumber, wasNew: false };
                } else {
                  throw new Error(`User ${email} exists but could not be found`);
                }
              }
              throw new Error(`Auth error for ${email}: ${authError.message}`);
            }

            const authUserId = authUser.user.id;
            createdAuthUserIds.push(authUserId);
            emailToAuthUserId.set(email.toLowerCase(), authUserId);

            // Update categorization for this email
            const userRecord = authUserIdsNeedingUserRecords.find((u) => u.email === email);
            if (userRecord) {
              userRecord.authUserId = authUserId;
            }

            const pilgrimRecord = authUserIdsNeedingPilgrimRecords.find((p) => p.email === email);
            if (pilgrimRecord) {
              pilgrimRecord.authUserId = authUserId;
            }

            return { email, authUserId, rowNumber, wasNew: true };
          } catch (error) {
            throw new Error(
              `Failed to create auth user for ${email} (row ${rowNumber}): ${error instanceof Error ? error.message : 'Unknown error'}`,
            );
          }
        });

        const authResults = await Promise.all(authUserPromises);
        const batchTime = Date.now() - batchStart;
        console.log(`✅ Created ${authResults.length} auth users in ${batchTime}ms`);
      }
      const authUsersTime = Date.now() - authUsersStart;
      console.log(`⏱️ Total auth user creation took ${authUsersTime}ms`);

      // Step 5: Batch create user records
      const userRecordsStart = Date.now();
      console.log('👤 Step 5: Creating user records...');
      // Include newly created auth users in the user records check
      for (const { email, rowNumber, row: rowData } of emailsNeedingAuthUsers) {
        const emailLower = email.toLowerCase();
        const authUserId = emailToAuthUserId.get(emailLower);
        if (authUserId && !usersByEmail.has(emailLower)) {
          // This is a newly created auth user, add to user records list if not already there
          const existing = authUserIdsNeedingUserRecords.find(
            (u) => u.email.toLowerCase() === emailLower,
          );
          if (!existing) {
            authUserIdsNeedingUserRecords.push({ authUserId, email, rowNumber, row: rowData });
          }
        }
      }

      if (authUserIdsNeedingUserRecords.length > 0) {
        const userRecordsToCreate = authUserIdsNeedingUserRecords.map(
          ({ authUserId, email, row }) => ({
            auth_user_id: authUserId,
            email,
            voornaam: row.voornaam,
            achternaam: row.achternaam,
            role: ['pilgrim'],
            organisatie_id: organisatieId,
            status: 'actief',
            created_by: createdBy || null,
          }),
        );

        const { data: newUsers, error: userBatchError } = await supabaseAdmin
          .from('users')
          .insert(userRecordsToCreate)
          .select('id, auth_user_id, email');

        if (userBatchError) {
          // Check for duplicate email error and provide user-friendly message
          if (
            userBatchError.code === '23505' ||
            userBatchError.message.includes('unique_user_email_per_org') ||
            userBatchError.message.includes('duplicate key') ||
            userBatchError.message.includes('unique constraint')
          ) {
            throw new Error(
              `Een of meer e-mailadressen zijn al in gebruik binnen jouw organisatie. Controleer de Excel file en gebruik unieke e-mailadressen.`,
            );
          }

          throw new Error(`Batch user creation error: ${userBatchError.message}`);
        }

        if (newUsers) {
          for (const user of newUsers) {
            createdUserIds.push(user.id);
            if (user.email) {
              usersByEmail.set(user.email.toLowerCase(), {
                id: user.id,
                auth_user_id: user.auth_user_id,
              });
            }
          }
          const userRecordsTime = Date.now() - userRecordsStart;
          console.log(`✅ Created ${newUsers.length} user records in ${userRecordsTime}ms`);
        }
      }

      // Step 6: Batch create pilgrim records
      const pilgrimRecordsStart = Date.now();
      console.log('🕌 Step 6: Creating pilgrim records...');
      // Include newly created auth users in the pilgrim records check
      for (const { email, rowNumber, row: rowData } of emailsNeedingAuthUsers) {
        const emailLower = email.toLowerCase();
        const authUserId = emailToAuthUserId.get(emailLower);
        if (authUserId && !pilgrimsByAuthUserId.has(authUserId)) {
          // This is a newly created auth user, add to pilgrim records list if not already there
          const existing = authUserIdsNeedingPilgrimRecords.find(
            (p) => p.email.toLowerCase() === emailLower,
          );
          if (!existing) {
            authUserIdsNeedingPilgrimRecords.push({ authUserId, email, rowNumber, row: rowData });
          }
        }
      }

      if (authUserIdsNeedingPilgrimRecords.length > 0) {
        const pilgrimRecordsToCreate = authUserIdsNeedingPilgrimRecords.map(
          ({ authUserId, row }) => ({
            auth_user_id: authUserId,
            voornaam: row.voornaam,
            achternaam: row.achternaam,
            geboortedatum: excelDateToJSDate(row.geboortedatum),
            nationaliteit: row.nationaliteit || null,
            geslacht: row.geslacht ? row.geslacht.toLowerCase() : null,
            voorkeurstaal: row.voorkeurstaal || null,
            email: row.email,
            mobiel: row.mobiel || null,
            adres: row.adres || null,
            postcode: row.postcode || null,
            woonplaats: row.woonplaats || null,
            noodcontact_relatie: row.noodcontact_relatie || null,
            noodcontact_naam: row.noodcontact_naam || null,
            noodcontact_mobiel: row.noodcontact_mobiel || null,
            paspoortnummer: row.paspoortnummer || null,
            paspoort_vervaldatum: excelDateToJSDate(row.paspoort_vervaldatum),
            visum_status: row.visum_status || null,
            visum_vervaldatum: excelDateToJSDate(row.visum_vervaldatum),
            medische_aandoeningen: row.medische_aandoeningen || null,
            rolstoel: normalizeBoolean(row.rolstoel),
            organisatie_id: organisatieId,
          }),
        );

        const { data: newPilgrims, error: pilgrimBatchError } = await supabaseAdmin
          .from('pilgrims')
          .insert(pilgrimRecordsToCreate)
          .select('id, auth_user_id, email');

        if (pilgrimBatchError) {
          // Check for duplicate email error and provide user-friendly message
          if (
            pilgrimBatchError.code === '23505' ||
            pilgrimBatchError.message.includes('unique_pilgrim_email_per_org') ||
            pilgrimBatchError.message.includes('duplicate key') ||
            pilgrimBatchError.message.includes('unique constraint')
          ) {
            throw new Error(
              `Een of meer e-mailadressen zijn al in gebruik binnen jouw organisatie. Controleer de Excel file en gebruik unieke e-mailadressen.`,
            );
          }

          throw new Error(`Batch pilgrim creation error: ${pilgrimBatchError.message}`);
        }

        if (newPilgrims) {
          for (const pilgrim of newPilgrims) {
            createdPilgrimIds.push(pilgrim.id);
            if (pilgrim.email) {
              emailToPilgrimId.set(pilgrim.email.toLowerCase(), pilgrim.id);
            }
            if (pilgrim.auth_user_id) {
              pilgrimsByAuthUserId.set(pilgrim.auth_user_id, {
                id: pilgrim.id,
                auth_user_id: pilgrim.auth_user_id,
              });
            }
          }
          const pilgrimRecordsTime = Date.now() - pilgrimRecordsStart;
          console.log(
            `✅ Created ${newPilgrims.length} pilgrim records in ${pilgrimRecordsTime}ms`,
          );
        }
      }

      // Step 7: Batch create trip_pilgrim links
      const tripLinksStart = Date.now();
      console.log('🔗 Step 7: Creating trip links...');

      // Get all pilgrim IDs that need links (including newly created)
      const pilgrimIdsForLinks: Array<{ pilgrimId: string; rowNumber: number; row: any }> = [];
      for (const { row, rowNumber } of validatedRows) {
        const emailLower = row.email.toLowerCase();
        const authUserId = emailToAuthUserId.get(emailLower);
        if (!authUserId) {continue;}

        const pilgrimId =
          emailToPilgrimId.get(emailLower) || pilgrimsByAuthUserId.get(authUserId)?.id;
        if (!pilgrimId) {continue;}

        const existingLink = tripLinksByPilgrimId.get(pilgrimId);
        if (!existingLink) {
          pilgrimIdsForLinks.push({ pilgrimId, rowNumber, row });
        }
      }

      if (pilgrimIdsForLinks.length > 0) {
        const linksToCreate = pilgrimIdsForLinks.map(({ pilgrimId, row }) => ({
          trip_id: tripId,
          pilgrim_id: pilgrimId,
          booking_number: row.booking_number || null,
          co_bookers_together: normalizeBoolean(row.co_bookers_together),
          room_type_booked: row.room_type_booked || null,
        }));

        const { data: newLinks, error: linkBatchError } = await supabaseAdmin
          .from('trip_pilgrims')
          .insert(linksToCreate)
          .select('id, pilgrim_id');

        if (linkBatchError) {
          throw new Error(`Batch link creation error: ${linkBatchError.message}`);
        }

        if (newLinks) {
          for (const link of newLinks) {
            createdLinkIds.push(link.id);
            tripLinksByPilgrimId.set(link.pilgrim_id, { id: link.id, pilgrim_id: link.pilgrim_id });
            // Add to createdPilgrimIds for group assignment
            if (!createdPilgrimIds.includes(link.pilgrim_id)) {
              createdPilgrimIds.push(link.pilgrim_id);
            }
          }
          const tripLinksTime = Date.now() - tripLinksStart;
          console.log(`✅ Created ${newLinks.length} trip links in ${tripLinksTime}ms`);

          // Update pilgrim status based on trip window
          console.log('🔄 Updating pilgrim status based on trip windows...');
          const statusUpdateStart = Date.now();
          for (const link of newLinks) {
            try {
              // Get user_id for this pilgrim via pilgrims table
              const { data: pilgrimData } = await supabaseAdmin
                .from('pilgrims')
                .select('auth_user_id')
                .eq('id', link.pilgrim_id)
                .single();

              if (pilgrimData?.auth_user_id) {
                // Get user record to find user_id
                const { data: userRecord } = await supabaseAdmin
                  .from('users')
                  .select('id')
                  .eq('auth_user_id', pilgrimData.auth_user_id)
                  .eq('organisatie_id', organisatieId)
                  .single();

                if (userRecord?.id) {
                  // Call database function to update status
                  const { error: statusError } = await supabaseAdmin.rpc(
                    'update_pilgrim_status_for_user',
                    {
                      p_user_id: userRecord.id,
                      p_organisatie_id: organisatieId,
                    },
                  );

                  if (statusError) {
                    console.warn(
                      `⚠️ Warning: Could not update status for pilgrim ${link.pilgrim_id}: ${statusError.message}`,
                    );
                  }
                }
              }
            } catch (error) {
              console.warn(
                `⚠️ Warning: Error updating status for pilgrim ${link.pilgrim_id}:`,
                error,
              );
            }
          }
          const statusUpdateTime = Date.now() - statusUpdateStart;
          console.log(`✅ Updated status for ${newLinks.length} pilgrims in ${statusUpdateTime}ms`);
        }
      }

      // Step 8: Batch update existing trip links
      const updatesStart = Date.now();
      console.log('🔄 Step 8: Updating existing trip links...');
      for (const { linkId, row } of tripLinksNeedingUpdates) {
        const updateData: any = {};
        if (row.booking_number) {updateData.booking_number = row.booking_number;}
        if (row.co_bookers_together !== undefined)
          {updateData.co_bookers_together = normalizeBoolean(row.co_bookers_together);}
        if (row.room_type_booked) {updateData.room_type_booked = row.room_type_booked;}

        const { error: updateError } = await supabaseAdmin
          .from('trip_pilgrims')
          .update(updateData)
          .eq('id', linkId);

        if (updateError) {
          console.warn(`⚠️ Warning: Could not update trip link ${linkId}: ${updateError.message}`);
        }
      }
      if (tripLinksNeedingUpdates.length > 0) {
        const updatesTime = Date.now() - updatesStart;
        console.log(`✅ Updated ${tripLinksNeedingUpdates.length} trip links in ${updatesTime}ms`);
      }

      // Build success results
      for (const { row, rowNumber } of validatedRows) {
        results.success.push({
          row: rowNumber,
          name: `${row.voornaam} ${row.achternaam}`,
          email: row.email,
        });
      }

      // Remove already-linked pilgrims from createdPilgrimIds (don't reassign to groups)
      for (const { row } of validatedRows) {
        const emailLower = row.email.toLowerCase();
        const authUserId = emailToAuthUserId.get(emailLower);
        if (!authUserId) {continue;}

        const pilgrimId =
          emailToPilgrimId.get(emailLower) || pilgrimsByAuthUserId.get(authUserId)?.id;
        if (!pilgrimId) {continue;}

        const existingLink = tripLinksByPilgrimId.get(pilgrimId);
        if (existingLink && !createdLinkIds.includes(existingLink.id)) {
          // This pilgrim was already linked before import
          const index = createdPilgrimIds.indexOf(pilgrimId);
          if (index > -1) {
            createdPilgrimIds.splice(index, 1);
          }
        }
      }

      // If we get here, all rows processed successfully
      const importTime = Date.now() - startTime;
      console.log(`\n✅ All pilgrims imported successfully in ${importTime}ms!`);
      console.log('📊 Import results:', results);

      // Auto-assign pilgrims to groups
      const groupAssignmentStart = Date.now();
      console.log('\n🏷️ Auto-assigning pilgrims to groups...');

      // Get trip details to find the assigned guide, organization, and trip-specific settings
      const { data: tripData } = await supabaseAdmin
        .from('trips')
        .select('begeleider_id, organisatie_id, max_groepsgrootte')
        .eq('id', tripId)
        .single();

      // Get max group size - prioritize trip-specific setting over organization default
      let maxGroupSize = 15; // Default fallback
      if (tripData?.max_groepsgrootte) {
        maxGroupSize = tripData.max_groepsgrootte;
        console.log(`📊 Using trip-specific max group size: ${maxGroupSize}`);
      } else if (tripData?.organisatie_id) {
        try {
          maxGroupSize = await tripSettingsService.getMaxGroepsgrootte(tripData.organisatie_id);
          console.log(`📊 Using organization default max group size: ${maxGroupSize}`);
        } catch (settingsError) {
          console.log('⚠️ Could not get trip settings, using default group size:', settingsError);
        }
      }

      // Get all pilgrims linked to this trip for group assignment
      const { data: allTripPilgrims } = await supabaseAdmin
        .from('trip_pilgrims')
        .select('pilgrim_id')
        .eq('trip_id', tripId);

      let groupAssignments: any[] = [];
      if (allTripPilgrims && allTripPilgrims.length > 0) {
        const allPilgrimIds = allTripPilgrims.map((tp) => tp.pilgrim_id);
        console.log(`📊 Found ${allPilgrimIds.length} total pilgrims linked to trip`);

        groupAssignments = await groupService.autoAssignPilgrimsWithBookingLogic(
          tripId,
          allPilgrimIds,
          maxGroupSize,
          true,
        );
        console.log(`✅ Auto-assigned ${groupAssignments.length} pilgrims to groups`);
      } else {
        console.log(`ℹ️ No pilgrims found linked to this trip`);
      }

      // Calculate group assignment time (always, even if no assignment happened)
      const groupAssignmentTime = Date.now() - groupAssignmentStart;

      // Assign guide to first group if available
      if (tripData?.begeleider_id) {
        const groups = await groupService.getByTripId(tripId, true);
        if (groups.length > 0) {
          await groupService.update(groups[0].id, { guide_id: tripData.begeleider_id }, true);
          console.log(`✅ Assigned guide to ${groups[0].group_name}`);
        }
      }

      const totalTime = Date.now() - startTime;
      console.log(`\n⏱️ TOTAL IMPORT TIME: ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s)`);

      return NextResponse.json({
        success: true,
        results,
        message: `${results.success.length} pelgrims succesvol geïmporteerd en toegewezen aan groepen`,
        timing: {
          total: totalTime,
          import: importTime,
          groupAssignment: groupAssignmentTime,
        },
      });
    } catch (error) {
      // ROLLBACK: Delete all created records
      console.error('\n❌ Import failed, rolling back all changes...');
      console.error('Error:', error);

      // Delete trip_pilgrims links
      if (createdLinkIds.length > 0) {
        console.log(`🔙 Deleting ${createdLinkIds.length} trip links...`);
        await supabaseAdmin.from('trip_pilgrims').delete().in('id', createdLinkIds);
      }

      // Delete pilgrims
      if (createdPilgrimIds.length > 0) {
        console.log(`🔙 Deleting ${createdPilgrimIds.length} pilgrims...`);
        await supabaseAdmin.from('pilgrims').delete().in('id', createdPilgrimIds);
      }

      // Delete users
      if (createdUserIds.length > 0) {
        console.log(`🔙 Deleting ${createdUserIds.length} users...`);
        await supabaseAdmin.from('users').delete().in('id', createdUserIds);
      }

      // Delete auth users
      if (createdAuthUserIds.length > 0) {
        console.log(`🔙 Deleting ${createdAuthUserIds.length} auth users...`);
        for (const authUserId of createdAuthUserIds) {
          await supabaseAdmin.auth.admin.deleteUser(authUserId);
        }
      }

      console.log('✅ Rollback complete');

      return NextResponse.json(
        {
          error: error instanceof Error ? error.message : 'Import mislukt',
          details: 'Alle wijzigingen zijn teruggedraaid',
        },
        { status: 500 },
      );
    }
  } catch (error) {
    console.error('❌ Import error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Er is een fout opgetreden bij het importeren',
      },
      { status: 500 },
    );
  }
}
