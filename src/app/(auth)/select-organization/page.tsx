'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  AdminOrgSessionRequestError,
  endAdminGrant,
  fetchAdminGrant,
  fetchAdminPickerOrganizations,
  startAdminGrant,
} from '@/lib/admin-org-session/client';
import {
  type AdminSecondFactorGap,
  detectAdminSecondFactorGap,
} from '@/lib/auth/admin-second-factor';
import { setCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import AdminOrganizationPicker from '@/components/admin-org-session/AdminOrganizationPicker';
import AdminSecondFactorNotice from '@/components/admin-org-session/AdminSecondFactorNotice';
import Logo from '@/components/layout/Logo';

import type { AdminPickerOrganization } from '@/lib/admin-org-session/types';

const GENERIC_ERROR = 'Er is een fout opgetreden. Probeer het opnieuw.';
const NOT_ADMIN_PATH = '/dashboard';
const ORGANIZER_DASHBOARD_PATH = '/dashboard/organisator';

function isForbidden(error: unknown): boolean {
  return error instanceof AdminOrgSessionRequestError && error.status === 403;
}

function resolveStartErrorMessage(error: unknown): string {
  if (error instanceof AdminOrgSessionRequestError) {
    if (error.status === 403) {
      return 'Je hebt geen rechten om deze organisatie te beheren.';
    }
    if (error.status === 404) {
      return 'Organisatie niet gevonden.';
    }
  }
  return GENERIC_ERROR;
}

// The admin came here to switch (or to pick for the first time); any grant
// still held from a previous visit must end before the picker list loads,
// since list_organizations_for_admin_picker() 403s while a grant is active.
async function endExistingGrantIfAny(): Promise<void> {
  const existingGrant = await fetchAdminGrant();
  if (existingGrant) {
    await endAdminGrant().catch(() => {});
  }
}

interface LoadErrorHandlers {
  onNotAdmin: () => void | Promise<void>;
  setLoadError: (value: string | null) => void;
  setLoading: (value: boolean) => void;
}

function handleLoadError(error: unknown, active: boolean, handlers: LoadErrorHandlers): void {
  if (!active) {
    return;
  }
  if (error instanceof AdminOrgSessionRequestError && error.status === 403) {
    handlers.onNotAdmin();
    return;
  }
  handlers.setLoadError(GENERIC_ERROR);
  handlers.setLoading(false);
}

function useAdminPickerOrganizations(onNotAdmin: () => void | Promise<void>) {
  const [organizations, setOrganizations] = useState<AdminPickerOrganization[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        await endExistingGrantIfAny();
        const picked = await fetchAdminPickerOrganizations();
        if (active) {
          setOrganizations(picked);
          setLoading(false);
        }
      } catch (error) {
        handleLoadError(error, active, { onNotAdmin, setLoadError, setLoading });
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [onNotAdmin]);

  return { organizations, loading, loadError };
}

function useConfirmOrganization(onSecondFactorGap: (gap: AdminSecondFactorGap) => void) {
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const confirm = async (organizationId: string) => {
    setConfirmError(null);
    setConfirming(true);
    try {
      const grant = await startAdminGrant(organizationId);
      setCurrentOrganizationId(grant.organizationId);
      setCurrentRole('organizer');
      // Full navigation (not router.push) so the QueryClient starts clean for the new org.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(ORGANIZER_DASHBOARD_PATH);
    } catch (error) {
      const gap = isForbidden(error) ? await detectAdminSecondFactorGap() : null;
      if (gap) {
        onSecondFactorGap(gap);
      } else {
        setConfirmError(resolveStartErrorMessage(error));
      }
      setConfirming(false);
    }
  };

  return { confirm, confirmError, confirming };
}

function PickerNotice({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div
      role="alert"
      className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
    >
      {message}
    </div>
  );
}

export default function SelectOrganizationPage() {
  const router = useRouter();
  const [secondFactorGap, setSecondFactorGap] = useState<AdminSecondFactorGap | null>(null);
  const handleNotAdmin = useCallback(async () => {
    const gap = await detectAdminSecondFactorGap();
    if (gap) {
      setSecondFactorGap(gap);
      return;
    }
    router.replace(NOT_ADMIN_PATH);
  }, [router]);
  const { organizations, loading, loadError } = useAdminPickerOrganizations(handleNotAdmin);
  const { confirm, confirmError, confirming } = useConfirmOrganization(setSecondFactorGap);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Logo size="2xl" showTagline={false} />
        </div>
        <div className="rounded-lg bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-gray-900">Kies een organisatie</h1>
          <p className="mt-1 text-sm text-gray-600">
            Je werkt daarna als organisator van deze organisatie.
          </p>
          <PickerNotice message={loadError || confirmError} />
          {secondFactorGap && <AdminSecondFactorNotice gap={secondFactorGap} />}
          <div className="mt-6">
            {loading && !secondFactorGap ? (
              <p className="text-center text-gray-500">Laden...</p>
            ) : (
              <AdminOrganizationPicker
                organizations={organizations}
                onConfirm={confirm}
                confirmDisabled={confirming}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
