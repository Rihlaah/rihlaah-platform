import { Resend } from 'resend';

import { withChaosFaults } from '@/lib/chaos/chaos-resend';
import { keepSuppressedMail } from '@/lib/email/loadtest-capture';
import { shouldSuppressEmail } from '@/lib/email/loadtest-suppression';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Lazily construct the Resend client. Building it at module-eval time throws
// when RESEND_API_KEY is absent (e.g. the security-test CI env), which crashes
// SSR for every page whose module graph transitively imports this file — even
// pages that never send email. Defer construction to first use so the key is
// only required when an email is actually sent.
let resendClient: Resend | null = null;

function getResendClient(): Resend {
  if (!resendClient) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error('RESEND_API_KEY is not set');
    }
    resendClient = new Resend(apiKey);
  }
  return resendClient;
}

type ResendEmails = Resend['emails'];
type SendPayload = Parameters<ResendEmails['send']>[0];
type SendResult = Awaited<ReturnType<ResendEmails['send']>>;

const SUPPRESSED_EMAIL_ID = 'suppressed-loadtest';

function suppressedSendResult(): SendResult {
  return { data: { id: SUPPRESSED_EMAIL_ID }, error: null, headers: null } as SendResult;
}

// Skips load-test recipients on non-production deployments (see loadtest-suppression.ts);
// every other call, and every other method, passes through to the real client untouched.
// A skipped mail to a run address is kept for the QA harness (see loadtest-capture.ts).
export function withLoadTestSuppression(emails: ResendEmails): ResendEmails {
  return new Proxy(emails, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property !== 'send') {
        return typeof value === 'function' ? value.bind(target) : value;
      }
      return (payload: SendPayload, ...rest: unknown[]) => {
        if (shouldSuppressEmail(payload.to)) {
          console.warn('[email] suppressed a load-test email (non-production)');
          keepSuppressedMail(payload);
          return Promise.resolve(suppressedSendResult());
        }
        return (value as (...args: unknown[]) => Promise<SendResult>).call(
          target,
          payload,
          ...rest,
        );
      };
    },
  });
}

export const resend: Pick<Resend, 'emails'> = {
  get emails() {
    return withChaosFaults(withLoadTestSuppression(getResendClient().emails));
  },
};

interface LogEmailToDBParams {
  bookingId?: string | null;
  bookingNumber?: string | null;
  email: string;
  subject: string;
  category: string;
  organizationId?: string | null;
  /** Card #703: the language the e-mail was rendered in (mail_logs.locale). */
  locale?: string | null;
}

async function resolveBookingId(
  bookingNumber: string,
): Promise<{ bookingId: string | null; organizationId: string | null }> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: booking, error } = await supabaseAdmin
    .from('bookings')
    .select('id, organization_id')
    .eq('booking_number', bookingNumber)
    .single();

  if (error || !booking) {
    return { bookingId: null, organizationId: null };
  }

  return {
    bookingId: booking.id,
    organizationId: booking.organization_id || null,
  };
}

async function resolveOrganizationId(bookingId: string): Promise<string | null> {
  const supabaseAdmin = getSupabaseAdmin();
  const { data: booking, error } = await supabaseAdmin
    .from('bookings')
    .select('organization_id')
    .eq('id', bookingId)
    .single();

  if (error || !booking?.organization_id) {
    return null;
  }

  return booking.organization_id;
}

/**
 * Safely logs an email to the mail_logs table.
 * Non-blocking — will not throw errors.
 */
export async function logEmailToDB({
  bookingId,
  bookingNumber,
  email,
  subject,
  category,
  organizationId,
  locale,
}: LogEmailToDBParams): Promise<void> {
  try {
    let finalBookingId: string | null = bookingId || null;
    let finalOrganizationId: string | null = organizationId || null;

    if (!finalBookingId && bookingNumber) {
      const resolved = await resolveBookingId(bookingNumber);
      finalBookingId = resolved.bookingId;
      if (!finalOrganizationId) {
        finalOrganizationId = resolved.organizationId;
      }
    }

    if (!finalOrganizationId && finalBookingId) {
      finalOrganizationId = await resolveOrganizationId(finalBookingId);
    }

    const supabaseAdmin = getSupabaseAdmin();
    await supabaseAdmin.from('mail_logs').insert({
      booking_id: finalBookingId,
      organization_id: finalOrganizationId,
      recipient_email: email,
      subject,
      category,
      ...(locale ? { locale } : {}),
    });
  } catch {
    // intentionally ignored
  }
}
