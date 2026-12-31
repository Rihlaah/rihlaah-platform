import 'server-only';

import {
  deletePotentialComment,
  deletePotentialRow,
  fetchCommentAuthorName,
  fetchPotentialRow,
  type HajjPotentialRow,
  insertPotentialComment,
  updatePotentialRow,
} from '@/lib/repositories/hajj-potential-repository';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  type HajjOrganizerSession,
  openHajjOrganizerSession,
} from '@/lib/services/hajj-registration-actions/open-registration';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import {
  potentialChangeSchema,
  potentialCommentSchema,
} from '@/lib/validations/hajj-potential.schema';

import { toPotentialComment } from './potential-mappers';

import type { HajjPotentialComment } from './potential-types';
import type { z } from 'zod';

// Card #860: what the organiser does with a potential, all as the signed-in user (RLS). A write
// that touches no row is "not found".

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const notFound = () => new OrganizerNotFoundError('Not found');

export interface PotentialActionRequest extends HajjOrganizerCaller {
  potentialId: string;
}

export interface OpenedPotential extends HajjOrganizerSession {
  potential: HajjPotentialRow;
}

/** The open potential as the signed-in organiser may read it; anything else is "not found". */
export async function openHajjPotential(request: PotentialActionRequest): Promise<OpenedPotential> {
  if (!UUID_PATTERN.test(request.potentialId)) {
    throw notFound();
  }
  const session = await openHajjOrganizerSession(request);
  const potential = await fetchPotentialRow(session.client, {
    potentialId: request.potentialId,
    organizationId: session.organizationId,
  });
  if (!potential) {
    throw notFound();
  }
  return { ...session, potential };
}

function parsed<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.'));
    throw new HajjRegistrationActionError('INVALID_PAYLOAD', fields);
  }
  return result.data;
}

/** Corrections add to those already made; status and corrections may come together. */
export async function updateHajjPotential(
  request: PotentialActionRequest & { body: unknown },
): Promise<void> {
  // Who is asking comes before what is sent.
  const { client, organizationId, potential } = await openHajjPotential(request);
  const change = parsed(potentialChangeSchema, request.body);
  const corrections = change.corrections && {
    ...potential.corrections,
    ...change.corrections,
  };
  const saved = await updatePotentialRow(
    client,
    { potentialId: potential.id, organizationId },
    {
      ...(change.status ? { status: change.status } : {}),
      ...(corrections ? { corrections } : {}),
    },
  );
  if (!saved) {
    throw notFound();
  }
}

export async function deleteHajjPotential(request: PotentialActionRequest): Promise<void> {
  const { client, organizationId, potential } = await openHajjPotential(request);
  if (!(await deletePotentialRow(client, { potentialId: potential.id, organizationId }))) {
    throw notFound();
  }
}

export async function addHajjPotentialComment(
  request: PotentialActionRequest & { body: unknown },
): Promise<HajjPotentialComment> {
  const { client, organizationId, userId, potential } = await openHajjPotential(request);
  const { body } = parsed(potentialCommentSchema, request.body);
  const authorName = await fetchCommentAuthorName(client, userId);
  const row = await insertPotentialComment(client, {
    potentialId: potential.id,
    organizationId,
    authorName,
    body,
  });
  return toPotentialComment(row);
}

export async function removeHajjPotentialComment(
  request: PotentialActionRequest & { commentId: string },
): Promise<void> {
  if (!UUID_PATTERN.test(request.commentId)) {
    throw notFound();
  }
  const { client, organizationId, potential } = await openHajjPotential(request);
  const removed = await deletePotentialComment(client, {
    potentialId: potential.id,
    organizationId,
    commentId: request.commentId,
  });
  if (!removed) {
    throw notFound();
  }
}
