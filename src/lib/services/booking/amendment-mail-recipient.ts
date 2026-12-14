import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { InternalNotFoundError } from '../internal/internal-service-errors';
import { findMainBooker, formatCustomerName } from './main-booker-resolver';

import type { BookingPilgrim } from './booking-types';

export interface BookingForMail {
  id: string;
  booking_number: string;
  organization_id: string;
  booking_pilgrims: BookingPilgrim[] | null;
}

export interface MailRecipient {
  email: string;
  customerName: string | null;
}

export async function fetchBookingForMail(bookingId: string): Promise<BookingForMail> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, organization_id,
       booking_pilgrims(id, first_name, last_name, email, type)`,
    )
    .eq('id', bookingId)
    .maybeSingle();
  if (error || !data) {
    throw new InternalNotFoundError('Boeking niet gevonden');
  }
  return data as unknown as BookingForMail;
}

interface PersonLike {
  id?: string;
  booking_pilgrim_id?: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  type?: string | null;
}

function toRecipient(person: PersonLike | undefined): MailRecipient | null {
  if (!person?.email) {
    return null;
  }
  return {
    email: person.email,
    customerName: formatCustomerName({
      id: person.id ?? person.booking_pilgrim_id ?? '',
      first_name: person.first_name ?? null,
      last_name: person.last_name ?? null,
      email: person.email,
      type: person.type ?? 'main',
    }),
  };
}

/**
 * The CURRENT main booker: the person flagged `main` in the after-snapshot of an
 * amendment (so a replaced main booker is not mailed), else the live main booker.
 */
export function resolveCurrentMainBooker(
  booking: BookingForMail,
  afterSnapshotPeople: PersonLike[] = [],
): MailRecipient {
  const fromSnapshot = toRecipient(afterSnapshotPeople.find((person) => person.type === 'main'));
  const recipient = fromSnapshot ?? toRecipient(findMainBooker(booking.booking_pilgrims));
  if (!recipient) {
    throw new InternalNotFoundError('Geen e-mailadres gevonden voor de hoofdboeker');
  }
  return recipient;
}
