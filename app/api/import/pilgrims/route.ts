import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string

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
    // Already a string, validate format YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(excelDate)) {
      return excelDate
    }
    // Try to parse as date string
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

export async function POST(request: NextRequest) {
  try {
    console.log('📥 Pilgrim import API called')
    
    const formData = await request.formData()
    const file = formData.get('file') as File
    const tripId = formData.get('tripId') as string
    const organisatieId = formData.get('organisatieId') as string

    console.log('Form data:', { hasFile: !!file, fileName: file?.name, tripId, organisatieId })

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

    const results = {
      success: [] as any[],
      errors: [] as any[]
    }

    // Process each row
    for (let i = 0; i < data.length; i++) {
      const row: any = data[i]
      const rowNumber = i + 2 // +2 because Excel is 1-indexed and row 1 is headers

      try {
        console.log(`\n🔄 Processing row ${rowNumber}:`, row)

        // Validate required fields
        if (!row.voornaam || !row.achternaam || !row.email) {
          throw new Error('Voornaam, achternaam en email zijn verplicht')
        }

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
          console.log(`👤 Creating user record for: ${row.email}`)
          const { error: userError } = await supabaseAdmin
            .from('users')
            .insert({
              auth_user_id: authUserId,
              email: row.email,
              role: 'pilgrim',
              organisatie_id: organisatieId,
              status: 'actief' // Always lowercase for users table
            })

          if (userError) {
            throw new Error(`User record error: ${userError.message}`)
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
        } else {
          // Create pilgrim record
          console.log(`🕌 Creating pilgrim record...`)
          const pilgrimData = {
            auth_user_id: authUserId,
            voornaam: row.voornaam,
            achternaam: row.achternaam,
            geboortedatum: excelDateToJSDate(row.geboortedatum),
            nationaliteit: row.nationaliteit || null,
            geslacht: row.geslacht || null,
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
            accountstatus: 'Actief', // Must be 'Actief' or 'Inactief' with capital letter per database constraint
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
          const { error: linkError } = await supabaseAdmin
            .from('trip_pilgrims')
            .insert({
              trip_id: tripId,
              pilgrim_id: pilgrimId
            })

          if (linkError) {
            throw new Error(`Link error: ${linkError.message}`)
          }
          console.log(`✅ Linked to trip`)
        } else {
          console.log(`✅ Already linked to trip`)
        }

        results.success.push({
          row: rowNumber,
          name: `${row.voornaam} ${row.achternaam}`,
          email: row.email
        })

      } catch (error) {
        console.error(`❌ Error processing row ${rowNumber}:`, error)
        results.errors.push({
          row: rowNumber,
          name: row.voornaam && row.achternaam ? `${row.voornaam} ${row.achternaam}` : 'Onbekend',
          error: error instanceof Error ? error.message : 'Onbekende fout'
        })
      }
    }

    console.log('\n📊 Import results:', results)

    return NextResponse.json({
      success: true,
      results,
      message: `${results.success.length} pelgrims succesvol geïmporteerd, ${results.errors.length} fouten`
    })

  } catch (error) {
    console.error('❌ Import error:', error)
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Er is een fout opgetreden bij het importeren'
    }, { status: 500 })
  }
}

