import { NextResponse } from 'next/server';

import { readFormData } from '@/lib/helpers/form-body';
import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { uploadHajjGuidePhoto } from '@/lib/services/hajj-seasons/hajj-guide-photo-service';
import { hajjSeasonErrorResponse } from '@/lib/services/hajj-seasons/hajj-season-http';
import { UploadValidationError } from '@/lib/services/upload/file-upload-service';

import type { NextRequest } from 'next/server';

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  const translate = await getRequestTranslator('hajj');
  try {
    const file = (await readFormData(request))?.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }
    const url = await uploadHajjGuidePhoto({ ...hajjCallerOf(request), file });
    return hajjJson({ url });
  } catch (error: unknown) {
    if (error instanceof UploadValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return hajjSeasonErrorResponse(error, translate);
  }
}

export const POST = withFailedRequestLog('/api/organizer/hajj/guide-photo', handlePost);
