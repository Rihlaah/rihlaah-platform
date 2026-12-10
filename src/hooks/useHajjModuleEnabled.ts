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

/** False until the flag is known, and whenever it cannot be read: the entry then stays hidden. */
export function useHajjModuleEnabled(shouldRead: boolean): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (!shouldRead) {
      return;
    }
    let isCurrent = true;
    void loadFlag(getCurrentOrganizationId() ?? '').then((flag) => {
      if (isCurrent) {
        setEnabled(flag);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [shouldRead]);

  return shouldRead && enabled;
}
