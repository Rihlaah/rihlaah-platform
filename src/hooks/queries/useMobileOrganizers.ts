'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { MobileOrganizer } from '@/lib/types/mobile-organizer';

// Card #817: the "Mobiele organisatoren" section talks to the server only; the
// browser never writes these users rows itself.

const BASE_PATH = '/api/organizer/mobile-organizers';
const HTTP_TOO_MANY_REQUESTS = 429;

/** A refused write. `message` is the server's text, empty when it sent none. */
export class MobileOrganizerRequestError extends Error {
  readonly status: number;

  readonly code: string | undefined;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'MobileOrganizerRequestError';
    this.status = status;
    this.code = code;
  }

  /** The write counts for access the organizer has not confirmed yet. */
  get needsConfirmation(): boolean {
    return this.code === 'SHARED_ACCESS';
  }

  get rateLimited(): boolean {
    return this.status === HTTP_TOO_MANY_REQUESTS;
  }
}

export type MobileOrganizerChange =
  | { kind: 'add'; firstName: string; lastName: string; email: string; confirmShared?: boolean }
  | { kind: 'status'; userId: string; status: 'active' | 'inactive'; confirmShared: boolean }
  | { kind: 'remove'; userId: string };

function toRequest(organizationId: string, change: MobileOrganizerChange): [string, RequestInit] {
  if (change.kind === 'remove') {
    const query = new URLSearchParams({ organization_id: organizationId });
    return [`${BASE_PATH}/${change.userId}?${query}`, { method: 'DELETE' }];
  }
  const isAdd = change.kind === 'add';
  const body = isAdd
    ? {
        first_name: change.firstName,
        last_name: change.lastName,
        email: change.email,
        confirm_shared_access: change.confirmShared,
      }
    : { status: change.status, confirm_shared_access: change.confirmShared };
  return [
    isAdd ? BASE_PATH : `${BASE_PATH}/${change.userId}`,
    {
      method: isAdd ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organization_id: organizationId, ...body }),
    },
  ];
}

/** `accountPagesMissing`: added, but the own app has no pages for an activation mail. */
export interface MobileOrganizerChangeResult {
  accountPagesMissing?: boolean;
}

async function sendChange(
  organizationId: string,
  change: MobileOrganizerChange,
): Promise<MobileOrganizerChangeResult> {
  const response = await fetch(...toRequest(organizationId, change));
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new MobileOrganizerRequestError(response.status, body.error ?? '', body.code);
  }
  return (await response.json().catch(() => ({}))) as MobileOrganizerChangeResult;
}

async function fetchMobileOrganizers(organizationId: string): Promise<MobileOrganizer[]> {
  const query = new URLSearchParams({ organization_id: organizationId });
  const response = await fetch(`${BASE_PATH}?${query}`);
  if (!response.ok) {
    throw new Error(`mobile-organizers answered ${response.status}`);
  }
  const body = (await response.json()) as { organizers: MobileOrganizer[] };
  return body.organizers;
}

const queryKeyOf = (organizationId: string) => ['mobile-organizers', organizationId] as const;

export function useMobileOrganizers(organizationId: string | undefined) {
  return useQuery({
    queryKey: queryKeyOf(organizationId ?? ''),
    queryFn: () => fetchMobileOrganizers(organizationId!),
    enabled: Boolean(organizationId),
  });
}

export function useChangeMobileOrganizer(organizationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: MobileOrganizerChange) => sendChange(organizationId, change),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeyOf(organizationId) }),
  });
}
