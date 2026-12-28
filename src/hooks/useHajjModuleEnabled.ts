'use client';

import { useEffect, useState } from 'react';

import { fetchHajjDashboard } from '@/lib/repositories/hajj-dashboard-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

// Card #683: whether the current organisation has the Hajj module on, for the organiser header.
// Card #766: with the module off, existing Hajj trips stay readable ('read-only').
// The header sits on every page and renders outside any query provider in some tests, so the flag
// is cached here per organisation for a few minutes instead of being read on every page.

const MODULE_URL = '/api/organizer/hajj/module';
const CACHE_MS = 300_000;

export type HajjModuleState = 'loading' | 'on' | 'read-only' | 'off';

type KnownState = Exclude<HajjModuleState, 'loading'>;

interface CachedFlag {
  readAt: number;
  state: Promise<KnownState>;
}

const flagsByOrganization = new Map<string, CachedFlag>();

async function readState(): Promise<KnownState> {
  const { enabled, hasTrips } = await fetchHajjDashboard<{ enabled: boolean; hasTrips?: boolean }>(
    MODULE_URL,
  );
  if (enabled === true) {
    return 'on';
  }
  return hasTrips === true ? 'read-only' : 'off';
}

function loadState(organizationKey: string): Promise<KnownState> {
  const cached = flagsByOrganization.get(organizationKey);
  if (cached && Date.now() - cached.readAt < CACHE_MS) {
    return cached.state;
  }
  const state = readState().catch((): KnownState => {
    flagsByOrganization.delete(organizationKey);
    return 'off';
  });
  flagsByOrganization.set(organizationKey, { readAt: Date.now(), state });
  return state;
}

/** 'loading' until it is known, 'off' when it is off without Hajj trips or cannot be read. */
export function useHajjModuleState(shouldRead: boolean): HajjModuleState {
  const [state, setState] = useState<HajjModuleState>('loading');

  useEffect(() => {
    if (!shouldRead) {
      return;
    }
    let isCurrent = true;
    void loadState(getCurrentOrganizationId() ?? '').then((value) => {
      if (isCurrent) {
        setState(value);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [shouldRead]);

  return state;
}

/** False until the flag is known, and whenever it cannot be read: the entry then stays hidden. */
export function useHajjModuleEnabled(shouldRead: boolean): boolean {
  const moduleState = useHajjModuleState(shouldRead);
  return shouldRead && moduleState === 'on';
}
