import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertOrganizerSession, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { uploadNoteAttachment } from '@/lib/services/upload/upload-note-service';

import type { NextRequest } from 'next/server';

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    await assertOrganizerSession();

    const formData = await readFormData(request);
    if (!formData) {
      return notAFormResponse(texts.uploadFailed);
    }
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: texts.noFileReceived }, { status: 400 });
    }

    const result = await uploadNoteAttachment(file);

    return NextResponse.json({ url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(texts.uploadFailed, 500, {
      error: error,
      context: 'note-attachment',
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/note-attachment', handlePost);
