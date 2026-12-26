import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useSingleRun } from '@/hooks/useSingleRun';

// Card #793: pressing "Opslaan" several times created the same upgrade hotel several times.

function deferred() {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

describe('useSingleRun', () => {
  it('runs once for clicks that follow each other before the first is done', async () => {
    const save = deferred();
    const action = vi.fn(() => save.promise);
    const { result } = renderHook(() => useSingleRun(action));

    act(() => {
      void result.current.run();
      void result.current.run();
    });
    act(() => void result.current.run());

    expect(action).toHaveBeenCalledTimes(1);
    expect(result.current.isRunning).toBe(true);

    await act(async () => save.resolve());
    expect(result.current.isRunning).toBe(false);
  });

  it('can run again after it is done, also after a failure', async () => {
    const save = deferred();
    const action = vi.fn(() => save.promise);
    const { result } = renderHook(() => useSingleRun(action));

    let first!: Promise<void>;
    act(() => {
      first = result.current.run();
    });
    const failure = expect(first).rejects.toThrow('refused');
    await act(async () => {
      save.reject(new Error('refused'));
      await failure;
    });
    expect(result.current.isRunning).toBe(false);

    action.mockResolvedValue(undefined);
    await act(() => result.current.run());
    expect(action).toHaveBeenCalledTimes(2);
  });
});
