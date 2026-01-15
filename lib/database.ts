import { supabase } from './supabaseClient'
import { createClient } from '@supabase/supabase-js'

// Create supabaseAdmin for server-side operations (only when needed)
export function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string
  
  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Supabase configuration missing')
  }
  
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  })
}
import type { 
  Organisatie, 
  Organisator, 
  Guide,
  Pilgrim,
  GuideDocument,
  GuideTravel,
  OrganisatieFormData, 
  OrganisatorFormData,
  GuideFormData,
  User, 
  UserWithOrganisatie,
  SubscriptionPlan,
  OrganizationSubscription,
  OrganizationSubscriptionWithDetails,
  SubscriptionPlanFormData,
  OrganizationSubscriptionFormData,
  OrganizationWithSubscription,
  Trip,
  TripFormData,
  TripFlight,
  TripAccommodation,
  TripTransport,
  TripWithDetails
} from './types'

// Organisatie functions
export const organisatieService = {
  // Get all organisaties
  async getAll() {
    console.log('Fetching organisaties from database...')
    const { data, error } = await supabase
      .from('organisaties')
      .select('*')
      .order('created_at', { ascending: false })
    
    console.log('Supabase response:', { data, error })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as Organisatie[]
  },

  // Get count of active organisaties
  async getActiveCount() {
    console.log('Fetching active organisaties count...')
    const { count, error } = await supabase
      .from('organisaties')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'actief')
    
    console.log('Active organisaties count:', { count, error })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return count || 0
  },

  // Get organization activity data by time period
  async getActivityData(periods: number = 7, periodType: 'day' | 'week' | 'month' | 'year' = 'week') {
    console.log('Getting organization activity data for', periods, periodType + 's...')
    
    const { data, error } = await supabase
      .from('organisaties')
      .select('created_at, status')
      .eq('status', 'actief')
      .order('created_at', { ascending: true })
    
    if (error) {
      console.error('Supabase error getting weekly activity data:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    // Calculate period data
    const periodData = []
    const now = new Date()
    
    // Helper function to get ISO week number
    const getWeekNumber = (date: Date) => {
      const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
      d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
      const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
      return weekNo
    }
    
    // Helper function to get month name
    const getMonthName = (monthIndex: number) => {
      const months = ['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec']
      return months[monthIndex]
    }
    
    for (let i = periods - 1; i >= 0; i--) {
      let periodStart: Date
      let periodEnd: Date
      let label: string
      
      if (periodType === 'day') {
        // Daily periods
        periodStart = new Date(now)
        periodStart.setDate(now.getDate() - i)
        periodStart.setHours(0, 0, 0, 0)
        
        periodEnd = new Date(periodStart)
        periodEnd.setHours(23, 59, 59, 999)
        
        label = `${periodStart.getDate()} ${getMonthName(periodStart.getMonth())}`
      } else if (periodType === 'week') {
        // Weekly periods
        const targetDate = new Date(now)
        targetDate.setDate(now.getDate() - (i * 7))
        
        const dayOfWeek = targetDate.getDay() || 7
        periodStart = new Date(targetDate)
        periodStart.setDate(targetDate.getDate() - dayOfWeek + 1)
        periodStart.setHours(0, 0, 0, 0)
        
        periodEnd = new Date(periodStart)
        periodEnd.setDate(periodStart.getDate() + 6)
        periodEnd.setHours(23, 59, 59, 999)
        
        label = `Week ${getWeekNumber(periodStart)}`
      } else if (periodType === 'month') {
        // Monthly periods
        periodStart = new Date(now.getFullYear(), now.getMonth() - i, 1)
        periodStart.setHours(0, 0, 0, 0)
        
        periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 0)
        periodEnd.setHours(23, 59, 59, 999)
        
        label = `${getMonthName(periodStart.getMonth())} ${periodStart.getFullYear()}`
      } else {
        // Yearly periods
        periodStart = new Date(now.getFullYear() - i, 0, 1)
        periodStart.setHours(0, 0, 0, 0)
        
        periodEnd = new Date(periodStart.getFullYear(), 11, 31)
        periodEnd.setHours(23, 59, 59, 999)
        
        label = `${periodStart.getFullYear()}`
      }
      
      // Count organizations created up to this period
      const countUpToThisPeriod = data.filter(org => {
        const createdAt = new Date(org.created_at)
        return createdAt <= periodEnd
      }).length
      
      periodData.push({
        week: label,
        count: countUpToThisPeriod,
        weekStart: periodStart.toISOString().split('T')[0],
        weekEnd: periodEnd.toISOString().split('T')[0]
      })
    }
    
    console.log(`Organization activity data (${periodType}):`, periodData)
    return periodData
  },

  // Get organisatie by ID
  async getById(id: string) {
    const { data, error } = await supabase
      .from('organisaties')
      .select('*')
      .eq('id', id)
      .single()
    
    if (error) throw error
    return data as Organisatie
  },

  // Create new organisatie
  async create(formData: OrganisatieFormData) {
    const organisatieData = {
      bedrijfsnaam: formData.bedrijfsnaam,
      adres: formData.adres,
      email: formData.email,
      postcode: formData.postcode,
      telefoon: formData.telefoon,
      plaats: formData.plaats,
      mobiel: formData.mobiel,
      status: formData.status as 'actief' | 'inactief' | 'pending',
      contact_voornaam: formData.contactVoornaam,
      contact_achternaam: formData.contactAchternaam,
      contact_mobiel: formData.contactMobiel,
      contact_email: formData.contactEmail,
      iban: formData.iban,
      btw_nummer: formData.btwNummer,
      facturatie_email: formData.facturatieEmail,
      kvk_nummer: formData.kvkNummer,
      abonnementsplan: formData.abonnementsplan || null
    }

    console.log('Inserting organisatie data:', organisatieData)
    
    const { data, error } = await supabase
      .from('organisaties')
      .insert(organisatieData)
      .select()
      .single()
    
    if (error) {
      console.error('Supabase error creating organisatie:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      })
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`)
    }
    
    console.log('Organisatie created successfully:', data)
    return data as Organisatie
  },

  // Update organisatie
  async update(id: string, formData: Partial<OrganisatieFormData>) {
    console.log('Updating organisatie with ID:', id)
    console.log('Update data:', formData)
    
    // Get current organisation status to check if it's changing to inactive
    const { data: currentOrg, error: fetchError } = await supabase
      .from('organisaties')
      .select('status')
      .eq('id', id)
      .single()
    
    if (fetchError) {
      console.error('Error fetching current organisation:', fetchError)
      throw new Error(`Database error: ${fetchError.message}`)
    }
    
    const currentStatus = currentOrg?.status as 'actief' | 'inactief' | 'pending' | undefined
    const newStatus = formData.status
    
    console.log('🔍 Status check:', { 
      currentStatus, 
      newStatus, 
      isChangingToInactive: newStatus === 'inactief' && currentStatus !== 'inactief'
    })
    
    // Handle status change TO inactive: deactivate all organisators
    if (newStatus === 'inactief' && currentStatus !== 'inactief') {
      console.log('🚨 Status wordt gewijzigd van', currentStatus, 'naar inactief - deactiveer alle organisatoren in public.users...')
      
      // Get all active organisators for this organisation
      const { data: activeOrganisators, error: fetchError } = await supabase
        .from('users')
        .select('id, voornaam, achternaam, email, status')
        .eq('organisatie_id', id)
        .contains('role', ['organisator'])
        .eq('status', 'actief') // Only get currently active ones
      
      if (fetchError) {
        console.error('❌ Error fetching active organisators:', fetchError)
        // Continue with organisation update even if this fails
      } else {
        console.log(`📋 Found ${activeOrganisators?.length || 0} active organisator(s) to deactivate`)
        
        if (activeOrganisators && activeOrganisators.length > 0) {
          // Update all active organisators to inactive in public.users
          const organisatorIds = activeOrganisators.map(org => org.id)
          const { error: updateError } = await supabase
            .from('users')
            .update({
              status: 'inactief',
              updated_at: new Date().toISOString()
            })
            .in('id', organisatorIds)
          
          if (updateError) {
            console.error('❌ Error deactivating organisators in public.users:', updateError)
            // Log error but continue with organisation update
            // User should be aware that organisators were not deactivated
            console.warn('⚠️ Warning: Organisation will be set to inactive but organisators could not be deactivated. Please check manually.')
          } else {
            console.log(`✅ Successfully deactivated ${activeOrganisators.length} organisator(s) in public.users:`)
            activeOrganisators.forEach(org => {
              console.log(`  - ${org.voornaam} ${org.achternaam} (${org.email}) - status gewijzigd naar inactief`)
            })
          }
        } else {
          console.log('ℹ️ No active organisators found - nothing to deactivate')
        }
      }
    } 
    // Handle status change TO active: check for active subscription first, then activate organisators
    else if (newStatus === 'actief') {
      // First check if organisation has an active subscription
      const hasActiveSubscription = await organizationSubscriptionService.hasActiveSubscription(id)
      
      if (!hasActiveSubscription) {
        console.error('❌ Cannot activate organisation: no active subscription found')
        throw new Error('NO_ACTIVE_SUBSCRIPTION')
      }
      
      // If status is changing from inactive to active, activate organisators
      if (currentStatus === 'inactief') {
        console.log('🚨 Status wordt gewijzigd van inactief naar actief - activeer organisatoren in public.users (met respect voor limiet)...')
        
        // Get subscription plan limits
        const limits = await subscriptionPlanService.getLimitsForOrganisatie(id)
      console.log('📊 Subscription plan limits:', limits)
      
      if (!limits) {
        console.warn('⚠️ Geen actief abonnementsplan gevonden - activeer geen organisatoren automatisch')
      } else {
        // Get current count of active organisators
        const currentActiveCount = await organisatorService.getActiveCountByOrganisatieId(id)
        console.log(`📊 Huidige aantal actieve organisatoren: ${currentActiveCount}`)
        
        // Determine max allowed (unlimited = -1 means activate all)
        const maxAllowed = limits.maxOrganisatoren === -1 
          ? Infinity 
          : limits.maxOrganisatoren
        
        console.log(`📊 Maximum toegestane organisatoren: ${maxAllowed === Infinity ? 'Onbeperkt' : maxAllowed}`)
        
        // Calculate how many we can activate
        const availableSlots = maxAllowed === Infinity 
          ? Infinity 
          : Math.max(0, maxAllowed - currentActiveCount)
        
        console.log(`📊 Beschikbare slots voor activering: ${availableSlots === Infinity ? 'Onbeperkt' : availableSlots}`)
        
        if (availableSlots > 0 || availableSlots === Infinity) {
          // Get all inactive organisators, ordered by created_at (oldest first - activate oldest first)
          const { data: inactiveOrganisators, error: fetchError } = await supabase
            .from('users')
            .select('id, voornaam, achternaam, email, created_at')
            .eq('organisatie_id', id)
            .contains('role', ['organisator'])
            .eq('status', 'inactief')
            .order('created_at', { ascending: true }) // Oldest first
          
          if (fetchError) {
            console.error('❌ Error fetching inactive organisators:', fetchError)
          } else {
            console.log(`📋 Found ${inactiveOrganisators?.length || 0} inactive organisator(s)`)
            
            if (inactiveOrganisators && inactiveOrganisators.length > 0) {
              // Determine how many to activate
              const toActivate = availableSlots === Infinity
                ? inactiveOrganisators
                : inactiveOrganisators.slice(0, availableSlots)
              
              console.log(`✅ Will activate ${toActivate.length} organisator(s) (within limit)`)
              
              if (toActivate.length > 0) {
                const organisatorIds = toActivate.map(org => org.id)
                const { error: updateError } = await supabase
                  .from('users')
                  .update({
                    status: 'actief',
                    updated_at: new Date().toISOString()
                  })
                  .in('id', organisatorIds)
                
                if (updateError) {
                  console.error('❌ Error activating organisators in public.users:', updateError)
                  console.warn('⚠️ Warning: Organisation will be set to active but organisators could not be activated. Please check manually.')
                } else {
                  console.log(`✅ Successfully activated ${toActivate.length} organisator(s) in public.users:`)
                  toActivate.forEach(org => {
                    console.log(`  - ${org.voornaam} ${org.achternaam} (${org.email}) - status gewijzigd naar actief`)
                  })
                  
                  // Check if there are organisators that couldn't be activated due to limit
                  if (inactiveOrganisators.length > toActivate.length) {
                    const remainingCount = inactiveOrganisators.length - toActivate.length
                    console.warn(`⚠️ ${remainingCount} organisator(s) blijft/blijven inactief omdat de limiet van ${maxAllowed} is bereikt`)
                  }
                }
              }
            } else {
              console.log('ℹ️ No inactive organisators found - nothing to activate')
            }
          }
        } else {
          console.log('ℹ️ Limiet is al bereikt - geen organisatoren geactiveerd')
        }
      }
      } else {
        console.log('ℹ️ Organisation is already active, skipping organisator activation')
      }
    } else {
      console.log('ℹ️ Status wijziging vereist geen actie op organisatoren:', {
        newStatus,
        currentStatus,
        reason: newStatus === currentStatus 
          ? 'Status wordt niet gewijzigd' 
          : 'Status wijziging vereist geen automatische actie op organisatoren'
      })
    }
    
    // Map form data to database column names
    const updateData = {
      bedrijfsnaam: formData.bedrijfsnaam,
      adres: formData.adres,
      email: formData.email,
      postcode: formData.postcode,
      telefoon: formData.telefoon,
      plaats: formData.plaats,
      mobiel: formData.mobiel,
      status: formData.status,
      contact_voornaam: formData.contactVoornaam,
      contact_achternaam: formData.contactAchternaam,
      contact_mobiel: formData.contactMobiel,
      contact_email: formData.contactEmail,
      iban: formData.iban,
      btw_nummer: formData.btwNummer,
      facturatie_email: formData.facturatieEmail,
      kvk_nummer: formData.kvkNummer,
      abonnementsplan: formData.abonnementsplan,
      updated_at: new Date().toISOString()
    }
    
    const { data, error } = await supabase
      .from('organisaties')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()
    
    console.log('Supabase update response:', { data, error })
    
    if (error) {
      console.error('Supabase update error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as Organisatie
  },

  // Ensure all organisators are inactive when organisation is inactive
  // This can be called to fix inconsistencies
  async ensureOrganisatorsInactive(id: string) {
    console.log('🔧 Ensuring organisators are inactive for organisation:', id)
    
    // Get organisation status
    const { data: org, error: orgError } = await supabase
      .from('organisaties')
      .select('status')
      .eq('id', id)
      .single()
    
    if (orgError || !org) {
      console.error('❌ Error fetching organisation:', orgError)
      return { deactivated: 0, message: 'Organisatie niet gevonden' }
    }
    
    if (org.status !== 'inactief') {
      console.log('ℹ️ Organisation is not inactive, no action needed')
      return { deactivated: 0, message: 'Organisatie is niet inactief' }
    }
    
    // Organisation is inactive, check organisators
    const { data: allOrganisators, error: fetchError } = await supabase
      .from('users')
      .select('id, voornaam, achternaam, email, status')
      .eq('organisatie_id', id)
      .contains('role', ['organisator'])
      .eq('status', 'actief')
    
    if (fetchError) {
      console.error('❌ Error fetching organisators:', fetchError)
      return { deactivated: 0, message: 'Fout bij ophalen organisatoren' }
    }
    
    if (!allOrganisators || allOrganisators.length === 0) {
      console.log('✅ No active organisators found - all good')
      return { deactivated: 0, message: 'Geen actieve organisatoren' }
    }
    
    console.log(`⚠️ Found ${allOrganisators.length} active organisator(s) for inactive organisation - deactivating...`)
    
    // Deactivate all active organisators
    const { error: updateError } = await supabase
      .from('users')
      .update({
        status: 'inactief',
        updated_at: new Date().toISOString()
      })
      .eq('organisatie_id', id)
      .contains('role', ['organisator'])
      .eq('status', 'actief')
    
    if (updateError) {
      console.error('❌ Error deactivating organisators:', updateError)
      return { deactivated: 0, message: `Fout bij deactiveren: ${updateError.message}` }
    }
    
    console.log(`✅ Successfully deactivated ${allOrganisators.length} organisator(s):`)
    allOrganisators.forEach(org => {
      console.log(`  - ${org.voornaam} ${org.achternaam} (${org.email})`)
    })
    
    return { 
      deactivated: allOrganisators.length, 
      message: `${allOrganisators.length} organisator(en) gedeactiveerd` 
    }
  },

  // Delete organisatie
  async delete(id: string) {
    console.log('Deleting organisatie with ID:', id)
    
    const { error } = await supabase
      .from('organisaties')
      .delete()
      .eq('id', id)
    
    if (error) {
      console.error('Supabase error deleting organisatie:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      })
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`)
    }
    
    console.log('Organisatie deleted successfully:', id)
  }
}

