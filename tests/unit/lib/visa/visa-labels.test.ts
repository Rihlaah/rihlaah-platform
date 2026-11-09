import { describe, expect, it } from 'vitest';

import {
  buildVisaBoardTripUrl,
  toVisaRpcError,
  VISA_GENERIC_ERROR_MESSAGE,
  VISA_RPC_ERROR_MESSAGES,
  VISA_STATUS_LABELS,
  VisaRpcError,
} from '@/lib/visa/visa-labels';

describe('VisaRpcError', () => {
  it('extracts a bare RAISE code and uses its Dutch message', () => {
    const error = new VisaRpcError('VISA_DOES_NOT_COVER_TRIP');
    expect(error.code).toBe('VISA_DOES_NOT_COVER_TRIP');
    expect(error.message).toBe('Het visum moet geldig zijn tot na de terugreis.');
    expect(error).toBeInstanceOf(Error);
  });

  it('extracts a code embedded in a longer PostgREST message', () => {
    const error = new VisaRpcError('P0001: NOT_AUTHORIZED');
    expect(error.code).toBe('NOT_AUTHORIZED');
    expect(error.message).toBe(VISA_RPC_ERROR_MESSAGES.NOT_AUTHORIZED);
  });

  it('falls back to the generic message for unknown errors', () => {
    const error = new VisaRpcError('connection reset by peer');
    expect(error.code).toBeNull();
    expect(error.message).toBe(VISA_GENERIC_ERROR_MESSAGE);
  });
});

describe('toVisaRpcError', () => {
  it('maps Postgres 23503 to VISA_LINKED_TO_APPROVED_TRIP', () => {
    const error = toVisaRpcError({ code: '23503', message: 'violates foreign key constraint' });
    expect(error.code).toBe('VISA_LINKED_TO_APPROVED_TRIP');
    expect(error.message).toBe('Dit visum is gekoppeld aan een goedgekeurde reis.');
  });

  it('maps a PostgREST error message to its code', () => {
    expect(toVisaRpcError({ code: 'P0001', message: 'VISA_NOT_FOUND' }).code).toBe(
      'VISA_NOT_FOUND',
    );
  });

  it('accepts a plain Error and an error without message', () => {
    expect(toVisaRpcError(new Error('INVALID_STATUS')).code).toBe('INVALID_STATUS');
    expect(toVisaRpcError({}).message).toBe(VISA_GENERIC_ERROR_MESSAGE);
  });

  it('returns an existing VisaRpcError unchanged', () => {
    const original = new VisaRpcError('DOCUMENT_INVALID');
    expect(toVisaRpcError(original)).toBe(original);
  });
});

describe('labels', () => {
  it('labels every status in Dutch', () => {
    expect(VISA_STATUS_LABELS).toEqual({
      to_request: 'Aan te vragen',
      requested: 'Aangevraagd',
      approved: 'Goedgekeurd',
      rejected: 'Afgewezen',
    });
  });

  it('adds the pilgrim to the trip deep link', () => {
    expect(buildVisaBoardTripUrl('trip-1', 'pilgrim-1')).toBe(
      '/dashboard/organisator/visumbord?trip=trip-1&pilgrim=pilgrim-1',
    );
  });

  it('builds the trip deep link', () => {
    expect(buildVisaBoardTripUrl('trip-1')).toBe('/dashboard/organisator/visumbord?trip=trip-1');
  });
});
