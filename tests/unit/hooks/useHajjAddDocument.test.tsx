import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useHajjAddDocument } from '@/hooks/useHajjAddDocument';

import { intlRenderers } from '../../stubs/intl-render';

import type { ReactNode } from 'react';

const { renderHook } = intlRenderers();

// Card #683: the organiser adds a missing document. While it is sent the hook says so; a refusal
// shows the server's Dutch sentence; a success refreshes the dashboard so the block shows the file.

const mocks = vi.hoisted(() => ({ upload: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  uploadHajjRegistrationDocument: mocks.upload,
}));

const FILE = new File(['png'], 'nusuk-pasfoto.png', { type: 'image/png' });
const HTTP_CONFLICT = 409;
const HTTP_SERVER_ERROR = 500;

function renderAddDocument() {
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useHajjAddDocument('reg-1', 'photo'), { wrapper });
  return { hook, invalidate };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('useHajjAddDocument', () => {
  it('sends the file for this registration and kind and refreshes the dashboard', async () => {
    mocks.upload.mockResolvedValue({ ok: true });
    const { hook, invalidate } = renderAddDocument();

    let added = false;
    await act(async () => {
      added = await hook.result.current.add(FILE);
    });

    expect(added).toBe(true);
    expect(mocks.upload).toHaveBeenCalledWith(
      'reg-1',
      { kind: 'photo', personId: undefined },
      FILE,
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['hajjDashboard'] });
    expect(hook.result.current.status).toEqual({ state: 'idle' });
  });

  it('shows the Dutch sentence of a refusal', async () => {
    mocks.upload.mockResolvedValue({
      ok: false,
      status: HTTP_CONFLICT,
      message: 'Dit document is al aangeleverd.',
    });
    const { hook, invalidate } = renderAddDocument();

    let added = true;
    await act(async () => {
      added = await hook.result.current.add(FILE);
    });

    expect(added).toBe(false);
    expect(hook.result.current.status).toEqual({
      state: 'error',
      message: 'Dit document is al aangeleverd.',
    });
    expect(invalidate).toHaveBeenCalled();
  });

  it('falls back to a general sentence without a message or when the request fails', async () => {
    mocks.upload.mockResolvedValueOnce({ ok: false, status: HTTP_SERVER_ERROR, message: null });
    const { hook } = renderAddDocument();

    await act(async () => {
      await hook.result.current.add(FILE);
    });
    expect(hook.result.current.status).toEqual({
      state: 'error',
      message: 'Het toevoegen is niet gelukt. Probeer het opnieuw.',
    });

    mocks.upload.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await act(async () => {
      await hook.result.current.add(FILE);
    });
    expect(hook.result.current.status).toMatchObject({ state: 'error' });
  });

  it('says it is busy while sending and can be reset', async () => {
    let finish: (value: { ok: true }) => void = () => undefined;
    mocks.upload.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { hook } = renderAddDocument();

    let pending: Promise<boolean> = Promise.resolve(false);
    act(() => {
      pending = hook.result.current.add(FILE);
    });
    expect(hook.result.current.status).toEqual({ state: 'uploading' });
    await act(async () => {
      finish({ ok: true });
      await pending;
    });

    act(() => hook.result.current.reset());
    expect(hook.result.current.status).toEqual({ state: 'idle' });
  });
});
