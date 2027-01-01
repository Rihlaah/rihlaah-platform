'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { describeAccountCreationRefusal } from '@/lib/services/auth/account-creation-message';
import { supabase } from '@/lib/supabase/client';

import type { Translate } from '@/lib/i18n/translate';

export interface NewOrganizerFormData {
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  status: string;
}

const EMPTY_ORGANIZER: NewOrganizerFormData = {
  first_name: '',
  last_name: '',
  email: '',
  mobile: '',
  status: 'active',
};

interface CanAddApiResponse {
  canAdd: boolean;
  reason?: string;
}

async function getSessionToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function checkCanAddOrganizer(
  organizationId: string,
  accessToken: string,
  failedMessage: string,
): Promise<CanAddApiResponse> {
  const response = await fetch(`/api/organisatoren/can-add?organization_id=${organizationId}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });
  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error ?? failedMessage);
  }
  return (await response.json()) as CanAddApiResponse;
}

// Card #587: one server call adds the organizer (login, users row, activation
// mail). The answer is the same whether or not the address had a login.
async function requestAddOrganizer(
  organizationId: string,
  organizer: NewOrganizerFormData,
  translate: Translate,
): Promise<void> {
  const response = await fetch('/api/organisatoren', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ organization_id: organizationId, ...organizer }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { code?: string; error?: string };
    throw new Error(
      describeAccountCreationRefusal(
        { status: response.status, body },
        translate('errors.addFailed'),
        translate('errors.rateLimited'),
      ),
    );
  }
}

function useInvalidateOrganizers() {
  const queryClient = useQueryClient();
  return async (organizationId: string) => {
    void queryClient.invalidateQueries({ queryKey: ['organizers', 'awaiting-activation'] });
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizers.byOrganization(organizationId),
      }),
      queryClient.invalidateQueries({ queryKey: queryKeys.organizations.detail(organizationId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.plans.limits(organizationId) }),
    ]);
  };
}

interface UseAddOrganizerOptions {
  organizationId: string | null;
  onFailure: (message: string) => void;
  onAdded: () => void;
}

/** The "add organizer" form of "Mijn organisatie" and "Medewerkers". */
export function useAddOrganizer({ organizationId, onFailure, onAdded }: UseAddOrganizerOptions) {
  const translate = useTranslations('organization.page');
  const invalidateOrganizers = useInvalidateOrganizers();
  const [data, setData] = useState(EMPTY_ORGANIZER);
  const [adding, setAdding] = useState(false);

  const addWhenAllowed = async (organization: string) => {
    const accessToken = await getSessionToken();
    if (!accessToken) {
      onFailure(translate('errors.notSignedIn'));
      return;
    }
    const canAdd = await checkCanAddOrganizer(
      organization,
      accessToken,
      translate('errors.limitCheck'),
    );
    if (!canAdd.canAdd) {
      onFailure(canAdd.reason ?? translate('errors.limitReached'));
      return;
    }
    await requestAddOrganizer(organization, data, translate);
    await invalidateOrganizers(organization);
    setData(EMPTY_ORGANIZER);
    onAdded();
  };

  const submit = async () => {
    if (!organizationId) {
      return;
    }
    setAdding(true);
    try {
      await addWhenAllowed(organizationId);
    } catch (err: unknown) {
      onFailure(err instanceof Error ? err.message : translate('errors.addUnknown'));
    } finally {
      setAdding(false);
    }
  };

  const onInputChange = (field: string, value: string) =>
    setData((previous) => ({ ...previous, [field]: value }));

  return { data, adding, onInputChange, submit };
}
