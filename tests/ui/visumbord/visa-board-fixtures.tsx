import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import type { VisaBoardRow } from '@/lib/types/visa-board';
import type { ReactNode } from 'react';

/** "Today" for every Visumbord UI test (local midnight, 10 March 2026). */
export const FIXED_TODAY = new Date(2026, 2, 10);

export function makeRow(overrides: Partial<VisaBoardRow> = {}): VisaBoardRow {
  return {
    trip_id: 'trip-later',
    trip_name: 'Umrah Mei',
    trip_start_date: '2026-05-01',
    trip_end_date: '2026-05-15',
    organization_id: 'org-1',
    trip_pilgrim_id: 'tp-1',
    pilgrim_id: 'p-1',
    first_name: 'Ahmed',
    last_name: 'Bakker',
    visa_status: 'to_request',
    visa_requested_at: null,
    visa_status_changed_at: null,
    linked_visa_id: null,
    linked_visa_expiry_date: null,
    linked_visa_number: null,
    linked_visa_document_id: null,
    candidate_visa_id: null,
    candidate_visa_expiry_date: null,
    candidate_visa_number: null,
    candidate_visa_document_id: null,
    latest_visa_expiry_date: null,
    previous_rejection_trip_name: null,
    previous_rejection_at: null,
    board_column: 'to_request',
    hint_code: null,
    document_missing: false,
    ...overrides,
  };
}

export function withQueryClient(children: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
