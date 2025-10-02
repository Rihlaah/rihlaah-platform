import { supabase } from './supabaseClient'
import type { Organisatie, Organisator, OrganisatieFormData, OrganisatorFormData, User, UserWithOrganisatie } from './types'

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
      abonnementsplan: formData.abonnementsplan as 'basic' | 'premium' | 'enterprise'
    }

    const { data, error } = await supabase
      .from('organisaties')
      .insert(organisatieData)
      .select()
      .single()
    
    if (error) throw error
    return data as Organisatie
  },

  // Update organisatie
  async update(id: string, formData: Partial<OrganisatieFormData>) {
    console.log('Updating organisatie with ID:', id)
    console.log('Update data:', formData)
    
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
      btw_nummer: formData.btw_nummer,
      facturatie_email: formData.facturatie_email,
      kvk_nummer: formData.kvk_nummer,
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

  // Delete organisatie
  async delete(id: string) {
    const { error } = await supabase
      .from('organisaties')
      .delete()
      .eq('id', id)
    
    if (error) throw error
  }
}

// Organisator functions
export const organisatorService = {
  // Get organisators by organisatie ID
  async getByOrganisatieId(organisatieId: string) {
    const { data, error } = await supabase
      .from('organisators')
      .select('*')
      .eq('organisatie_id', organisatieId)
      .order('created_at', { ascending: false })
    
    if (error) throw error
    return data as Organisator[]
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
    
    if (error) throw error
    return data as Organisator
  },

  // Create new organisator with user account
  async createWithUser(organisatieId: string, formData: OrganisatorFormData, authUserId: string) {
    console.log('Creating organisator with user account:', { organisatieId, formData, authUserId })
    
    // First create the organisator
    const organisator = await this.create(organisatieId, formData)
    
    // Then create the user account
    const userData = {
      auth_user_id: authUserId,
      email: formData.email,
      voornaam: formData.voornaam,
      achternaam: formData.achternaam,
      role: 'organisator' as const,
      organisatie_id: organisatieId,
      status: formData.status as 'actief' | 'inactief' | 'pending',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }

    console.log('Creating user account with data:', userData)
    
    const { data: user, error: userError } = await supabase
      .from('users')
      .insert(userData)
      .select()
      .single()
    
    if (userError) {
      console.error('Error creating user account:', userError)
      // If user creation fails, we should clean up the organisator
      await this.delete(organisator.id)
      throw new Error(`Failed to create user account: ${userError.message}`)
    }
    
    console.log('Successfully created organisator with user account:', { organisator, user })
    return { organisator, user }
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
    
    const { data, error } = await supabase
      .from('organisators')
      .update({
        voornaam: formData.voornaam,
        achternaam: formData.achternaam,
        email: formData.email,
        mobiel: formData.mobiel,
        status: formData.status,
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
    
    return data as Organisator
  },

  // Delete organisator
  async delete(id: string) {
    const { error } = await supabase
      .from('organisators')
      .delete()
      .eq('id', id)
    
    if (error) throw error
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
    organisatorsData: OrganisatorFormData[]
  ) {
    console.log('Creating organisatie with organisators and users:', { organisatieData, organisatorsData })
    
    // Create organisatie first
    const organisatie = await organisatieService.create(organisatieData)
    
    // Create auth users and organisators with user accounts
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
        const organisatorResult = await organisatorService.createWithUser(
          organisatie.id, 
          organisatorData, 
          result.userId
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
      users: results.map(r => r.user)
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
          created_by_user:users!created_by(id, voornaam, achternaam)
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
  async getById(authUserId: string) {
    console.log('Getting user by auth_user_id:', authUserId)
    
    const { data, error } = await supabase
      .from('users')
      .select(`
        *,
        organisatie:organisaties(id, bedrijfsnaam),
        created_by_user:users!created_by(id, voornaam, achternaam)
      `)
      .eq('auth_user_id', authUserId)
      .single()
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as UserWithOrganisatie
  },

  // Get user by database ID (for user profile pages)
  async getByDatabaseId(databaseId: string) {
    console.log('Getting user by database ID:', databaseId)
    
    const { data, error } = await supabase
      .from('users')
      .select(`
        *,
        organisatie:organisaties(id, bedrijfsnaam),
        created_by_user:users!created_by(id, voornaam, achternaam)
      `)
      .eq('id', databaseId)
      .single()
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return data as UserWithOrganisatie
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

  // Delete user
  async delete(id: string) {
    const { error } = await supabase
      .from('users')
      .delete()
      .eq('id', id)
    
    if (error) {
      console.error('Supabase delete error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
  },

  // Get count of active users by role
  async getActiveCountByRole(role: 'organisator' | 'pilgrim') {
    console.log(`Fetching active ${role} count...`)
    const { count, error } = await supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('role', role)
      .eq('status', 'actief')
    
    console.log(`Active ${role} count:`, { count, error })
    
    if (error) {
      console.error('Supabase error:', error)
      throw new Error(`Database error: ${error.message}`)
    }
    
    return count || 0
  }
}
