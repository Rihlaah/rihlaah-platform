'use client';

import { useEffect, useState } from 'react';

import { fetchHajjDashboard } from '@/lib/repositories/hajj-dashboard-client';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';

// Card #683: whether the current organisation has the Hajj module on, for the organiser header.
// The header sits on every page and renders outside any query provider in some tests, so the flag
// is cached here per organisation for a few minutes instead of being read on every page.

const MODULE_URL = '/api/organizer/hajj/module';
const CACHE_MS = 300_000;

interface CachedFlag {
  readAt: number;
  enabled: Promise<boolean>;
}

const flagsByOrganization = new Map<string, CachedFlag>();

async function readFlag(): Promise<boolean> {
  const { enabled } = await fetchHajjDashboard<{ enabled: boolean }>(MODULE_URL);
  return enabled === true;
}

function loadFlag(organizationKey: string): Promise<boolean> {
  const cached = flagsByOrganization.get(organizationKey);
  if (cached && Date.now() - cached.readAt < CACHE_MS) {
    return cached.enabled;
  }
  const enabled = readFlag().catch(() => {
    flagsByOrganization.delete(organizationKey);
    return false;
  });
  flagsByOrganization.set(organizationKey, { readAt: Date.now(), enabled });
  return enabled;
}

export type HajjModuleState = 'loading' | 'on' | 'off';

/** The flag as three states: 'loading' until it is known, 'off' when it is off or cannot be read. */
export function useHajjModuleState(shouldRead: boolean): HajjModuleState {
  const [flag, setFlag] = useState<boolean | null>(null);

  useEffect(() => {
    if (!shouldRead) {
      return;
    }
    let isCurrent = true;
    void loadFlag(getCurrentOrganizationId() ?? '').then((value) => {
      if (isCurrent) {
        setFlag(value);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [shouldRead]);

  if (flag === null) {
    return 'loading';
  }
  return flag ? 'on' : 'off';
}

/** False until the flag is known, and whenever it cannot be read: the entry then stays hidden. */
export function useHajjModuleEnabled(shouldRead: boolean): boolean {
  const moduleState = useHajjModuleState(shouldRead);
  return shouldRead && moduleState === 'on';
}
