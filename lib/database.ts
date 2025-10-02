import { supabase } from './supabaseClient'
import type { Organisatie, Organisator, OrganisatieFormData, OrganisatorFormData } from './types'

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
  }
}
