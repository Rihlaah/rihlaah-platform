import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { createClient } from '@supabase/supabase-js'
import { groupService, tripSettingsService, userService } from '@/lib/database'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.error('❌ Missing Supabase environment variables')
  throw new Error('Supabase configuration missing')
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

// Helper function to convert Excel date to JS date
function excelDateToJSDate(excelDate: number | string): string | null {
  if (!excelDate) return null
  
  if (typeof excelDate === 'string') {
    // Check for YYYY-MM-DD format
    if (/^\d{4}-\d{2}-\d{2}$/.test(excelDate)) {
      return excelDate
    }
    
    // Check for DD-MM-YYYY format (common in European Excel)
    const ddmmyyyyMatch = excelDate.match(/^(\d{2})-(\d{2})-(\d{4})$/)
    if (ddmmyyyyMatch) {
      const [, day, month, year] = ddmmyyyyMatch
      return `${year}-${month}-${day}`
    }
    
    // Check for DD/MM/YYYY format
    const ddmmyyyySlashMatch = excelDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
    if (ddmmyyyySlashMatch) {
      const [, day, month, year] = ddmmyyyySlashMatch
      return `${year}-${month}-${day}`
    }
    
    // Try to parse as date string (for other formats)
    const parsed = new Date(excelDate)
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0]
    }
    
    return null
  }
  
  // Excel dates are number of days since 1900-01-01
  if (typeof excelDate === 'number' && excelDate > 0) {
    const date = new Date((excelDate - 25569) * 86400 * 1000)
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0]
    }
  }
  
  return null
}

// Helper function to normalize boolean values
function normalizeBoolean(value: any): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const lower = value.toLowerCase().trim()
    return lower === 'ja' || lower === 'yes' || lower === 'true' || lower === '1'
  }
  return false
}

