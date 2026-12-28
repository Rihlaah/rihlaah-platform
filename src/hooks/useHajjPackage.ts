'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { openPackage } from '@/lib/services/hajj-package/page/package-api-client';

import type { HajjPackageView } from '@/lib/services/hajj-package/package-types';

// Card #768: the registration behind the personal link. The token is read from the address once,
// taken out of it at once and kept for this tab only, so that a reload still works.

export type PackageLoad =
  | { kind: 'loading' }
  | { kind: 'invalid' }
  | { kind: 'unreachable'; message: string }
  | { kind: 'ready'; view: HajjPackageView; token: string };

const STORAGE_PREFIX = 'rihlaah-hajj-package';

/** Storage can be refused (private mode): the page then works until a reload. */
function withStorage<Result>(run: (storage: Storage) => Result): Result | null {
  try {
    return run(window.sessionStorage);
  } catch {
    return null;
  }
}

/**
 * Takes the token out of the address bar at once, and again after a tick: Next takes over
 * `history` in an effect that runs after this one, and only a call it sees keeps it from writing
 * the old address (with the token) back on a later update, such as a language switch.
 */
function forgetInAddress(url: URL): void {
  url.searchParams.delete('token');
  const address = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, '', address);
  window.setTimeout(() => window.history.replaceState(null, '', address), 0);
}

function takeToken(key: string): string | null {
  const url = new URL(window.location.href);
  const fromAddress = url.searchParams.get('token');
  if (!fromAddress) {
    return withStorage((storage) => storage.getItem(key));
  }
  forgetInAddress(url);
  withStorage((storage) => storage.setItem(key, fromAddress));
  return fromAddress;
}

async function loadWith(orgSlug: string, token: string | null): Promise<PackageLoad> {
  if (!token) {
    return { kind: 'invalid' };
  }
  const reply = await openPackage(orgSlug, token);
  if (reply.ok) {
    return { kind: 'ready', view: reply.data, token };
  }
  return reply.status === 404
    ? { kind: 'invalid' }
    : { kind: 'unreachable', message: reply.message };
}

export function useHajjPackage(orgSlug: string, seasonSlug: string) {
  const [load, setLoad] = useState<PackageLoad>({ kind: 'loading' });
  const token = useRef<string | null>(null);
  const hasStarted = useRef(false);
  const key = `${STORAGE_PREFIX}:${orgSlug}/${seasonSlug}`;

  const show = useCallback(
    (next: PackageLoad) => {
      if (next.kind === 'invalid') {
        withStorage((storage) => storage.removeItem(key));
      }
      setLoad(next);
    },
    [key],
  );
  const reload = useCallback(async () => {
    setLoad({ kind: 'loading' });
    show(await loadWith(orgSlug, token.current));
  }, [orgSlug, show]);

  useEffect(() => {
    if (!hasStarted.current) {
      hasStarted.current = true;
      token.current = takeToken(key);
      void reload();
    }
  }, [key, reload]);

  const close = useCallback(() => show({ kind: 'invalid' }), [show]);
  const setView = useCallback((view: HajjPackageView) => {
    setLoad((current) => (current.kind === 'ready' ? { ...current, view } : current));
  }, []);
  return { load, reload, close, setView };
}
