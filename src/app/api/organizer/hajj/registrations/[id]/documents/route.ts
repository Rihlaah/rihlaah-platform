import { hajjCallerOf, hajjErrorResponse } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { sendAlert } from '@/lib/monitoring/alert';
import { addDocumentResponse } from '@/lib/services/hajj-document-add/add-document-responses';
import { addHajjRegistrationDocument } from '@/lib/services/hajj-document-add/add-document-service';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

// Card #683, "Document toevoegen": the organiser adds a missing pasfoto or passport copy of the main
// booker (multipart `kind` = photo | passport, `file`). The service decides; this only answers.

interface RouteContext {
  params: Promise<{ id: string }>;
}

const DRAFT_PATH_PATTERN = /drafts\/hajj\/\S*/g;

function readForm(request: NextRequest) {
  return async (): Promise<FormData | null> => {
    try {
      return await request.formData();
    } catch {
      return null;
    }
  };
}

function reportFailure(reason: string): void {
  void sendAlert({
    severity: 'P2',
    eventKey: 'api.organizer.hajj.add-document.failed',
    title: 'Adding a Hajj registration document failed',
    context: { reason },
  });
}

function isExpectedRefusal(error: unknown): boolean {
  return (
    error instanceof OrganizerAuthError ||
    error instanceof OrganizerForbiddenError ||
    error instanceof OrganizerNotFoundError
  );
}

// The generic 500 logs the error; a path must never reach the logs.
function withoutPaths(error: unknown): unknown {
  if (!(error instanceof Error)) {
    return error;
  }
  const scrubbed = new Error(error.message.replace(DRAFT_PATH_PATTERN, '[path]'));
  scrubbed.name = error.name;
  return scrubbed;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const translate = await getRequestTranslator('hajj');
  try {
    const outcome = await addHajjRegistrationDocument({
      ...hajjCallerOf(request),
      registrationId: id,
      readForm: readForm(request),
    });
    if (outcome.kind === 'storage_failed') {
      reportFailure(outcome.kind);
    }
    return addDocumentResponse(outcome, (key) => translate(`api.document.${key}`));
  } catch (error: unknown) {
    if (isExpectedRefusal(error)) {
      return hajjErrorResponse(error, translate);
    }
    reportFailure('exception');
    return hajjErrorResponse(withoutPaths(error), translate);
  }
}
