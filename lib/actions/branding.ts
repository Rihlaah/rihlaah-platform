'use server'

import { createClient } from '@supabase/supabase-js'
import type { EmailBranding } from '@/emails/EmailLayout'

// ============================================
// Supabase Admin Client
// ============================================

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)

// ============================================
// Default Branding Values
// ============================================

const DEFAULT_BRANDING: EmailBranding = {
  logoUrl: '',
  headerBackgroundColor: '#D4A574', // Warm beige/gold
  buttonColor: '#2563EB',            // Blue
  companyName: 'Rihlaah',
  companyEmail: 'info@rihlaah.com',
  companyPhone: '',
}

// ============================================
// Helper Function: Convert Color to Hex
// ============================================

/**
 * Converts modern CSS color formats (lab, oklab, etc.) to hex
 * Falls back to the provided default if conversion fails
 */
function normalizeColor(color: string | null, fallback: string): string {
  if (!color || color.trim() === '') {
    return fallback
  }

  // If already hex, return as-is
  if (color.startsWith('#')) {
    return color
  }

  // If it's rgb/rgba, convert to hex
  const rgbMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1]).toString(16).padStart(2, '0')
    const g = parseInt(rgbMatch[2]).toString(16).padStart(2, '0')
    const b = parseInt(rgbMatch[3]).toString(16).padStart(2, '0')
    return `#${r}${g}${b}`
  }

  // For modern color functions (lab, oklab, etc.), return fallback
  // These cannot be reliably converted server-side
  if (color.includes('(') && (
    color.startsWith('lab') ||
    color.startsWith('oklab') ||
    color.startsWith('oklch') ||
    color.startsWith('lch') ||
    color.startsWith('color')
  )) {
    console.warn(`[branding] Modern color format detected, using fallback: ${color}`)
    return fallback
  }

  // Return as-is for named colors or other formats
  return color
}

// ============================================
// Main Function: Get Organization Branding
// ============================================

export interface GetOrganizationBrandingResult {
  success: boolean
  branding: EmailBranding
  error?: string
}

/**
 * Fetches branding data for an organization from the database.
 * Combines data from `organisaties` and `organization_booking_settings` tables.
 * 
 * @param organizationId - The UUID of the organization
 * @returns EmailBranding object ready to use with EmailLayout component
 */
export async function getOrganizationBranding(
  organizationId: string
): Promise<GetOrganizationBrandingResult> {
  try {
    console.log(`[branding] Fetching branding for organization: ${organizationId}`)

    // 1. Fetch organisation data
    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', organizationId)
      .single()

    if (orgError || !organisation) {
      console.error('[branding] Error fetching organisation:', orgError)
      return {
        success: false,
        branding: DEFAULT_BRANDING,
        error: 'Organisatie niet gevonden',
      }
    }

    // 2. Fetch branding settings
    const { data: settings, error: settingsError } = await supabaseAdmin
      .from('organization_booking_settings')
      .select(`
        branding_logo_url,
        branding_header_background_color,
        branding_button_color
      `)
      .eq('organisatie_id', organizationId)
      .single()

    if (settingsError) {
      // Settings might not exist yet - this is okay, use defaults
      console.warn('[branding] No settings found, using defaults:', settingsError.message)
    }

    // 3. Build branding object with fallbacks
    const branding: EmailBranding = {
      logoUrl: settings?.branding_logo_url || '',
      headerBackgroundColor: normalizeColor(
        settings?.branding_header_background_color,
        DEFAULT_BRANDING.headerBackgroundColor
      ),
      buttonColor: normalizeColor(
        settings?.branding_button_color,
        DEFAULT_BRANDING.buttonColor
      ),
      companyName: organisation.bedrijfsnaam || DEFAULT_BRANDING.companyName,
      companyEmail: organisation.email || DEFAULT_BRANDING.companyEmail,
      companyPhone: organisation.telefoon || '',
    }

    console.log('[branding] Successfully fetched branding:', {
      companyName: branding.companyName,
      hasLogo: !!branding.logoUrl,
      headerColor: branding.headerBackgroundColor,
      buttonColor: branding.buttonColor,
    })

    return {
      success: true,
      branding,
    }

  } catch (error: any) {
    console.error('[branding] Unexpected error:', error)
    return {
      success: false,
      branding: DEFAULT_BRANDING,
      error: error.message || 'Er is een fout opgetreden',
    }
  }
}

// Note: EmailBranding type should be imported directly from '@/emails/EmailLayout'

