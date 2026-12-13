import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, vi } from 'vitest';

import BookingAmendmentWizard from '@/components/organizer/booking-amendment/BookingAmendmentWizard';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { AmendmentOptions } from '@/lib/services/booking/amendment/amendment-options';
import type { AmendmentPreview } from '@/lib/services/booking/amendment/amendment-preview';

export const BOOKING_ID = '00000000-0000-4000-8000-000000000004';

export interface ApiReply {
  status: number;
  body: unknown;
}

export interface FakeApi {
  options: AmendmentOptions;
  /** Options answered for `?trip_id=` (trip change). */
  targetOptions?: AmendmentOptions;
  preview: () => ApiReply;
  apply: () => ApiReply;
  calls: Array<{ url: string; method: string; body: unknown }>;
}

function reply({ status, body }: ApiReply): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Answers the three wizard routes; records every call. */
export function installFakeApi(api: FakeApi) {
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
    api.calls.push({ url, method, body });
    if (url.includes('/amendments/options')) {
      const isTarget = url.includes('trip_id=') && api.targetOptions;
      return reply({ status: 200, body: isTarget ? api.targetOptions : api.options });
    }
    if (url.endsWith('/amendments/preview')) {
      return reply(api.preview());
    }
    return reply(api.apply());
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function previewFixture(overrides: Partial<AmendmentPreview> = {}): AmendmentPreview {
  return {
    trip: { old: { id: 't1', name: 'Testreis wijzigen', start_date: '2027-01-29' }, new: null },
    lines: [
      { label: 'Yassin Bakkali — 2-persoonskamer', old: 1500, new: 1500, price_source: 'booking' },
      { label: 'Ilyas Bakkali — 1-persoonskamer', old: null, new: 2000, price_source: 'current' },
      { label: 'Ilyas Bakkali — Extra bagage 23 kg', old: null, new: 90, price_source: 'current' },
    ],
    discount: { old: 0, new: 0 },
    old_total: 3150,
    new_total: 5240,
    expected_total: 5240,
    paid: 945,
    balance_after: 4295,
    credit_after: 0,
    deposit_amount: 945,
    room_type_suggestions: [],
    warnings: [],
    errors: [],
    ...overrides,
  };
}

// Card #703: the wizard's modal reads its labels from the catalogs.
const intlProvider = await intlWrapper('nl');

export function renderWizard(
  booking: { version?: number; refundable_online?: number | null } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <BookingAmendmentWizard
        isOpen
        onClose={onClose}
        booking={{ id: BOOKING_ID, version: 7, ...booking }}
      />
    </QueryClientProvider>,
    { wrapper: intlProvider },
  );
  return { user: userEvent.setup(), invalidate, onClose };
}

const NEXT = { name: 'Volgende' };

/** Walks from the trip step to the overview without changing anything. */
export async function goToOverview(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByTestId('amendment-step-trip');
  for (const step of ['persons', 'rooms', 'extras', 'discount', 'overview']) {
    await user.click(screen.getByRole('button', NEXT));
    await screen.findByTestId(`amendment-step-${step}`);
  }
}

export async function waitForConfirmable() {
  const confirm = screen.getByTestId('amendment-confirm');
  await waitFor(() => expect(confirm).toBeEnabled(), { timeout: 3000 });
  return confirm;
}

export function withinWizard() {
  return within(screen.getByTestId('amendment-wizard'));
}
