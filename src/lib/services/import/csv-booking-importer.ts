import { isAppDisabled, throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { createBooking } from '@/lib/services/booking/creation/booking-creation-orchestrator';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { attachPilgrimsToImportedBooking } from './csv-booking-pilgrim-attacher';

import type { BookingGroup } from './csv-booking-grouper';
import type { BookingPilgrimRef, ImportScope } from './csv-booking-pilgrim-attacher';
import type { ValidatedCsvBookingRow } from './csv-booking-row-schema';

export interface ImportedBookingResult {
  reference: string;
  status: 'success' | 'error';
  bookingId?: string;
  bookingNumber?: string;
  error?: string;
  pilgrimsAttached?: number;
  pilgrimErrors?: string[];
}

interface PilgrimPayloadRow {
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  gender: string | null;
  birthdate: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
}

function rowToMainBooker(row: ValidatedCsvBookingRow): Record<string, unknown> {
  return {
    first_name: row.pilgrim_first_name,
    last_name: row.pilgrim_last_name,
    email: row.pilgrim_email,
    gender: row.pilgrim_gender ?? 'unknown',
    birthdate: row.pilgrim_birthdate ?? null,
    phone: row.pilgrim_phone ?? null,
    address: row.pilgrim_address ?? null,
    postal_code: row.pilgrim_postal_code ?? null,
    city: row.pilgrim_city ?? null,
    country: row.pilgrim_country ?? null,
  };
}

function rowToPilgrimPayload(row: ValidatedCsvBookingRow): PilgrimPayloadRow {
  return {
    first_name: row.pilgrim_first_name,
    last_name: row.pilgrim_last_name,
    email: row.pilgrim_email,
    phone: row.pilgrim_phone ?? null,
    gender: row.pilgrim_gender ?? null,
    birthdate: row.pilgrim_birthdate ?? null,
    address: row.pilgrim_address ?? null,
    postal_code: row.pilgrim_postal_code ?? null,
    city: row.pilgrim_city ?? null,
    country: row.pilgrim_country ?? null,
  };
}

export interface RoomSelectionEntry {
  room_type_count_id: string;
  room_type_label: string;
  quantity: number;
}

export function buildRoomSelection(group: BookingGroup): RoomSelectionEntry[] {
  const byRoomId = new Map<string, RoomSelectionEntry>();
  for (const { row } of group.rows) {
    const existing = byRoomId.get(row.room_type_count_id);
    if (existing) {
      existing.quantity += 1;
    } else {
      byRoomId.set(row.room_type_count_id, {
        room_type_count_id: row.room_type_count_id,
        room_type_label: row.room_type_label,
        quantity: 1,
      });
    }
  }
  return Array.from(byRoomId.values());
}

function buildCalculatedAmounts(group: BookingGroup): Record<string, number> {
  const first = group.rows[0].row;
  const total = first.total_amount ? Number(first.total_amount) : 0;
  return { rooms_amount: total, extras_amount: 0 };
}

function buildTravelers(group: BookingGroup): Record<string, number> {
  return { Volwassene: group.rows.length };
}

function buildCreateBookingInput(group: BookingGroup, organizationId: string) {
  const mainRow = group.rows[0].row;
  return {
    tripId: mainRow.trip_id,
    organizationId,
    mainBooker: rowToMainBooker(mainRow),
    travelers: buildTravelers(group),
    roomSelection: buildRoomSelection(group),
    extrasSelection: null,
    calculatedAmounts: buildCalculatedAmounts(group),
    paymentMethod: mainRow.payment_method,
    paymentProvider: 'imported',
    pilgrimsCount: group.rows.length,
    discountCodeId: null,
    discountAmount: 0,
  };
}

async function finalizeBooking(
  bookingId: string,
  organizationId: string,
  group: BookingGroup,
): Promise<void> {
  const pilgrims = group.rows.map(({ row }) => rowToPilgrimPayload(row));
  const total = Number(group.rows[0].row.total_amount ?? 0);
  const { error } = await getSupabaseAdmin().rpc('rpc_finalize_imported_booking', {
    p_booking_id: bookingId,
    p_organization_id: organizationId,
    p_pilgrims: pilgrims,
    p_amount: total,
  });
  if (error) {
    throwIfAppDisabled(error);
    throw new Error(error.message);
  }
}

async function rollbackBooking(bookingId: string, organizationId: string): Promise<void> {
  await getSupabaseAdmin().rpc('rpc_rollback_imported_booking', {
    p_booking_id: bookingId,
    p_organization_id: organizationId,
  });
}

interface FetchedBookingPilgrim {
  id: string;
  type: 'main' | 'additional';
  email: string | null;
  created_at: string;
}

async function fetchBookingPilgrimsForAttach(bookingId: string): Promise<FetchedBookingPilgrim[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('id, type, email, created_at')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: true });
  if (error) {
    throw new Error(`Failed to fetch booking_pilgrims: ${error.message}`);
  }
  return (data ?? []) as FetchedBookingPilgrim[];
}

function zipPilgrimRefs(
  bookingPilgrims: FetchedBookingPilgrim[],
  group: BookingGroup,
): BookingPilgrimRef[] {
  const mainFirst = [...bookingPilgrims].sort((left, right) => {
    if (left.type === right.type) {
      return left.created_at.localeCompare(right.created_at);
    }
    return left.type === 'main' ? -1 : 1;
  });
  return group.rows.map((groupRow, index) => ({
    bookingPilgrimId: mainFirst[index].id,
    row: groupRow.row,
  }));
}

async function attachPilgrimsForGroup(
  bookingId: string,
  group: BookingGroup,
  scope: ImportScope,
): Promise<{ pilgrimsAttached: number; pilgrimErrors: string[] }> {
  const bookingPilgrims = await fetchBookingPilgrimsForAttach(bookingId);
  if (bookingPilgrims.length !== group.rows.length) {
    return {
      pilgrimsAttached: 0,
      pilgrimErrors: [
        `booking_pilgrims count (${bookingPilgrims.length}) does not match CSV rows (${group.rows.length})`,
      ],
    };
  }
  const refs = zipPilgrimRefs(bookingPilgrims, group);
  const outcome = await attachPilgrimsToImportedBooking({ ...scope, bookingId, pilgrimRefs: refs });
  return { pilgrimsAttached: outcome.pilgrimsAttached, pilgrimErrors: outcome.errors };
}

async function describeImportError(error: unknown): Promise<string> {
  if (isAppDisabled(error)) {
    return serverMessage('errors.appDisabled');
  }
  return error instanceof Error ? error.message : 'Unknown import error';
}

export async function importBookingGroup(
  group: BookingGroup,
  scope: ImportScope,
): Promise<ImportedBookingResult> {
  const { organizationId } = scope;
  let bookingId: string | undefined;
  try {
    const booking = await createBooking(buildCreateBookingInput(group, organizationId));
    bookingId = booking.id;
    await finalizeBooking(booking.id, organizationId, group);
    const attached = await attachPilgrimsForGroup(booking.id, group, scope);
    return {
      reference: group.reference,
      status: 'success',
      bookingId: booking.id,
      bookingNumber: booking.bookingNumber,
      pilgrimsAttached: attached.pilgrimsAttached,
      pilgrimErrors: attached.pilgrimErrors,
    };
  } catch (err) {
    if (bookingId) {
      await rollbackBooking(bookingId, organizationId);
    }
    return {
      reference: group.reference,
      status: 'error',
      error: await describeImportError(err),
    };
  }
}
