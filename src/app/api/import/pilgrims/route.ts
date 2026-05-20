import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  generateImportTemplate,
  importPilgrims,
  PilgrimImportValidationError,
} from '@/lib/services/import/pilgrim-import-service';

import type { NextRequest } from 'next/server';

function extractAccessToken(authHeader: string | null): string | null {
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(7);
}

export async function GET() {
  try {
    const excelBuffer = await generateImportTemplate();

    return new NextResponse(new Uint8Array(excelBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="pelgrims-import-template.xlsx"',
        'Content-Length': excelBuffer.length.toString(),
      },
    });
  } catch {
    return NextResponse.json({ error: 'Kon template niet genereren' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const accessToken = extractAccessToken(request.headers.get('authorization'));

    const result = await importPilgrims({
      formData: {
        file: formData.get('file') as File,
        tripId: formData.get('tripId') as string,
        organizationId: formData.get('organizationId') as string,
        createdByUserId: formData.get('createdByUserId') as string | null,
      },
      accessToken,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof PilgrimImportValidationError) {
      const body: Record<string, unknown> = { error: error.message };
      if (error.rowNumber) {
        body.row = error.rowNumber;
      }
      return NextResponse.json(body, { status: 400 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'import-pilgrims' });
  }
}