// Organisator functions
export const organisatorService = {
  // Get organisators by organisatie ID (only from organisators table for consistency)
  async getByOrganisatieId(organisatieId: string) {
    console.log('Getting organisators for organisatie:', organisatieId)
    
    // Get organisators from users table where role contains 'organisator'
    const { data: usersData, error: usersError } = await supabase
      .from('users')
      .select('*')
      .eq('organisatie_id', organisatieId)
      .contains('role', ['organisator'])
      .order('created_at', { ascending: false })
    
    if (usersError) {
      console.error('Error fetching organisators from users table:', usersError)
      throw usersError
    }
    
    console.log('Organisators from users table:', usersData)
    return (usersData || []) as Organisator[]
  },

  // Get a single organisator by ID from users table
  async getById(id: string) {
    console.log('Getting organisator by ID from users table:', id)
    
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .contains('role', ['organisator'])
      .single()
    
    if (error) {
      console.error('Supabase error getting organisator from users table:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as Organisator
  },

  // Get count of active organisators for a specific organisatie (only from organisators table for consistency)
  async getActiveCountByOrganisatieId(organisatieId: string) {
    console.log('Fetching active organisators count for organisatie:', organisatieId)
    
    // Get count from users table where role = 'organisator' and status = 'actief'
    const { count: usersCount, error: usersError } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('organisatie_id', organisatieId)
      .contains('role', ['organisator'])
      .eq('status', 'actief')
    
    if (usersError) {
      console.error('Supabase error getting organisators count from users table:', usersError)
      throw new Error(`Database error: ${usersError.message}`)
    }
    
    console.log('Active organisators count from users table:', usersCount)
    return usersCount || 0
  },

  // Check if organization can add more organisators
  async canAddOrganisator(organisatieId: string) {
    console.log('Checking if organisatie can add more organisators:', organisatieId)
    
    try {
      // Get current count of active organisators
      const currentCount = await this.getActiveCountByOrganisatieId(organisatieId)
      console.log('Current organisator count:', currentCount)
      
      // Get subscription plan limits
      const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId)
      console.log('Subscription plan limits:', limits)
      
      if (!limits) {
        return {
          canAdd: false,
          reason: 'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.'
        }
      }
      
      // Check if unlimited (-1) or within limit
      if (limits.maxOrganisatoren === -1) {
        return { canAdd: true, reason: null }
      }
      
      if (currentCount >= limits.maxOrganisatoren) {
        return {
          canAdd: false,
          reason: `Uw huidige abonnementsplan staat maximaal ${limits.maxOrganisatoren} organisator(en) toe. U heeft momenteel ${currentCount} actieve organisator(en). Neem contact op met uw accountmanager om uw abonnement te upgraden.`
        }
      }
      
      return { canAdd: true, reason: null }
      
    } catch (error) {
      console.error('Error checking organisator limit:', error)
      return {
        canAdd: false,
        reason: 'Er is een fout opgetreden bij het controleren van de limiet. Probeer het opnieuw.'
      }
    }
  },

  // Enforce organisator limits by deactivating excess organisators
  async enforceOrganisatorLimits(organisatieId: string) {
    console.log('Enforcing organisator limits for organisatie:', organisatieId)
    
    try {
      // Get current count of active organisators
      const currentCount = await this.getActiveCountByOrganisatieId(organisatieId)
      console.log('Current active organisator count:', currentCount)
      
      // Get subscription plan limits
      const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId)
      console.log('Subscription plan limits:', limits)
      
      if (!limits) {
        console.log('No active subscription found, skipping limit enforcement')
        return { deactivated: 0, message: 'Geen actief abonnementsplan gevonden' }
      }
      
      // Check if unlimited (-1) or within limit
      if (limits.maxOrganisatoren === -1) {
        console.log('Unlimited organisators allowed, no enforcement needed')
        return { deactivated: 0, message: 'Onbeperkt aantal organisatoren toegestaan' }
      }
      
      if (currentCount <= limits.maxOrganisatoren) {
        console.log('Within limit, no enforcement needed')
        return { deactivated: 0, message: 'Binnen de limiet' }
      }
      
      // Calculate how many need to be deactivated
      const excessCount = currentCount - limits.maxOrganisatoren
      console.log(`Excess organisators: ${excessCount}, need to deactivate ${excessCount}`)
      
      // Get all active organisators for this organisation, ordered by created_at (newest first)
      const { data: activeOrganisators, error: fetchError } = await supabase
        .from('users')
        .select('id, voornaam, achternaam, email, created_at')
        .eq('organisatie_id', organisatieId)
        .contains('role', ['organisator'])
        .eq('status', 'actief')
        .order('created_at', { ascending: false }) // Newest first
      
      if (fetchError) {
        console.error('Error fetching active organisators:', fetchError)
        throw new Error(`Database error: ${fetchError.message}`)
      }
      
      if (!activeOrganisators || activeOrganisators.length === 0) {
        console.log('No active organisators found')
        return { deactivated: 0, message: 'Geen actieve organisatoren gevonden' }
      }
      
      // Deactivate the newest organisators (excess count)
      const organisatorsToDeactivate = activeOrganisators.slice(0, excessCount)
      console.log('Organisators to deactivate:', organisatorsToDeactivate)
      
      let deactivatedCount = 0
      const deactivatedEmails = []
      
      for (const organisator of organisatorsToDeactivate) {
        try {
          // Deactivate organisator in users table
          const { error: userError } = await supabase
            .from('users')
            .update({
              status: 'inactief',
              updated_at: new Date().toISOString()
            })
            .eq('id', organisator.id)
            .contains('role', ['organisator'])
          
          if (userError) {
            console.error(`Error deactivating user for ${organisator.email}:`, userError)
            // Don't fail the entire operation, just log the error
          }
          
          deactivatedCount++
          deactivatedEmails.push(organisator.email)
          console.log(`Deactivated organisator: ${organisator.voornaam} ${organisator.achternaam} (${organisator.email})`)
          
        } catch (error) {
          console.error(`Error processing organisator ${organisator.id}:`, error)
          // Continue with next organisator
        }
      }
      
      const message = deactivatedCount > 0 
        ? `${deactivatedCount} organisator(en) automatisch op inactief gezet vanwege abonnementsplan limiet: ${deactivatedEmails.join(', ')}`
        : 'Geen organisatoren gedeactiveerd'
      
      console.log('Limit enforcement completed:', { deactivatedCount, message })
      return { deactivated: deactivatedCount, message, deactivatedEmails }
      
    } catch (error) {
      console.error('Error enforcing organisator limits:', error)
      throw new Error(`Database error: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  },

  // Create new organisator
  async create(organisatieId: string, formData: OrganisatorFormData) {
    const organisatorData = {
      organisatie_id: organisatieId,
      voornaam: formData.voornaam,
      achternaam: formData.achternaam,
      email: formData.email,
      mobiel: formData.mobiel,
      status: formData.status as 'actief' | 'inactief' | 'pending'
    }

    const { data, error } = await supabase
      .from('organisators')
      .insert(organisatorData)
      .select()
      .single()
    
    if (error) {
      console.error('Supabase error creating organisator:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as Organisator
  },

  // Create new organisator with user account
  async createWithUser(organisatieId: string, formData: OrganisatorFormData, authUserId: string, createdBy?: string, skipLimitCheck: boolean = false) {
    console.log('Creating organisator with user account:', { organisatieId, formData, authUserId, createdBy, skipLimitCheck })
    
    // Check if organization can add more organisators (skip if already checked in UI)
    if (!skipLimitCheck) {
      try {
        const limitCheck = await this.canAddOrganisator(organisatieId)
        if (!limitCheck.canAdd) {
          throw new Error(limitCheck.reason || 'Organisator limiet bereikt')
        }
      } catch (error) {
        // If limit check fails (e.g., client-side), assume it was already checked in UI
        console.warn('Limit check failed in createWithUser, assuming already checked in UI:', error)
      }
    }
    
    // Check if user already exists for this organisation
    const { data: existingUser } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organisatie_id', organisatieId)
      .maybeSingle()
    
    let user
    if (existingUser) {
      console.log('[organisatorService.createWithUser] User record already exists for this organisation, updating role...')
      
      // User exists, update role to include 'organisator' if not already present
      const currentRoles = Array.isArray(existingUser.role) ? existingUser.role : [existingUser.role]
      const updatedRoles = currentRoles.includes('organisator') 
        ? currentRoles 
        : [...currentRoles, 'organisator']
      
      // Update user record with new role and any other changes
      const { data: updatedUser, error: updateError } = await supabase
        .from('users')
        .update({
          role: updatedRoles,
          voornaam: formData.voornaam,
          achternaam: formData.achternaam,
          mobiel: formData.mobiel,
          status: formData.status as 'actief' | 'inactief' | 'pending',
          updated_at: new Date().toISOString()
        })
        .eq('id', existingUser.id)
        .select()
        .single()
      
      if (updateError) {
        console.error('[organisatorService.createWithUser] Error updating user account:', updateError)
        throw new Error(`Failed to update user account: ${updateError.message}`)
      }
      
      user = updatedUser
      console.log('[organisatorService.createWithUser] User record updated with organisator role:', user.id)
    } else {
      // Create the user account directly (no need for organisators table)
      const userData = {
        auth_user_id: authUserId,
        email: formData.email,
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        mobiel: formData.mobiel,
        role: ['organisator'] as const,
        organisatie_id: organisatieId,
        status: formData.status as 'actief' | 'inactief' | 'pending',
        created_by: createdBy || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }

      console.log('[organisatorService.createWithUser] Creating user account with data:', JSON.stringify(userData, null, 2))
      console.log('[organisatorService.createWithUser] created_by value:', createdBy, 'resolved to:', userData.created_by)
      
      const { data: newUser, error: userError } = await supabase
        .from('users')
        .insert(userData)
        .select()
        .single()
      
      if (userError) {
        console.error('[organisatorService.createWithUser] Error creating user account:', userError)
        
        // Check for duplicate email error and provide user-friendly message
        if (userError.code === '23505' || 
            userError.message.includes('unique_user_email_per_org') ||
            userError.message.includes('duplicate key') ||
            userError.message.includes('unique constraint')) {
          throw new Error(`Er bestaat al een organisator met dit e-mailadres. Update het profiel van de huidige organisator, of gebruik een nieuw e-mailadres.`)
        }
        
        throw new Error(`Failed to create user account: ${userError.message}`)
      }
      
      user = newUser
    }
    
    console.log('[organisatorService.createWithUser] Successfully created organisator with user account:', { 
      userId: user.id, 
      email: user.email,
      created_by: user.created_by,
      role: user.role
    })
    
    // Verify created_by was set correctly
    if (createdBy && !user.created_by) {
      console.warn('[organisatorService.createWithUser] WARNING: createdBy was provided but user.created_by is null!', {
        providedCreatedBy: createdBy,
        userCreatedBy: user.created_by
      })
    }
    
    return { organisator: user, user }
  },

  // Create multiple organisators
  async createMultiple(organisatieId: string, organisators: OrganisatorFormData[]) {
    const organisatorData = organisators.map(org => ({
      organisatie_id: organisatieId,
      voornaam: org.voornaam,
      achternaam: org.achternaam,
      email: org.email,
      mobiel: org.mobiel,
      status: org.status as 'actief' | 'inactief' | 'pending'
    }))

    const { data, error } = await supabase
      .from('organisators')
      .insert(organisatorData)
      .select()
    
    if (error) throw error
    return data as Organisator[]
  },

  // Create multiple organisators with user accounts
  async createMultipleWithUsers(organisatieId: string, organisators: OrganisatorFormData[], authUserIds: string[]) {
    console.log('Creating multiple organisators with user accounts:', { organisatieId, organisators, authUserIds })
    
    if (organisators.length !== authUserIds.length) {
      throw new Error('Number of organisators must match number of auth user IDs')
    }
    
    const results = []
    
    for (let i = 0; i < organisators.length; i++) {
      const organisator = organisators[i]
      const authUserId = authUserIds[i]
      
      try {
        const result = await this.createWithUser(organisatieId, organisator, authUserId)
        results.push(result)
      } catch (error) {
        console.error(`Error creating organisator ${i + 1}:`, error)
        // Clean up any successfully created organisators
        for (const result of results) {
          await this.delete(result.organisator.id)
        }
        throw error
      }
    }
    
    return results
  },

  // Update organisator
  async update(id: string, formData: Partial<OrganisatorFormData>) {
    console.log('Updating organisator with ID:', id)
    console.log('Update data:', formData)
    
    // If status is being changed to 'actief', check the limit
    if (formData.status === 'actief') {
      // First get the current organisator to find the organisatie_id
      const { data: currentOrganisator, error: fetchError } = await supabase
        .from('users')
        .select('organisatie_id, status')
        .eq('id', id)
        .contains('role', ['organisator'])
        .single()
      
      if (fetchError) {
        console.error('Error fetching current organisator from users table:', fetchError)
        throw new Error(`Database error: ${fetchError.message}`)
      }
      
      // Only check limit if the organisator is currently not active
      if (currentOrganisator.status !== 'actief') {
        console.log('Organisator is being activated, checking limit...')
        
        // Check if organization can add more active organisators
        const limitCheck = await this.canAddOrganisator(currentOrganisator.organisatie_id)
        if (!limitCheck.canAdd) {
          throw new Error(limitCheck.reason || 'Organisator limiet bereikt')
        }
      }
    }
    
    // Update organisator in users table
    const { data, error } = await supabase
      .from('users')
      .update({
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        email: formData.email,
        mobiel: formData.mobiel,
        status: formData.status,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .contains('role', ['organisator'])
      .select()
      .single()
    
    console.log('Supabase update response:', { data, error })
    
    if (error) {
      console.error('Supabase update error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    // Also update the corresponding user status if status is being changed
    if (formData.status && data) {
      console.log('Updating corresponding user status:', formData.status)
      
      const { error: userUpdateError } = await supabase
        .from('users')
        .update({
          status: formData.status,
          voornaam: formData.voornaam,
          achternaam: formData.achternaam,
          updated_at: new Date().toISOString()
        })
        .eq('email', data.email)
      
      if (userUpdateError) {
        console.error('Error updating corresponding user:', userUpdateError)
        // Don't throw error here as the organisator update was successful
        // Just log the error for debugging
        console.warn('Warning: Organisator updated but corresponding user could not be updated')
      } else {
        console.log('Corresponding user updated successfully')
      }
    }
    
    return data as Organisator
  },

  // Delete organisator and associated user
  async delete(id: string) {
    console.log('Deleting organisator with ID:', id)
    
    // First get the full user record to check all roles
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('id, email, auth_user_id, role, organisatie_id')
      .eq('id', id)
      .contains('role', ['organisator'])
      .single()
    
    if (fetchError) {
      console.error('Error fetching organisator for deletion from users table:', fetchError)
      throw new Error(`Database error: ${fetchError.message}`)
    }
    
    if (!user) {
      throw new Error('Organisator not found')
    }
    
    console.log('Found organisator to delete:', user.email, 'with roles:', user.role)
    
    // Check if user has multiple roles
    const currentRoles = Array.isArray(user.role) ? user.role : [user.role]
    const hasMultipleRoles = currentRoles.length > 1
    
    if (hasMultipleRoles) {
      // User has multiple roles, remove only 'organisator' role
      const updatedRoles = currentRoles.filter(role => role !== 'organisator')
      
      console.log(`[organisatorService.delete] User has multiple roles, removing 'organisator' role. Remaining roles:`, updatedRoles)
      
      const { error: updateError } = await supabase
        .from('users')
        .update({
          role: updatedRoles,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
      
      if (updateError) {
        console.error('Error updating user roles:', updateError)
        throw new Error(`Database error: ${updateError.message}`)
      }
      
      console.log('Organisator role removed successfully, user still has other roles')
    } else {
      // User only has 'organisator' role, delete the entire user record
      console.log(`[organisatorService.delete] User only has 'organisator' role, deleting entire user record`)
      
      const { error: deleteError } = await supabase
        .from('users')
        .delete()
        .eq('id', id)
      
      if (deleteError) {
        console.error('Error deleting organisator from users table:', deleteError)
        throw new Error(`Database error: ${deleteError.message}`)
      }
      
      console.log('Organisator deleted successfully')
      
      // Note: auth.users cleanup is now handled automatically by database trigger
      // When public.users is deleted above, the trigger cleanup_specific_orphan_auth_user()
      // will check if this auth_user_id is still used in other organizations,
      // and only delete auth.users if it's orphaned
      console.log('Auth user cleanup will be handled automatically by database trigger')
    }
  }
}

// Combined service for creating organisatie with organisators
export const organisatieWithOrganisatorsService = {
  async createOrganisatieWithOrganisators(
    organisatieData: OrganisatieFormData,
    organisatorsData: OrganisatorFormData[]
  ) {
    // Create organisatie first
    const organisatie = await organisatieService.create(organisatieData)
    
    // Create organisators if any
    let organisators: Organisator[] = []
    if (organisatorsData.length > 0) {
      organisators = await organisatorService.createMultiple(organisatie.id, organisatorsData)
    }
    
    return { organisatie, organisators }
  },

  async createOrganisatieWithOrganisatorsAndUsers(
    organisatieData: OrganisatieFormData,
    organisatorsData: OrganisatorFormData[],
    createdBy?: string
  ) {
    console.log('Creating organisatie with organisators and users:', { organisatieData, organisatorsData })
    
    // Create organisatie first
    console.log('Step 1: Creating organisatie...')
    const organisatie = await organisatieService.create(organisatieData)
    console.log('Organisatie created with ID:', organisatie.id)
    
    // Create subscription if abonnementsplan is selected
    let subscription = null
    if (organisatieData.abonnementsplan) {
      try {
        console.log('Step 2: Creating subscription for organisatie:', organisatie.id, 'with plan:', organisatieData.abonnementsplan)
        
        // Calculate dates (start today, end in 1 year)
        const startDate = new Date()
        const endDate = new Date()
        endDate.setFullYear(endDate.getFullYear() + 1)
        
        subscription = await organizationSubscriptionService.create({
          plan_id: organisatieData.abonnementsplan,
          start_datum: startDate.toISOString().split('T')[0],
          eind_datum: endDate.toISOString().split('T')[0],
          status: 'actief'
        }, organisatie.id)
        
        console.log('Subscription created successfully:', subscription)
      } catch (error) {
        console.error('Error creating subscription:', error)
        console.error('Subscription error details:', {
          message: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          error: error
        })
        // Don't fail the entire operation if subscription creation fails
        console.log('Continuing without subscription...')
      }
    }
    
    // Create auth users and organisators with user accounts
    console.log('Step 3: Creating organisators and auth users...')
    const results = []
    
    for (const organisatorData of organisatorsData) {
      try {
        // Create auth user first
        console.log('Creating auth user for:', organisatorData.email)
        
        const response = await fetch('/api/auth/create-user', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ 
            email: organisatorData.email, 
            password: 'TempPassword123!' 
          })
        })

        const result = await response.json()

        if (!response.ok) {
          console.error('Error creating auth user:', result.error)
          throw new Error(result.error || 'Failed to create auth user')
        }

        if (!result.userId) {
          throw new Error('No user ID returned from auth user creation')
        }

        console.log('Auth user created:', result.userId)
        
        // Create organisator with user account
        // Pass createdBy if provided (e.g., when admin creates organisators)
        const organisatorResult = await organisatorService.createWithUser(
          organisatie.id, 
          organisatorData, 
          result.userId,
          createdBy
        )
        
        results.push(organisatorResult)
        
      } catch (error) {
        console.error('Error creating organisator with user:', error)
        // Clean up any successfully created organisators
        for (const organisatorResult of results) {
          await organisatorService.delete(organisatorResult.organisator.id)
        }
        throw error
      }
    }
    
    return { 
      organisatie, 
      organisators: results.map(r => r.organisator),
      users: results.map(r => r.user),
      subscription
    }
  }
}

// User functions
export const userService = {
  // Get all users with organisatie info
  async getAll() {
    console.log('Fetching users from database...')
    
    try {
      // First try a simple query without joins
      const { data: simpleData, error: simpleError } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false })
      
      console.log('Simple users query result:', { data: simpleData, error: simpleError })
      
      if (simpleError) {
        console.error('Simple query error:', simpleError)
        throw new Error(`Database error: ${simpleError.message}`)
      }
      
      // If simple query works, try with joins
      const { data, error } = await supabase
        .from('users')
        .select(`
          *,
          organisatie:organisaties(id, bedrijfsnaam),
          created_by_user:users!created_by(id, voornaam, achternaam, role)
        `)
        .order('created_at', { ascending: false })
      
      console.log('Full users query result:', { data, error })
      
      if (error) {
        console.error('Full query error:', error)
        // Return simple data if full query fails
        return simpleData as UserWithOrganisatie[]
      }
      
      return data as UserWithOrganisatie[]
    } catch (error) {
      console.error('UserService getAll error:', error)
      throw error
    }
  },

  // Get user by auth_user_id (for role-based routing)
  // Note: This will fail if user has multiple organisations - use getUserByAuthIdAndOrganisatie instead
  async getById(authUserId: string) {
    console.log('Getting user by auth_user_id:', authUserId)
    
    // Try query with join first
    const { data: dataWithJoin, error: joinError } = await supabase
      .from('users')
      .select(`
        *,
        organisatie:organisaties(id, bedrijfsnaam),
        created_by_user:users!created_by(id, voornaam, achternaam)
      `)
      .eq('auth_user_id', authUserId)
      .maybeSingle()
    
    if (!joinError && dataWithJoin) {
      console.log('getById - dataWithJoin:', JSON.stringify(dataWithJoin, null, 2))
      console.log('getById - dataWithJoin.organisatie:', dataWithJoin.organisatie)
      console.log('getById - dataWithJoin.organisatie_id:', dataWithJoin.organisatie_id)
      
      // Transform the organisatie from array to object if needed
      let organisatie = null
      if (dataWithJoin.organisatie) {
        if (Array.isArray(dataWithJoin.organisatie)) {
          organisatie = dataWithJoin.organisatie.length > 0 ? dataWithJoin.organisatie[0] : null
        } else {
          organisatie = dataWithJoin.organisatie
        }
      }
      
      // If organisatie is still null but organisatie_id exists, fetch it manually
      if (!organisatie && dataWithJoin.organisatie_id) {
        console.log('getById - Organisatie not in join, fetching manually for ID:', dataWithJoin.organisatie_id)
        
        // Use Promise.allSettled to handle potential RLS issues gracefully
        const orgResult = await Promise.allSettled([
          supabase.from('organisaties').select('id, bedrijfsnaam').eq('id', dataWithJoin.organisatie_id).maybeSingle()
        ])
        
        console.log('getById - Manual fetch result:', orgResult)
        
        if (orgResult[0].status === 'fulfilled') {
          const { data: orgData, error: orgError } = orgResult[0].value
          console.log('getById - Manual fetch data/error:', { orgData, orgError })
          
          if (orgError) {
            console.error('getById - Error fetching organisatie manually:', orgError)
          } else if (orgData) {
            console.log('getById - Manually fetched organisatie:', orgData)
            organisatie = orgData
          } else {
            console.warn('getById - No organisatie data returned (might be RLS issue or organisatie does not exist)')
          }
        } else {
          console.error('getById - Promise rejected:', orgResult[0].reason)
        }
      }
      
      const result = {
        ...dataWithJoin,
        organisatie,
        created_by_user: dataWithJoin.created_by_user && !Array.isArray(dataWithJoin.created_by_user)
          ? dataWithJoin.created_by_user
          : Array.isArray(dataWithJoin.created_by_user) && dataWithJoin.created_by_user.length > 0
          ? dataWithJoin.created_by_user[0]
          : null
      } as UserWithOrganisatie
      
      console.log('getById - final result with join:', JSON.stringify(result, null, 2))
      return result
    }
    
    // Fallback to simple query if join fails
    console.warn('Join query failed, trying simple query:', joinError)
    const { data: simpleData, error: simpleError } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .maybeSingle()
    
    if (simpleError) {
      console.error('Simple query error:', simpleError)
      throw new Error(`Database error: ${simpleError.message}`)
    }
    
    if (!simpleData) {
      console.log('No user found for auth_user_id:', authUserId)
      return null
    }
    
    console.log('getById - simpleData:', simpleData)
    console.log('getById - organisatie_id:', simpleData.organisatie_id)
    
    // Try to get joins in parallel (non-blocking if fails)
    try {
      const [orgResult, creatorResult] = await Promise.allSettled([
        simpleData.organisatie_id 
          ? supabase.from('organisaties').select('id, bedrijfsnaam').eq('id', simpleData.organisatie_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        simpleData.created_by
          ? supabase.from('users').select('id, voornaam, achternaam').eq('id', simpleData.created_by).maybeSingle()
          : Promise.resolve({ data: null, error: null })
      ])
      
      console.log('getById - orgResult:', orgResult)
      console.log('getById - creatorResult:', creatorResult)
      
      let organisatie = null
      if (orgResult.status === 'fulfilled') {
        const { data: orgData, error: orgError } = orgResult.value
        console.log('getById - orgData/orgError:', { orgData, orgError })
        if (!orgError && orgData) {
          organisatie = orgData
        } else if (orgError) {
          console.error('getById - Error fetching organisatie:', orgError)
        }
      }
      
      const created_by_user = creatorResult.status === 'fulfilled' && creatorResult.value.data ? creatorResult.value.data : null
      
      console.log('getById - organisatie:', organisatie)
      console.log('getById - created_by_user:', created_by_user)
      
      const result = {
        ...simpleData,
        organisatie,
        created_by_user
      } as UserWithOrganisatie
      
      console.log('getById - final result:', result)
      
      return result
    } catch (joinError) {
      console.warn('Join query failed, returning simple data:', joinError)
      return simpleData as UserWithOrganisatie
    }
  },

  // Get user by auth_user_id and organisatie_id (for multi-org users)
  async getUserByAuthIdAndOrganisatie(authUserId: string, organisatieId: string) {
    console.log('Getting user by auth_user_id and organisatie_id:', { authUserId, organisatieId })
    
    const { data: simpleData, error: simpleError } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organisatie_id', organisatieId)
      .maybeSingle()
    
    if (simpleError) {
      console.error('Query error:', simpleError)
      throw new Error(`Database error: ${simpleError.message}`)
    }
    
    if (!simpleData) {
      console.log('No user found for auth_user_id and organisatie_id:', { authUserId, organisatieId })
      return null
    }
    
    // Try to get joins in parallel (non-blocking if fails)
    try {
      const [orgResult, creatorResult] = await Promise.allSettled([
        simpleData.organisatie_id 
          ? supabase.from('organisaties').select('id, bedrijfsnaam').eq('id', simpleData.organisatie_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        simpleData.created_by
          ? supabase.from('users').select('id, voornaam, achternaam').eq('id', simpleData.created_by).maybeSingle()
          : Promise.resolve({ data: null, error: null })
      ])
      
      const organisatie = orgResult.status === 'fulfilled' && orgResult.value.data ? orgResult.value.data : null
      const created_by_user = creatorResult.status === 'fulfilled' && creatorResult.value.data ? creatorResult.value.data : null
      
      return {
        ...simpleData,
        organisatie,
        created_by_user
      } as UserWithOrganisatie
    } catch (joinError) {
      console.warn('Join query failed, returning simple data:', joinError)
      return simpleData as UserWithOrganisatie
    }
  },

  // Get all organisations for a user (for multi-org users)
  async getUserOrganisations(authUserId: string) {
    console.log('Getting organisations for auth_user_id:', authUserId)
    
    // First get all user records for this auth_user_id
    const { data, error } = await supabase
      .from('users')
      .select('organisatie_id, role, status')
      .eq('auth_user_id', authUserId)
      .eq('status', 'actief')
      .not('organisatie_id', 'is', null)
    
    if (error) {
      console.error('Error fetching user organisations:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    if (!data || data.length === 0) {
      return []
    }
    
    // Fetch organisatie details separately for each organisatie_id
    // Try direct query first, then fallback to admin client (server-side) or API (client-side)
    const organisatiePromises = data.map(async (user) => {
      try {
        // First try direct query
        const { data: orgData, error: orgError } = await supabase
          .from('organisaties')
          .select('id, bedrijfsnaam')
          .eq('id', user.organisatie_id)
          .maybeSingle()
        
        if (!orgError && orgData) {
          return {
            organisatie_id: user.organisatie_id,
            role: user.role,
            status: user.status,
            organisatie: orgData
          }
        }
        
        // If direct query fails, try fallback methods
        console.warn(`Could not fetch organisatie ${user.organisatie_id} directly, trying fallback`)
        
        // Server-side: use admin client
        if (typeof window === 'undefined') {
          try {
            const supabaseAdmin = getSupabaseAdmin()
            const { data: orgDataAdmin, error: orgErrorAdmin } = await supabaseAdmin
              .from('organisaties')
              .select('id, bedrijfsnaam')
              .eq('id', user.organisatie_id)
              .maybeSingle()
            
            if (!orgErrorAdmin && orgDataAdmin) {
              return {
                organisatie_id: user.organisatie_id,
                role: user.role,
                status: user.status,
                organisatie: orgDataAdmin
              }
            }
          } catch (adminError) {
            console.error('Error using admin client:', adminError)
          }
        } else {
          // Client-side: use API route
          try {
            const response = await fetch(`/api/organisaties/${user.organisatie_id}`)
            if (response.ok) {
              const orgDataFromApi = await response.json()
              return {
                organisatie_id: user.organisatie_id,
                role: user.role,
                status: user.status,
                organisatie: orgDataFromApi
              }
            }
          } catch (apiError) {
            console.error('Error fetching organisatie via API:', apiError)
          }
        }
        
        // Return without organisatie if all methods fail
        return {
          organisatie_id: user.organisatie_id,
          role: user.role,
          status: user.status,
          organisatie: null
        }
      } catch (error) {
        console.error(`Error processing organisatie ${user.organisatie_id}:`, error)
        return {
          organisatie_id: user.organisatie_id,
          role: user.role,
          status: user.status,
          organisatie: null
        }
      }
    })
    
    const results = await Promise.all(organisatiePromises)
    console.log('getUserOrganisations - results:', results)
    return results
  },

  // Get group and guide info for a pilgrim user
  async getPilgrimGroupAndGuide(authUserId: string) {
    console.log('[userService.getPilgrimGroupAndGuide] Getting group and guide for pilgrim:', authUserId)
    
    try {
      // Use admin client to bypass RLS (this is called from admin context)
      const supabaseAdmin = getSupabaseAdmin()
      
      // First, find the pilgrim by auth_user_id
      const { data: pilgrim, error: pilgrimError } = await supabaseAdmin
        .from('pilgrims')
        .select('id')
        .eq('auth_user_id', authUserId)
        .single()
      
      if (pilgrimError) {
        console.log('[userService.getPilgrimGroupAndGuide] Error finding pilgrim:', pilgrimError)
        if (pilgrimError.code === 'PGRST116') {
          // No rows found - this is expected if not a pilgrim
          console.log('[userService.getPilgrimGroupAndGuide] No pilgrim found for auth_user_id:', authUserId)
          return { groupName: null, guideName: null }
        }
        // Other error
        console.error('[userService.getPilgrimGroupAndGuide] Pilgrim query error:', pilgrimError)
        return { groupName: null, guideName: null }
      }
      
      if (!pilgrim) {
        console.log('[userService.getPilgrimGroupAndGuide] No pilgrim found for auth_user_id:', authUserId)
        return { groupName: null, guideName: null }
      }
      
      console.log('[userService.getPilgrimGroupAndGuide] Found pilgrim:', pilgrim.id)
      
      // Find the group_pilgrims entry for this pilgrim
      const { data: groupPilgrim, error: groupPilgrimError } = await supabaseAdmin
        .from('group_pilgrims')
        .select(`
          group:groups(
            id,
            group_name,
            guide:guides(
              id,
              voornaam,
              achternaam
            )
          )
        `)
        .eq('pilgrim_id', pilgrim.id)
        .maybeSingle()
      
      if (groupPilgrimError) {
        console.log('[userService.getPilgrimGroupAndGuide] Error finding group:', groupPilgrimError)
        return { groupName: null, guideName: null }
      }
      
      if (!groupPilgrim || !groupPilgrim.group) {
        console.log('[userService.getPilgrimGroupAndGuide] No group found for pilgrim:', pilgrim.id)
        return { groupName: null, guideName: null }
      }
      
      const group = groupPilgrim.group as any
      const groupName = group.group_name || null
      const guideName = group.guide 
        ? `${group.guide.voornaam || ''} ${group.guide.achternaam || ''}`.trim() || null
        : null
      
      console.log('[userService.getPilgrimGroupAndGuide] Found group and guide:', { groupName, guideName })
      
      return { groupName, guideName }
    } catch (error) {
      console.error('[userService.getPilgrimGroupAndGuide] Exception:', error)
      return { groupName: null, guideName: null }
    }
  },

  // Get user by database ID (for user profile pages)
  async getByDatabaseId(databaseId: string) {
    console.log('[userService.getByDatabaseId] Getting user by database ID:', databaseId)
    
    // First get the user without the join
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select(`
        *,
        organisatie:organisaties(id, bedrijfsnaam)
      `)
      .eq('id', databaseId)
      .single()
    
    if (userError) {
      console.error('[userService.getByDatabaseId] Supabase error:', userError)
      throw new Error(`Database error: ${userError.message}`)
    }
    
    console.log('[userService.getByDatabaseId] User data retrieved:', {
      userId: userData?.id,
      email: userData?.email,
      created_by: userData?.created_by
    })
    
    // If created_by is set, try to fetch the creator user separately
    let createdByUser: { id: string; voornaam: string | null; achternaam: string | null; role: string } | null = null
    if (userData?.created_by) {
      console.log('[userService.getByDatabaseId] Fetching creator user:', userData.created_by)
      try {
        const { data: creatorData, error: creatorError } = await supabase
          .from('users')
          .select('id, voornaam, achternaam, role')
          .eq('id', userData.created_by)
          .single()
        
        if (creatorError) {
          console.warn('[userService.getByDatabaseId] Could not fetch creator user:', creatorError)
        } else {
          createdByUser = creatorData
          console.log('[userService.getByDatabaseId] Creator user fetched:', createdByUser)
        }
      } catch (creatorException) {
        console.error('[userService.getByDatabaseId] Exception fetching creator user:', creatorException)
      }
    }
    
    // Combine the data
    const result = {
      ...userData,
      created_by_user: createdByUser
    } as UserWithOrganisatie
    
    console.log('[userService.getByDatabaseId] Final result:', {
      userId: result?.id,
      email: result?.email,
      created_by: result?.created_by,
      created_by_user: result?.created_by_user,
      has_created_by_user: !!result?.created_by_user
    })
    
    return result
  },

  // Update user
  async update(id: string, updates: Partial<User>) {
    console.log('Updating user with ID:', id)
    console.log('Update data:', updates)
    
    const { data, error } = await supabase
      .from('users')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single()
    
    console.log('Supabase update response:', { data, error })
    
    if (error) {
      console.error('Supabase update error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as User
  },

  // Update only the status of a user
  async updateStatus(id: string, status: 'actief' | 'inactief' | 'pending') {
    console.log('Updating user status:', { id, status })
    
    const { data, error } = await supabase
      .from('users')
      .update({ 
        status: status,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) {
      console.error('Supabase status update error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    console.log('User status updated successfully')
    return data as User
  },

  // Helper function to extract file path from Supabase storage URL
  extractFilePathFromUrl(url: string, bucketName: string): string | null {
    if (!url) {
      console.log('extractFilePathFromUrl: URL is empty')
      return null
    }
    
    console.log('extractFilePathFromUrl: Input URL:', url, 'Bucket:', bucketName)
    
    try {
      // Supabase storage URLs can be in different formats:
      // 1. https://[project].supabase.co/storage/v1/object/public/[bucket]/[path]
      // 2. https://[project].supabase.co/storage/v1/object/sign/[bucket]/[path]?...
      // 3. Just the path itself (relative path)
      
      // Try format 1: /public/[bucket]/[path]
      const publicPath = `/public/${bucketName}/`
      const publicIndex = url.indexOf(publicPath)
      if (publicIndex !== -1) {
        const extracted = url.substring(publicIndex + publicPath.length)
        console.log('extractFilePathFromUrl: Found public path format, extracted:', extracted)
        return extracted
      }
      
      // Try format 2: /sign/[bucket]/[path] (signed URLs)
      const signPath = `/sign/${bucketName}/`
      const signIndex = url.indexOf(signPath)
      if (signIndex !== -1) {
        // Extract path before query parameters
        const pathWithQuery = url.substring(signIndex + signPath.length)
        const queryIndex = pathWithQuery.indexOf('?')
        const extracted = queryIndex !== -1 ? pathWithQuery.substring(0, queryIndex) : pathWithQuery
        console.log('extractFilePathFromUrl: Found sign path format, extracted:', extracted)
        return extracted
      }
      
      // Try format 3: Direct bucket name in path
      const bucketPath = `${bucketName}/`
      const bucketIndex = url.indexOf(bucketPath)
      if (bucketIndex !== -1) {
        const pathAfterBucket = url.substring(bucketIndex + bucketPath.length)
        // Remove query parameters if present
        const queryIndex = pathAfterBucket.indexOf('?')
        const extracted = queryIndex !== -1 ? pathAfterBucket.substring(0, queryIndex) : pathAfterBucket
        console.log('extractFilePathFromUrl: Found bucket path format, extracted:', extracted)
        return extracted
      }
      
      // If URL doesn't contain bucket name, assume it's already a relative path
      // Remove query parameters if present
      const queryIndex = url.indexOf('?')
      const extracted = queryIndex !== -1 ? url.substring(0, queryIndex) : url
      console.log('extractFilePathFromUrl: Assuming relative path, extracted:', extracted)
      return extracted
    } catch (error) {
      console.error('Error extracting file path from URL:', error)
      return null
    }
  },

  // Helper function to delete all storage files for a pilgrim
  async deletePilgrimStorageFiles(authUserId: string) {
    console.log('Deleting storage files for pilgrim with auth_user_id:', authUserId)
    const supabaseAdmin = getSupabaseAdmin()
    const filePathsToDelete: string[] = []
    
    try {
      // Find the pilgrim by auth_user_id
      const { data: pilgrim, error: pilgrimError } = await supabaseAdmin
        .from('pilgrims')
        .select('id, profielfoto_url')
        .eq('auth_user_id', authUserId)
        .single()
      
      if (pilgrimError || !pilgrim) {
        console.log('No pilgrim found for auth_user_id:', authUserId)
        return // Not a pilgrim, nothing to delete
      }
      
      console.log('Found pilgrim:', pilgrim.id)
      
      // 1. Delete profile photo
      if (pilgrim.profielfoto_url) {
        console.log('Extracting path from photo URL:', pilgrim.profielfoto_url)
        const photoPath = this.extractFilePathFromUrl(pilgrim.profielfoto_url, 'pilgrim-photos')
        console.log('Extracted photo path:', photoPath)
        if (photoPath) {
          filePathsToDelete.push(photoPath)
          console.log('Will delete profile photo:', photoPath)
        } else {
          console.warn('Could not extract path from photo URL:', pilgrim.profielfoto_url)
        }
      }
      
      // 2. Get and delete all documents
      const { data: documents, error: documentsError } = await supabaseAdmin
        .from('pilgrim_documents')
        .select('document_url')
        .eq('pilgrim_id', pilgrim.id)
      
      if (!documentsError && documents) {
        console.log('Found', documents.length, 'documents to delete')
        for (const doc of documents) {
          if (doc.document_url) {
            console.log('Extracting path from document URL:', doc.document_url)
            const docPath = this.extractFilePathFromUrl(doc.document_url, 'pilgrim-documents')
            console.log('Extracted document path:', docPath)
            if (docPath) {
              filePathsToDelete.push(docPath)
              console.log('Will delete document:', docPath)
            } else {
              console.warn('Could not extract path from document URL:', doc.document_url)
            }
          }
        }
      }
      
      // 3. Get and delete all note attachments
      const { data: notes, error: notesError } = await supabaseAdmin
        .from('pilgrim_notes')
        .select('attachment_urls')
        .eq('pilgrim_id', pilgrim.id)
      
      if (!notesError && notes) {
        console.log('Found', notes.length, 'notes with attachments')
        for (const note of notes) {
          if (note.attachment_urls && Array.isArray(note.attachment_urls)) {
            for (const attachmentUrl of note.attachment_urls) {
              if (typeof attachmentUrl === 'string' && attachmentUrl) {
                console.log('Extracting path from note attachment URL:', attachmentUrl)
                const attachmentPath = this.extractFilePathFromUrl(attachmentUrl, 'note-attachments')
                console.log('Extracted note attachment path:', attachmentPath)
                if (attachmentPath) {
                  filePathsToDelete.push(attachmentPath)
                  console.log('Will delete note attachment:', attachmentPath)
                } else {
                  console.warn('Could not extract path from note attachment URL:', attachmentUrl)
                }
              }
            }
          }
        }
      } else if (notesError) {
        console.error('Error fetching notes:', notesError)
      }
      
      // Delete all files from storage
      console.log('Total file paths to delete:', filePathsToDelete.length)
      console.log('File paths:', filePathsToDelete)
      
      if (filePathsToDelete.length > 0) {
        // Group files by bucket
        const pilgrimPhotoPaths = filePathsToDelete.filter(path => path.startsWith('profile-photos/'))
        const pilgrimDocPaths = filePathsToDelete.filter(path => path.startsWith('pilgrim-documents/'))
        const noteAttachmentPaths = filePathsToDelete.filter(path => 
          !path.startsWith('profile-photos/') && !path.startsWith('pilgrim-documents/')
        )
        
        console.log('Grouped paths - Photos:', pilgrimPhotoPaths.length, 'Docs:', pilgrimDocPaths.length, 'Attachments:', noteAttachmentPaths.length)
        console.log('Photo paths:', pilgrimPhotoPaths)
        console.log('Document paths:', pilgrimDocPaths)
        console.log('Attachment paths:', noteAttachmentPaths)
        
        // Delete from pilgrim-photos bucket
        if (pilgrimPhotoPaths.length > 0) {
          console.log('Attempting to delete from pilgrim-photos bucket:', pilgrimPhotoPaths)
          const { data: deletedPhotos, error: photoDeleteError } = await supabaseAdmin.storage
            .from('pilgrim-photos')
            .remove(pilgrimPhotoPaths)
          
          if (photoDeleteError) {
            console.error('Error deleting pilgrim photos:', photoDeleteError)
            console.error('Error details:', JSON.stringify(photoDeleteError, null, 2))
          } else {
            console.log('Successfully deleted', pilgrimPhotoPaths.length, 'pilgrim photo(s)')
            console.log('Deleted photos:', deletedPhotos)
          }
        }
        
        // Delete from pilgrim-documents bucket
        if (pilgrimDocPaths.length > 0) {
          console.log('Attempting to delete from pilgrim-documents bucket:', pilgrimDocPaths)
          const { data: deletedDocs, error: docDeleteError } = await supabaseAdmin.storage
            .from('pilgrim-documents')
            .remove(pilgrimDocPaths)
          
          if (docDeleteError) {
            console.error('Error deleting pilgrim documents:', docDeleteError)
            console.error('Error details:', JSON.stringify(docDeleteError, null, 2))
          } else {
            console.log('Successfully deleted', pilgrimDocPaths.length, 'pilgrim document(s)')
            console.log('Deleted documents:', deletedDocs)
          }
        }
        
        // Delete from note-attachments bucket
        if (noteAttachmentPaths.length > 0) {
          console.log('Attempting to delete from note-attachments bucket:', noteAttachmentPaths)
          const { data: deletedAttachments, error: attachmentDeleteError } = await supabaseAdmin.storage
            .from('note-attachments')
            .remove(noteAttachmentPaths)
          
          if (attachmentDeleteError) {
            console.error('Error deleting note attachments:', attachmentDeleteError)
            console.error('Error details:', JSON.stringify(attachmentDeleteError, null, 2))
          } else {
            console.log('Successfully deleted', noteAttachmentPaths.length, 'note attachment(s)')
            console.log('Deleted attachments:', deletedAttachments)
          }
        }
      } else {
        console.log('No storage files found to delete for pilgrim')
      }
    } catch (error) {
      console.error('Error deleting pilgrim storage files:', error)
      // Don't throw - we still want to delete the user even if storage cleanup fails
    }
  },

  // Helper function to delete all storage files for a guide
  async deleteGuideStorageFiles(authUserId: string) {
    console.log('Deleting storage files for guide with auth_user_id:', authUserId)
    const supabaseAdmin = getSupabaseAdmin()
    const filePathsToDelete: string[] = []
    
    try {
      // Find the guide by auth_user_id
      const { data: guide, error: guideError } = await supabaseAdmin
        .from('guides')
        .select('id, profielfoto_url')
        .eq('auth_user_id', authUserId)
        .single()
      
      if (guideError || !guide) {
        console.log('No guide found for auth_user_id:', authUserId)
        return // Not a guide, nothing to delete
      }
      
      console.log('Found guide:', guide.id)
      
      // 1. Delete profile photo
      if (guide.profielfoto_url) {
        const photoPath = this.extractFilePathFromUrl(guide.profielfoto_url, 'guide-photos')
        if (photoPath) {
          filePathsToDelete.push(photoPath)
          console.log('Will delete profile photo:', photoPath)
        }
      }
      
      // 2. Get and delete all documents
      const { data: documents, error: documentsError } = await supabaseAdmin
        .from('guide_documents')
        .select('document_url')
        .eq('guide_id', guide.id)
      
      if (!documentsError && documents) {
        for (const doc of documents) {
          if (doc.document_url) {
            const docPath = this.extractFilePathFromUrl(doc.document_url, 'guide-documents')
            if (docPath) {
              filePathsToDelete.push(docPath)
              console.log('Will delete document:', docPath)
            }
          }
        }
      }
      
      // Delete all files from storage
      if (filePathsToDelete.length > 0) {
        // Group files by bucket
        const guidePhotoPaths = filePathsToDelete.filter(path => path.startsWith('profile-photos/'))
        const guideDocPaths = filePathsToDelete.filter(path => path.startsWith('guide-documents/'))
        
        // Delete from guide-photos bucket
        if (guidePhotoPaths.length > 0) {
          const { error: photoDeleteError } = await supabaseAdmin.storage
            .from('guide-photos')
            .remove(guidePhotoPaths)
          
          if (photoDeleteError) {
            console.error('Error deleting guide photos:', photoDeleteError)
          } else {
            console.log('Successfully deleted', guidePhotoPaths.length, 'guide photo(s)')
          }
        }
        
        // Delete from guide-documents bucket
        if (guideDocPaths.length > 0) {
          const { error: docDeleteError } = await supabaseAdmin.storage
            .from('guide-documents')
            .remove(guideDocPaths)
          
          if (docDeleteError) {
            console.error('Error deleting guide documents:', docDeleteError)
          } else {
            console.log('Successfully deleted', guideDocPaths.length, 'guide document(s)')
          }
        }
      } else {
        console.log('No storage files found to delete for guide')
      }
    } catch (error) {
      console.error('Error deleting guide storage files:', error)
      // Don't throw - we still want to delete the user even if storage cleanup fails
    }
  },

  // Delete user
  async delete(id: string) {
    console.log('Deleting user with ID:', id)
    
    // First get the user to find the email and auth_user_id
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('email, auth_user_id, role')
      .eq('id', id)
      .single()
    
    if (fetchError) {
      console.error('Error fetching user for deletion:', fetchError)
      throw new Error(`Database error: ${fetchError.message}`)
    }
    
    if (!user) {
      throw new Error('User not found')
    }
    
    console.log('Found user to delete:', user.email, 'role:', user.role)
    
    // Delete storage files BEFORE deleting the user
    // This ensures we can still access the related records (pilgrims/guides)
    if (user.auth_user_id) {
      try {
        // Check if user is a pilgrim and delete their storage files
        await this.deletePilgrimStorageFiles(user.auth_user_id)
        
        // Check if user is a guide and delete their storage files
        await this.deleteGuideStorageFiles(user.auth_user_id)
      } catch (storageError) {
        console.error('Error during storage cleanup:', storageError)
        // Log but don't fail - we still want to delete the user
        console.warn('Warning: Storage cleanup failed, but continuing with user deletion')
      }
    }
    
    // Delete the user from users table
    const { error: deleteError } = await supabase
      .from('users')
      .delete()
      .eq('id', id)
    
    if (deleteError) {
      console.error('Error deleting user:', deleteError)
      throw new Error(`Database error: ${deleteError.message}`)
    }
    
    console.log('User deleted successfully from users table')
    
    // Note: auth.users cleanup is now handled automatically by database trigger
    // The trigger cleanup_specific_orphan_auth_user() will check if this auth_user_id
    // is still used in other organizations, and only delete auth.users if it's orphaned
    console.log('Auth user cleanup will be handled automatically by database trigger')
  },

  // Get count of active users by role
  async getActiveCountByRole(role: 'organisator' | 'pilgrim') {
    console.log(`Fetching active ${role} count...`)
    const { count, error } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .contains('role', [role])
      .eq('status', 'actief')
    
    console.log(`Active ${role} count:`, { count, error })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return count || 0
  },

  // Get pilgrim activity data by time period
  async getPilgrimActivityData(periods: number = 7, periodType: 'day' | 'week' | 'month' | 'year' = 'week') {
    console.log('Getting pilgrim activity data for', periods, periodType + 's...')
    
    const { data, error } = await supabase
      .from('users')
      .select('created_at, status')
      .contains('role', ['pilgrim'])
      .eq('status', 'actief')
      .order('created_at', { ascending: true })
    
    if (error) {
      console.error('Supabase error getting weekly pilgrim activity data:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    // Calculate period data
    const periodData = []
    const now = new Date()
    
    // Helper function to get ISO week number
    const getWeekNumber = (date: Date) => {
      const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
      d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
      const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
      return weekNo
    }
    
    // Helper function to get month name
    const getMonthName = (monthIndex: number) => {
      const months = ['Jan', 'Feb', 'Mrt', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dec']
      return months[monthIndex]
    }
    
    for (let i = periods - 1; i >= 0; i--) {
      let periodStart: Date
      let periodEnd: Date
      let label: string
      
      if (periodType === 'day') {
        periodStart = new Date(now)
        periodStart.setDate(now.getDate() - i)
        periodStart.setHours(0, 0, 0, 0)
        
        periodEnd = new Date(periodStart)
        periodEnd.setHours(23, 59, 59, 999)
        
        label = `${periodStart.getDate()} ${getMonthName(periodStart.getMonth())}`
      } else if (periodType === 'week') {
        const targetDate = new Date(now)
        targetDate.setDate(now.getDate() - (i * 7))
        
        const dayOfWeek = targetDate.getDay() || 7
        periodStart = new Date(targetDate)
        periodStart.setDate(targetDate.getDate() - dayOfWeek + 1)
        periodStart.setHours(0, 0, 0, 0)
        
        periodEnd = new Date(periodStart)
        periodEnd.setDate(periodStart.getDate() + 6)
        periodEnd.setHours(23, 59, 59, 999)
        
        label = `Week ${getWeekNumber(periodStart)}`
      } else if (periodType === 'month') {
        periodStart = new Date(now.getFullYear(), now.getMonth() - i, 1)
        periodStart.setHours(0, 0, 0, 0)
        
        periodEnd = new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 0)
        periodEnd.setHours(23, 59, 59, 999)
        
        label = `${getMonthName(periodStart.getMonth())} ${periodStart.getFullYear()}`
      } else {
        periodStart = new Date(now.getFullYear() - i, 0, 1)
        periodStart.setHours(0, 0, 0, 0)
        
        periodEnd = new Date(periodStart.getFullYear(), 11, 31)
        periodEnd.setHours(23, 59, 59, 999)
        
        label = `${periodStart.getFullYear()}`
      }
      
      // Count pilgrims created up to this period
      const countUpToThisPeriod = data.filter(user => {
        const createdAt = new Date(user.created_at)
        return createdAt <= periodEnd
      }).length
      
      periodData.push({
        week: label,
        count: countUpToThisPeriod,
        weekStart: periodStart.toISOString().split('T')[0],
        weekEnd: periodEnd.toISOString().split('T')[0]
      })
    }
    
    console.log(`Pilgrim activity data (${periodType}):`, periodData)
    return periodData
  }
}

// Subscription Plan Service
export const subscriptionPlanService = {
  // Get all subscription plans
  async getAll() {
    console.log('Fetching all subscription plans...')
    const { data, error } = await supabase
      .from('subscription_plans')
      .select('*')
      .order('prijs', { ascending: true })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as SubscriptionPlan[]
  },

  // Get subscription plan by ID
  async getById(id: string) {
    console.log('Getting subscription plan by ID:', id)
    const { data, error } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', id)
      .single()
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as SubscriptionPlan
  },

  // Get subscription plan limits for an organization
  async getLimitsForOrganisatie(organisatieId: string) {
    console.log('Fetching subscription plan limits for organisatie:', organisatieId)
    
    // Use admin client to bypass RLS (this is called from server-side API routes)
    const supabaseAdmin = getSupabaseAdmin()
    
    const { data, error } = await supabaseAdmin
      .from('organization_subscriptions')
      .select(`
        plan_id,
        status,
        subscription_plans!inner(
          organisatoren,
          actieve_reizen
        )
      `)
      .eq('organisatie_id', organisatieId)
      .eq('status', 'actief')
      .order('start_datum', { ascending: false })
      .limit(1)
    
    console.log('Subscription plan limits response:', { data, error })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    if (!data || data.length === 0) {
      console.log('No active subscription found for organisatie:', organisatieId)
      return null // No active subscription
    }
    
    const subscription = data[0]
    console.log('Found subscription:', subscription)
    console.log('Subscription plans data:', subscription.subscription_plans)
    console.log('Subscription plans type:', typeof subscription.subscription_plans)
    console.log('Is array?', Array.isArray(subscription.subscription_plans))
    
    // Handle different data structures from Supabase join
    // Supabase can return either an array or a single object depending on the query
    let plan
    if (Array.isArray(subscription.subscription_plans)) {
      plan = subscription.subscription_plans.length > 0 ? subscription.subscription_plans[0] : null
    } else if (subscription.subscription_plans && typeof subscription.subscription_plans === 'object') {
      plan = subscription.subscription_plans
    } else {
      plan = null
    }
    
    console.log('Plan object:', plan)
    console.log('plan?.actieve_reizen:', plan?.actieve_reizen)
    console.log('plan?.actieve_reizen type:', typeof plan?.actieve_reizen)
    
    // Use nullish coalescing (??) instead of || to preserve -1 values (unlimited)
    // -1 is truthy but we want to keep it, not fallback to 0
    const result = {
      maxOrganisatoren: plan?.organisatoren ?? 0,
      maxActieveReizen: plan?.actieve_reizen ?? 0
    }
    
    console.log('Returning limits:', result)
    return result
  },

  // Create new subscription plan
  async create(formData: SubscriptionPlanFormData) {
    console.log('Creating subscription plan:', formData)
    const { data, error } = await supabase
      .from('subscription_plans')
      .insert({
        naam: formData.naam,
        prijs: formData.prijs,
        organisatoren: formData.organisatoren,
        actieve_reizen: formData.actieve_reizen,
        email_support: formData.email_support,
        support_24_7: formData.support_24_7
      })
      .select()
      .single()
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as SubscriptionPlan
  },

  // Update subscription plan
  async update(id: string, formData: Partial<SubscriptionPlanFormData>) {
    console.log('Updating subscription plan:', id, formData)
    console.log('formData.actieve_reizen type:', typeof formData.actieve_reizen, 'value:', formData.actieve_reizen)
    
    // Check if actieve_reizen is being reduced
    if (formData.actieve_reizen !== undefined && formData.actieve_reizen !== null) {
      // Get current plan to compare
      const currentPlan = await this.getById(id)
      console.log('Current plan actieve_reizen:', currentPlan.actieve_reizen, 'type:', typeof currentPlan.actieve_reizen)
      console.log('New value:', formData.actieve_reizen, 'type:', typeof formData.actieve_reizen)
      
      // Ensure both are numbers for comparison
      const currentValue = Number(currentPlan.actieve_reizen)
      const newValue = Number(formData.actieve_reizen)
      
      console.log('Comparison: currentValue =', currentValue, 'newValue =', newValue, 'currentValue !== -1 =', currentValue !== -1, 'newValue !== -1 =', newValue !== -1, 'newValue < currentValue =', newValue < currentValue)
      
      if (currentValue !== -1 && newValue !== -1 && newValue < currentValue) {
        console.log(`⚠️ Reducing actieve_reizen from ${currentValue} to ${newValue} - checking for conflicts...`)
        
        // Get all active subscriptions with this plan_id
        const { data: activeSubscriptions, error: subError } = await supabase
          .from('organization_subscriptions')
          .select(`
            organisatie_id,
            organisatie:organisaties(id, bedrijfsnaam)
          `)
          .eq('plan_id', id)
          .eq('status', 'actief')
        
        console.log('Active subscriptions query result:', { data: activeSubscriptions, error: subError })
        console.log('Active subscriptions found:', activeSubscriptions?.length || 0)
        
        if (subError) {
          console.error('Error fetching active subscriptions:', subError)
          throw new Error(`Database error: ${subError.message}`)
        }
        
        if (activeSubscriptions && activeSubscriptions.length > 0) {
          // Check each organization's active trips count
          const conflictingOrganisations: Array<{ organisatieId: string; bedrijfsnaam: string; actieveReizen: number }> = []
          
          for (const subscription of activeSubscriptions) {
            const organisatieId = subscription.organisatie_id
            const organisatie = Array.isArray(subscription.organisatie) ? subscription.organisatie[0] : subscription.organisatie
            
            try {
              const activeTripsCount = await tripService.getActiveTripsCount(organisatieId)
              console.log(`Organisatie ${(organisatie as any)?.bedrijfsnaam || organisatieId}: ${activeTripsCount} actieve reizen`)
              
              if (activeTripsCount > newValue) {
                conflictingOrganisations.push({
                  organisatieId,
                  bedrijfsnaam: (organisatie as any)?.bedrijfsnaam || 'Onbekend',
                  actieveReizen: activeTripsCount
                })
                console.log(`❌ Conflict found: ${(organisatie as any)?.bedrijfsnaam} has ${activeTripsCount} actieve reizen (max would be ${newValue})`)
              }
            } catch (error) {
              console.error(`Error checking active trips for organisatie ${organisatieId}:`, error)
              // Continue with other organisations even if one fails
            }
          }
          
          if (conflictingOrganisations.length > 0) {
            console.log(`🚫 BLOCKING update: ${conflictingOrganisations.length} conflicting organisations found`)
            console.log('Conflicting organisations:', conflictingOrganisations)
            // Create a custom error with the conflicting organisations
            const error = new Error('TRIP_LIMIT_REDUCTION_BLOCKED')
            ;(error as any).conflictingOrganisations = conflictingOrganisations
            throw error
          } else {
            console.log('✅ No conflicts found, update can proceed')
          }
        } else {
          console.log('✅ No active subscriptions found for this plan, update can proceed')
        }
      } else {
        console.log('✅ Not reducing actieve_reizen - conditions not met:')
        console.log('  - currentValue !== -1:', currentValue !== -1)
        console.log('  - newValue !== -1:', newValue !== -1)
        console.log('  - newValue < currentValue:', newValue < currentValue)
      }
    } else {
      console.log('⚠️ actieve_reizen is undefined or null, skipping validation')
    }
    
    // If validation passes, proceed with update
    const { data, error } = await supabase
      .from('subscription_plans')
      .update({
        ...formData,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    console.log('✅ Subscription plan updated successfully')
    return data as SubscriptionPlan
  },

  // Delete subscription plan
  async delete(id: string) {
    console.log('Deleting subscription plan:', id)
    const { error } = await supabase
      .from('subscription_plans')
      .delete()
      .eq('id', id)
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
  }
}

// Organization Subscription Service
export const organizationSubscriptionService = {
  // Get all organization subscriptions with details
  async getAll() {
    console.log('Fetching all organization subscriptions...')
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(`
        *,
        organisatie:organisaties(id, bedrijfsnaam),
        plan:subscription_plans(id, naam, prijs)
      `)
      .order('created_at', { ascending: false })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as OrganizationSubscriptionWithDetails[]
  },

  // Get all organizations with their current subscriptions
  async getAllOrganizationsWithSubscriptions() {
    console.log('Fetching all organizations with subscriptions...')
    
    // First get all organizations
    const { data: organizations, error: orgError } = await supabase
      .from('organisaties')
      .select('id, bedrijfsnaam, status')
      .order('bedrijfsnaam', { ascending: true })
    
    if (orgError) {
      console.error('Supabase error fetching organizations:', orgError)
      throw new Error(`Database error: ${orgError.message}`)
    }
    
    // Then get all subscriptions (including inactive ones, so we can show them on the abonnementen page)
    const { data: subscriptions, error: subError } = await supabase
      .from('organization_subscriptions')
      .select(`
        *,
        plan:subscription_plans(id, naam, prijs, price_per_pax)
      `)
      .order('start_datum', { ascending: false })
    
    if (subError) {
      console.error('Supabase error fetching subscriptions:', subError)
      throw new Error(`Database error: ${subError.message}`)
    }
    
    // Combine organizations with their subscriptions
    const result = organizations.map(org => {
      const subscription = subscriptions.find(sub => sub.organisatie_id === org.id)
      return {
        organisatie: org,
        subscription: subscription ? {
          ...subscription,
          organisatie: org
        } : null
      }
    })
    
    return result
  },

  // Get organization subscription by ID
  async getById(id: string) {
    console.log('Getting organization subscription by ID:', id)
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(`
        *,
        organisatie:organisaties(id, bedrijfsnaam),
        plan:subscription_plans(id, naam, prijs)
      `)
      .eq('id', id)
      .single()
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as OrganizationSubscriptionWithDetails
  },

  // Check if organization has an active subscription (status = 'actief' AND eind_datum >= today)
  async hasActiveSubscription(organisatieId: string): Promise<boolean> {
    console.log('🔍 Checking for active subscription for organisation:', organisatieId)
    
    // Get today's date in YYYY-MM-DD format using local timezone (not UTC)
    const today = new Date()
    const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    console.log(`📅 Today's date (local): ${todayString}`)
    
    // First, get all subscriptions with status 'actief' to see what we're working with
    const { data: allActiveSubs, error: fetchError } = await supabase
      .from('organization_subscriptions')
      .select('id, status, eind_datum, start_datum')
      .eq('organisatie_id', organisatieId)
      .eq('status', 'actief')
      .order('start_datum', { ascending: false })
    
    if (fetchError) {
      console.error('❌ Error fetching subscriptions:', fetchError)
      return false
    }
    
    console.log(`📊 Found ${allActiveSubs?.length || 0} subscription(s) with status 'actief'`)
    
    if (!allActiveSubs || allActiveSubs.length === 0) {
      console.log(`❌ No active subscriptions found for organisation ${organisatieId}`)
      return false
    }
    
    // Check each subscription to see if any are still valid (end date >= today)
    // A subscription is valid if eind_datum >= today (inclusive)
    // Also deactivate any expired subscriptions
    let hasValidSubscription = false
    const expiredSubscriptionIds: string[] = []
    
    for (const sub of allActiveSubs) {
      const endDate = sub.eind_datum
      if (!endDate) {
        console.log(`  ⚠️ Subscription ${sub.id} has no eind_datum - skipping`)
        continue
      }
      
      // Compare dates: subscription is valid if end date >= today (inclusive)
      const isExpired = endDate < todayString
      const isTodayOrFuture = endDate >= todayString
      
      console.log(`  📋 Subscription ${sub.id}: eind_datum=${endDate}, today=${todayString}, expired=${isExpired}, valid=${isTodayOrFuture}`)
      
      if (isTodayOrFuture) {
        console.log(`✅ Found valid active subscription: ${sub.id} (valid until ${endDate}, today is ${todayString})`)
        hasValidSubscription = true
      } else {
        console.log(`❌ Subscription ${sub.id} is expired: ${endDate} < ${todayString}`)
        expiredSubscriptionIds.push(sub.id)
      }
    }
    
    // Deactivate all expired subscriptions
    if (expiredSubscriptionIds.length > 0) {
      console.log(`🔄 Deactivating ${expiredSubscriptionIds.length} expired subscription(s)...`)
      try {
        const { error: deactivateError } = await supabase
          .from('organization_subscriptions')
          .update({ status: 'inactief', updated_at: new Date().toISOString() })
          .in('id', expiredSubscriptionIds)
        
        if (deactivateError) {
          console.error('Error deactivating expired subscriptions:', deactivateError)
        } else {
          console.log(`✅ Successfully deactivated ${expiredSubscriptionIds.length} expired subscription(s)`)
        }
      } catch (error) {
        console.error('Error deactivating expired subscriptions:', error)
      }
    }
    
    if (!hasValidSubscription) {
      console.log(`❌ All subscriptions are expired for organisation ${organisatieId}`)
    }
    
    return hasValidSubscription
  },

  // Get organization subscription by organization ID
  async getByOrganisatieId(organisatieId: string) {
    console.log('Getting organization subscription by organization ID:', organisatieId)
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(`
        *,
        organisatie:organisaties(id, bedrijfsnaam),
        plan:subscription_plans(id, naam, prijs)
      `)
      .eq('organisatie_id', organisatieId)
      .order('start_datum', { ascending: false })
      .limit(1)
    
    if (error) {
      console.error('Supabase error getting subscription by organisation ID:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      })
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`)
    }
    
    console.log('Subscription data found:', data)
    console.log('Subscription data type:', typeof data)
    console.log('Is array:', Array.isArray(data))
    console.log('Array length:', Array.isArray(data) ? data.length : 'not array')
    
    // Return the first item from the array or null if no data
    const result = Array.isArray(data) && data.length > 0 ? data[0] : null
    console.log('Returning subscription result:', result)
    return result as OrganizationSubscriptionWithDetails | null
  },

  // Create new organization subscription
  async create(formData: OrganizationSubscriptionFormData, organisatieId: string) {
    console.log('Creating organization subscription:', formData, organisatieId)
    console.log('Insert data:', {
      organisatie_id: organisatieId,
      plan_id: formData.plan_id,
      start_datum: formData.start_datum,
      eind_datum: formData.eind_datum,
      status: formData.status
    })
    
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .insert({
        organisatie_id: organisatieId,
        plan_id: formData.plan_id,
        start_datum: formData.start_datum,
        eind_datum: formData.eind_datum,
        status: formData.status
      })
      .select()
      .single()
    
    if (error) {
      console.error('Supabase error details:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      })
      throw new Error(`Database error: ${error.message} (Code: ${error.code})`)
    }
    
    console.log('Subscription created successfully:', data)
    
    // After creating subscription, check if organisation should be deactivated
    // (in case subscription was created with expired end date or inactive status)
    if (data && organisatieId) {
      const hasActiveSubscription = await this.hasActiveSubscription(organisatieId)
      if (!hasActiveSubscription) {
        console.log(`⚠️ Newly created subscription is not active (expired or inactive) - checking organisation ${organisatieId}...`)
        try {
          const { data: orgData } = await supabase
            .from('organisaties')
            .select('status')
            .eq('id', organisatieId)
            .single()
          
          if (orgData && orgData.status === 'actief') {
            await organisatieService.update(organisatieId, { status: 'inactief' })
            console.log(`✅ Organisation ${organisatieId} automatically deactivated due to inactive/expired subscription`)
          }
        } catch (deactivateError) {
          console.error('Error deactivating organisation after subscription creation:', deactivateError)
        }
      }
    }
    
    return data as OrganizationSubscription
  },

  // Update organization subscription
  async update(id: string, formData: Partial<OrganizationSubscriptionFormData>) {
    console.log('Updating organization subscription:', id, formData)
    
    // First get the current subscription to find the organisatie_id and plan_id
    const { data: currentSubscription, error: fetchError } = await supabase
      .from('organization_subscriptions')
      .select('organisatie_id, plan_id')
      .eq('id', id)
      .single()
    
    if (fetchError) {
      console.error('Error fetching current subscription:', fetchError)
      throw new Error(`Database error: ${fetchError.message}`)
    }
    
    // Check if the end date is being set to a past date - if so, automatically set status to 'inactief'
    const today = new Date()
    const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    
    // Get the final end date (either from formData or from current subscription)
    const { data: currentSubscriptionData } = await supabase
      .from('organization_subscriptions')
      .select('eind_datum, status')
      .eq('id', id)
      .single()
    
    const finalEndDate = formData.eind_datum !== undefined ? formData.eind_datum : (currentSubscriptionData?.eind_datum)
    const finalStatus = formData.status !== undefined ? formData.status : (currentSubscriptionData?.status)
    
    // If end date is in the past and status is or would be 'actief', automatically set status to 'inactief'
    const updateData: Partial<OrganizationSubscriptionFormData> = { ...formData }
    if (finalEndDate && finalEndDate < todayString && (finalStatus === 'actief' || (!formData.status && currentSubscriptionData?.status === 'actief'))) {
      console.log(`⚠️ Subscription ${id} has end date ${finalEndDate} in the past (today is ${todayString}) - automatically setting status to 'inactief'`)
      updateData.status = 'inactief'
    }
    
    // Update the subscription
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .update({
        ...updateData,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    const organisatieId = currentSubscription?.organisatie_id
    if (!organisatieId) {
      console.warn('No organisatie_id found for subscription')
      return data as OrganizationSubscription
    }
    
    // After update, check if organisation still has an active subscription
    // This handles both status changes AND end date changes (expired subscriptions)
    // Note: hasActiveSubscription will also automatically deactivate any expired subscriptions it finds
    const hasActiveSubscription = await this.hasActiveSubscription(organisatieId)
    
    if (!hasActiveSubscription) {
      // No active subscription found (either status is not 'actief' OR end date is in the past)
      console.log(`⚠️ No active subscription found for organisation ${organisatieId} (status may be inactive or end date expired) - checking if organisation needs deactivation...`)
      try {
        // Get current organisation status
        const { data: orgData } = await supabase
          .from('organisaties')
          .select('status')
          .eq('id', organisatieId)
          .single()
        
        if (orgData && orgData.status === 'actief') {
          await organisatieService.update(organisatieId, { status: 'inactief' })
          console.log(`✅ Organisation ${organisatieId} automatically deactivated due to no active subscription (may be expired or inactive)`)
        }
      } catch (deactivateError) {
        console.error('Error deactivating organisation:', deactivateError)
        // Don't fail subscription update if organisation deactivation fails
      }
    }
    
    // If the plan_id is being changed (not just other fields like custom_price_per_pax), enforce organisator limits
    // Only enforce if plan_id is explicitly provided in formData AND it's different from the current plan_id
    const planIdChanged = formData.plan_id && 
                          currentSubscription?.plan_id && 
                          formData.plan_id !== currentSubscription.plan_id
    
    if (planIdChanged) {
      console.log('Plan changed, enforcing organisator limits for organisatie:', currentSubscription.organisatie_id)
      
      try {
        const enforcementResult = await organisatorService.enforceOrganisatorLimits(currentSubscription.organisatie_id)
        console.log('Organisator limit enforcement result:', enforcementResult)
        
        // Add enforcement info to the returned data
        return {
          ...data,
          enforcementResult
        } as OrganizationSubscription & { enforcementResult: any }
      } catch (enforcementError) {
        console.error('Error enforcing organisator limits:', enforcementError)
        // Don't fail the subscription update if enforcement fails
        console.warn('Warning: Subscription updated but organisator limit enforcement failed')
      }
    }
    
    return data as OrganizationSubscription
  },

  // Get organization subscriptions by organisation ID
  async getSubscriptionsByOrganisatieId(organisatieId: string) {
    console.log('Fetching organization subscriptions for:', organisatieId)
    const { data, error } = await supabase
      .from('organization_subscriptions')
      .select(`
        *,
        plan:subscription_plans(id, naam, prijs)
      `)
      .eq('organisatie_id', organisatieId)
      .order('start_datum', { ascending: false })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as OrganizationSubscriptionWithDetails[]
  },

  // Delete organization subscription
  async delete(id: string) {
    console.log('Deleting organization subscription:', id)
    const { error } = await supabase
      .from('organization_subscriptions')
      .delete()
      .eq('id', id)
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
  }
}

// Guide functions
export const guideService = {
  // Get all guides for an organization
  async getByOrganisatieId(organisatieId: string) {
    console.log('Getting guides for organisatie:', organisatieId)
    
    const { data, error } = await supabase
      .from('guides')
      .select('*')
      .eq('organisatie_id', organisatieId)
      .order('created_at', { ascending: false })
    
    if (error) {
      console.error('Error fetching guides:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    console.log('Guides from database:', data)
    return (data || []) as Guide[]
  },

  // Get a single guide by ID
  async getById(id: string) {
    console.log('Getting guide by ID:', id)
    
    const { data, error } = await supabase
      .from('guides')
      .select('*')
      .eq('id', id)
      .single()
    
    if (error) {
      console.error('Supabase error getting guide:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as Guide
  },

  // Create a new guide
  async create(organisatieId: string, formData: GuideFormData, createdBy?: string) {
    console.log('Creating guide:', { organisatieId, formData, createdBy })
    
    const guideData = {
      organisatie_id: organisatieId,
      voornaam: formData.voornaam,
      achternaam: formData.achternaam,
      email: formData.email,
      mobiel: formData.mobiel,
      // status verwijderd - gebruik users.status in plaats daarvan
      
      // Persoonsgegevens
      geboortedatum: formData.geboortedatum || null,
      nationaliteit: formData.nationaliteit || null,
      geslacht: formData.geslacht as 'man' | 'vrouw' | 'anders' || null,
      voorkeurstaal: formData.voorkeurstaal || 'Nederlands',
      
      // Contactgegevens
      adres: formData.adres || null,
      postcode: formData.postcode || null,
      woonplaats: formData.woonplaats || null,
      
      // Noodcontact
      noodcontact_relatie: formData.noodcontact_relatie || null,
      noodcontact_naam: formData.noodcontact_naam || null,
      noodcontact_mobiel: formData.noodcontact_mobiel || null,
      
      // Reis- en documentinformatie
      paspoortnummer: formData.paspoortnummer || null,
      paspoort_vervaldatum: formData.paspoort_vervaldatum || null,
      visum_status: formData.visum_status || null,
      visum_vervaldatum: formData.visum_vervaldatum || null,
      
      // Medische en bijzondere behoeften
      medische_aandoeningen: formData.medische_aandoeningen || null,
      rolstoel: formData.rolstoel || false,
      
      // Toegang & appgebruik
      documenten_verificatiestatus: 'pending' as 'pending' | 'compleet' | 'afgewezen',
      
      created_by: createdBy,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }
    
    console.log('Guide data to insert:', guideData)
    
    const { data, error } = await supabase
      .from('guides')
      .insert(guideData)
      .select()
      .single()
    
    console.log('Supabase create response:', { data, error })
    
    if (error) {
      console.error('Supabase create error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as Guide
  },

  // Create new guide with user account
  async createWithUser(organisatieId: string, formData: GuideFormData, authUserId: string, createdBy?: string) {
    console.log('Creating guide with user account:', { organisatieId, formData, authUserId, createdBy })
    
    // Check if user already exists for this organisation
    const { data: existingUser } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organisatie_id', organisatieId)
      .maybeSingle()
    
    let user
    if (existingUser) {
      console.log('[guideService.createWithUser] User record already exists for this organisation, updating role...')
      
      // User exists, update role to include 'guide' if not already present
      const currentRoles = Array.isArray(existingUser.role) ? existingUser.role : [existingUser.role]
      const updatedRoles = currentRoles.includes('guide') 
        ? currentRoles 
        : [...currentRoles, 'guide']
      
      // Update user record with new role and any other changes
      const { data: updatedUser, error: updateError } = await supabase
        .from('users')
        .update({
          role: updatedRoles,
          voornaam: formData.voornaam,
          achternaam: formData.achternaam,
          mobiel: formData.mobiel,
          status: formData.status as 'actief' | 'inactief' | 'pending',
          updated_at: new Date().toISOString()
        })
        .eq('id', existingUser.id)
        .select()
        .single()
      
      if (updateError) {
        console.error('[guideService.createWithUser] Error updating user account:', updateError)
        throw new Error(`Failed to update user account: ${updateError.message}`)
      }
      
      user = updatedUser
      console.log('[guideService.createWithUser] User record updated with guide role:', user.id)
    } else {
      // Create the user account
      const userData = {
        auth_user_id: authUserId,
        email: formData.email,
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        mobiel: formData.mobiel,
        role: ['guide'] as const,
        organisatie_id: organisatieId,
        status: formData.status as 'actief' | 'inactief' | 'pending',
        created_by: createdBy || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }

      console.log('[guideService.createWithUser] Creating user account with data:', JSON.stringify(userData, null, 2))
      
      const { data: newUser, error: userError } = await supabase
        .from('users')
        .insert(userData)
        .select()
        .single()
      
      if (userError) {
        console.error('[guideService.createWithUser] Error creating user account:', userError)
        
        // Check for duplicate email error and provide user-friendly message
        if (userError.code === '23505' || 
            userError.message.includes('unique_user_email_per_org') ||
            userError.message.includes('duplicate key') ||
            userError.message.includes('unique constraint')) {
          throw new Error(`Er bestaat al een begeleider met dit e-mailadres. Update het profiel van de huidige begeleider, of gebruik een nieuw e-mailadres.`)
        }
        
        throw new Error(`Failed to create user account: ${userError.message}`)
      }
      
      user = newUser
      console.log('[guideService.createWithUser] User account created successfully:', user.id)
    }
    
    // Check if guide record already exists for this auth_user_id and organisatie_id
    const { data: existingGuide } = await supabase
      .from('guides')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organisatie_id', organisatieId)
      .maybeSingle()
    
    let guide
    if (existingGuide) {
      console.log('[guideService.createWithUser] Guide record already exists, updating...')
      
      // Update existing guide record
      const guideUpdateData = {
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        email: formData.email,
        mobiel: formData.mobiel,
        
        // Persoonsgegevens
        geboortedatum: formData.geboortedatum || null,
        nationaliteit: formData.nationaliteit || null,
        geslacht: formData.geslacht as 'man' | 'vrouw' | 'anders' || null,
        voorkeurstaal: formData.voorkeurstaal || 'Nederlands',
        
        // Contactgegevens
        adres: formData.adres || null,
        postcode: formData.postcode || null,
        woonplaats: formData.woonplaats || null,
        
        // Noodcontact
        noodcontact_relatie: formData.noodcontact_relatie || null,
        noodcontact_naam: formData.noodcontact_naam || null,
        noodcontact_mobiel: formData.noodcontact_mobiel || null,
        
        // Reis- en documentinformatie
        paspoortnummer: formData.paspoortnummer || null,
        paspoort_vervaldatum: formData.paspoort_vervaldatum || null,
        visum_status: formData.visum_status || null,
        visum_vervaldatum: formData.visum_vervaldatum || null,
        
        // Medische en bijzondere behoeften
        medische_aandoeningen: formData.medische_aandoeningen || null,
        rolstoel: formData.rolstoel || false,
        
        // Toegang & appgebruik
        documenten_verificatiestatus: existingGuide.documenten_verificatiestatus || 'pending' as 'pending' | 'compleet' | 'afgewezen',
        
        updated_at: new Date().toISOString()
      }
      
      const { data: updatedGuide, error: updateError } = await supabase
        .from('guides')
        .update(guideUpdateData)
        .eq('id', existingGuide.id)
        .select()
        .single()
      
      if (updateError) {
        console.error('[guideService.createWithUser] Error updating guide record:', updateError)
        throw new Error(`Failed to update guide record: ${updateError.message}`)
      }
      
      guide = updatedGuide
      console.log('[guideService.createWithUser] Guide record updated successfully:', guide.id)
    } else {
      // Create new guide record
      const guideData = {
        auth_user_id: authUserId,
        organisatie_id: organisatieId,
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        email: formData.email,
        mobiel: formData.mobiel,
        
        // Persoonsgegevens
        geboortedatum: formData.geboortedatum || null,
        nationaliteit: formData.nationaliteit || null,
        geslacht: formData.geslacht as 'man' | 'vrouw' | 'anders' || null,
        voorkeurstaal: formData.voorkeurstaal || 'Nederlands',
        
        // Contactgegevens
        adres: formData.adres || null,
        postcode: formData.postcode || null,
        woonplaats: formData.woonplaats || null,
        
        // Noodcontact
        noodcontact_relatie: formData.noodcontact_relatie || null,
        noodcontact_naam: formData.noodcontact_naam || null,
        noodcontact_mobiel: formData.noodcontact_mobiel || null,
        
        // Reis- en documentinformatie
        paspoortnummer: formData.paspoortnummer || null,
        paspoort_vervaldatum: formData.paspoort_vervaldatum || null,
        visum_status: formData.visum_status || null,
        visum_vervaldatum: formData.visum_vervaldatum || null,
        
        // Medische en bijzondere behoeften
        medische_aandoeningen: formData.medische_aandoeningen || null,
        rolstoel: formData.rolstoel || false,
        
        // Toegang & appgebruik
        documenten_verificatiestatus: 'pending' as 'pending' | 'compleet' | 'afgewezen',
        
        created_by: createdBy,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
      
      console.log('[guideService.createWithUser] Guide data to insert:', guideData)
      
      const { data: newGuide, error: guideError } = await supabase
        .from('guides')
        .insert(guideData)
        .select()
        .single()
      
      if (guideError) {
        console.error('[guideService.createWithUser] Error creating guide record:', guideError)
        
        // Check for duplicate email error and provide user-friendly message
        if (guideError.code === '23505' || 
            guideError.message.includes('unique_guide_email_per_org') ||
            guideError.message.includes('duplicate key') ||
            guideError.message.includes('unique constraint')) {
          throw new Error(`Er bestaat al een begeleider met dit e-mailadres. Update het profiel van de huidige begeleider, of gebruik een nieuw e-mailadres.`)
        }
        
        throw new Error(`Failed to create guide record: ${guideError.message}`)
      }
      
      guide = newGuide
      console.log('[guideService.createWithUser] Guide record created successfully:', guide.id)
    }
    
    console.log('[guideService.createWithUser] Successfully created/updated guide with user account:', { 
      guideId: guide.id, 
      userId: user.id,
      email: user.email,
      role: user.role
    })
    
    return { guide, user }
  },

  // Update a guide
  async update(id: string, formData: Partial<GuideFormData>) {
    console.log('Updating guide with ID:', id)
    console.log('Update data:', formData)
    
    // Get current guide data to check if email is changing
    const { data: currentGuide, error: fetchError } = await supabase
      .from('guides')
      .select('email, auth_user_id')
      .eq('id', id)
      .single()
    
    if (fetchError) {
      console.error('Error fetching current guide:', fetchError)
      throw new Error(`Database error: ${fetchError.message}`)
    }
    
    const emailChanged = formData.email && currentGuide?.email !== formData.email
    
    const updateData = {
      voornaam: formData.voornaam,
      achternaam: formData.achternaam,
      email: formData.email,
      mobiel: formData.mobiel,
      // status verwijderd - gebruik users.status in plaats daarvan
      // Als status moet worden geupdate, gebruik guideService.updateStatus() of userService.updateStatus()
      profielfoto_url: formData.profielfoto_url || null,
      
      // Persoonsgegevens
      geboortedatum: formData.geboortedatum || null,
      nationaliteit: formData.nationaliteit || null,
      geslacht: formData.geslacht as 'man' | 'vrouw' | 'anders' || null,
      voorkeurstaal: formData.voorkeurstaal || null,
      
      // Contactgegevens
      adres: formData.adres || null,
      postcode: formData.postcode || null,
      woonplaats: formData.woonplaats || null,
      
      // Noodcontact
      noodcontact_relatie: formData.noodcontact_relatie || null,
      noodcontact_naam: formData.noodcontact_naam || null,
      noodcontact_mobiel: formData.noodcontact_mobiel || null,
      
      // Reis- en documentinformatie
      paspoortnummer: formData.paspoortnummer || null,
      paspoort_vervaldatum: formData.paspoort_vervaldatum || null,
      visum_status: formData.visum_status || null,
      visum_vervaldatum: formData.visum_vervaldatum || null,
      
      // Medische en bijzondere behoeften
      medische_aandoeningen: formData.medische_aandoeningen || null,
      rolstoel: formData.rolstoel || false,
      
      updated_at: new Date().toISOString()
    }
    
    const { data, error } = await supabase
      .from('guides')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()
    
    console.log('Supabase update response:', { data, error })
    
    if (error) {
      console.error('Supabase update error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    // If email changed and auth_user_id exists, update auth.users via admin client
    if (emailChanged && currentGuide?.auth_user_id && formData.email) {
      try {
        const supabaseAdmin = getSupabaseAdmin()
        const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
          currentGuide.auth_user_id,
          { email: formData.email }
        )
        
        if (authUpdateError) {
          console.error('Error updating auth.users email:', authUpdateError)
          // Don't throw error here - the guide update succeeded, we just log the auth.users update failure
          console.warn('Warning: Guide email updated but auth.users email update failed. User may need to use old email for login.')
        } else {
          console.log('Successfully updated auth.users email for guide:', currentGuide.auth_user_id)
        }
      } catch (authError) {
        console.error('Exception updating auth.users email:', authError)
        // Don't throw - the main update succeeded
      }
    }
    
    return data as Guide
  },

  // Update only the status of a guide (only updates public.users, not guides table)
  // Note: guides.status column has been removed - status is now only stored in users.status
  async updateStatus(id: string, status: 'actief' | 'inactief' | 'pending') {
    console.log('Updating guide status (in public.users only):', { id, status })
    
    // First, get the guide to find auth_user_id
    const { data: guideData, error: fetchError } = await supabase
      .from('guides')
      .select('auth_user_id')
      .eq('id', id)
      .single()
    
    if (fetchError) {
      console.error('Error fetching guide:', fetchError)
      throw new Error(`Failed to fetch guide: ${fetchError.message}`)
    }
    
    if (!guideData?.auth_user_id) {
      throw new Error('Guide has no auth_user_id, cannot update user status')
    }
    
    // Update status ONLY in public.users (guides.status column no longer exists)
    const { data: userData, error: userUpdateError } = await supabase
      .from('users')
      .update({
        status: status,
        updated_at: new Date().toISOString()
      })
      .eq('auth_user_id', guideData.auth_user_id)
      .contains('role', ['guide'])
      .select()
      .single()
    
    if (userUpdateError) {
      console.error('Error updating user status:', userUpdateError)
      throw new Error(`Database error: ${userUpdateError.message}`)
    }
    
    // Get the updated guide to return (but status in guides table is ignored)
    const { data: guideResult, error: guideFetchError } = await supabase
      .from('guides')
      .select()
      .eq('id', id)
      .single()
    
    if (guideFetchError) {
      console.error('Error fetching updated guide:', guideFetchError)
      throw new Error(`Failed to fetch guide: ${guideFetchError.message}`)
    }
    
    console.log('Guide user status updated successfully in public.users')
    return guideResult as Guide
  },

  // Update only the profile photo URL of a guide
  async updateProfilePhoto(id: string, profielfoto_url: string) {
    console.log('Updating guide profile photo:', { id, profielfoto_url })
    
    const { data, error } = await supabase
      .from('guides')
      .update({ 
        profielfoto_url: profielfoto_url,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single()
    
    if (error) {
      console.error('Supabase profile photo update error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    console.log('Guide profile photo updated successfully')
    return data as Guide
  },

  // Delete a guide
  async delete(id: string) {
    console.log('Deleting guide with ID:', id)
    
    // First, get the guide to find their auth_user_id
    const { data: guide, error: fetchError } = await supabase
      .from('guides')
      .select('auth_user_id')
      .eq('id', id)
      .single()

    if (fetchError) {
      console.error('Error fetching guide:', fetchError)
      throw new Error(`Failed to find guide: ${fetchError.message}`)
    }

    // Note: Storage cleanup is now handled in the API route (server-side)
    // This function is called from both client and server, so we skip storage cleanup here
    // to avoid "Supabase configuration missing" errors on the client

    // Delete the guide record
    const { error } = await supabase
      .from('guides')
      .delete()
      .eq('id', id)
    
    if (error) {
      console.error('Supabase delete error:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    // Delete the auth user if it exists
    if (guide?.auth_user_id) {
      console.log('Deleting auth user:', guide.auth_user_id)
      
      try {
        const response = await fetch('/api/auth/delete-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: guide.auth_user_id })
        })

        if (!response.ok) {
          const errorData = await response.json()
          console.error('Error deleting auth user:', errorData)
          // Don't throw here - guide is already deleted
        }
      } catch (error) {
        console.error('Error calling delete-user API:', error)
        // Don't throw here - guide is already deleted
      }
    }
    
    console.log('Guide deleted successfully')
    return null
  },

  // Get count of active guides for an organization
  async getActiveCountByOrganisatieId(organisatieId: string) {
    console.log('Fetching active guides count for organisatie:', organisatieId)
    
    const { count, error } = await supabase
      .from('guides')
      .select('*', { count: 'exact', head: true })
      .eq('organisatie_id', organisatieId)
      .eq('status', 'actief')
    
    if (error) {
      console.error('Supabase error getting guides count:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    console.log('Active guides count:', count)
    return count || 0
  },

  // Get guide by auth user ID (optionally filtered by organisatie_id for multi-org support)
  async getByAuthUserId(authUserId: string, organisatieId?: string) {
    console.log('Fetching guide by auth user ID:', authUserId, 'organisatie_id:', organisatieId)
    
    let query = supabase
      .from('guides')
      .select('*')
      .eq('auth_user_id', authUserId)
    
    // If organisatie_id is provided, filter by it (multi-org support)
    if (organisatieId) {
      query = query.eq('organisatie_id', organisatieId)
    }
    
    // Use single() if organisatie_id is provided, otherwise use limit(1) to get first record
    if (organisatieId) {
      const { data, error } = await query.single()
      
      if (error) {
        console.error('Error fetching guide by auth user ID:', error)
        if (error.code === 'PGRST116') {
          // No rows returned
          return null
        }
        throw new Error(`Database error: ${error.message}`)
      }
      
      return data as Guide
    } else {
      // No organisatie_id: get first record (for backward compatibility)
      const { data, error } = await query.limit(1).maybeSingle()
      
      if (error) {
        // Check if error is due to multiple records
        if (error.code === 'PGRST116' || error.message?.includes('multiple')) {
          console.error('Error: Multiple guide records found for auth_user_id. Please provide organisatie_id.')
          throw new Error(`Multiple guide records found. Please provide organisatie_id.`)
        }
        console.error('Error fetching guide by auth user ID:', error)
        if (error.code === 'PGRST116') {
          // No rows returned
          return null
        }
        throw new Error(`Database error: ${error.message}`)
      }
      
      return data as Guide | null
    }
  },

  // Fetch travels for a specific guide
  async getTravelsByGuideId(guideId: string) {
    console.log('Fetching trips for guide:', guideId)
    
    // Get trips where guide is directly assigned (via trips.begeleider_id)
    const { data: directTrips, error: directError } = await supabase
      .from('trips')
      .select('id, reisnaam, startdatum, einddatum, status, reiscode')
      .eq('begeleider_id', guideId)

    if (directError) {
      console.error('Error fetching direct trips:', directError)
      throw new Error(`Database error: ${directError.message}`)
    }

    // Get trips where guide is assigned via groups (via groups.guide_id)
    const { data: groupTrips, error: groupError } = await supabase
      .from('groups')
      .select(`
        trip:trips!inner(
          id,
          reisnaam,
          startdatum,
          einddatum,
          status,
          reiscode
        )
      `)
      .eq('guide_id', guideId)

    if (groupError) {
      console.error('Error fetching trips via groups:', groupError)
      throw new Error(`Database error: ${groupError.message}`)
    }

    // Combine and deduplicate trips
    const allTripIds = new Set<string>()
    const trips: any[] = []

    // Add direct trips
    if (directTrips) {
      directTrips.forEach(trip => {
        if (!allTripIds.has(trip.id)) {
          allTripIds.add(trip.id)
          trips.push(trip)
        }
      })
    }

    // Add trips from groups
    if (groupTrips) {
      groupTrips.forEach((group: any) => {
        if (group.trip && !allTripIds.has(group.trip.id)) {
          allTripIds.add(group.trip.id)
          trips.push(group.trip)
        }
      })
    }

    // Sort by startdatum (newest first - descending)
    trips.sort((a, b) => {
      const dateA = new Date(a.startdatum).getTime()
      const dateB = new Date(b.startdatum).getTime()
      return dateB - dateA // Descending (newest first)
    })

    // Transform to GuideTravel format
    const guideTravels: GuideTravel[] = trips.map(trip => ({
      id: trip.id,
      guide_id: guideId,
      travel_name: trip.reisnaam,
      travel_date: trip.startdatum,
      travel_status: trip.status as 'gepland' | 'op_reis' | 'voltooid' | 'geannuleerd' | 'gearchiveerd',
      created_at: trip.created_at || new Date().toISOString(),
      updated_at: trip.updated_at || new Date().toISOString()
    }))

    console.log(`Found ${guideTravels.length} trips for guide ${guideId}`)
    return guideTravels
  },

  // Fetch documents for a specific guide
  async getDocumentsByGuideId(guideId: string) {
    const { data, error } = await supabase
      .from('guide_documents')
      .select('*')
      .eq('guide_id', guideId)
      .order('upload_date', { ascending: false })

    if (error) {
      console.error('Error fetching guide documents:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as GuideDocument[]
  },

  // Add a document for a guide
  async addDocument(guideId: string, documentName: string, documentUrl: string, documentType?: string) {
    const { data, error } = await supabase
      .from('guide_documents')
      .insert({
        guide_id: guideId,
        document_name: documentName,
        document_url: documentUrl,
        document_type: documentType,
      })
      .select()
      .single()

    if (error) {
      console.error('Error adding guide document:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as GuideDocument
  },

  // Update a document file (overwrite existing document)
  async updateDocumentFile(documentId: string, newDocumentUrl: string) {
    console.log('Updating document file:', { documentId, newDocumentUrl })
    
    const { data, error } = await supabase
      .from('guide_documents')
      .update({ 
        document_url: newDocumentUrl,
        upload_date: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', documentId)
      .select()

    if (error) {
      console.error('Error updating guide document file:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    if (!data || data.length === 0) {
      console.error('No document found with ID:', documentId)
      throw new Error('Document niet gevonden')
    }

    if (data.length > 1) {
      console.error('Multiple documents found with ID:', documentId)
      throw new Error('Meerdere documenten gevonden met hetzelfde ID')
    }
    
    console.log('Document file updated successfully:', data[0])
    return data[0] as GuideDocument
  },

  // Delete a document for a guide
  // Note: Storage cleanup is now handled via API route /api/guides/documents/[documentId]
  // This function only deletes from database for backwards compatibility
  async deleteDocument(documentId: string) {
    const { error } = await supabase
      .from('guide_documents')
      .delete()
      .eq('id', documentId)

    if (error) {
      console.error('Error deleting guide document:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return true
  }
}

// Pilgrim service
export const pilgrimService = {
  // Get all pilgrims (for admin use)
  async getAll() {
    console.log('Fetching all pilgrims')
    
    const { data, error } = await supabase
      .from('pilgrims')
      .select('*')
      .order('achternaam', { ascending: true })

    if (error) {
      console.error('Error fetching all pilgrims:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return data || []
  },

  // Get all pilgrims for an organization
  async getByOrganisatieId(organisatieId: string) {
    console.log('Fetching pilgrims for organisation:', organisatieId)
    
    const { data, error } = await supabase
      .from('pilgrims')
      .select(`
        *,
        trip_pilgrims(
          trip_id,
          trips(
            id,
            reisnaam
          )
        )
      `)
      .eq('organisatie_id', organisatieId)
      .order('achternaam', { ascending: true })

    if (error) {
      console.error('Error fetching pilgrims:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return data || []
  },

  // Get pilgrim by ID
  async getById(pilgrimId: string) {
    console.log('Getting pilgrim by ID:', pilgrimId)
    
    const { data, error } = await supabase
      .from('pilgrims')
      .select('*')
      .eq('id', pilgrimId)
      .single()

    if (error) {
      console.error('Error fetching pilgrim:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return data
  },

  // Get pilgrim by auth user ID (optionally filtered by organisatie_id for multi-org support)
  async getByAuthUserId(authUserId: string, organisatieId?: string) {
    console.log('Getting pilgrim by auth user ID:', authUserId, 'organisatie_id:', organisatieId)
    
    let query = supabase
      .from('pilgrims')
      .select('*')
      .eq('auth_user_id', authUserId)
    
    // If organisatie_id is provided, filter by it (multi-org support)
    if (organisatieId) {
      query = query.eq('organisatie_id', organisatieId)
    }
    
    // Use single() if organisatie_id is provided, otherwise use limit(1) to get first record
    if (organisatieId) {
      const { data, error } = await query.single()
      
      if (error) {
        console.error('Error fetching pilgrim:', error)
        throw new Error(`Database error: ${error.message}`)
      }
      
      return data
    } else {
      // No organisatie_id: get first record (for backward compatibility)
      const { data, error } = await query.limit(1).maybeSingle()
      
      if (error) {
        // Check if error is due to multiple records
        if (error.code === 'PGRST116' || error.message?.includes('multiple')) {
          console.error('Error: Multiple pilgrim records found for auth_user_id. Please provide organisatie_id.')
          throw new Error(`Multiple pilgrim records found. Please provide organisatie_id.`)
        }
        console.error('Error fetching pilgrim:', error)
        throw new Error(`Database error: ${error.message}`)
      }
      
      return data
    }
  },

  // Get pilgrims available for a specific trip (not linked to any active trip)
  async getAvailableForTrip(tripId: string, organisatieId: string) {
    console.log('Getting pilgrims available for trip:', tripId, 'in organisation:', organisatieId)
    
    // Get all pilgrims in the organisation
    const { data: allPilgrims, error: pilgrimsError } = await supabase
      .from('pilgrims')
      .select('*')
      .eq('organisatie_id', organisatieId)

    if (pilgrimsError) {
      console.error('Error fetching pilgrims:', pilgrimsError)
      throw new Error(`Database error: ${pilgrimsError.message}`)
    }

    console.log('All pilgrims in organisation:', allPilgrims?.length || 0)

    if (!allPilgrims || allPilgrims.length === 0) {
      return []
    }

    // Get all trips for this organisation with status 'op_reis' or 'gepland'
    const { data: activeTrips, error: tripsError } = await supabase
      .from('trips')
      .select('id, status')
      .eq('organisatie_id', organisatieId)
      .in('status', ['op_reis', 'gepland'])

    if (tripsError) {
      console.error('Error fetching active trips:', tripsError)
      throw new Error(`Database error: ${tripsError.message}`)
    }

    console.log('Active trips found:', activeTrips?.length || 0, activeTrips)

    if (!activeTrips || activeTrips.length === 0) {
      // No active trips, all pilgrims are available
      return allPilgrims
    }

    // Get all trip_pilgrims for these active trips
    const activeTripIds = activeTrips.map(trip => trip.id)
    const { data: linkedPilgrims, error: linkedError } = await supabase
      .from('trip_pilgrims')
      .select('pilgrim_id, trip_id')
      .in('trip_id', activeTripIds)

    if (linkedError) {
      console.error('Error fetching linked pilgrims:', linkedError)
      throw new Error(`Database error: ${linkedError.message}`)
    }

    console.log('Linked pilgrims found:', linkedPilgrims?.length || 0, linkedPilgrims)

    // Get pilgrim IDs that are linked to active trips (including current trip)
    const linkedPilgrimIds = new Set(
      linkedPilgrims?.map(tp => tp.pilgrim_id) || []
    )

    console.log('Linked pilgrim IDs (all active trips):', Array.from(linkedPilgrimIds))

    // Filter out pilgrims that are linked to active trips
    const availablePilgrims = allPilgrims.filter(pilgrim => !linkedPilgrimIds.has(pilgrim.id))

    console.log('Available pilgrims for trip:', availablePilgrims.length)
    console.log('Available pilgrim names:', availablePilgrims.map(p => `${p.voornaam} ${p.achternaam}`))
    return availablePilgrims
  },

  // Create pilgrim
  async create(pilgrimData: Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'>) {
    console.log('Creating pilgrim:', pilgrimData)
    
    const { data, error } = await supabase
      .from('pilgrims')
      .insert({
        ...pilgrimData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) {
      console.error('Error creating pilgrim:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return data as Pilgrim
  },

  // Update pilgrim
  // Note: auth.users.email update should be done via API route /api/pilgrims/[id]
  // This function only updates the pilgrims table
  async update(pilgrimId: string, pilgrimData: Partial<Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'>>) {
    console.log('Updating pilgrim:', { pilgrimId, pilgrimData })
    
    const { data, error } = await supabase
      .from('pilgrims')
      .update({
        ...pilgrimData,
        updated_at: new Date().toISOString()
      })
      .eq('id', pilgrimId)
      .select()
      .single()

    if (error) {
      console.error('Error updating pilgrim:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return data as Pilgrim
  },

  // Update pilgrim status - DEPRECATED: Use userService.updateStatus() instead
  // This function is kept for backwards compatibility but does nothing
  // Status is now managed via users.status, not pilgrims.accountstatus
  async updateStatus(pilgrimId: string, status: 'Actief' | 'Inactief') {
    console.warn('pilgrimService.updateStatus() is deprecated. Use userService.updateStatus() instead.')
    // This function is no longer used - status is managed via users.status
    // Return the pilgrim record without updating anything
    const { data, error } = await supabase
      .from('pilgrims')
      .select()
      .eq('id', pilgrimId)
      .single()

    if (error) {
      console.error('Error fetching pilgrim:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return data as Pilgrim
  },

  // Delete pilgrim
  async delete(pilgrimId: string) {
    console.log('Deleting pilgrim:', pilgrimId)
    
    // First, get the pilgrim to find their auth_user_id and other info needed for storage cleanup
    const { data: pilgrim, error: fetchError } = await supabase
      .from('pilgrims')
      .select('auth_user_id')
      .eq('id', pilgrimId)
      .single()

    if (fetchError) {
      console.error('Error fetching pilgrim:', fetchError)
      throw new Error(`Failed to find pilgrim: ${fetchError.message}`)
    }

    // Note: Storage cleanup is now handled in the API route (server-side)
    // This function is called from both client and server, so we skip storage cleanup here
    // to avoid "Supabase configuration missing" errors on the client

    // Remove pilgrim from all room assignments before deleting
    try {
      const removedAssignments = await roomAssignmentService.removePilgrimFromAllRooms(pilgrimId)
      if (removedAssignments.length > 0) {
        console.log(`Removed pilgrim from ${removedAssignments.length} room assignment(s) before deletion`)
      }
    } catch (error) {
      console.error('Error removing pilgrim from room assignments before deletion:', error)
      // Continue with deletion even if room assignment removal fails
    }

    // Delete the pilgrim record (this will cascade to users table via FK)
    const { error: deleteError } = await supabase
      .from('pilgrims')
      .delete()
      .eq('id', pilgrimId)

    if (deleteError) {
      console.error('Error deleting pilgrim:', deleteError)
      throw new Error(`Database error: ${deleteError.message}`)
    }

    // Delete the auth user if it exists
    if (pilgrim?.auth_user_id) {
      console.log('Deleting auth user:', pilgrim.auth_user_id)
      
      try {
        const response = await fetch('/api/auth/delete-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: pilgrim.auth_user_id })
        })

        if (!response.ok) {
          const errorData = await response.json()
          console.error('Error deleting auth user:', errorData)
          // Don't throw here - pilgrim is already deleted
        }
      } catch (error) {
        console.error('Error calling delete-user API:', error)
        // Don't throw here - pilgrim is already deleted
      }
    }
    
    console.log('Successfully deleted pilgrim and removed from all room assignments')
  },

  // Create pilgrim with user account
  async createWithUser(pilgrimData: Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'>, password: string, authUserId: string, createdBy?: string, status?: 'actief' | 'inactief') {
    console.log('Creating pilgrim with user account:', pilgrimData.email, 'Auth User ID:', authUserId, 'Created by:', createdBy)
    
    // Check if user record already exists for this organisation
    // In multi-org model, each organisation should have its own user record, even with same auth_user_id
    const { data: existingUser } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organisatie_id', pilgrimData.organisatie_id)
      .maybeSingle()
    
    let userData
    let userWasCreated = false // Track if we created a new user
    
    if (existingUser) {
      console.log('User record already exists for this organisation, using existing user:', existingUser.id)
      userData = existingUser
    } else {
      // Create user record in public.users table
      // Note: voornaam and achternaam are synced from pilgrims table via database triggers,
      // but we set them here as initial values for consistency
      const { data: newUserData, error: userError } = await supabase
        .from('users')
        .insert({
          auth_user_id: authUserId,
          email: pilgrimData.email,
          voornaam: pilgrimData.voornaam,
          achternaam: pilgrimData.achternaam,
          role: ['pilgrim'],
          organisatie_id: pilgrimData.organisatie_id,
          status: status || 'actief',
          created_by: createdBy || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (userError) {
        console.error('Error creating user record:', userError)
        
        // Check for duplicate email error and provide user-friendly message
        if (userError.code === '23505' || 
            userError.message.includes('unique_user_email_per_org') ||
            userError.message.includes('duplicate key') ||
            userError.message.includes('unique constraint')) {
          throw new Error(`Er bestaat al een pelgrim met dit e-mailadres. Update het profiel van de huidige pelgrim, of gebruik een nieuw e-mailadres.`)
        }
        
        throw new Error(`Failed to create user record: ${userError.message}`)
      }
      
      userData = newUserData
      userWasCreated = true // Mark that we created this user
    }

    try {
      // Create pilgrim record
      // Note: accountstatus is removed from code - status is now managed via users.status
      // The accountstatus column still exists in database with DEFAULT value until Fase 3
      const { data: pilgrimRecord, error: pilgrimError } = await supabase
        .from('pilgrims')
        .insert({
          ...pilgrimData,
          auth_user_id: authUserId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (pilgrimError) {
        console.error('Error creating pilgrim record:', pilgrimError)
        
        // Rollback: If we created a new user and pilgrim creation failed, delete the user records
        // Note: auth user deletion is handled by the frontend if it was newly created
        if (userWasCreated) {
          console.log('Rolling back: Deleting newly created user record from public.users due to pilgrim creation failure')
          
          try {
            // Delete from public.users only (auth user deletion is handled by frontend)
            const { error: deleteUserError } = await supabase
              .from('users')
              .delete()
              .eq('id', userData.id)
            
            if (deleteUserError) {
              console.error('Error deleting user from public.users during rollback:', deleteUserError)
            } else {
              console.log('Successfully deleted user from public.users during rollback')
            }
          } catch (rollbackError) {
            console.error('Error during rollback cleanup:', rollbackError)
            // Log but don't throw - we want the original error to be thrown
          }
        }
        
        // Check for duplicate email error and provide user-friendly message
        if (pilgrimError.code === '23505' || 
            pilgrimError.message.includes('unique_pilgrim_email_per_org') ||
            pilgrimError.message.includes('duplicate key') ||
            pilgrimError.message.includes('unique constraint')) {
          throw new Error(`Er bestaat al een pelgrim met dit e-mailadres. Update het profiel van de huidige pelgrim, of gebruik een nieuw e-mailadres.`)
        }
        
        throw new Error(`Failed to create pilgrim record: ${pilgrimError.message}`)
      }

      return {
        pilgrim: pilgrimRecord as Pilgrim,
        user: userData
      }
    } catch (error) {
      // Re-throw the error (already handled rollback above if needed)
      throw error
    }
  },

  // Get all trips for a pilgrim
  async getTripsByPilgrimId(pilgrimId: string) {
    console.log('Getting trips for pilgrim:', pilgrimId)
    
    const { data, error } = await supabase
      .from('trip_pilgrims')
      .select(`
        *,
        trips(
          id,
          reisnaam,
          reiscode,
          startdatum,
          einddatum,
          status
        )
      `)
      .eq('pilgrim_id', pilgrimId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching pilgrim trips:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    // Transform to return trip data with link info
    return (data || []).map(item => ({
      ...item.trips,
      groep_naam: item.groep_naam
    }))
  },

  // Get all documents for a pilgrim
  async getDocumentsByPilgrimId(pilgrimId: string) {
    const { data, error } = await supabase
      .from('pilgrim_documents')
      .select('*')
      .eq('pilgrim_id', pilgrimId)
      .order('upload_date', { ascending: false })

    if (error) {
      console.error('Error fetching pilgrim documents:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as any[]
  },

  // Delete a document
  // Note: Storage cleanup is now handled via API route /api/pilgrims/documents/[documentId]
  // This function only deletes from database for backwards compatibility
  async deleteDocument(documentId: string) {
    const { error } = await supabase
      .from('pilgrim_documents')
      .delete()
      .eq('id', documentId)

    if (error) {
      console.error('Error deleting pilgrim document:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return true
  },

  // Get related pilgrims (those who share bookings)
  // Uses booking_pilgrims as persistent source - survives booking cancellation
  async getRelatedPilgrims(pilgrimId: string) {
    console.log('Getting related pilgrims for:', pilgrimId)
    
    // Step 1: Find all booking_ids for this pilgrim via booking_pilgrims
    const { data: pilgrimBookingRecords, error: bookingsError } = await supabase
      .from('booking_pilgrims')
      .select('booking_id')
      .eq('pilgrim_id', pilgrimId)

    if (bookingsError) {
      console.error('Error fetching pilgrim booking records:', bookingsError)
      throw new Error(`Database error: ${bookingsError.message}`)
    }

    if (!pilgrimBookingRecords || pilgrimBookingRecords.length === 0) {
      return []
    }

    // Extract unique booking_ids
    const bookingIds = [...new Set(pilgrimBookingRecords.map(b => b.booking_id).filter(Boolean))]
    
    if (bookingIds.length === 0) {
      return []
    }

    // Step 2: Find all other pilgrims (siblings) who share these booking_ids
    // Include booking and trip data for display
    const { data: relatedPilgrimRecords, error: relatedError } = await supabase
      .from('booking_pilgrims')
      .select(`
        id,
        pilgrim_id,
        first_name,
        last_name,
        booking:bookings!inner(
          id,
          booking_number,
          booking_status,
          trip:trips!left(
            id,
            reisnaam,
            startdatum,
            einddatum
          )
        ),
        pilgrim:pilgrims!left(
          id,
          voornaam,
          achternaam
        )
      `)
      .in('booking_id', bookingIds)
      .neq('pilgrim_id', pilgrimId) // Exclude the current pilgrim

    if (relatedError) {
      console.error('Error fetching related pilgrims:', relatedError)
      throw new Error(`Database error: ${relatedError.message}`)
    }

    if (!relatedPilgrimRecords || relatedPilgrimRecords.length === 0) {
      return []
    }

    // Get trip IDs for relationship lookup
    const tripIds = [...new Set(
      relatedPilgrimRecords
        .map((r: any) => r.booking?.trip?.id)
        .filter(Boolean)
    )]

    // Step 3: Get stored relationships from pilgrim_relationships table
    let storedRelationships: any[] = []
    if (tripIds.length > 0) {
      const { data: relationshipsData, error: relationshipsError } = await supabase
        .from('pilgrim_relationships')
        .select('*')
        .eq('pilgrim_id', pilgrimId)
        .in('trip_id', tripIds)

      if (relationshipsError) {
        console.error('Error fetching stored relationships:', relationshipsError)
        // Continue without stored relationships
      } else {
        storedRelationships = relationshipsData || []
      }
    }

    // Create a map of stored relationships
    const relationshipMap = new Map()
    storedRelationships.forEach((rel: any) => {
      relationshipMap.set(`${rel.related_pilgrim_id}-${rel.trip_id}`, rel.relationship_type)
    })

    // Step 4: Transform the data to match frontend expectations
    const relationships = relatedPilgrimRecords.map((item: any) => {
      const booking = item.booking
      const trip = booking?.trip
      const pilgrim = item.pilgrim
      
      // Use pilgrims table data if available, otherwise fallback to booking_pilgrims snapshot
      const voornaam = pilgrim?.voornaam || item.first_name || '-'
      const achternaam = pilgrim?.achternaam || item.last_name || '-'
      const relatedPilgrimId = item.pilgrim_id || pilgrim?.id
      
      const tripId = trip?.id
      const relationshipKey = tripId ? `${relatedPilgrimId}-${tripId}` : null
      const storedRelationship = relationshipKey ? relationshipMap.get(relationshipKey) : null
      
      return {
        id: relatedPilgrimId,
        voornaam,
        achternaam,
        relatie: storedRelationship || 'mede-boeker', // Use stored relationship or default
        reis: trip?.reisnaam || 'Onbekende reis',
        reis_id: tripId,
        booking_number: booking?.booking_number,
        booking_status: booking?.booking_status, // Include for UI indicator
        startdatum: trip?.startdatum,
        einddatum: trip?.einddatum,
        relationship_id: storedRelationships.find((rel: any) => 
          rel.related_pilgrim_id === relatedPilgrimId && rel.trip_id === tripId
        )?.id
      }
    })

    // Sort by trip name
    return relationships.sort((a, b) => (a.reis || '').localeCompare(b.reis || ''))
  },

  // Get bookings for a specific pilgrim
  async getBookingsByPilgrimId(pilgrimId: string) {
    console.log('Getting bookings for pilgrim:', pilgrimId)
    
    // Get bookings via booking_pilgrims where pilgrim_id matches
    const { data: bookingPilgrims, error: bookingPilgrimsError } = await supabase
      .from('booking_pilgrims')
      .select(`
        booking_id,
        bookings(
          id,
          booking_number,
          created_at,
          booking_status,
          payment_status,
          trip:trips!left(
            id,
            reisnaam,
            startdatum,
            einddatum
          )
        )
      `)
      .eq('pilgrim_id', pilgrimId)

    if (bookingPilgrimsError) {
      console.error('Error fetching pilgrim bookings:', bookingPilgrimsError)
      throw new Error(`Database error: ${bookingPilgrimsError.message}`)
    }

    if (!bookingPilgrims || bookingPilgrims.length === 0) {
      return []
    }

    // Transform the data to match the expected format
    const bookings = bookingPilgrims
      .filter(bp => bp.bookings) // Filter out null bookings
      .map(bp => ({
        id: bp.bookings.id,
        booking_number: bp.bookings.booking_number,
        created_at: bp.bookings.created_at,
        booking_status: bp.bookings.booking_status,
        payment_status: bp.bookings.payment_status,
        trip: bp.bookings.trip
      }))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) // Sort by date descending

    return bookings
  },

  // Update relationship between pilgrims
  async updatePilgrimRelationship(pilgrimId: string, relatedPilgrimId: string, tripId: string, relationshipType: string) {
    console.log('Updating pilgrim relationship:', { pilgrimId, relatedPilgrimId, tripId, relationshipType })
    
    // Check if relationship already exists
    const { data: existingRelationship, error: checkError } = await supabase
      .from('pilgrim_relationships')
      .select('id')
      .eq('pilgrim_id', pilgrimId)
      .eq('related_pilgrim_id', relatedPilgrimId)
      .eq('trip_id', tripId)
      .single()

    if (checkError && checkError.code !== 'PGRST116') { // PGRST116 = no rows returned
      console.error('Error checking existing relationship:', checkError)
      throw new Error(`Database error: ${checkError.message}`)
    }

    if (existingRelationship) {
      // Update existing relationship
      const { error: updateError } = await supabase
        .from('pilgrim_relationships')
        .update({ relationship_type: relationshipType })
        .eq('id', existingRelationship.id)

      if (updateError) {
        console.error('Error updating relationship:', updateError)
        throw new Error(`Database error: ${updateError.message}`)
      }
    } else {
      // Create new relationship
      const { error: insertError } = await supabase
        .from('pilgrim_relationships')
        .insert({
          pilgrim_id: pilgrimId,
          related_pilgrim_id: relatedPilgrimId,
          trip_id: tripId,
          relationship_type: relationshipType
        })

      if (insertError) {
        console.error('Error creating relationship:', insertError)
        throw new Error(`Database error: ${insertError.message}`)
      }
    }

    return true
  },

  // Get notes for a pilgrim
  async getNotesByPilgrimId(pilgrimId: string) {
    console.log('Getting notes for pilgrim:', pilgrimId)
    
    const { data, error } = await supabase
      .from('pilgrim_notes')
      .select(`
        *,
        user:users(
          voornaam,
          achternaam
        )
      `)
      .eq('pilgrim_id', pilgrimId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching pilgrim notes:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return (data || []).map((note: any) => ({
      ...note,
      // Zorg dat attachment_urls altijd een array is (fallback op single attachment_url)
      attachment_urls: Array.isArray(note.attachment_urls)
        ? note.attachment_urls
        : (note.attachment_urls?.length ? note.attachment_urls : (note.attachment_url ? [note.attachment_url] : [])),
      user_name: note.user ? `${note.user.voornaam} ${note.user.achternaam}` : 'Onbekende gebruiker'
    }))
  },

  // Create a new note for a pilgrim
  async createNote(pilgrimId: string, userId: string, noteData: {
    note_text: string
    contact_method: string
    contact_reason?: string
    attachment_url?: string
    attachment_urls?: string[]
  }) {
    console.log('Creating note for pilgrim:', pilgrimId)
    
    const { data, error } = await supabase
      .from('pilgrim_notes')
      .insert({
        pilgrim_id: pilgrimId,
        user_id: userId,
        note_text: noteData.note_text,
        contact_method: noteData.contact_method,
        contact_reason: noteData.contact_reason || null,
        attachment_url: noteData.attachment_url || null,
        attachment_urls: noteData.attachment_urls && noteData.attachment_urls.length > 0 ? noteData.attachment_urls : undefined
      })
      .select(`
        *,
        user:users(
          voornaam,
          achternaam
        )
      `)
      .single()

    if (error) {
      console.error('Error creating note:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return {
      ...data,
      attachment_urls: Array.isArray((data as any).attachment_urls) ? (data as any).attachment_urls : ((data as any).attachment_url ? [(data as any).attachment_url] : []),
      user_name: (data as any).user ? `${(data as any).user.voornaam} ${(data as any).user.achternaam}` : 'Onbekende gebruiker'
    }
  },

  // Update a note
  // Note: Storage cleanup is now handled via API route /api/pilgrims/notes/[noteId]
  // This function only updates the database for backwards compatibility
  async updateNote(noteId: string, noteData: {
    note_text?: string
    contact_method?: string
    contact_reason?: string
    attachment_urls?: string[] | null
  }) {
    console.log('Updating note:', noteId)
    
    const { data, error } = await supabase
      .from('pilgrim_notes')
      .update(noteData)
      .eq('id', noteId)
      .select(`
        *,
        user:users(
          voornaam,
          achternaam
        )
      `)
      .single()

    if (error) {
      console.error('Error updating note:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return {
      ...data,
      attachment_urls: Array.isArray((data as any).attachment_urls) ? (data as any).attachment_urls : ((data as any).attachment_url ? [(data as any).attachment_url] : []),
      user_name: (data as any).user ? `${(data as any).user.voornaam} ${(data as any).user.achternaam}` : 'Onbekende gebruiker'
    }
  },

  // Delete a note
  async deleteNote(noteId: string) {
    console.log('Deleting note:', noteId)
    
    const { error } = await supabase
      .from('pilgrim_notes')
      .delete()
      .eq('id', noteId)

    if (error) {
      console.error('Error deleting note:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    return true
  }
}

// Trip service
export const tripService = {
  // Helper function to check if trip is archived
  async isArchived(tripId: string): Promise<boolean> {
    const { data, error } = await supabase
      .from('trips')
      .select('status')
      .eq('id', tripId)
      .single()
    
    if (error || !data) {
      console.error('Error checking trip status:', error)
      // If we can't check, assume it's not archived to avoid blocking legitimate operations
      return false
    }
    
    return data.status === 'gearchiveerd'
  },

  // Get count of active trips (status 'op_reis' or 'gepland') for an organization
  async getActiveTripsCount(organisatieId: string): Promise<number> {
    console.log('Getting active trips count for organisatie:', organisatieId)
    
    // First, get all trips for this organization to see what we're working with
    const { data: allTrips, error: allTripsError } = await supabase
      .from('trips')
      .select('id, status, reisnaam')
      .eq('organisatie_id', organisatieId)
    
    if (allTripsError) {
      console.error('Error fetching all trips:', allTripsError)
    } else {
      console.log(`Total trips for organisatie ${organisatieId}:`, allTrips?.length || 0)
      if (allTrips && allTrips.length > 0) {
        const tripsByStatus = allTrips.reduce((acc: any, trip: any) => {
          acc[trip.status] = (acc[trip.status] || 0) + 1
          return acc
        }, {})
        console.log('Trips by status:', tripsByStatus)
        console.log('All trips:', allTrips.map((t: any) => `${t.reisnaam} (${t.status})`))
      }
    }
    
    // Now get the count of active trips
    const { count, error } = await supabase
      .from('trips')
      .select('id', { count: 'exact', head: true })
      .eq('organisatie_id', organisatieId)
      .in('status', ['op_reis', 'gepland'])
    
    if (error) {
      console.error('Error counting active trips:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    console.log('Active trips count (op_reis + gepland):', count || 0)
    return count || 0
  },

  // Get all trips for an organization
  async getByOrganisatieId(organisatieId: string) {
    console.log('Fetching trips for organisation:', organisatieId)
    const { data, error } = await supabase
      .from('trips')
      .select(`
        *,
        begeleider:guides!trips_begeleider_id_fkey(
          id,
          voornaam,
          achternaam
        ),
        trip_pilgrims(
          id
        ),
        groups(
          id
        ),
        trip_accommodations(
          id,
          city,
          check_in_date,
          check_out_date
        )
      `)
      .eq('organisatie_id', organisatieId)
      .order('startdatum', { ascending: false })

    if (error) {
      console.error('Error fetching trips:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    // Transform the data to include calculated fields
    const transformedData = (data || []).map(trip => ({
      ...trip,
      begeleiders_info: trip.begeleider ? `${trip.begeleider.voornaam} ${trip.begeleider.achternaam}` : null,
      pelgrims_count: trip.trip_pilgrims ? trip.trip_pilgrims.length : 0,
      groups_count: trip.groups ? trip.groups.length : 0
    }))
    
    return transformedData as Trip[]
  },

  // Get trip by ID
  async getById(tripId: string) {
    console.log('Fetching trip by ID:', tripId)
    const { data, error } = await supabase
      .from('trips')
      .select('*')
      .eq('id', tripId)
      .single()

    if (error) {
      console.error('Error fetching trip:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as Trip
  },

  // Create new trip
  async create(organisatieId: string, formData: TripFormData) {
    console.log('Creating trip:', { organisatieId, formData })
    
    // Check trip limit before creating
    try {
      const activeTripsCount = await this.getActiveTripsCount(organisatieId)
      const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId)
      
      if (limits) {
        // If maxActieveReizen is -1, it means unlimited
        if (limits.maxActieveReizen !== -1 && activeTripsCount >= limits.maxActieveReizen) {
          throw new Error(`TRIP_LIMIT_REACHED:${limits.maxActieveReizen}`)
        }
      } else {
        // No active subscription found - should not allow creating trips
        throw new Error('TRIP_LIMIT_REACHED:0')
      }
    } catch (error) {
      // If it's already our custom error, re-throw it
      if (error instanceof Error && error.message.startsWith('TRIP_LIMIT_REACHED')) {
        throw error
      }
      // For other errors, log but continue (don't block trip creation if limit check fails)
      console.error('Error checking trip limit:', error)
    }
    
    // Get default trip settings for this organization
    let defaultSettings = {
      max_groepsgrootte: 15,
      reis_publiceren_op_site: true, // Default value (not in trip_settings)
      pushbericht_reisschema_wijziging: true,
      toon_reisschema_dagen_voor_vertrek: 7,
      stuur_survey_dagen_na_reis: 1,
      auto_deactiveer_pelgrims_dagen_na_reis: 14
    }
    
    try {
      const settings = await tripSettingsService.getOrCreate(organisatieId)
      defaultSettings = {
        max_groepsgrootte: settings.max_groepsgrootte,
        reis_publiceren_op_site: true, // Default value (not in trip_settings)
        pushbericht_reisschema_wijziging: settings.pushbericht_reisschema_wijziging,
        toon_reisschema_dagen_voor_vertrek: settings.toon_reisschema_dagen_voor_vertrek,
        stuur_survey_dagen_na_reis: settings.stuur_survey_dagen_na_reis,
        auto_deactiveer_pelgrims_dagen_na_reis: settings.auto_deactiveer_pelgrims_dagen_na_reis ?? 14
      }
      console.log('Using trip settings:', defaultSettings)
    } catch (error) {
      console.log('Using default trip settings:', error)
    }
    
    // Try to create trip with original reiscode, retry with unique code if duplicate
    let reiscode = formData.reiscode
    let attempts = 0
    const maxAttempts = 3
    
    while (attempts < maxAttempts) {
      const tripData = {
        organisatie_id: organisatieId,
        reisnaam: formData.reisnaam,
        reiscode: reiscode,
        aantal_dagen: formData.aantal_dagen,
        status: formData.status,
        startdatum: formData.startdatum,
        einddatum: formData.einddatum,
        beschrijving: formData.beschrijving || null,
        begeleider_id: formData.begeleider_id || null,
        // Add trip-specific settings from organization defaults
        max_groepsgrootte: defaultSettings.max_groepsgrootte,
        reis_publiceren_op_site: defaultSettings.reis_publiceren_op_site,
        pushbericht_reisschema_wijziging: defaultSettings.pushbericht_reisschema_wijziging,
        toon_reisschema_dagen_voor_vertrek: defaultSettings.toon_reisschema_dagen_voor_vertrek,
        stuur_survey_dagen_na_reis: defaultSettings.stuur_survey_dagen_na_reis,
        auto_deactiveer_pelgrims_dagen_na_reis: defaultSettings.auto_deactiveer_pelgrims_dagen_na_reis,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }

      const { data, error } = await supabase
        .from('trips')
        .insert(tripData)
        .select()
        .single()

      if (error) {
        // Check if it's a duplicate key error for reiscode
        if (error.message && error.message.includes('duplicate key value violates unique constraint "trips_reiscode_key"')) {
          attempts++
          if (attempts < maxAttempts) {
            // Generate a new unique reiscode
            const now = new Date()
            const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase()
            reiscode = `UMR${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${randomSuffix}`
            console.log(`Retrying with new reiscode: ${reiscode}`)
            continue
          }
        }
        console.error('Error creating trip:', error)
        throw new Error(`Database error: ${error.message}`)
      }
      
      return data as Trip
    }
    
    throw new Error('Failed to create trip after multiple attempts')
  },

  // Update trip
  async update(tripId: string, formData: Partial<TripFormData>) {
    console.log('Updating trip:', { tripId, formData })
    
    // Check if trip is archived
    const isArchived = await this.isArchived(tripId)
    if (isArchived) {
      // For archived trips, only allow updating startdatum and einddatum
      const allowedFields = ['startdatum', 'einddatum']
      const formDataKeys = Object.keys(formData)
      const hasOnlyAllowedFields = formDataKeys.every(key => allowedFields.includes(key))
      
      if (!hasOnlyAllowedFields) {
        throw new Error('Cannot update trip: trip is archived. Only startdatum and einddatum can be updated.')
      }
    }
    
    const updateData = {
      ...formData,
      updated_at: new Date().toISOString()
    }

    const { data, error } = await supabase
      .from('trips')
      .update(updateData)
      .eq('id', tripId)
      .select()
      .single()

    if (error) {
      console.error('Error updating trip:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as Trip
  },

  // Delete trip
  async delete(tripId: string) {
    console.log('Deleting trip:', tripId)
    
    const { error } = await supabase
      .from('trips')
      .delete()
      .eq('id', tripId)

    if (error) {
      console.error('Error deleting trip:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return true
  },

  // Remove pilgrim from trip (unlink only, don't delete pilgrim)
  async removePilgrimFromTrip(tripId: string, pilgrimId: string) {
    console.log('Removing pilgrim from trip:', { tripId, pilgrimId })
    
    // Check if trip is archived
    const isArchived = await this.isArchived(tripId)
    if (isArchived) {
      throw new Error('Cannot remove pilgrim from trip: trip is archived')
    }
    
    // First remove pilgrim from all room assignments
    try {
      const removedAssignments = await roomAssignmentService.removePilgrimFromAllRooms(pilgrimId)
      if (removedAssignments.length > 0) {
        console.log(`Removed pilgrim from ${removedAssignments.length} room assignment(s)`)
      }
    } catch (error) {
      console.error('Error removing pilgrim from room assignments:', error)
      // Continue with trip removal even if room assignment removal fails
    }

    // Remove pilgrim from all groups in this trip
    try {
      const { error: groupError } = await supabase
        .from('group_pilgrims')
        .delete()
        .eq('pilgrim_id', pilgrimId)
        .in('group_id', 
          await supabase
            .from('groups')
            .select('id')
            .eq('trip_id', tripId)
            .then(({ data }) => data?.map(g => g.id) || [])
        )

      if (groupError) {
        console.error('Error removing pilgrim from groups:', groupError)
        // Continue with trip removal even if group removal fails
      } else {
        console.log('Successfully removed pilgrim from all groups')
      }
    } catch (error) {
      console.error('Error removing pilgrim from groups:', error)
      // Continue with trip removal even if group removal fails
    }

    // Remove pilgrim from trip
    const { error } = await supabase
      .from('trip_pilgrims')
      .delete()
      .eq('trip_id', tripId)
      .eq('pilgrim_id', pilgrimId)

    if (error) {
      console.error('Error removing pilgrim from trip:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    console.log('Successfully removed pilgrim from trip, all room assignments, and all groups')
    return true
  },

  // Get trip statistics
  async getStats(organisatieId: string) {
    console.log('Fetching trip stats for organisation:', organisatieId)
    const { data, error } = await supabase
      .from('trips')
      .select('status')
      .eq('organisatie_id', organisatieId)

    if (error) {
      console.error('Error fetching trip stats:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    const stats = {
      total: data.length,
      gepland: data.filter(trip => trip.status === 'gepland').length,
      op_reis: data.filter(trip => trip.status === 'op_reis').length,
      gearchiveerd: data.filter(trip => trip.status === 'gearchiveerd').length
    }

    return stats
  },

  // Get count of active trips (status 'gepland' or 'op_reis')
  async getActiveCount() {
    console.log('Fetching active trips count...')
    
    // First, let's check all trips to debug
    const { data: allTrips, error: debugError } = await supabase
      .from('trips')
      .select('id, reisnaam, status')
    
    console.log('DEBUG - All trips in database:', allTrips)
    console.log('DEBUG - Total trips:', allTrips?.length)
    
    const { count, error } = await supabase
      .from('trips')
      .select('*', { count: 'exact', head: true })
      .in('status', ['gepland', 'op_reis'])
    
    console.log('Active trips count result:', { count, error })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return count || 0
  },

  // Get trip with all details (flights, accommodations, transport)
  async getWithDetails(tripId: string) {
    console.log('Fetching trip with details:', tripId)
    
    // Get trip basic info
    const { data: trip, error: tripError } = await supabase
      .from('trips')
      .select(`
        *,
        begeleider:guides(id, voornaam, achternaam)
      `)
      .eq('id', tripId)
      .single()

    if (tripError) {
      console.error('Error fetching trip:', tripError)
      throw new Error(`Database error: ${tripError.message}`)
    }

    // Get flights
    const { data: flights, error: flightsError } = await supabase
      .from('trip_flights')
      .select('*')
      .eq('trip_id', tripId)
      .order('flight_type', { ascending: true })

    if (flightsError) {
      console.error('Error fetching flights:', flightsError)
      throw new Error(`Database error: ${flightsError.message}`)
    }

    // Get accommodations
    const { data: accommodations, error: accommodationsError } = await supabase
      .from('trip_accommodations')
      .select('*')
      .eq('trip_id', tripId)
      .order('check_in_date', { ascending: true })

    if (accommodationsError) {
      console.error('Error fetching accommodations:', accommodationsError)
      throw new Error(`Database error: ${accommodationsError.message}`)
    }

    // Get transport
    const { data: transport, error: transportError } = await supabase
      .from('trip_transport')
      .select('*')
      .eq('trip_id', tripId)
      .order('transport_date', { ascending: true })

    if (transportError) {
      console.error('Error fetching transport:', transportError)
      throw new Error(`Database error: ${transportError.message}`)
    }

    // Get pilgrims linked to this trip with group information
    const { data: tripPilgrims, error: pilgrimsError } = await supabase
      .from('trip_pilgrims')
      .select(`
        *,
        pilgrim:pilgrims(*)
      `)
      .eq('trip_id', tripId)

    if (pilgrimsError) {
      console.error('Error fetching trip pilgrims:', pilgrimsError)
      throw new Error(`Database error: ${pilgrimsError.message}`)
    }

    // Get groups for this trip
    const groups = await groupService.getByTripId(tripId)

    // Get group assignments for pilgrims
    const { data: groupPilgrims, error: groupPilgrimsError } = await supabase
      .from('group_pilgrims')
      .select(`
        pilgrim_id,
        group:groups(id, group_name)
      `)
      .in('pilgrim_id', tripPilgrims?.map(tp => tp.pilgrim.id) || [])

    if (groupPilgrimsError) {
      console.error('Error fetching group pilgrims:', groupPilgrimsError)
      throw new Error(`Database error: ${groupPilgrimsError.message}`)
    }

    // Create a map of pilgrim_id to group_name
    const pilgrimGroupMap = new Map()
    groupPilgrims?.forEach((gp: any) => {
      pilgrimGroupMap.set(gp.pilgrim_id, gp.group?.group_name || null)
    })

    // Add group information and room_type_booked to pilgrims
    const pilgrimsWithGroups = tripPilgrims?.map(tp => ({
      ...tp.pilgrim,
      group_name: pilgrimGroupMap.get(tp.pilgrim.id) || null,
      room_type_booked: tp.room_type_booked || null // Add room_type_booked from trip_pilgrims
    })) || []

    return {
      ...trip,
      flights: flights || [],
      accommodations: accommodations || [],
      transport: transport || [],
      pilgrims: pilgrimsWithGroups,
      groups: groups || []
    } as TripWithDetails
  },

  // Create flight
  async createFlight(tripId: string, flightData: Omit<TripFlight, 'id' | 'trip_id' | 'created_at' | 'updated_at'>) {
    console.log('Creating flight:', { tripId, flightData })
    
    const { data, error } = await supabase
      .from('trip_flights')
      .insert({
        trip_id: tripId,
        ...flightData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) {
      console.error('Error creating flight:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as TripFlight
  },

  // Create accommodation
  async createAccommodation(tripId: string, accommodationData: Omit<TripAccommodation, 'id' | 'trip_id' | 'created_at' | 'updated_at'>) {
    console.log('Creating accommodation:', { tripId, accommodationData })
    
    const { data, error } = await supabase
      .from('trip_accommodations')
      .insert({
        trip_id: tripId,
        ...accommodationData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) {
      console.error('Error creating accommodation:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as TripAccommodation
  },

  // Create transport
  async createTransport(tripId: string, transportData: Omit<TripTransport, 'id' | 'trip_id' | 'created_at' | 'updated_at'>) {
    console.log('Creating transport:', { tripId, transportData })
    
    const { data, error } = await supabase
      .from('trip_transport')
      .insert({
        trip_id: tripId,
        ...transportData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (error) {
      console.error('Error creating transport:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as TripTransport
  },

  // Update flight
  async updateFlight(flightId: string, flightData: Partial<Omit<TripFlight, 'id' | 'trip_id' | 'created_at' | 'updated_at'>>) {
    console.log('Updating flight:', { flightId, flightData })
    
    // First get the trip_id from the flight
    const { data: flight, error: flightFetchError } = await supabase
      .from('trip_flights')
      .select('trip_id')
      .eq('id', flightId)
      .single()
    
    if (flightFetchError || !flight) {
      throw new Error(`Flight not found: ${flightFetchError?.message}`)
    }
    
    // Check if trip is archived
    const isArchived = await this.isArchived(flight.trip_id)
    if (isArchived) {
      throw new Error('Cannot update flight: trip is archived')
    }
    
    const { data, error } = await supabase
      .from('trip_flights')
      .update({
        ...flightData,
        updated_at: new Date().toISOString()
      })
      .eq('id', flightId)
      .select()
      .single()

    if (error) {
      console.error('Error updating flight:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as TripFlight
  },

  // Update accommodation
  async updateAccommodation(accommodationId: string, accommodationData: Partial<Omit<TripAccommodation, 'id' | 'trip_id' | 'created_at' | 'updated_at'>>) {
    console.log('Updating accommodation:', { accommodationId, accommodationData })
    
    // First get the trip_id from the accommodation
    const { data: accommodation, error: accommodationFetchError } = await supabase
      .from('trip_accommodations')
      .select('trip_id')
      .eq('id', accommodationId)
      .single()
    
    if (accommodationFetchError || !accommodation) {
      throw new Error(`Accommodation not found: ${accommodationFetchError?.message}`)
    }
    
    // Check if trip is archived
    const isArchived = await this.isArchived(accommodation.trip_id)
    if (isArchived) {
      throw new Error('Cannot update accommodation: trip is archived')
    }
    
    const { data, error } = await supabase
      .from('trip_accommodations')
      .update({
        ...accommodationData,
        updated_at: new Date().toISOString()
      })
      .eq('id', accommodationId)
      .select()
      .single()

    if (error) {
      console.error('Error updating accommodation:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as TripAccommodation
  },

  // Delete accommodation
  async deleteAccommodation(accommodationId: string) {
    console.log('Deleting accommodation:', accommodationId)
    
    // First get the trip_id from the accommodation
    const { data: accommodation, error: accommodationFetchError } = await supabase
      .from('trip_accommodations')
      .select('trip_id')
      .eq('id', accommodationId)
      .single()
    
    if (accommodationFetchError || !accommodation) {
      throw new Error(`Accommodation not found: ${accommodationFetchError?.message}`)
    }
    
    // Check if trip is archived
    const isArchived = await this.isArchived(accommodation.trip_id)
    if (isArchived) {
      throw new Error('Cannot delete accommodation: trip is archived')
    }
    
    const { error } = await supabase
      .from('trip_accommodations')
      .delete()
      .eq('id', accommodationId)

    if (error) {
      console.error('Error deleting accommodation:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    console.log('Accommodation deleted successfully:', accommodationId)
  },

  // Update transport
  async updateTransport(transportId: string, transportData: Partial<Omit<TripTransport, 'id' | 'trip_id' | 'created_at' | 'updated_at'>>) {
    console.log('Updating transport:', { transportId, transportData })
    
    // First get the trip_id from the transport
    const { data: transport, error: transportFetchError } = await supabase
      .from('trip_transport')
      .select('trip_id')
      .eq('id', transportId)
      .single()
    
    if (transportFetchError || !transport) {
      throw new Error(`Transport not found: ${transportFetchError?.message}`)
    }
    
    // Check if trip is archived
    const isArchived = await this.isArchived(transport.trip_id)
    if (isArchived) {
      throw new Error('Cannot update transport: trip is archived')
    }
    
    const { data, error } = await supabase
      .from('trip_transport')
      .update({
        ...transportData,
        updated_at: new Date().toISOString()
      })
      .eq('id', transportId)
      .select()
      .single()

    if (error) {
      console.error('Error updating transport:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as TripTransport
  },

  // Update trip-specific settings
  async updateSettings(tripId: string, settingsData: {
    max_groepsgrootte?: number
    reis_publiceren_op_site?: boolean
    pushbericht_reisschema_wijziging?: boolean
    toon_reisschema_dagen_voor_vertrek?: number
    stuur_survey_dagen_na_reis?: number
    auto_deactiveer_pelgrims_dagen_na_reis?: number
  }) {
    // Check if trip is archived
    const isArchived = await this.isArchived(tripId)
    if (isArchived) {
      throw new Error('Cannot update trip settings: trip is archived')
    }
    
    const { data, error } = await supabase
      .from('trips')
      .update({
        ...settingsData,
        updated_at: new Date().toISOString()
      })
      .eq('id', tripId)
      .select()
      .single()

    if (error) {
      console.error('Error updating trip settings:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    return data as Trip
  },

  // Add pilgrim to trip
  async addPilgrimToTrip(tripId: string, pilgrimId: string) {
    console.log('Adding pilgrim to trip:', { tripId, pilgrimId })
    
    // First, get trip to find organisatie_id
    const { data: tripData, error: tripError } = await supabase
      .from('trips')
      .select('organisatie_id')
      .eq('id', tripId)
      .single()

    if (tripError || !tripData) {
      console.error('Error fetching trip:', tripError)
      throw new Error(`Database error: Could not find trip`)
    }

    const { data, error } = await supabase
      .from('trip_pilgrims')
      .insert({
        trip_id: tripId,
        pilgrim_id: pilgrimId
      })
      .select()
      .single()

    if (error) {
      console.error('Error adding pilgrim to trip:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    // Update pilgrim status based on trip window
    try {
      // Get user_id for this pilgrim
      const { data: pilgrimData, error: pilgrimError } = await supabase
        .from('pilgrims')
        .select('auth_user_id')
        .eq('id', pilgrimId)
        .single()
      
      if (!pilgrimError && pilgrimData?.auth_user_id) {
        // Get user record to find user_id
        const { data: userRecord, error: userError } = await supabase
          .from('users')
          .select('id')
          .eq('auth_user_id', pilgrimData.auth_user_id)
          .eq('organisatie_id', tripData.organisatie_id)
          .single()
        
        if (!userError && userRecord?.id) {
          // Call database function to update status
          // Use client-side supabase (function is SECURITY DEFINER, so it will work)
          const { error: statusError } = await supabase.rpc(
            'update_pilgrim_status_for_user',
            {
              p_user_id: userRecord.id,
              p_organisatie_id: tripData.organisatie_id
            }
          )
          
          if (statusError) {
            console.warn(`⚠️ Warning: Could not update status for pilgrim ${pilgrimId}:`, statusError)
            console.warn('Status error details:', JSON.stringify(statusError, null, 2))
          } else {
            console.log('✅ Updated pilgrim status based on trip window')
          }
        } else {
          console.warn(`⚠️ Warning: Could not find user record for pilgrim ${pilgrimId}:`, userError)
        }
      } else {
        console.warn(`⚠️ Warning: Could not find pilgrim data for ${pilgrimId}:`, pilgrimError)
      }
    } catch (error) {
      console.warn(`⚠️ Warning: Error updating status for pilgrim ${pilgrimId}:`, error)
    }
    
    console.log('Pilgrim added to trip successfully')
    return data
  }
}

// ============================================
// Group Service
// ============================================

export const groupService = {
  // Get all groups for a trip
  async getByTripId(tripId: string, useAdmin: boolean = false) {
    console.log('Getting groups for trip:', tripId, useAdmin)
    
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    const { data, error } = await client
      .from('groups')
      .select(`
        *,
        guide:guides(id, voornaam, achternaam),
        group_pilgrims(
          id,
          pilgrim:pilgrims(
            id,
            voornaam,
            achternaam,
            email,
            mobiel,
            profielfoto_url
          )
        )
      `)
      .eq('trip_id', tripId)
      .order('group_name', { ascending: true })

    if (error) {
      console.error('Supabase error getting groups:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    // Transform the data to match our interface
    const groups = data?.map(group => ({
      ...group,
      pilgrims: group.group_pilgrims?.map((gp: any) => gp.pilgrim).filter(Boolean) || [],
      pilgrim_count: group.group_pilgrims?.length || 0
    })) || []

    console.log('Groups found:', groups.length)
    return groups
  },

  // Get a single group with details
  async getById(groupId: string) {
    console.log('Getting group by ID:', groupId)
    
    const { data, error } = await supabase
      .from('groups')
      .select(`
        *,
        guide:guides(id, voornaam, achternaam),
        group_pilgrims(
          id,
          pilgrim:pilgrims(
            id,
            voornaam,
            achternaam,
            email,
            mobiel,
            profielfoto_url
          )
        )
      `)
      .eq('id', groupId)
      .single()

    if (error) {
      console.error('Supabase error getting group:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    // Transform the data
    const group = {
      ...data,
      pilgrims: data.group_pilgrims?.map((gp: any) => gp.pilgrim).filter(Boolean) || [],
      pilgrim_count: data.group_pilgrims?.length || 0
    }

    console.log('Group found:', group.group_name)
    return group
  },

  // Create a new group
  async create(groupData: {
    trip_id: string
    group_name: string
    guide_id?: string | null
    max_pilgrims?: number
  }, useAdmin: boolean = false) {
    console.log('Creating group:', groupData, useAdmin)
    
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    const { data, error } = await client
      .from('groups')
      .insert({
        ...groupData,
        max_pilgrims: groupData.max_pilgrims || 15
      })
      .select()
      .single()

    if (error) {
      console.error('Supabase error creating group:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Group created:', data.group_name)
    return data
  },

  // Update a group
  async update(groupId: string, groupData: Partial<{
    group_name: string
    guide_id: string | null
    max_pilgrims: number
  }>, useAdmin: boolean = false) {
    console.log('Updating group:', { groupId, groupData, useAdmin })
    
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    const { data, error } = await client
      .from('groups')
      .update({
        ...groupData,
        updated_at: new Date().toISOString()
      })
      .eq('id', groupId)
      .select()
      .single()

    if (error) {
      console.error('Supabase error updating group:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Group updated:', data.group_name)
    return data
  },

  // Delete a group
  async delete(groupId: string) {
    console.log('Deleting group:', groupId)
    
    const { error } = await supabase
      .from('groups')
      .delete()
      .eq('id', groupId)

    if (error) {
      console.error('Supabase error deleting group:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Group deleted')
  },

  // Assign pilgrim to group
  // Batch assign multiple pilgrims to a group (optimized)
  async batchAssignPilgrims(groupId: string, pilgrimIds: string[], useAdmin: boolean = false) {
    if (pilgrimIds.length === 0) return []
    
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    const assignments = pilgrimIds.map(pilgrimId => ({
      group_id: groupId,
      pilgrim_id: pilgrimId
    }))
    
    const { data, error } = await client
      .from('group_pilgrims')
      .insert(assignments)
      .select()
    
    if (error) {
      console.error('Error batch assigning pilgrims:', error)
      throw error
    }
    
    console.log(`✅ Batch assigned ${pilgrimIds.length} pilgrims to group ${groupId}`)
    return data || []
  },

  async assignPilgrim(groupId: string, pilgrimId: string, useAdmin: boolean = false) {
    console.log('🔗 Assigning pilgrim to group:', { groupId, pilgrimId, useAdmin })
    
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    // Check current group size before assignment
    const { data: currentPilgrims } = await client
      .from('group_pilgrims')
      .select('pilgrim_id')
      .eq('group_id', groupId)
    
    const currentSize = currentPilgrims?.length || 0
    console.log(`📊 Group ${groupId} currently has ${currentSize} pilgrims`)
    
    const { data, error } = await client
      .from('group_pilgrims')
      .insert({
        group_id: groupId,
        pilgrim_id: pilgrimId
      })
      .select()
      .single()

    if (error) {
      console.error('❌ Supabase error assigning pilgrim:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log(`✅ Pilgrim assigned to group (now ${currentSize + 1} pilgrims)`)
    return data
  },

  // Remove pilgrim from group
  async removePilgrim(groupId: string, pilgrimId: string) {
    console.log('Removing pilgrim from group:', { groupId, pilgrimId })
    
    const { error } = await supabase
      .from('group_pilgrims')
      .delete()
      .eq('group_id', groupId)
      .eq('pilgrim_id', pilgrimId)

    if (error) {
      console.error('Supabase error removing pilgrim:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Pilgrim removed from group')
  },

  // Remove pilgrim from group (alias for consistency)
  async removePilgrimFromGroup(pilgrimId: string, groupId: string) {
    return this.removePilgrim(groupId, pilgrimId)
  },

  // Move pilgrim from one group to another
  async movePilgrimToGroup(pilgrimId: string, fromGroupId: string, toGroupId: string) {
    console.log('Moving pilgrim between groups:', { pilgrimId, fromGroupId, toGroupId })
    
    // First remove from current group
    await this.removePilgrim(fromGroupId, pilgrimId)
    
    // Then assign to new group
    await this.assignPilgrim(toGroupId, pilgrimId)
    
    console.log('Pilgrim moved between groups')
  },

  // Get next available group for a trip (with space for more pilgrims)
  async getNextAvailableGroup(tripId: string, maxPilgrims: number = 15, useAdmin: boolean = false) {
    console.log('🔍 getNextAvailableGroup called with:', { tripId, maxPilgrims, useAdmin })
    
    const groups = await this.getByTripId(tripId, useAdmin)
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    console.log(`📊 Found ${groups.length} existing groups to check`)
    
    // Find a group that has space (use maxPilgrims parameter, not group.max_pilgrims)
    for (const group of groups) {
      // Get real-time pilgrim count for this group
      const { data: currentPilgrims } = await client
        .from('group_pilgrims')
        .select('pilgrim_id')
        .eq('group_id', group.id)
      
      const currentSize = currentPilgrims?.length || 0
      console.log(`🔍 Checking group: ${group.group_name}, Current size: ${currentSize}/${maxPilgrims}`)
      
      if (currentSize < maxPilgrims) {
        console.log(`✅ Found available group: ${group.group_name} (${currentSize}/${maxPilgrims})`)
        return group
      } else {
        console.log(`❌ Group ${group.group_name} is full (${currentSize}/${maxPilgrims})`)
      }
    }
    
    // No group has space, need to create a new one
    const nextGroupNumber = groups.length + 1
    const newGroup = await this.create({
      trip_id: tripId,
      group_name: `Groep ${nextGroupNumber}`,
      max_pilgrims: maxPilgrims
    }, useAdmin)
    
    console.log('Created new group:', newGroup.group_name)
    return newGroup
  },

  // Auto-assign pilgrims to groups
  async autoAssignPilgrims(tripId: string, pilgrimIds: string[], maxPilgrims: number = 15, useAdmin: boolean = false) {
    console.log('Auto-assigning pilgrims to groups:', { tripId, pilgrimIds: pilgrimIds.length, useAdmin })
    
    const assignments = []
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    for (const pilgrimId of pilgrimIds) {
      // Check if pilgrim is already assigned to a group
      const { data: existingAssignment } = await client
        .from('group_pilgrims')
        .select('*')
        .eq('pilgrim_id', pilgrimId)
        .single()
      
      if (existingAssignment) {
        console.log(`ℹ️ Pilgrim ${pilgrimId} already assigned to group, skipping`)
        continue
      }
      
      // Get next available group
      const group = await this.getNextAvailableGroup(tripId, maxPilgrims, useAdmin)
      
      // Assign pilgrim to group
      const assignment = await this.assignPilgrim(group.id, pilgrimId, useAdmin)
      assignments.push(assignment)
    }
    
    console.log('Auto-assigned', assignments.length, 'pilgrims to groups')
    return assignments
  },

  // Auto-assign pilgrims to groups with booking logic
  async autoAssignPilgrimsWithBookingLogic(tripId: string, pilgrimIds: string[], maxPilgrims: number = 15, useAdmin: boolean = false) {
    console.log('Auto-assigning pilgrims to groups with booking logic:', { tripId, pilgrimIds: pilgrimIds.length, useAdmin })
    
    const assignments = []
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    // Get pilgrims with booking information from trip_pilgrims
    const { data: tripPilgrims, error: pilgrimsError } = await client
      .from('trip_pilgrims')
      .select(`
        pilgrim_id,
        booking_number,
        pilgrim:pilgrims(id, voornaam, achternaam)
      `)
      .eq('trip_id', tripId)
      .in('pilgrim_id', pilgrimIds)
    
    if (pilgrimsError) {
      console.error('Error fetching pilgrims:', pilgrimsError)
      console.log('Falling back to regular assignment due to error')
      return this.autoAssignPilgrims(tripId, pilgrimIds, maxPilgrims, useAdmin)
    }
    
    if (!tripPilgrims || tripPilgrims.length === 0) {
      console.log('No pilgrims found, falling back to regular assignment')
      return this.autoAssignPilgrims(tripId, pilgrimIds, maxPilgrims, useAdmin)
    }
    
    console.log(`📋 Found ${tripPilgrims.length} pilgrims with booking data`)
    
    // Group pilgrims by booking_number
    const bookingGroups = new Map<string, string[]>()
    const unassignedPilgrims: string[] = []
    
    for (const tripPilgrim of tripPilgrims) {
      if (tripPilgrim.booking_number && tripPilgrim.booking_number.trim() !== '') {
        if (!bookingGroups.has(tripPilgrim.booking_number)) {
          bookingGroups.set(tripPilgrim.booking_number, [])
        }
        bookingGroups.get(tripPilgrim.booking_number)!.push(tripPilgrim.pilgrim_id)
      } else {
        unassignedPilgrims.push(tripPilgrim.pilgrim_id)
      }
    }
    
    console.log(`📦 Created ${bookingGroups.size} booking groups`)
    console.log(`👤 Found ${unassignedPilgrims.length} pilgrims without booking number`)
    
    // Get all existing groups for this trip with their current sizes (batch query)
    const { data: existingGroups } = await client
      .from('groups')
      .select('id, group_name, max_pilgrims')
      .eq('trip_id', tripId)
    
    // Batch query all group sizes at once
    const groupIds = (existingGroups || []).map(g => g.id)
    const { data: allGroupPilgrims } = groupIds.length > 0 ? await client
      .from('group_pilgrims')
      .select('group_id, pilgrim_id')
      .in('group_id', groupIds) : { data: [] }
    
    // Calculate group sizes in memory
    const groupSizes = new Map<string, number>()
    if (allGroupPilgrims) {
      for (const gp of allGroupPilgrims) {
        const currentSize = groupSizes.get(gp.group_id) || 0
        groupSizes.set(gp.group_id, currentSize + 1)
      }
    }
    
    // Calculate available space in each existing group
    interface GroupWithSpace {
      id: string
      group_name: string
      max_pilgrims: number
      currentSize: number
      availableSpace: number
    }
    const groupsWithSpace: GroupWithSpace[] = []
    for (const group of existingGroups || []) {
      const currentSize = groupSizes.get(group.id) || 0
      const availableSpace = maxPilgrims - currentSize
      
      if (availableSpace > 0) {
        groupsWithSpace.push({
          ...group,
          currentSize,
          availableSpace
        } as GroupWithSpace)
      }
    }
    
    // Sort groups by available space (ascending) to fill smaller groups first
    groupsWithSpace.sort((a, b) => a.availableSpace - b.availableSpace)
    
    console.log(`🏠 Found ${groupsWithSpace.length} existing groups with available space`)
    
    // Use advanced bin packing algorithm to minimize splits
    const bookingGroupsArray = Array.from(bookingGroups.entries())
    
    // Sort booking groups by size (largest first) for better bin packing
    bookingGroupsArray.sort((a, b) => b[1].length - a[1].length)
    
    console.log(`🧠 Using advanced bin packing algorithm for ${bookingGroupsArray.length} booking groups`)
    console.log(`📊 Total pilgrims: ${bookingGroupsArray.reduce((sum, [_, pilgrims]) => sum + pilgrims.length, 0)}`)
    console.log(`📊 Max group size: ${maxPilgrims}`)
    
    // Calculate optimal number of groups needed
    const totalPilgrims = bookingGroupsArray.reduce((sum, [_, pilgrims]) => sum + pilgrims.length, 0)
    const optimalGroups = Math.ceil(totalPilgrims / maxPilgrims)
    console.log(`📊 Optimal groups needed: ${optimalGroups}`)
    
    // Use a simpler but more effective algorithm that respects max group size
    const processedBookings = new Set<string>()
    
    // Sort booking groups by size (largest first) for better distribution
    bookingGroupsArray.sort((a, b) => b[1].length - a[1].length)
    
    console.log(`🧠 Using improved bin packing algorithm for ${bookingGroupsArray.length} booking groups`)
    
    // Process each booking group
    for (const [bookingNumber, pilgrimIds] of bookingGroupsArray) {
      if (processedBookings.has(bookingNumber)) continue
      
      console.log(`🔄 Processing booking ${bookingNumber} with ${pilgrimIds.length} pilgrims`)
      
      let remainingPilgrims = [...pilgrimIds]
      
      // Try to fit the entire booking group first
      if (remainingPilgrims.length <= maxPilgrims) {
        const suitableGroup = groupsWithSpace.find(group => group.availableSpace >= remainingPilgrims.length)
        
        if (suitableGroup) {
          // Use in-memory group size (no query needed)
          const currentSize = suitableGroup.currentSize
          const newSize = currentSize + remainingPilgrims.length
          
          if (newSize <= maxPilgrims) {
            // Assign entire booking group (batch operation)
            const batchAssignments = await this.batchAssignPilgrims(suitableGroup.id, remainingPilgrims, useAdmin)
            assignments.push(...batchAssignments)
            
            // Update group space
            suitableGroup.availableSpace -= remainingPilgrims.length
            suitableGroup.currentSize += remainingPilgrims.length
            processedBookings.add(bookingNumber)
            remainingPilgrims = []
            
            console.log(`✅ Assigned all ${pilgrimIds.length} pilgrims from booking ${bookingNumber} to ${suitableGroup.group_name} (now ${newSize}/${maxPilgrims})`)
          }
        }
      }
      
      // If we couldn't fit the entire booking group, try combinations
      if (remainingPilgrims.length > 0) {
        console.log(`🔍 Looking for combinations for booking ${bookingNumber}`)
        
        // Try to combine with other unprocessed booking groups
        for (const [otherBookingNumber, otherPilgrimIds] of bookingGroupsArray) {
          if (otherBookingNumber === bookingNumber || processedBookings.has(otherBookingNumber)) continue
          
          const combinedSize = remainingPilgrims.length + otherPilgrimIds.length
          if (combinedSize <= maxPilgrims) {
            const suitableGroup = groupsWithSpace.find(group => group.availableSpace >= combinedSize)
            
            if (suitableGroup) {
              // Use in-memory group size (no query needed)
              const currentSize = suitableGroup.currentSize
              const newSize = currentSize + combinedSize
              
              if (newSize <= maxPilgrims) {
                // Assign both booking groups (batch operation)
                const allPilgrimsToAssign = [...remainingPilgrims, ...otherPilgrimIds]
                const batchAssignments = await this.batchAssignPilgrims(suitableGroup.id, allPilgrimsToAssign, useAdmin)
                assignments.push(...batchAssignments)
                
                // Update group space
                suitableGroup.availableSpace -= combinedSize
                suitableGroup.currentSize += combinedSize
                processedBookings.add(bookingNumber)
                processedBookings.add(otherBookingNumber)
                remainingPilgrims = []
                
                console.log(`✅ Combined booking ${bookingNumber} (${pilgrimIds.length}) + ${otherBookingNumber} (${otherPilgrimIds.length}) in ${suitableGroup.group_name} (now ${newSize}/${maxPilgrims})`)
                break
              }
            }
          }
        }
      }
      
      // If still remaining pilgrims, fill existing groups first
      if (remainingPilgrims.length > 0) {
        console.log(`🔄 Filling existing groups for booking ${bookingNumber}`)
        
        while (remainingPilgrims.length > 0) {
          const suitableGroup = groupsWithSpace.find(group => group.availableSpace > 0)
          
          if (suitableGroup) {
            // Use in-memory group size (no query needed)
            const currentSize = suitableGroup.currentSize
            const availableSpace = suitableGroup.availableSpace
            
            if (availableSpace > 0) {
              const pilgrimsToAssign = remainingPilgrims.splice(0, availableSpace)
              
              // Batch assign pilgrims
              const batchAssignments = await this.batchAssignPilgrims(suitableGroup.id, pilgrimsToAssign, useAdmin)
              assignments.push(...batchAssignments)
              
              // Update group space
              suitableGroup.availableSpace -= pilgrimsToAssign.length
              suitableGroup.currentSize += pilgrimsToAssign.length
              
              console.log(`✅ Assigned ${pilgrimsToAssign.length} pilgrims from booking ${bookingNumber} to ${suitableGroup.group_name} (now ${currentSize + pilgrimsToAssign.length}/${maxPilgrims})`)
            } else {
              // Group is full, remove from available groups
              const index = groupsWithSpace.findIndex(g => g.id === suitableGroup.id)
              if (index > -1) {
                groupsWithSpace.splice(index, 1)
              }
            }
          } else {
            // Create new group if needed
            const newGroup = await this.getNextAvailableGroup(tripId, maxPilgrims, useAdmin)
            groupsWithSpace.push({
              id: newGroup.id,
              group_name: newGroup.group_name,
              max_pilgrims: maxPilgrims,
              availableSpace: maxPilgrims,
              currentSize: 0
            } as GroupWithSpace)
            
            console.log(`🆕 Created new group: ${newGroup.group_name}`)
          }
        }
      }
    }
    
    // Process pilgrims without booking numbers using regular assignment
    if (unassignedPilgrims.length > 0) {
      console.log(`🔄 Processing ${unassignedPilgrims.length} pilgrims without booking numbers`)
      const regularAssignments = await this.autoAssignPilgrims(tripId, unassignedPilgrims, maxPilgrims, useAdmin)
      assignments.push(...regularAssignments)
    }
    
    console.log('Auto-assigned', assignments.length, 'pilgrims to groups with booking logic')
    return assignments
  },

  // Advanced bin packing algorithm to find optimal assignment
  async findOptimalAssignment(bookingGroupsArray: [string, string[]][], maxPilgrims: number, groupsWithSpace: any[], client: any, useAdmin: boolean, tripId: string) {
    console.log(`🔍 Finding optimal assignment for ${bookingGroupsArray.length} booking groups`)
    
    // Calculate total pilgrims and optimal groups
    const totalPilgrims = bookingGroupsArray.reduce((sum, [_, pilgrims]) => sum + pilgrims.length, 0)
    const optimalGroups = Math.ceil(totalPilgrims / maxPilgrims)
    
    // Try different strategies to find the best assignment
    const strategies = [
      { name: 'Minimize Splits', weight: 100, utilization: 50 },
      { name: 'Maximize Utilization', weight: 50, utilization: 100 },
      { name: 'Balanced', weight: 75, utilization: 75 }
    ]
    
    let bestAssignment = null
    let bestScore = -1
    
    for (const strategy of strategies) {
      console.log(`🧪 Testing strategy: ${strategy.name}`)
      
      const assignment = await this.tryAssignmentStrategy(bookingGroupsArray, maxPilgrims, groupsWithSpace, client, useAdmin, strategy, tripId)
      const score = this.calculateAssignmentScore(assignment, strategy)
      
      console.log(`📊 Strategy ${strategy.name} score: ${score}`)
      
      if (score > bestScore) {
        bestScore = score
        bestAssignment = assignment
      }
    }
    
    console.log(`🏆 Best assignment found with score: ${bestScore}`)
    return bestAssignment || []
  },

  // Try a specific assignment strategy
  async tryAssignmentStrategy(bookingGroupsArray: [string, string[]][], maxPilgrims: number, groupsWithSpace: any[], client: any, useAdmin: boolean, strategy: any, tripId: string) {
    const assignments = []
    const processedBookings = new Set<string>()
    const availableGroups = [...groupsWithSpace]
    
    // Create additional groups if needed
    const totalPilgrims = bookingGroupsArray.reduce((sum, [_, pilgrims]) => sum + pilgrims.length, 0)
    const neededGroups = Math.ceil(totalPilgrims / maxPilgrims)
    
    while (availableGroups.length < neededGroups) {
      const newGroup = await this.getNextAvailableGroup(tripId, maxPilgrims, useAdmin)
      availableGroups.push({
        id: newGroup.id,
        group_name: newGroup.group_name,
        availableSpace: maxPilgrims,
        currentSize: 0
      })
    }
    
    // Sort groups by available space (ascending for better utilization)
    availableGroups.sort((a, b) => a.availableSpace - b.availableSpace)
    
    // Process booking groups
    for (const [bookingNumber, pilgrimIds] of bookingGroupsArray) {
      if (processedBookings.has(bookingNumber)) continue
      
      let remainingPilgrims = [...pilgrimIds]
      
      // Try to fit the entire booking group first
      if (remainingPilgrims.length <= maxPilgrims) {
        const suitableGroup = availableGroups.find(group => group.availableSpace >= remainingPilgrims.length)
        
        if (suitableGroup) {
          // Assign entire booking group
          assignments.push({
            groupId: suitableGroup.id,
            pilgrims: remainingPilgrims,
            bookingNumbers: [bookingNumber]
          })
          
          suitableGroup.availableSpace -= remainingPilgrims.length
          suitableGroup.currentSize += remainingPilgrims.length
          processedBookings.add(bookingNumber)
          remainingPilgrims = []
        }
      }
      
      // If we couldn't fit the entire booking group, try combinations
      if (remainingPilgrims.length > 0) {
        const bestCombination = this.findBestCombination(remainingPilgrims, bookingGroupsArray, processedBookings, maxPilgrims, strategy)
        
        if (bestCombination) {
          const suitableGroup = availableGroups.find(group => group.availableSpace >= bestCombination.totalSize)
          
          if (suitableGroup) {
            assignments.push({
              groupId: suitableGroup.id,
              pilgrims: bestCombination.allPilgrims,
              bookingNumbers: bestCombination.bookingNumbers
            })
            
            suitableGroup.availableSpace -= bestCombination.totalSize
            suitableGroup.currentSize += bestCombination.totalSize
            
            bestCombination.bookingNumbers.forEach(booking => processedBookings.add(booking))
            remainingPilgrims = []
          }
        }
      }
      
      // If still remaining pilgrims, split them
      if (remainingPilgrims.length > 0) {
        while (remainingPilgrims.length > 0) {
          const suitableGroup = availableGroups.find(group => group.availableSpace > 0)
          
          if (suitableGroup) {
            const pilgrimsToAssign = remainingPilgrims.splice(0, suitableGroup.availableSpace)
            
            assignments.push({
              groupId: suitableGroup.id,
              pilgrims: pilgrimsToAssign,
              bookingNumbers: [bookingNumber]
            })
            
            suitableGroup.availableSpace -= pilgrimsToAssign.length
            suitableGroup.currentSize += pilgrimsToAssign.length
          } else {
            // Create new group if needed
            const newGroup = await this.getNextAvailableGroup(tripId, maxPilgrims, useAdmin)
            availableGroups.push({
              id: newGroup.id,
              group_name: newGroup.group_name,
              availableSpace: maxPilgrims,
              currentSize: 0
            })
          }
        }
      }
    }
    
    return assignments
  },

  // Find the best combination of booking groups
  findBestCombination(remainingPilgrims: string[], bookingGroupsArray: [string, string[]][], processedBookings: Set<string>, maxPilgrims: number, strategy: any) {
    let bestCombination = null
    let bestScore = -1
    
    // Try combinations with other unprocessed booking groups
    for (const [otherBookingNumber, otherPilgrimIds] of bookingGroupsArray) {
      if (processedBookings.has(otherBookingNumber)) continue
      
      const combinedSize = remainingPilgrims.length + otherPilgrimIds.length
      if (combinedSize <= maxPilgrims) {
        // Calculate score based on strategy
        const utilization = combinedSize / maxPilgrims
        const splits = 0 // No splits in this combination
        
        const score = (strategy.weight * (1 - splits)) + (strategy.utilization * utilization)
        
        if (score > bestScore) {
          bestScore = score
          bestCombination = {
            allPilgrims: [...remainingPilgrims, ...otherPilgrimIds],
            bookingNumbers: [remainingPilgrims[0] ? 'current' : '', otherBookingNumber].filter(Boolean),
            totalSize: combinedSize,
            utilization,
            splits: 0
          }
        }
      }
    }
    
    return bestCombination
  },

  // Calculate score for an assignment
  calculateAssignmentScore(assignments: any[], strategy: any) {
    if (!assignments || assignments.length === 0) return 0
    
    let totalSplits = 0
    let totalUtilization = 0
    let totalGroups = assignments.length
    
    for (const assignment of assignments) {
      // Count splits (booking numbers that appear in multiple groups)
      const bookingNumbers = assignment.bookingNumbers
      if (bookingNumbers.length > 1) {
        totalSplits += bookingNumbers.length - 1
      }
      
      // Calculate utilization
      const utilization = assignment.pilgrims.length / 20 // Assuming max 20
      totalUtilization += utilization
    }
    
    const avgUtilization = totalUtilization / totalGroups
    const splitPenalty = totalSplits / totalGroups
    
    return (strategy.weight * (1 - splitPenalty)) + (strategy.utilization * avgUtilization)
  },

  // Helper function to find a group with enough space
  async findGroupWithSpace(tripId: string, requiredSpace: number, maxPilgrims: number, useAdmin: boolean = false) {
    const client = useAdmin ? getSupabaseAdmin() : supabase
    
    // Get all groups for this trip
    const { data: groups } = await client
      .from('groups')
      .select('id, group_name, max_pilgrims')
      .eq('trip_id', tripId)
    
    if (!groups) return null
    
    // Check each group for available space
    for (const group of groups) {
      const { data: currentPilgrims } = await client
        .from('group_pilgrims')
        .select('pilgrim_id')
        .eq('group_id', group.id)
      
      const currentSize = currentPilgrims?.length || 0
      const availableSpace = maxPilgrims - currentSize
      
      if (availableSpace >= requiredSpace) {
        console.log(`Found group ${group.group_name} with ${availableSpace} available spaces (needed: ${requiredSpace})`)
        return group
      }
    }
    
    return null
  }
}

// ============================================
// Trip Settings Service
// ============================================

export const tripSettingsService = {
  // Get trip settings for an organization
  async getByOrganisatieId(organisatieId: string) {
    console.log('Getting trip settings for organization:', organisatieId)
    
    const { data, error } = await supabase
      .from('trip_settings')
      .select('*')
      .eq('organisatie_id', organisatieId)
      .single()

    if (error) {
      console.error('Supabase error getting trip settings:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Trip settings found:', data.id)
    return data
  },

  // Create default trip settings for an organization
  async createDefault(organisatieId: string) {
    console.log('Creating default trip settings for organization:', organisatieId)
    
    const { data, error } = await supabase
      .from('trip_settings')
      .insert({
        organisatie_id: organisatieId,
        max_groepsgrootte: 15,
        pushbericht_reisschema_wijziging: true,
        toon_reisschema_dagen_voor_vertrek: 7,
        stuur_survey_dagen_na_reis: 1,
        auto_deactiveer_pelgrims_dagen_na_reis: 14
      })
      .select()
      .single()

    if (error) {
      console.error('Supabase error creating trip settings:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Default trip settings created:', data.id)
    return data
  },

  // Get or create trip settings for an organization
  async getOrCreate(organisatieId: string) {
    try {
      return await this.getByOrganisatieId(organisatieId)
    } catch (error) {
      console.log('Trip settings not found, creating default...')
      return await this.createDefault(organisatieId)
    }
  },

  // Update trip settings
  async update(settingsId: string, settingsData: Partial<{
    max_groepsgrootte: number
    pushbericht_reisschema_wijziging: boolean
    toon_reisschema_dagen_voor_vertrek: number
    stuur_survey_dagen_na_reis: number
    auto_deactiveer_pelgrims_dagen_na_reis: number
  }>) {
    console.log('Updating trip settings:', { settingsId, settingsData })
    
    const { data, error } = await supabase
      .from('trip_settings')
      .update({
        ...settingsData,
        updated_at: new Date().toISOString()
      })
      .eq('id', settingsId)
      .select()
      .single()

    if (error) {
      console.error('Supabase error updating trip settings:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Trip settings updated:', data.id)
    return data
  },

  // Get max group size for an organization
  async getMaxGroepsgrootte(organisatieId: string) {
    try {
      const settings = await this.getOrCreate(organisatieId)
      return settings.max_groepsgrootte
    } catch (error) {
      console.error('Error getting max group size, using default:', error)
      return 15 // Default fallback
    }
  }
}

// ============================================
// Room Type Counts Service
// ============================================

export const roomTypeCountsService = {
  // Get room type counts for an accommodation
  async getByAccommodationId(accommodationId: string) {
    console.log('=== GETTING ROOM TYPE COUNTS ===')
    console.log('Accommodation ID:', accommodationId)
    
    const { data, error } = await supabase
      .from('room_type_counts')
      .select('*')
      .eq('accommodation_id', accommodationId)
      .order('room_type', { ascending: true })

    if (error) {
      console.error('Supabase error getting room type counts:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Raw database response:', data)
    console.log('Room type counts found:', data?.length || 0)
    if (data && data.length > 0) {
      console.log('Room type counts details:', data.map(rtc => ({
        id: rtc.id,
        room_type: rtc.room_type,
        count: rtc.count,
        remarks: rtc.remarks
      })))
    }
    return data || []
  },

  // Create or update room type counts
  async upsert(accommodationId: string, roomTypeCounts: Array<{
    room_type: string
    count: number
    remarks?: string
  }>) {
    console.log('=== ROOM TYPE COUNTS UPSERT ===')
    console.log('Accommodation ID:', accommodationId)
    console.log('New room type counts:', roomTypeCounts)
    
    // Get existing room type counts and rooms
    const existingCounts = await this.getByAccommodationId(accommodationId)
    console.log('Existing room type counts:', existingCounts)
    
    const existingRooms = await roomAvailabilityService.getByAccommodationId(accommodationId)
    console.log('Existing rooms:', existingRooms.length)
    console.log('Existing room details:', existingRooms.map(r => ({
      id: r.id,
      room_number: r.room_number,
      room_type: r.room_type,
      assignments: r.assignments?.length || 0
    })))
    
    // Calculate changes
    const changes = this.calculateRoomChanges(existingCounts, roomTypeCounts, existingRooms)
    console.log('Calculated changes:', changes)
    
    // Check if we need confirmation for room removals with pilgrims
    const roomsToRemoveWithPilgrims = changes.removals.filter(room => 
      room.assignments && room.assignments.length > 0
    )
    
    if (roomsToRemoveWithPilgrims.length > 0) {
      console.log('Confirmation needed for room removals with pilgrims')
      // Return confirmation data instead of proceeding
      return {
        needsConfirmation: true,
        changes: changes, // Include the changes object
        roomTypeCounts: roomTypeCounts, // CRUCIAAL: Geef de target state mee voor correcte rebuild
        affectedRooms: roomsToRemoveWithPilgrims,
        totalAffectedPilgrims: roomsToRemoveWithPilgrims.reduce((sum, room) => 
          sum + (room.assignments?.length || 0), 0
        )
      }
    }
    
    console.log('No confirmation needed, applying changes')
    // Proceed with changes (no pilgrims affected)
    // Pass roomTypeCounts to preserve remarks
    await this.applyRoomChanges(accommodationId, changes, roomTypeCounts)
    
    // Return updated room type counts
    const result = await this.getByAccommodationId(accommodationId)
    console.log('Final room type counts:', result)
    return result
  },

  // Calculate what changes need to be made
  calculateRoomChanges(existingCounts: any[], newCounts: any[], existingRooms: any[]) {
    console.log('=== CALCULATING ROOM CHANGES ===')
    console.log('Existing counts:', existingCounts)
    console.log('New counts:', newCounts)
    console.log('Existing rooms:', existingRooms.length)
    
    const changes = {
      additions: [] as any[],
      removals: [] as any[],
      updates: [] as any[]
    }
    
    // Create maps for easier comparison
    const existingMap = new Map(existingCounts.map(rc => [rc.room_type, rc]))
    const newMap = new Map(newCounts.filter(rtc => rtc.room_type && rtc.count > 0).map(rtc => [rtc.room_type, rtc]))
    
    console.log('Existing map:', Array.from(existingMap.entries()))
    console.log('New map:', Array.from(newMap.entries()))
    
    // Count existing rooms by type
    const existingRoomCounts = new Map()
    for (const room of existingRooms) {
      const count = existingRoomCounts.get(room.room_type) || 0
      existingRoomCounts.set(room.room_type, count + 1)
    }
    
    console.log('Existing room counts by type:', Array.from(existingRoomCounts.entries()))
    
    // Find additions and updates
    for (const [roomType, newCount] of newMap) {
      const existingCount = existingRoomCounts.get(roomType) || 0
      console.log(`Processing ${roomType}: new=${newCount.count}, existing=${existingCount}`)
      
      if (newCount.count > existingCount) {
        // Need to add more rooms of this type
        const toAdd = newCount.count - existingCount
        console.log(`Adding ${toAdd} rooms of type ${roomType}`)
        changes.additions.push({ 
          ...newCount, 
          count: toAdd
        })
      } else if (newCount.count < existingCount) {
        // Need to remove some rooms of this type
        const roomsOfType = existingRooms.filter(room => room.room_type === roomType)
        const roomsToRemove = roomsOfType.slice(newCount.count)
        console.log(`Removing ${roomsToRemove.length} rooms of type ${roomType}`)
        changes.removals.push(...roomsToRemove)
      } else {
        console.log(`No changes needed for ${roomType}`)
      }
    }
    
    // Find removals for room types that no longer exist
    for (const [roomType, existingCount] of existingRoomCounts) {
      if (!newMap.has(roomType)) {
        // All rooms of this type need to be removed
        const roomsOfType = existingRooms.filter(room => room.room_type === roomType)
        console.log(`Removing all ${roomsOfType.length} rooms of type ${roomType} (no longer exists)`)
        changes.removals.push(...roomsOfType)
      }
    }
    
    console.log('Final changes:', changes)
    return changes
  },

  // Apply room changes after confirmation
  async applyRoomChanges(accommodationId: string, changes: any, roomTypeCounts?: Array<{
    room_type: string
    count: number
    remarks?: string
  }>) {
    console.log('=== APPLYING ROOM CHANGES (BULK OPERATIONS) ===')
    console.log('Changes to apply:', changes)
    
    // Single archived check at the beginning (all rooms belong to the same accommodation)
    await checkTripArchivedViaAccommodation(accommodationId)
    
    // Handle removals (rooms will be removed, pilgrims moved to unassigned)
    const removals = changes.removals || []
    console.log(`Removing ${removals.length} rooms`)
    
    if (removals.length > 0) {
      // Collect all assignment IDs for bulk delete
      const assignmentIdsToDelete: string[] = []
      const roomIdsToDelete: string[] = []
      
      for (const room of removals) {
        console.log(`Preparing removal of room ${room.room_number} (${room.room_type})`)
        
        // Collect assignment IDs
        if (room.assignments && room.assignments.length > 0) {
          console.log(`Collecting ${room.assignments.length} assignments from room ${room.room_number}`)
          for (const assignment of room.assignments) {
            assignmentIdsToDelete.push(assignment.id)
          }
        }
        
        // Collect room IDs
        roomIdsToDelete.push(room.id)
      }
      
      // Bulk delete assignments
      if (assignmentIdsToDelete.length > 0) {
        console.log(`Bulk deleting ${assignmentIdsToDelete.length} room assignments`)
        
        // Bulk delete assignments (archived check already done at function start)
        const { error: assignmentsDeleteError } = await supabase
          .from('room_assignments')
          .delete()
          .in('id', assignmentIdsToDelete)
        
        if (assignmentsDeleteError) {
          console.error('Supabase error bulk deleting room assignments:', assignmentsDeleteError)
          throw new Error(`Database error: ${assignmentsDeleteError.message}`)
        }
        
        console.log(`Successfully bulk deleted ${assignmentIdsToDelete.length} room assignments`)
      }
      
      // Bulk delete rooms (archived check already done at function start)
      console.log(`Bulk deleting ${roomIdsToDelete.length} rooms`)
      const { error: roomsDeleteError } = await supabase
        .from('room_availability')
        .delete()
        .in('id', roomIdsToDelete)
      
      if (roomsDeleteError) {
        console.error('Supabase error bulk deleting rooms:', roomsDeleteError)
        throw new Error(`Database error: ${roomsDeleteError.message}`)
      }
      
      console.log(`Successfully bulk deleted ${roomIdsToDelete.length} rooms`)
    }
    
    // Handle additions (create new rooms)
    const additions = changes.additions || []
    console.log(`Adding ${additions.length} room types`)
    
    if (additions.length > 0) {
      // Get existing rooms once
      const existingRooms = await roomAvailabilityService.getByAccommodationId(accommodationId)
      
      // Create a Set of existing room numbers as integers (for gap filling)
      const existingRoomNumberInts = new Set<number>()
      for (const room of existingRooms) {
        const roomNum = parseInt(room.room_number)
        if (!isNaN(roomNum)) {
          existingRoomNumberInts.add(roomNum)
        }
      }
      console.log('Existing room numbers (integers) before additions:', Array.from(existingRoomNumberInts).sort((a, b) => a - b))
      
      // Generate all new rooms in memory
      const newRooms: Array<{
        accommodation_id: string
        room_number: string
        room_type: string
        max_occupancy: number
        is_available: boolean
      }> = []
      
      // Start from 1 to fill gaps
      let currentRoomNumber = 1
      
      for (const addition of additions) {
        console.log(`Preparing ${addition.count} rooms of type ${addition.room_type}`)
        const roomCapacity = parseInt(addition.room_type.split('-')[0])
        
        for (let i = 0; i < addition.count; i++) {
          // Find first available room number (starting from 1, filling gaps)
          while (existingRoomNumberInts.has(currentRoomNumber)) {
            currentRoomNumber++
          }
          
          // Format as string with leading zeros
          const nextRoomNumber = currentRoomNumber.toString().padStart(3, '0')
          
          console.log(`Preparing room ${nextRoomNumber} (${addition.room_type}) - filling gap`)
          
          newRooms.push({
            accommodation_id: accommodationId,
            room_number: nextRoomNumber,
            room_type: addition.room_type,
            max_occupancy: roomCapacity,
            is_available: true
          })
          
          // Add to Set so next iteration skips this number
          existingRoomNumberInts.add(currentRoomNumber)
          currentRoomNumber++
        }
      }
      
      // Bulk insert all new rooms
      if (newRooms.length > 0) {
        console.log(`Bulk inserting ${newRooms.length} new rooms`)
        const { data: createdRooms, error: insertError } = await supabase
          .from('room_availability')
          .insert(newRooms)
          .select()
        
        if (insertError) {
          console.error('Supabase error bulk inserting rooms:', insertError)
          throw new Error(`Database error: ${insertError.message}`)
        }
        
        console.log(`Successfully bulk inserted ${createdRooms?.length || 0} rooms`)
        if (createdRooms) {
          createdRooms.forEach(room => {
            console.log(`Created room: ${room.id}, ${room.room_number}`)
          })
        }
      }
    }
    
    // Update room type counts - SMART SYNC (preserves prices and other fields)
    console.log('=== UPDATING ROOM TYPE COUNTS (SMART SYNC) ===')
    
    // Step 1: Haal bestaande data op (inclusief id en room_type voor mapping)
    const existingCountsData = await this.getByAccommodationId(accommodationId)
    console.log('Existing counts data:', existingCountsData)
    
    // Maak een map van bestaande records voor snelle lookup (key: room_type, value: record)
    const existingCountsMap = new Map<string, typeof existingCountsData[0]>()
    existingCountsData.forEach(existing => {
      existingCountsMap.set(existing.room_type, existing)
    })
    console.log('Existing counts map:', Array.from(existingCountsMap.entries()).map(([type, data]) => ({
      room_type: type,
      id: data.id,
      count: data.count,
      price_per_person: data.price_per_person
    })))
    
    // Step 2: Bereken finalCounts (de gewenste eindstaat)
    const finalCounts = new Map<string, { count: number; remarks: string | null }>()
    
    // Create a map of new counts with remarks from the input
    const newCountsWithRemarks = new Map<string, { count: number; remarks: string | null }>()
    if (roomTypeCounts) {
      for (const newCount of roomTypeCounts) {
        newCountsWithRemarks.set(newCount.room_type, {
          count: newCount.count,
          remarks: newCount.remarks || null
        })
      }
    }
    
    // Build final counts map - prioritize new data from roomTypeCounts input
    console.log('Building final counts from new data:', newCountsWithRemarks)
    
    if (roomTypeCounts && roomTypeCounts.length > 0) {
      // If roomTypeCounts is provided, use it directly as the target state
      console.log('Using roomTypeCounts as target state (already includes all changes)')
      for (const [roomType, newData] of newCountsWithRemarks) {
        finalCounts.set(roomType, { 
          count: newData.count, 
          remarks: newData.remarks 
        })
      }
      console.log('Final finalCounts from target state:', Array.from(finalCounts.entries()))
    } else {
      // Fallback: Reconstruct from existing data + changes
      console.log('No roomTypeCounts provided, reconstructing from existing data + changes')
      
      // Build base from existing counts
      for (const existing of existingCountsData) {
        finalCounts.set(existing.room_type, {
          count: existing.count,
          remarks: existing.remarks
        })
      }
      
      // Apply additions
      console.log('Applying additions:', changes.additions || [])
      for (const addition of changes.additions || []) {
        const current = finalCounts.get(addition.room_type) || { count: 0, remarks: null }
        finalCounts.set(addition.room_type, {
          count: current.count + addition.count,
          remarks: addition.remarks || current.remarks
        })
      }
      
      // Apply updates
      console.log('Applying updates:', changes.updates || [])
      for (const update of changes.updates || []) {
        const remarks = newCountsWithRemarks.get(update.room_type)?.remarks ?? null
        finalCounts.set(update.room_type, { count: update.count, remarks })
      }
      
      // Apply removals - subtract from existing counts
      console.log('Applying removals:', changes.removals || [])
      for (const removal of changes.removals || []) {
        const current = finalCounts.get(removal.room_type) || { count: 0, remarks: null }
        const newCount = Math.max(0, current.count - 1)
        console.log(`Removing 1 from ${removal.room_type}: ${current.count} - 1 = ${newCount}`)
        if (newCount > 0) {
          const remarks = newCountsWithRemarks.get(removal.room_type)?.remarks ?? current.remarks
          finalCounts.set(removal.room_type, { count: newCount, remarks })
        } else {
          finalCounts.delete(removal.room_type)
        }
      }
      console.log('Final finalCounts after reconstruction:', Array.from(finalCounts.entries()))
    }
    
    // Step 3: Smart Sync - UPDATE, INSERT, DELETE
    
    // 3a. UPDATE: Bestaande room_types (behoud ID en prijzen!)
    const updatesToPerform: Array<{ id: string; count: number; remarks: string | null }> = []
    for (const [roomType, data] of finalCounts.entries()) {
      const existing = existingCountsMap.get(roomType)
      if (existing) {
        // Bestaand record: UPDATE alleen count en remarks (prijzen blijven behouden)
        updatesToPerform.push({
          id: existing.id,
          count: data.count,
          remarks: data.remarks
        })
      }
    }
    
    if (updatesToPerform.length > 0) {
      console.log(`Updating ${updatesToPerform.length} existing room type counts (preserving prices)`)
      
      // Voer updates parallel uit voor performance
      const updatePromises = updatesToPerform.map(update => 
        supabase
          .from('room_type_counts')
          .update({
            count: update.count,
            remarks: update.remarks,
            updated_at: new Date().toISOString()
            // ⚠️ NIET price_per_person, is_bookable, description_1/2/3 updaten!
            // Die blijven zoals ze zijn (behouden)
          })
          .eq('id', update.id)
          .select()
      )
      
      const updateResults = await Promise.all(updatePromises)
      
      // Check for errors
      for (let i = 0; i < updateResults.length; i++) {
        const { error } = updateResults[i]
        if (error) {
          console.error(`Error updating room type count ${updatesToPerform[i].id}:`, error)
          throw new Error(`Database error updating room type count: ${error.message}`)
        }
      }
      
      console.log(`Successfully updated ${updatesToPerform.length} room type counts`)
    }
    
    // 3b. INSERT: Nieuwe room_types (die nog niet bestaan)
    const insertsToPerform: Array<{
      accommodation_id: string
      room_type: string
      count: number
      remarks: string | null
      price_per_person: number | null
      is_bookable: boolean
    }> = []
    
    for (const [roomType, data] of finalCounts.entries()) {
      const existing = existingCountsMap.get(roomType)
      if (!existing) {
        // Nieuw record: INSERT met veilige defaults
        // ⚠️ Veiligheidsmaatregel: Nieuwe kamertypes zijn standaard NIET boekbaar en hebben geen prijs
        insertsToPerform.push({
          accommodation_id: accommodationId,
          room_type: roomType,
          count: data.count,
          remarks: data.remarks,
          price_per_person: 0,  // Standaard 0 (niet gratis boekbaar)
          is_bookable: false    // Standaard niet zichtbaar op /book
        })
      }
    }
    
    if (insertsToPerform.length > 0) {
      console.log(`Inserting ${insertsToPerform.length} new room type counts`)
      
      const { data: insertedData, error: insertError } = await supabase
        .from('room_type_counts')
        .insert(insertsToPerform)
        .select()
      
      if (insertError) {
        console.error('Supabase error inserting room type counts:', insertError)
        throw new Error(`Database error: ${insertError.message}`)
      }
      
      console.log(`Successfully inserted ${insertedData?.length || 0} new room type counts`)
    }
    
    // 3c. DELETE: Room_types die niet meer in finalCounts voorkomen
    const deletesToPerform: string[] = []
    for (const existing of existingCountsData) {
      if (!finalCounts.has(existing.room_type)) {
        // Dit room_type bestaat niet meer in de gewenste staat -> DELETE
        deletesToPerform.push(existing.id)
      }
    }
    
    if (deletesToPerform.length > 0) {
      console.log(`Deleting ${deletesToPerform.length} removed room type counts`)
      
      const { error: deleteError } = await supabase
        .from('room_type_counts')
        .delete()
        .in('id', deletesToPerform)
      
      if (deleteError) {
        console.error('Supabase error deleting room type counts:', deleteError)
        throw new Error(`Database error: ${deleteError.message}`)
      }
      
      console.log(`Successfully deleted ${deletesToPerform.length} room type counts`)
    }
    
    console.log('=== SMART SYNC COMPLETE ===')
    console.log(`Updated: ${updatesToPerform.length}, Inserted: ${insertsToPerform.length}, Deleted: ${deletesToPerform.length}`)
  },

  // Confirm and apply room changes (called after user confirmation)
  async confirmRoomChanges(accommodationId: string, confirmationData: any) {
    console.log('Confirming room changes:', confirmationData)
    console.log('Confirmation data keys:', Object.keys(confirmationData))
    console.log('Confirmation data.changes:', confirmationData.changes)
    console.log('Confirmation data.roomTypeCounts:', confirmationData.roomTypeCounts)
    
    // Extract the actual changes from the confirmation data
    const changes = confirmationData.changes || {
      additions: [],
      removals: [],
      updates: []
    }
    
    // Haal de bewaarde target state op (cruciaal voor correcte rebuild van room_type_counts)
    const targetRoomTypeCounts = confirmationData.roomTypeCounts
    
    console.log('Extracted changes for application:', changes)
    console.log('Target room type counts:', targetRoomTypeCounts)
    console.log('Changes keys:', Object.keys(changes))
    console.log('Changes.additions:', changes.additions)
    console.log('Changes.removals:', changes.removals)
    console.log('Changes.updates:', changes.updates)
    
    // Geef targetRoomTypeCounts mee als 3e argument zodat de tabel correct herbouwd wordt
    await this.applyRoomChanges(accommodationId, changes, targetRoomTypeCounts)
    return await this.getByAccommodationId(accommodationId)
  },

  // Delete room type counts for an accommodation
  async deleteByAccommodationId(accommodationId: string) {
    console.log('Deleting room type counts for accommodation:', accommodationId)
    
    // Check if rooms already exist for this accommodation
    const existingRooms = await roomAvailabilityService.getByAccommodationId(accommodationId)
    
    if (existingRooms.length > 0) {
      console.log('Cannot delete room type counts: rooms already exist:', existingRooms.length)
      throw new Error('Kan kamerbeschikbaarheid niet verwijderen: er zijn al kamers aangemaakt. Verwijder eerst de kamerindeling.')
    }
    
    const { error } = await supabase
      .from('room_type_counts')
      .delete()
      .eq('accommodation_id', accommodationId)

    if (error) {
      console.error('Supabase error deleting room type counts:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Room type counts deleted for accommodation:', accommodationId)
  },

  // Delete all room assignments and rooms for an accommodation (to allow room type count changes)
  async deleteRoomAssignmentsAndRooms(accommodationId: string) {
    console.log('Deleting all room assignments and rooms for accommodation:', accommodationId)
    
    // Get all rooms for this accommodation
    const rooms = await roomAvailabilityService.getByAccommodationId(accommodationId)
    
    // Delete all room assignments first (due to foreign key constraints)
    for (const room of rooms) {
      if (room.assignments && room.assignments.length > 0) {
        for (const assignment of room.assignments) {
          await roomAssignmentService.removePilgrim(assignment.id)
        }
      }
    }
    
    // Delete all rooms
    for (const room of rooms) {
      await roomAvailabilityService.delete(room.id)
    }
    
    console.log('All room assignments and rooms deleted for accommodation:', accommodationId)
  }
}

// ============================================
// Room Availability Service
// ============================================

// Helper function to check if trip is archived via accommodation_id
async function checkTripArchivedViaAccommodation(accommodationId: string): Promise<void> {
  // Get accommodation to find trip_id
  const { data: accommodation, error: accError } = await supabase
    .from('trip_accommodations')
    .select('trip_id')
    .eq('id', accommodationId)
    .single()

  if (accError || !accommodation) {
    throw new Error('Accommodation not found')
  }

  // Check if trip is archived
  const isArchived = await tripService.isArchived(accommodation.trip_id)
  if (isArchived) {
    throw new Error('Cannot modify room assignments: trip is archived')
  }
}

// Helper function to check if trip is archived via room_availability_id
async function checkTripArchivedViaRoomAvailability(roomAvailabilityId: string): Promise<void> {
  // Get room availability to find accommodation_id
  const { data: room, error: roomError } = await supabase
    .from('room_availability')
    .select('accommodation_id')
    .eq('id', roomAvailabilityId)
    .single()

  if (roomError || !room) {
    throw new Error('Room not found')
  }

  // Check via accommodation
  await checkTripArchivedViaAccommodation(room.accommodation_id)
}

export const roomAvailabilityService = {
  // Get room availability for an accommodation
  async getByAccommodationId(accommodationId: string) {
    console.log('Getting room availability for accommodation:', accommodationId)
    
    // First, get trip_id from accommodation
    const { data: accommodation, error: accError } = await supabase
      .from('trip_accommodations')
      .select('trip_id')
      .eq('id', accommodationId)
      .single()

    if (accError || !accommodation) {
      throw new Error(`Accommodation not found: ${accError?.message || 'Unknown error'}`)
    }

    const tripId = accommodation.trip_id
    
    const { data, error } = await supabase
      .from('room_availability')
      .select(`
        *,
        assignments:room_assignments(
          id,
          pilgrim_id,
          assigned_at,
          assigned_by,
          pilgrim:pilgrims(
            id,
            voornaam,
            achternaam,
            email,
            mobiel,
            profielfoto_url,
            trip_pilgrims(
              trip_id,
              room_type_booked
            )
          )
        )
      `)
      .eq('accommodation_id', accommodationId)
      .order('room_number', { ascending: true })

    if (error) {
      console.error('Supabase error getting room availability:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    // Map trip_pilgrims data to pilgrim objects in assignments (filter by trip_id)
    if (data) {
      data.forEach(room => {
        if (room.assignments) {
          room.assignments.forEach((assignment: any) => {
            if (assignment.pilgrim && assignment.pilgrim.trip_pilgrims) {
              const tripPilgrims = Array.isArray(assignment.pilgrim.trip_pilgrims) 
                ? assignment.pilgrim.trip_pilgrims 
                : [assignment.pilgrim.trip_pilgrims]
              // Find the trip_pilgrims record that matches this trip_id
              const tripPilgrim = tripPilgrims.find((tp: any) => tp.trip_id === tripId)
              assignment.pilgrim.room_type_booked = tripPilgrim?.room_type_booked || null
              // Remove trip_pilgrims from pilgrim object (cleanup)
              delete assignment.pilgrim.trip_pilgrims
            }
          })
        }
      })
    }

    console.log('Room availability found:', data?.length || 0)
    return data || []
  },

  // Create room availability
  async create(roomData: {
    accommodation_id: string
    room_number: string
    room_type: string
    max_occupancy: number
    is_available?: boolean
  }) {
    console.log('Creating room availability:', roomData)
    
    const { data, error } = await supabase
      .from('room_availability')
      .insert({
        ...roomData,
        is_available: roomData.is_available ?? true
      })
      .select()
      .single()

    if (error) {
      console.error('Supabase error creating room availability:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Room availability created:', data.id)
    return data
  },

  // Update room availability
  async update(roomId: string, updates: Partial<{
    room_number: string
    room_type: string
    max_occupancy: number
    is_available: boolean
  }>) {
    console.log('Updating room availability:', { roomId, updates })
    
    // Check if trip is archived
    await checkTripArchivedViaRoomAvailability(roomId)
    
    const { data, error } = await supabase
      .from('room_availability')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', roomId)
      .select()
      .single()

    if (error) {
      console.error('Supabase error updating room availability:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Room availability updated:', data.id)
    return data
  },

  // Delete room availability
  async delete(roomId: string) {
    console.log('Deleting room availability:', roomId)
    
    // Check if trip is archived
    await checkTripArchivedViaRoomAvailability(roomId)
    
    const { error } = await supabase
      .from('room_availability')
      .delete()
      .eq('id', roomId)

    if (error) {
      console.error('Supabase error deleting room availability:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Room availability deleted:', roomId)
  }
}

// ============================================
// Room Assignment Service
// ============================================

export const unassignedPilgrimReasonsService = {
  async create(data: {
    pilgrim_id: string;
    accommodation_id: string;
    reason: string;
    created_by?: string;
  }) {
    const { data: result, error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .insert([data])
      .select()
      .single();

    if (error) throw error;
    return result;
  },

  async getByAccommodationId(accommodationId: string) {
    const { data, error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .select(`
        *,
        pilgrim:pilgrims(*)
      `)
      .eq('accommodation_id', accommodationId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  },

  async getByPilgrimId(pilgrimId: string) {
    const { data, error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .select('*')
      .eq('pilgrim_id', pilgrimId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  },

  async update(id: string, updates: { reason?: string; updated_at?: string }) {
    const { data, error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async delete(id: string) {
    const { error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },

  async deleteByPilgrimId(pilgrimId: string) {
    const { error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .delete()
      .eq('pilgrim_id', pilgrimId);

    if (error) throw error;
  },

  async deleteByAccommodationId(accommodationId: string) {
    const { error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .delete()
      .eq('accommodation_id', accommodationId);

    if (error) throw error;
  }
};

export const roomAssignmentService = {
  // Get all room assignments for an accommodation
  async getByAccommodationId(accommodationId: string) {
    console.log('Getting room assignments for accommodation:', accommodationId)
    
    // First, get trip_id from accommodation
    const { data: accommodation, error: accError } = await supabase
      .from('trip_accommodations')
      .select('trip_id')
      .eq('id', accommodationId)
      .single()

    if (accError || !accommodation) {
      throw new Error(`Accommodation not found: ${accError?.message || 'Unknown error'}`)
    }

    const tripId = accommodation.trip_id
    
    const { data, error } = await supabase
      .from('room_assignments')
      .select(`
        *,
        pilgrim:pilgrims(
          id,
          voornaam,
          achternaam,
          email,
          mobiel,
          profielfoto_url,
          trip_pilgrims(
            trip_id,
            room_type_booked
          )
        ),
        room:room_availability(
          id,
          room_number,
          room_type,
          accommodation_id
        )
      `)
      .eq('room.accommodation_id', accommodationId)
      .order('assigned_at', { ascending: true })

    if (error) {
      console.error('Supabase error getting room assignments for accommodation:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    // Map trip_pilgrims data to pilgrim object (filter by trip_id)
    if (data) {
      data.forEach(assignment => {
        if (assignment.pilgrim && assignment.pilgrim.trip_pilgrims) {
          const tripPilgrims = Array.isArray(assignment.pilgrim.trip_pilgrims) 
            ? assignment.pilgrim.trip_pilgrims 
            : [assignment.pilgrim.trip_pilgrims]
          // Find the trip_pilgrims record that matches this trip_id
          const tripPilgrim = tripPilgrims.find((tp: any) => tp.trip_id === tripId)
          assignment.pilgrim.room_type_booked = tripPilgrim?.room_type_booked || null
          // Remove trip_pilgrims from pilgrim object (cleanup)
          delete assignment.pilgrim.trip_pilgrims
        }
      })
    }

    console.log('Room assignments found for accommodation:', data?.length || 0)
    return data || []
  },

  // Get room assignments for a room
  async getByRoomId(roomId: string) {
    console.log('Getting room assignments for room:', roomId)
    
    // First, get accommodation_id and trip_id from room
    const { data: room, error: roomError } = await supabase
      .from('room_availability')
      .select(`
        accommodation_id,
        trip_accommodations!inner(
          trip_id
        )
      `)
      .eq('id', roomId)
      .single()

    if (roomError || !room) {
      throw new Error(`Room not found: ${roomError?.message || 'Unknown error'}`)
    }

    const tripId = room.trip_accommodations?.trip_id
    if (!tripId) {
      throw new Error('Trip ID not found for room')
    }
    
    const { data, error } = await supabase
      .from('room_assignments')
      .select(`
        *,
        pilgrim:pilgrims(
          id,
          voornaam,
          achternaam,
          email,
          mobiel,
          profielfoto_url,
          trip_pilgrims(
            trip_id,
            room_type_booked
          )
        )
      `)
      .eq('room_availability_id', roomId)
      .order('assigned_at', { ascending: true })

    if (error) {
      console.error('Supabase error getting room assignments:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    // Map trip_pilgrims data to pilgrim object (filter by trip_id)
    if (data) {
      data.forEach(assignment => {
        if (assignment.pilgrim && assignment.pilgrim.trip_pilgrims) {
          const tripPilgrims = Array.isArray(assignment.pilgrim.trip_pilgrims) 
            ? assignment.pilgrim.trip_pilgrims 
            : [assignment.pilgrim.trip_pilgrims]
          // Find the trip_pilgrims record that matches this trip_id
          const tripPilgrim = tripPilgrims.find((tp: any) => tp.trip_id === tripId)
          assignment.pilgrim.room_type_booked = tripPilgrim?.room_type_booked || null
          // Remove trip_pilgrims from pilgrim object (cleanup)
          delete assignment.pilgrim.trip_pilgrims
        }
      })
    }

    console.log('Room assignments found:', data?.length || 0)
    return data || []
  },

  // Assign pilgrim to room
  async assignPilgrim(assignmentData: {
    room_availability_id: string
    pilgrim_id: string
    assigned_by?: string
  }) {
    console.log('Assigning pilgrim to room:', assignmentData)
    
    // Check if trip is archived
    await checkTripArchivedViaRoomAvailability(assignmentData.room_availability_id)
    
    const { data, error } = await supabase
      .from('room_assignments')
      .insert(assignmentData)
      .select(`
        *,
        pilgrim:pilgrims(
          id,
          voornaam,
          achternaam,
          email,
          mobiel,
          profielfoto_url
        )
      `)
      .single()

    if (error) {
      console.error('Supabase error assigning pilgrim to room:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Pilgrim assigned to room:', data.id)
    return data
  },

  // Remove pilgrim from room
  async removePilgrim(assignmentId: string) {
    console.log('Removing pilgrim from room:', assignmentId)
    
    // First get the assignment to find the room_availability_id
    const { data: assignment, error: fetchError } = await supabase
      .from('room_assignments')
      .select('room_availability_id')
      .eq('id', assignmentId)
      .single()

    if (fetchError || !assignment) {
      throw new Error('Assignment not found')
    }

    // Check if trip is archived
    await checkTripArchivedViaRoomAvailability(assignment.room_availability_id)
    
    const { error } = await supabase
      .from('room_assignments')
      .delete()
      .eq('id', assignmentId)

    if (error) {
      console.error('Supabase error removing pilgrim from room:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Pilgrim removed from room:', assignmentId)
  },

  async removePilgrimWithReason(assignmentId: string, reason: string) {
    console.log('Removing pilgrim from room with reason:', assignmentId, reason)
    
    // First get the assignment to find the pilgrim_id and accommodation_id
    const { data: assignment, error: fetchError } = await supabase
      .from('room_assignments')
      .select(`
        pilgrim_id,
        room_availability:room_availability_id (
          accommodation_id
        )
      `)
      .eq('id', assignmentId)
      .single()

    if (fetchError || !assignment) {
      throw new Error('Assignment not found')
    }

    // Check if trip is archived
    const accommodationId = (assignment.room_availability as any)?.accommodation_id
    if (accommodationId) {
      await checkTripArchivedViaAccommodation(accommodationId)
    }

    const { error } = await supabase
      .from('room_assignments')
      .delete()
      .eq('id', assignmentId)

    if (error) {
      console.error('Supabase error removing pilgrim from room:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Pilgrim removed from room with reason:', assignmentId, reason)
    
    // Store the reason in the database
    const roomAvailability = assignment.room_availability as any
    if (roomAvailability?.accommodation_id) {
      await unassignedPilgrimReasonsService.create({
        pilgrim_id: assignment.pilgrim_id,
        accommodation_id: roomAvailability.accommodation_id,
        reason
      })
    }
    
    // Also store in sessionStorage for backward compatibility
    if (typeof window !== 'undefined') {
      const removalLog = JSON.parse(sessionStorage.getItem('roomRemovalLog') || '[]')
      removalLog.push({
        assignmentId,
        pilgrimId: assignment.pilgrim_id,
        reason,
        timestamp: new Date().toISOString()
      })
      sessionStorage.setItem('roomRemovalLog', JSON.stringify(removalLog))
    }
  },

  // Get all room assignments for a specific pilgrim
  async getByPilgrimId(pilgrimId: string) {
    console.log('Getting room assignments for pilgrim:', pilgrimId)
    
    const { data, error } = await supabase
      .from('room_assignments')
      .select(`
        *,
        room:room_availability(
          id,
          room_number,
          room_type,
          accommodation_id
        )
      `)
      .eq('pilgrim_id', pilgrimId)
      .order('assigned_at', { ascending: true })

    if (error) {
      console.error('Supabase error getting room assignments for pilgrim:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log('Room assignments found for pilgrim:', data?.length || 0)
    return data || []
  },

  // Remove pilgrim from all rooms (used when pilgrim is removed from trip)
  async removePilgrimFromAllRooms(pilgrimId: string) {
    console.log('Removing pilgrim from all rooms:', pilgrimId)
    
    // First get all room assignments for this pilgrim
    const assignments = await this.getByPilgrimId(pilgrimId)
    
    if (assignments.length === 0) {
      console.log('No room assignments found for pilgrim')
      return []
    }

    // Remove all assignments
    const assignmentIds = assignments.map(a => a.id)
    const { error } = await supabase
      .from('room_assignments')
      .delete()
      .in('id', assignmentIds)

    if (error) {
      console.error('Supabase error removing pilgrim from all rooms:', error)
      throw new Error(`Database error: ${error.message}`)
    }

    console.log(`Removed pilgrim from ${assignments.length} room(s)`)
    return assignments
  },

  // Get available pilgrims for room assignment (pilgrims not yet assigned to any room in this accommodation)
  async getAvailablePilgrims(accommodationId: string, tripId: string) {
    console.log('Getting available pilgrims for accommodation:', accommodationId)
    
    // First get all pilgrims for this trip
    const { data: tripPilgrims, error: tripError } = await supabase
      .from('trip_pilgrims')
      .select(`
        pilgrim:pilgrims(
          id,
          voornaam,
          achternaam,
          email,
          mobiel,
          profielfoto_url
        )
      `)
      .eq('trip_id', tripId)

    if (tripError) {
      console.error('Supabase error getting trip pilgrims:', tripError)
      throw new Error(`Database error: ${tripError.message}`)
    }

    // Then get all room assignments for this accommodation
    const { data: assignments, error: assignmentError } = await supabase
      .from('room_assignments')
      .select(`
        pilgrim_id,
        room_availability!inner(accommodation_id)
      `)
      .eq('room_availability.accommodation_id', accommodationId)

    if (assignmentError) {
      console.error('Supabase error getting room assignments:', assignmentError)
      throw new Error(`Database error: ${assignmentError.message}`)
    }

    // Filter out already assigned pilgrims
    const assignedPilgrimIds = new Set(assignments?.map(a => a.pilgrim_id) || [])
    const availablePilgrims = tripPilgrims
      ?.map((tp: any) => tp.pilgrim)
      .filter(pilgrim => pilgrim && !assignedPilgrimIds.has(pilgrim.id)) || []

    console.log('Available pilgrims found:', availablePilgrims.length)
    return availablePilgrims
  },

  // Perform automatic room assignment based on business rules
  async performAutomaticAssignment(accommodationId: string, tripId: string, assignedBy: string) {
    console.log('Starting automatic room assignment:', { accommodationId, tripId, assignedBy })
    
    try {
      // Import the automatic room assignment service
      const { performAutomaticRoomAssignment } = await import('./automaticRoomAssignment')
      
      const result = await performAutomaticRoomAssignment(accommodationId, tripId, assignedBy)
      
      console.log('Automatic room assignment completed:', {
        success: result.success,
        assigned: result.assignedPilgrims,
        unassigned: result.unassignedPilgrims.length,
        errors: result.errors.length
      })
      
      return result
    } catch (error) {
      console.error('Error in automatic room assignment:', error)
      throw new Error(`Automatic room assignment failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }
}

// ============================================
// Room Copy Service
// ============================================

export const roomCopyService = {
  // Copy room type counts from one accommodation to another
  async copyRoomTypeCounts(fromAccommodationId: string, toAccommodationId: string) {
    console.log('Copying room type counts from accommodation:', fromAccommodationId, 'to:', toAccommodationId)
    
    try {
      // Get room type counts from source accommodation
      const sourceRoomTypeCounts = await roomTypeCountsService.getByAccommodationId(fromAccommodationId)
      console.log('Source room type counts:', sourceRoomTypeCounts.length)
      
      if (sourceRoomTypeCounts.length === 0) {
        throw new Error('Geen kamerbeschikbaarheid gevonden in de bron-accommodatie')
      }
      
      // Delete existing room type counts for destination accommodation
      await roomTypeCountsService.deleteByAccommodationId(toAccommodationId)
      console.log('Deleted existing room type counts for destination accommodation')
      
      // Copy room type counts to destination accommodation
      const roomTypeCountsToCopy = sourceRoomTypeCounts.map(rtc => ({
        room_type: rtc.room_type,
        count: rtc.count,
        remarks: rtc.remarks
      }))
      
      await roomTypeCountsService.upsert(toAccommodationId, roomTypeCountsToCopy)
      const copiedCounts = await roomTypeCountsService.getByAccommodationId(toAccommodationId)
      
      console.log('Copied room type counts:', copiedCounts.length)
      return copiedCounts
      
    } catch (error) {
      console.error('Error copying room type counts:', error)
      throw error
    }
  },

  // Copy room availability and assignments from one accommodation to another
  async copyRoomAssignments(fromAccommodationId: string, toAccommodationId: string) {
    console.log('Copying room assignments from accommodation:', fromAccommodationId, 'to:', toAccommodationId)
    
    try {
      // Get room availability from source accommodation
      const sourceRoomAvailability = await roomAvailabilityService.getByAccommodationId(fromAccommodationId)
      console.log('Source room availability:', sourceRoomAvailability.length)
      
      if (sourceRoomAvailability.length === 0) {
        throw new Error('Geen kamerindeling gevonden in de bron-accommodatie')
      }
      
      // Delete existing room availability for destination accommodation
      const existingRooms = await roomAvailabilityService.getByAccommodationId(toAccommodationId)
      for (const room of existingRooms) {
        await roomAvailabilityService.delete(room.id)
      }
      console.log('Deleted existing room availability for destination accommodation')
      
      // Copy room availability and assignments
      const copiedRooms = []
      for (const sourceRoom of sourceRoomAvailability) {
        // Create new room in destination accommodation
        const newRoom = await roomAvailabilityService.create({
          accommodation_id: toAccommodationId,
          room_number: sourceRoom.room_number,
          room_type: sourceRoom.room_type,
          max_occupancy: sourceRoom.max_occupancy,
          is_available: sourceRoom.is_available
        })
        
        // Copy room assignments if they exist
        if (sourceRoom.assignments && sourceRoom.assignments.length > 0) {
          for (const assignment of sourceRoom.assignments) {
            await roomAssignmentService.assignPilgrim({
              room_availability_id: newRoom.id,
              pilgrim_id: assignment.pilgrim_id,
              assigned_by: assignment.assigned_by
            })
          }
        }
        
        copiedRooms.push(newRoom)
      }
      
      console.log('Copied room assignments:', copiedRooms.length)
      return copiedRooms
      
    } catch (error) {
      console.error('Error copying room assignments:', error)
      throw error
    }
  },

  // Copy both room type counts and room assignments
  async copyAllRoomData(fromAccommodationId: string, toAccommodationId: string) {
    console.log('Copying all room data from accommodation:', fromAccommodationId, 'to:', toAccommodationId)
    
    try {
      // Copy room type counts first
      const roomTypeCounts = await this.copyRoomTypeCounts(fromAccommodationId, toAccommodationId)
      
      // Copy room assignments
      const roomAssignments = await this.copyRoomAssignments(fromAccommodationId, toAccommodationId)
      
      console.log('Successfully copied all room data')
      return {
        roomTypeCounts,
        roomAssignments
      }
      
    } catch (error) {
      console.error('Error copying all room data:', error)
      throw error
    }
  },

  // Get accommodations with room data for the same trip
  async getAccommodationsWithRoomData(tripId: string, excludeAccommodationId?: string) {
    console.log('Getting accommodations with room data for trip:', tripId)
    
    try {
      // Get all accommodations for the trip
      const { data: accommodations, error: accommodationsError } = await supabase
        .from('trip_accommodations')
        .select('*')
        .eq('trip_id', tripId)
        .order('check_in_date', { ascending: true })

      if (accommodationsError) {
        throw new Error(`Database error: ${accommodationsError.message}`)
      }

      // Filter out the excluded accommodation and check which ones have room data
      const accommodationsWithData = []
      for (const accommodation of accommodations || []) {
        if (excludeAccommodationId && accommodation.id === excludeAccommodationId) {
          continue
        }
        
        // Check if this accommodation has room type counts
        const roomTypeCounts = await roomTypeCountsService.getByAccommodationId(accommodation.id)
        if (roomTypeCounts.length > 0) {
          accommodationsWithData.push({
            ...accommodation,
            hasRoomData: true,
            roomTypeCounts: roomTypeCounts.length
          })
        }
      }
      
      console.log('Accommodations with room data:', accommodationsWithData.length)
      return accommodationsWithData
      
    } catch (error) {
      console.error('Error getting accommodations with room data:', error)
      throw error
    }
  }
}
