'use server'

import { createClient } from '@supabase/supabase-js'
import { sendInvoiceEmail } from '@/lib/email'

interface EmailInvoiceResult {
  success: boolean
  message: string
  email?: string
}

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

export async function emailInvoiceToCustomer(
  bookingId: string,
  invoiceId: string,
  pdfBase64: string
): Promise<EmailInvoiceResult> {
  try {
    console.log(`[emailInvoice] Starting email for booking: ${bookingId}, invoice: ${invoiceId}`)

    // 1. Fetch invoice data
    const { data: invoice, error: invoiceError } = await supabaseAdmin
      .from('invoices')
      .select('id, invoice_number, total_amount, type')
      .eq('id', invoiceId)
      .eq('booking_id', bookingId)
      .single()

    if (invoiceError || !invoice) {
      console.error('[emailInvoice] Error fetching invoice:', invoiceError)
      return { success: false, message: 'Factuur niet gevonden.' }
    }

    // 2. Fetch booking data
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('id, booking_number, organisation_id')
      .eq('id', bookingId)
      .single()

    if (bookingError || !booking) {
      console.error('[emailInvoice] Error fetching booking:', bookingError)
      return { success: false, message: 'Boeking niet gevonden.' }
    }

    // 3. Fetch main booker (hoofdboeker)
    const { data: mainPilgrim, error: pilgrimError } = await supabaseAdmin
      .from('booking_pilgrims')
      .select('first_name, last_name, email')
      .eq('booking_id', bookingId)
      .eq('type', 'main')
      .single()

    if (pilgrimError || !mainPilgrim) {
      console.error('[emailInvoice] Error fetching main pilgrim:', pilgrimError)
      return { success: false, message: 'Hoofdboeker niet gevonden.' }
    }

    if (!mainPilgrim.email) {
      return { success: false, message: 'Hoofdboeker heeft geen e-mailadres.' }
    }

    // 4. Fetch organisation data
    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', booking.organisation_id)
      .single()

    if (orgError || !organisation) {
      console.error('[emailInvoice] Error fetching organisation:', orgError)
      return { success: false, message: 'Organisatie niet gevonden.' }
    }

    // 5. Convert base64 PDF to Buffer
    const pdfBuffer = Buffer.from(pdfBase64, 'base64')

    // 6. Format total amount
    const totalAmount = new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(Math.abs(invoice.total_amount || 0))

    // 7. Send email
    const customerName = `${mainPilgrim.first_name || ''} ${mainPilgrim.last_name || ''}`.trim() || 'Klant'
    
    const emailResult = await sendInvoiceEmail({
      to: mainPilgrim.email,
      customerName,
      invoiceNumber: invoice.invoice_number,
      bookingNumber: booking.booking_number,
      totalAmount,
      pdfBuffer,
      organisation: {
        name: organisation.bedrijfsnaam,
        email: organisation.email,
        phone: organisation.telefoon,
      },
    })

    if (!emailResult.success) {
      console.error('[emailInvoice] Error sending email:', emailResult.error)
      return { success: false, message: 'Fout bij het versturen van de e-mail.' }
    }

    console.log(`[emailInvoice] Invoice email sent to: ${mainPilgrim.email}`)
    return {
      success: true,
      message: `Factuur verstuurd naar ${mainPilgrim.email}`,
      email: mainPilgrim.email,
    }

  } catch (error: any) {
    console.error('[emailInvoice] Unexpected error:', error)
    return { success: false, message: error.message || 'Er is een onverwachte fout opgetreden.' }
  }
}

