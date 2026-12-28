import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import BookingRefundCard from '@/components/organizer/booking-refund/BookingRefundCard';
import { useBooking } from '@/hooks/queries/useBookings';

import { intlWrapper } from '../../../stubs/intl-wrapper';

export const BOOKING_ID = '00000000-0000-4000-8000-000000000648';
export const REFUND_URL_PART = '/functions/v1/booking-refund-credit';

type Json = Record<string, unknown>;

export function payment(overrides: Json = {}): Json {
  return {
    id: 'pay-1',
    payment_type: 'full',
    amount: 2200,
    payment_provider: 'stripe',
    stripe_status: 'paid',
    created_at: '2026-11-01T10:00:00Z',
    refunded_amount: 0,
    ...overrides,
  };
}

export function refundRow(id: string, status: string, overrides: Json = {}): Json {
  return {
    id,
    payment_type: 'refund',
    amount: -150,
    payment_provider: 'stripe',
    stripe_status: status,
    created_at: '2026-11-30T10:00:00Z',
    ...overrides,
  };
}

/** A detail response; `credit` becomes balance = -credit. */
export function detail(overrides: Json = {}, credit = 200): Json {
  return {
    booking: {
      id: BOOKING_ID,
      booking_number: 'BK-648',
      total_amount: 2000,
      booking_status: 'confirmed',
      payment_status: 'overpaid',
      refundable_online: 2000,
      balance: {
        total_amount: 2000,
        received: 2000 + credit,
        refunded: 0,
        refund_pending: 0,
        net_paid: 2000 + credit,
        balance: -credit,
      },
      payments: [payment({ amount: 2000 + credit })],
      ...overrides,
    },
  };
}

export interface FakeBackend {
  detail: Json;
  /** Answers of the next refund calls, in order; an Error rejects the fetch. */
  refundReplies: Array<{ status: number; body: Json } | Error>;
  refundCalls: Array<{ url: string; headers: Record<string, string>; body: Json }>;
  detailCalls: number;
}

export function installBackend(backend: FakeBackend) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    if (url.includes(REFUND_URL_PART)) {
      backend.refundCalls.push({
        url,
        headers: init.headers as Record<string, string>,
        body: JSON.parse(String(init.body)),
      });
      const next = backend.refundReplies.shift();
      if (!next || next instanceof Error) {
        throw next ?? new Error('no reply');
      }
      return new Response(JSON.stringify(next.body), { status: next.status });
    }
    backend.detailCalls += 1;
    return new Response(JSON.stringify(backend.detail), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function Page() {
  const query = useBooking(BOOKING_ID);
  const booking = (query.data as { booking: Parameters<typeof BookingRefundCard>[0]['booking'] })
    ?.booking;
  return booking ? <BookingRefundCard booking={booking} /> : <p>laden</p>;
}

// Card #703: the refund modal reads its labels from the catalogs.
const intlProvider = await intlWrapper('nl');

export function renderRefundPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Page />
    </QueryClientProvider>,
    { wrapper: intlProvider },
  );
  return userEvent.setup();
}

export function field(name: RegExp) {
  return screen.getByLabelText(name);
}

export async function typeAmount(
  user: ReturnType<typeof userEvent.setup>,
  name: RegExp,
  value: string,
) {
  const input = field(name);
  await user.clear(input);
  await user.type(input, value);
}

export const ONLINE = /Online terugbetalen/;
export const CASH = /Contant \/ per overboeking terugbetaald/;
export const RETAINED = /Inhouden als wijzigingskosten/;
