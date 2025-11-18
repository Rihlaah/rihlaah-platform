import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Beveiliging: check API key
const CRON_SECRET = process.env.CRON_SECRET

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

export async function GET(req: NextRequest) {
  const startTime = Date.now()
  
  try {
    // Check API key (indien geconfigureerd) OF Vercel Cron header
    const authHeader = req.headers.get('authorization')
    const vercelCronHeader = req.headers.get('x-vercel-cron')
    
    // Vercel Cron voegt automatisch x-vercel-cron header toe
    const isVercelCron = vercelCronHeader === '1'
    
    if (CRON_SECRET) {
      // Als CRON_SECRET is geconfigureerd, check deze OF Vercel Cron header
      if (!isVercelCron && (!authHeader || authHeader !== `Bearer ${CRON_SECRET}`)) {
        console.error('[Cronjob] Unauthorized: Invalid or missing API key')
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
    } else {
      // Als CRON_SECRET niet is geconfigureerd, accepteer alleen Vercel Cron
      if (!isVercelCron) {
        console.warn('[Cronjob] WARNING: CRON_SECRET not configured and no Vercel Cron header - endpoint is publicly accessible')
        // Optioneel: uncomment de volgende regel om te blokkeren zonder Vercel Cron
        // return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
    }

    // Gebruik Europe/Amsterdam tijdzone
    const now = new Date()
    const currentDateLocal = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Amsterdam' }))
    const currentDateString = currentDateLocal.toISOString().split('T')[0]

    console.log(`[Cronjob] Starting pilgrim status update for date: ${currentDateString} (${currentDateLocal.toISOString()})`)

    // Haal alle actieve organisaties op
    const { data: organisaties, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam')
      .eq('status', 'actief')

    if (orgError) {
      console.error('[Cronjob] Error fetching organisaties:', orgError)
      throw orgError
    }

    if (!organisaties || organisaties.length === 0) {
      console.log('[Cronjob] No active organisations found')
      return NextResponse.json({
        success: true,
        date: currentDateString,
        totalUpdated: 0,
        updates: [],
        message: 'No active organisations found'
      })
    }

    console.log(`[Cronjob] Processing ${organisaties.length} active organisations`)

    let totalUpdated = 0
    const updates: Array<{
      user_id: string
      organisatie_id: string
      oude_status: string
      nieuwe_status: string
    }> = []
    const errors: Array<{
      organisatie_id: string
      error: string
    }> = []

    // Verwerk elke organisatie
    for (const org of organisaties) {
      try {
        console.log(`[Cronjob] Processing organisatie: ${org.bedrijfsnaam || org.id}`)

        // Roep database functie aan om pelgrims te vinden die update nodig hebben
        const { data: pelgrims, error: pelgrimsError } = await supabaseAdmin.rpc(
          'get_pilgrims_with_trip_windows',
          {
            p_organisatie_id: org.id,
            p_current_date: currentDateString
          }
        )

        if (pelgrimsError) {
          console.error(`[Cronjob] Error for org ${org.id}:`, pelgrimsError)
          errors.push({
            organisatie_id: org.id,
            error: pelgrimsError.message
          })
          continue
        }

        if (!pelgrims || pelgrims.length === 0) {
          console.log(`[Cronjob] No pilgrims need update for org ${org.id}`)
          continue
        }

        console.log(`[Cronjob] Found ${pelgrims.length} pilgrims needing update for org ${org.id}`)

        // Update status voor elke pelgrim
        for (const pelgrim of pelgrims) {
          try {
            if (pelgrim.huidige_status !== pelgrim.moet_actief_zijn_status) {
              // Update user status
              const { error: updateError } = await supabaseAdmin
                .from('users')
                .update({
                  status: pelgrim.moet_actief_zijn_status,
                  updated_at: new Date().toISOString()
                })
                .eq('id', pelgrim.user_id)
                .eq('organisatie_id', org.id)

              if (updateError) {
                console.error(`[Cronjob] Update error for user ${pelgrim.user_id}:`, updateError)
                errors.push({
                  organisatie_id: org.id,
                  error: `Update failed for user ${pelgrim.user_id}: ${updateError.message}`
                })
                continue
              }

              // Log update
              const { error: logError } = await supabaseAdmin
                .from('pilgrim_status_updates_log')
                .insert({
                  user_id: pelgrim.user_id,
                  organisatie_id: org.id,
                  oude_status: pelgrim.huidige_status,
                  nieuwe_status: pelgrim.moet_actief_zijn_status,
                  reden: `Cronjob update voor datum ${currentDateString}`,
                  update_type: 'cronjob'
                })

              if (logError) {
                console.error(`[Cronjob] Logging error for user ${pelgrim.user_id}:`, logError)
                // Don't fail the update if logging fails
              }

              totalUpdated++
              updates.push({
                user_id: pelgrim.user_id,
                organisatie_id: org.id,
                oude_status: pelgrim.huidige_status,
                nieuwe_status: pelgrim.moet_actief_zijn_status
              })

              console.log(`[Cronjob] Updated user ${pelgrim.user_id}: ${pelgrim.huidige_status} → ${pelgrim.moet_actief_zijn_status}`)
            }
          } catch (userError) {
            console.error(`[Cronjob] Exception updating user ${pelgrim.user_id}:`, userError)
            errors.push({
              organisatie_id: org.id,
              error: `Exception for user ${pelgrim.user_id}: ${userError instanceof Error ? userError.message : 'Unknown error'}`
            })
          }
        }
      } catch (orgError) {
        console.error(`[Cronjob] Exception processing org ${org.id}:`, orgError)
        errors.push({
          organisatie_id: org.id,
          error: orgError instanceof Error ? orgError.message : 'Unknown error'
        })
      }
    }

    const duration = Date.now() - startTime
    console.log(`[Cronjob] Completed in ${duration}ms. Updated ${totalUpdated} pilgrims. Errors: ${errors.length}`)

    return NextResponse.json({
      success: true,
      date: currentDateString,
      totalUpdated,
      totalOrganisations: organisaties.length,
      updates: updates.slice(0, 50), // Eerste 50 voor logging
      errors: errors.slice(0, 20), // Eerste 20 errors
      duration: `${duration}ms`
    })
  } catch (error) {
    const duration = Date.now() - startTime
    console.error('[Cronjob] Fatal error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
        duration: `${duration}ms`
      },
      { status: 500 }
    )
  }
}