export async function GET() {
  try {
    console.log('📥 Template download requested')
    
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
        accountstatus: 'Accountstatus',
        booking_number: 'Booking Number',
        co_bookers_together: 'Co-bookers Together',
        room_type_booked: 'Room Type Booked'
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
        accountstatus: 'active',
        booking_number: 'BOOK001',
        co_bookers_together: 'ja',
        room_type_booked: '2-persoons'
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
        accountstatus: 'active',
        booking_number: 'BOOK001',
        co_bookers_together: 'ja',
        room_type_booked: '2-persoons'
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
        accountstatus: 'active',
        booking_number: 'BOOK002',
        co_bookers_together: 'nee',
        room_type_booked: '3-persoons'
      }
    ]
    
    // Create workbook
    const workbook = XLSX.utils.book_new()
    const worksheet = XLSX.utils.json_to_sheet(templateData)
    
    // Set column widths
    const columnWidths = [
      { wch: 12 }, // voornaam
      { wch: 15 }, // achternaam
      { wch: 12 }, // geboortedatum
      { wch: 12 }, // nationaliteit
      { wch: 8 },  // geslacht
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
      { wch: 8 },  // rolstoel
      { wch: 12 }, // accountstatus
      { wch: 15 }, // booking_number
      { wch: 18 }, // co_bookers_together
      { wch: 15 }  // room_type_booked
    ]
    worksheet['!cols'] = columnWidths
    
    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pelgrims')
    
    // Generate Excel file buffer
    const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
    
    // Return file as response
    return new NextResponse(excelBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="pelgrims-import-template.xlsx"',
        'Content-Length': excelBuffer.length.toString()
      }
    })
    
  } catch (error) {
    console.error('❌ Template generation error:', error)
    return NextResponse.json({
      error: 'Kon template niet genereren'
    }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log('📥 Pilgrim import API called')
    
    const formData = await request.formData()
    const file = formData.get('file') as File
    const tripId = formData.get('tripId') as string
    const organisatieId = formData.get('organisatieId') as string
    const createdByUserId = formData.get('createdByUserId') as string | null

    console.log('Form data:', { hasFile: !!file, fileName: file?.name, tripId, organisatieId, createdByUserId })
    
    // Get current user ID if not provided
    let createdBy: string | null = null
    if (createdByUserId) {
      createdBy = createdByUserId
    } else {
      // Try to get from authorization header
      const authHeader = request.headers.get('authorization')
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const accessToken = authHeader.substring(7)
        const supabase = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        )
        const { data: { user } } = await supabase.auth.getUser(accessToken)
        if (user) {
          const dbUser = await userService.getById(user.id)
          if (dbUser) {
            createdBy = dbUser.id
          }
        }
      }
    }
    
    console.log('Import created by user ID:', createdBy)

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 })
    }

    if (!tripId || !organisatieId) {
      return NextResponse.json({ error: 'Trip ID en Organisatie ID zijn verplicht' }, { status: 400 })
    }

    // Validate file type
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      return NextResponse.json({ 
        error: 'Alleen Excel bestanden (.xlsx, .xls) zijn toegestaan' 
      }, { status: 400 })
    }

    // Read file
    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Parse Excel
    console.log('📊 Parsing Excel file...')
    const workbook = XLSX.read(buffer, { type: 'buffer' })
    const sheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[sheetName]
    const data = XLSX.utils.sheet_to_json(worksheet)

    console.log(`📋 Found ${data.length} rows`)

    if (data.length === 0) {
      return NextResponse.json({ 
        error: 'Het bestand bevat geen data' 
      }, { status: 400 })
    }

    // First pass: Validate ALL rows before making any database changes
    console.log('🔍 Step 1: Validating all rows...')
    const validatedRows: any[] = []
    
    for (let i = 0; i < data.length; i++) {
      const row: any = data[i]
      const rowNumber = i + 2
      
      // Validate required fields
      if (!row.voornaam || !row.achternaam || !row.email) {
        return NextResponse.json({
          error: `Rij ${rowNumber}: Voornaam, achternaam en email zijn verplicht`,
          row: rowNumber
        }, { status: 400 })
      }
      
      // Validate email format
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
        return NextResponse.json({
          error: `Rij ${rowNumber}: Ongeldig e-mailadres`,
          row: rowNumber
        }, { status: 400 })
      }
      
      validatedRows.push({ row, rowNumber })
    }
    
    console.log(`✅ All ${validatedRows.length} rows validated successfully`)
    
    // Second pass: Process all rows (will rollback on any error)
    console.log('💾 Step 2: Importing all pilgrims...')
    const results = {
      success: [] as any[],
      errors: [] as any[]
    }
    
    const createdAuthUserIds: string[] = []
    const createdUserIds: string[] = []
    const createdPilgrimIds: string[] = []
    const createdLinkIds: string[] = []

    try {
      for (const { row, rowNumber } of validatedRows) {
        console.log(`\n🔄 Processing row ${rowNumber}:`, row)

        // Check if user already exists
        const { data: existingAuthUser } = await supabaseAdmin.auth.admin.listUsers()
        const userExists = existingAuthUser.users.find(u => u.email === row.email)

        let authUserId: string

        if (userExists) {
          console.log(`✅ User already exists: ${row.email}`)
          authUserId = userExists.id
        } else {
          // Create auth user
          console.log(`🔐 Creating auth user: ${row.email}`)
          const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: row.email,
            password: 'TempPassword123!',
            email_confirm: true
          })

          if (authError) {
            throw new Error(`Auth error: ${authError.message}`)
          }

          authUserId = authUser.user.id
          createdAuthUserIds.push(authUserId)
          console.log(`✅ Auth user created: ${authUserId}`)
        }

        // Check if user record exists in public.users
        const { data: existingUser } = await supabaseAdmin
          .from('users')
          .select('*')
          .eq('auth_user_id', authUserId)
          .single()

        if (!existingUser) {
          // Create user record
          // Note: voornaam and achternaam are synced from pilgrims table via database triggers,
          // but we set them here as initial values for consistency
          console.log(`👤 Creating user record for: ${row.email}`)
          const { data: newUser, error: userError } = await supabaseAdmin
            .from('users')
            .insert({
              auth_user_id: authUserId,
              email: row.email,
              voornaam: row.voornaam,
              achternaam: row.achternaam,
              role: 'pilgrim',
              organisatie_id: organisatieId,
              status: 'actief', // Always lowercase for users table
              created_by: createdBy || null
            })
            .select()
            .single()

          if (userError) {
            throw new Error(`User record error: ${userError.message}`)
          }
          if (newUser) {
            createdUserIds.push(newUser.id)
          }
          console.log(`✅ User record created`)
        }

        // Check if pilgrim record exists
        const { data: existingPilgrim } = await supabaseAdmin
          .from('pilgrims')
          .select('*')
          .eq('auth_user_id', authUserId)
          .single()

        let pilgrimId: string

        if (existingPilgrim) {
          console.log(`✅ Pilgrim already exists: ${existingPilgrim.id}`)
          pilgrimId = existingPilgrim.id
          // Add to createdPilgrimIds for group assignment
          createdPilgrimIds.push(pilgrimId)
        } else {
          // Create pilgrim record
          console.log(`🕌 Creating pilgrim record...`)
          const pilgrimData = {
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
            // Normalize accountstatus from Excel: accept 'active', 'inactive', 'Actief', 'Inactief' and convert to lowercase English
            accountstatus: (() => {
              const status = (row.accountstatus || 'active').toString().toLowerCase().trim()
              if (status === 'actief') return 'active'
              if (status === 'inactief') return 'inactive'
              if (status === 'active' || status === 'inactive') return status
              return 'active' // Default to 'active' if invalid value
            })(),
            organisatie_id: organisatieId
          }

          const { data: newPilgrim, error: pilgrimError } = await supabaseAdmin
            .from('pilgrims')
            .insert(pilgrimData)
            .select()
            .single()

          if (pilgrimError) {
            throw new Error(`Pilgrim record error: ${pilgrimError.message}`)
          }

          pilgrimId = newPilgrim.id
          createdPilgrimIds.push(pilgrimId)
          console.log(`✅ Pilgrim created: ${pilgrimId}`)
        }

        // Link pilgrim to trip
        console.log(`🔗 Linking pilgrim to trip...`)
        const { data: existingLink } = await supabaseAdmin
          .from('trip_pilgrims')
          .select('*')
          .eq('trip_id', tripId)
          .eq('pilgrim_id', pilgrimId)
          .single()

        if (!existingLink) {
          const { data: newLink, error: linkError } = await supabaseAdmin
            .from('trip_pilgrims')
            .insert({
              trip_id: tripId,
              pilgrim_id: pilgrimId,
              booking_number: row.booking_number || null,
              co_bookers_together: normalizeBoolean(row.co_bookers_together),
              room_type_booked: row.room_type_booked || null
            })
            .select()
            .single()

          if (linkError) {
            throw new Error(`Link error: ${linkError.message}`)
          }
          if (newLink) {
            createdLinkIds.push(newLink.id)
          }
          console.log(`✅ Linked to trip`)
          // Only add to createdPilgrimIds if this is a new link (new pilgrim to this trip)
          if (!createdPilgrimIds.includes(pilgrimId)) {
            createdPilgrimIds.push(pilgrimId)
          }
        } else {
          console.log(`✅ Already linked to trip`)
          
          // Update existing link with new room assignment fields if provided
          if (row.booking_number || row.co_bookers_together !== undefined || row.room_type_booked) {
            const updateData: any = {}
            if (row.booking_number) updateData.booking_number = row.booking_number
            if (row.co_bookers_together !== undefined) updateData.co_bookers_together = normalizeBoolean(row.co_bookers_together)
            if (row.room_type_booked) updateData.room_type_booked = row.room_type_booked
            
            const { error: updateError } = await supabaseAdmin
              .from('trip_pilgrims')
              .update(updateData)
              .eq('trip_id', tripId)
              .eq('pilgrim_id', pilgrimId)
            
            if (updateError) {
              console.warn(`⚠️ Warning: Could not update room assignment fields: ${updateError.message}`)
            } else {
              console.log(`✅ Updated room assignment fields`)
            }
          }
          
          // Remove from createdPilgrimIds if already linked (don't reassign to groups)
          const index = createdPilgrimIds.indexOf(pilgrimId)
          if (index > -1) {
            createdPilgrimIds.splice(index, 1)
          }
        }

        results.success.push({
          row: rowNumber,
          name: `${row.voornaam} ${row.achternaam}`,
          email: row.email
        })
      }
      
      // If we get here, all rows processed successfully
      console.log('\n✅ All pilgrims imported successfully!')
      console.log('📊 Import results:', results)

      // Auto-assign pilgrims to groups
      console.log('\n🏷️ Auto-assigning pilgrims to groups...')
      
      // Get trip details to find the assigned guide, organization, and trip-specific settings
      const { data: tripData } = await supabaseAdmin
        .from('trips')
        .select('begeleider_id, organisatie_id, max_groepsgrootte')
        .eq('id', tripId)
        .single()

      // Get max group size - prioritize trip-specific setting over organization default
      let maxGroupSize = 15 // Default fallback
      if (tripData?.max_groepsgrootte) {
        maxGroupSize = tripData.max_groepsgrootte
        console.log(`📊 Using trip-specific max group size: ${maxGroupSize}`)
      } else if (tripData?.organisatie_id) {
        try {
          maxGroupSize = await tripSettingsService.getMaxGroepsgrootte(tripData.organisatie_id)
          console.log(`📊 Using organization default max group size: ${maxGroupSize}`)
        } catch (settingsError) {
          console.log('⚠️ Could not get trip settings, using default group size:', settingsError)
        }
      }

      // Get all pilgrims linked to this trip for group assignment
      const { data: allTripPilgrims } = await supabaseAdmin
        .from('trip_pilgrims')
        .select('pilgrim_id')
        .eq('trip_id', tripId)

      if (allTripPilgrims && allTripPilgrims.length > 0) {
        const allPilgrimIds = allTripPilgrims.map(tp => tp.pilgrim_id)
        console.log(`📊 Found ${allPilgrimIds.length} total pilgrims linked to trip`)
        
        const groupAssignments = await groupService.autoAssignPilgrimsWithBookingLogic(tripId, allPilgrimIds, maxGroupSize, true)
        console.log(`✅ Auto-assigned ${groupAssignments.length} pilgrims to groups`)
      } else {
        console.log(`ℹ️ No pilgrims found linked to this trip`)
      }

      // Assign guide to first group if available
      if (tripData?.begeleider_id) {
        const groups = await groupService.getByTripId(tripId, true)
        if (groups.length > 0) {
          await groupService.update(groups[0].id, { guide_id: tripData.begeleider_id }, true)
          console.log(`✅ Assigned guide to ${groups[0].group_name}`)
        }
      }

      return NextResponse.json({
        success: true,
        results,
        message: `${results.success.length} pelgrims succesvol geïmporteerd en toegewezen aan groepen`
      })

    } catch (error) {
      // ROLLBACK: Delete all created records
      console.error('\n❌ Import failed, rolling back all changes...')
      console.error('Error:', error)
      
      // Delete trip_pilgrims links
      if (createdLinkIds.length > 0) {
        console.log(`🔙 Deleting ${createdLinkIds.length} trip links...`)
        await supabaseAdmin
          .from('trip_pilgrims')
          .delete()
          .in('id', createdLinkIds)
      }
      
      // Delete pilgrims
      if (createdPilgrimIds.length > 0) {
        console.log(`🔙 Deleting ${createdPilgrimIds.length} pilgrims...`)
        await supabaseAdmin
          .from('pilgrims')
          .delete()
          .in('id', createdPilgrimIds)
      }
      
      // Delete users
      if (createdUserIds.length > 0) {
        console.log(`🔙 Deleting ${createdUserIds.length} users...`)
        await supabaseAdmin
          .from('users')
          .delete()
          .in('id', createdUserIds)
      }
      
      // Delete auth users
      if (createdAuthUserIds.length > 0) {
        console.log(`🔙 Deleting ${createdAuthUserIds.length} auth users...`)
        for (const authUserId of createdAuthUserIds) {
          await supabaseAdmin.auth.admin.deleteUser(authUserId)
        }
      }
      
      console.log('✅ Rollback complete')
      
      return NextResponse.json({
        error: error instanceof Error ? error.message : 'Import mislukt',
        details: 'Alle wijzigingen zijn teruggedraaid'
      }, { status: 500 })
    }

  } catch (error) {
    console.error('❌ Import error:', error)
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Er is een fout opgetreden bij het importeren'
    }, { status: 500 })
  }
}

