import { describe, expect, it, vi } from 'vitest';

import { reportRepositoryError } from '@/lib/observability/report-error';

describe('reportRepositoryError', () => {
  it('logs a PostgrestError-shaped input as a structured object', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const postgrestError = {
      code: '23502',
      message: 'null value in column "trip_id" violates not-null constraint',
      details: 'Failing row contains (...)',
      hint: 'Check the insert payload',
    };

    reportRepositoryError('group-repository.assignPilgrim', postgrestError);

    expect(consoleSpy).toHaveBeenCalledWith('[repository] group-repository.assignPilgrim', {
      code: '23502',
      message: 'null value in column "trip_id" violates not-null constraint',
      details: 'Failing row contains (...)',
      hint: 'Check the insert payload',
    });
    consoleSpy.mockRestore();
  });

  it('logs a plain Error input without throwing', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const plainError = new Error('network unreachable');

    expect(() => reportRepositoryError('group-repository.removePilgrim', plainError)).not.toThrow();

    expect(consoleSpy).toHaveBeenCalledWith(
      '[repository] group-repository.removePilgrim',
      plainError,
    );
    consoleSpy.mockRestore();
  });

  it('logs a non-object error value as-is via the fallback branch', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    reportRepositoryError('group-repository.batchAssignPilgrims', 'unexpected string error');

    expect(consoleSpy).toHaveBeenCalledWith(
      '[repository] group-repository.batchAssignPilgrims',
      'unexpected string error',
    );
    consoleSpy.mockRestore();
  });
});
