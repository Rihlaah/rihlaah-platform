import { beforeEach, describe, expect, it, vi } from 'vitest';

import { visaService } from '@/lib/repositories/visa-repository';
import { VisaRpcError } from '@/lib/visa/visa-labels';

// ── Browser Supabase client fake ─────────────────────────────────────────────
// Records every chained call per table so the tests can assert the exact
// query shape; unexpected tables or RPC names throw (house style).

type Call = [method: string, ...args: unknown[]];

interface FakeResult {
  data: unknown;
  error: { message?: string; code?: string } | null;
}

const KNOWN_TABLES = ['visa_board', 'pilgrim_visas'];
const KNOWN_RPCS = ['rpc_set_trip_pilgrim_visa_status', 'rpc_save_pilgrim_visa'];

const state = vi.hoisted(() => ({
  calls: [] as Call[],
  result: { data: null, error: null } as {
    data: unknown;
    error: { message?: string; code?: string } | null;
  },
}));

function buildChain(): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'delete']) {
    chain[method] = (...args: unknown[]) => {
      state.calls.push([method, ...args]);
      return chain;
    };
  }
  chain.then = (resolve: (value: FakeResult) => unknown) => resolve(state.result);
  return chain;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (!KNOWN_TABLES.includes(table)) {
        throw new Error(`Unexpected table: ${table}`);
      }
      state.calls.push(['from', table]);
      return buildChain();
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (!KNOWN_RPCS.includes(name)) {
        throw new Error(`Unexpected rpc: ${name}`);
      }
      state.calls.push(['rpc', name, args]);
      return state.result;
    },
  },
}));

beforeEach(() => {
  state.calls = [];
  state.result = { data: null, error: null };
});

describe('visaService board reads', () => {
  it('reads the visa_board view for an organization, ordered by departure and name', async () => {
    state.result = { data: [{ trip_pilgrim_id: 'tp-1' }], error: null };

    const rows = await visaService.getBoardByOrganizationId('org-1');

    expect(rows).toEqual([{ trip_pilgrim_id: 'tp-1' }]);
    expect(state.calls).toEqual([
      ['from', 'visa_board'],
      ['select', '*'],
      ['eq', 'organization_id', 'org-1'],
      ['order', 'trip_start_date'],
      ['order', 'last_name'],
    ]);
  });

  it('reads the visa_board view for one pilgrim', async () => {
    state.result = { data: null, error: null };

    expect(await visaService.getBoardByPilgrimId('p-1')).toEqual([]);
    expect(state.calls).toEqual([
      ['from', 'visa_board'],
      ['select', '*'],
      ['eq', 'pilgrim_id', 'p-1'],
      ['order', 'trip_start_date'],
    ]);
  });

  it('throws a database error on a failed read', async () => {
    state.result = { data: null, error: { message: 'boom' } };

    await expect(visaService.getBoardByOrganizationId('org-1')).rejects.toThrow(
      'Database error: boom',
    );
  });
});

describe('visaService.setTripPilgrimVisaStatus', () => {
  it('maps the input to p_* arguments with nulls for absent optionals', async () => {
    state.result = { data: { trip_pilgrim_id: 'tp-1', visa_status: 'requested' }, error: null };

    const row = await visaService.setTripPilgrimVisaStatus({
      tripPilgrimId: 'tp-1',
      status: 'requested',
      expectedStatus: 'to_request',
    });

    expect(row).toEqual({ trip_pilgrim_id: 'tp-1', visa_status: 'requested' });
    expect(state.calls).toEqual([
      [
        'rpc',
        'rpc_set_trip_pilgrim_visa_status',
        {
          p_trip_pilgrim_id: 'tp-1',
          p_status: 'requested',
          p_expected_status: 'to_request',
          p_visa_id: null,
          p_new_expiry_date: null,
          p_new_visa_number: null,
          p_new_document_id: null,
        },
      ],
    ]);
  });

  it('passes the new-visa fields when approving with a new visa', async () => {
    await visaService.setTripPilgrimVisaStatus({
      tripPilgrimId: 'tp-1',
      status: 'approved',
      expectedStatus: 'requested',
      newExpiryDate: '2026-12-31',
      newVisaNumber: 'NL1',
      newDocumentId: 'doc-1',
    });

    expect(state.calls[0][2]).toMatchObject({
      p_visa_id: null,
      p_new_expiry_date: '2026-12-31',
      p_new_visa_number: 'NL1',
      p_new_document_id: 'doc-1',
    });
  });

  it('turns an RPC error into a VisaRpcError with the matching code', async () => {
    state.result = {
      data: null,
      error: { code: 'P0001', message: 'VISA_STATUS_CHANGED_ELSEWHERE' },
    };

    const failure = visaService.setTripPilgrimVisaStatus({
      tripPilgrimId: 'tp-1',
      status: 'approved',
      expectedStatus: 'requested',
      visaId: 'v-1',
    });

    await expect(failure).rejects.toBeInstanceOf(VisaRpcError);
    await expect(failure).rejects.toMatchObject({ code: 'VISA_STATUS_CHANGED_ELSEWHERE' });
  });
});

describe('visaService pilgrim visas', () => {
  it('lists visas of a pilgrim, latest expiry first', async () => {
    state.result = { data: [{ id: 'v-1' }], error: null };

    expect(await visaService.getPilgrimVisas('p-1')).toEqual([{ id: 'v-1' }]);
    expect(state.calls).toEqual([
      ['from', 'pilgrim_visas'],
      ['select', '*'],
      ['eq', 'pilgrim_id', 'p-1'],
      ['order', 'expiry_date', { ascending: false }],
    ]);
  });

  it('saves a visa through rpc_save_pilgrim_visa', async () => {
    state.result = { data: { id: 'v-9' }, error: null };

    const visa = await visaService.savePilgrimVisa({ pilgrimId: 'p-1', expiryDate: '2027-01-01' });

    expect(visa).toEqual({ id: 'v-9' });
    expect(state.calls).toEqual([
      [
        'rpc',
        'rpc_save_pilgrim_visa',
        {
          p_pilgrim_id: 'p-1',
          p_expiry_date: '2027-01-01',
          p_visa_number: null,
          p_document_id: null,
          p_visa_id: null,
        },
      ],
    ]);
  });

  it('maps save errors to VisaRpcError', async () => {
    state.result = { data: null, error: { message: 'DOCUMENT_INVALID' } };

    await expect(
      visaService.savePilgrimVisa({ pilgrimId: 'p-1', expiryDate: '2027-01-01', visaId: 'v-1' }),
    ).rejects.toMatchObject({ code: 'DOCUMENT_INVALID' });
  });

  it('deletes a visa by id', async () => {
    await visaService.deletePilgrimVisa('v-1');

    expect(state.calls).toEqual([['from', 'pilgrim_visas'], ['delete'], ['eq', 'id', 'v-1']]);
  });

  it('maps a 23503 delete failure to VISA_LINKED_TO_APPROVED_TRIP', async () => {
    state.result = { data: null, error: { code: '23503', message: 'foreign key violation' } };

    await expect(visaService.deletePilgrimVisa('v-1')).rejects.toMatchObject({
      code: 'VISA_LINKED_TO_APPROVED_TRIP',
      message: 'Dit visum is gekoppeld aan een goedgekeurde reis.',
    });
  });
});
