import { describe, expect, it } from 'vitest';

import { uploadErrorResponse } from '@/lib/helpers/upload-error-response';
import { UploadValidationError } from '@/lib/services/upload/file-upload-service';

describe('uploadErrorResponse', () => {
  it('answers a rejected file with 400 and its Dutch message', async () => {
    const response = uploadErrorResponse(
      new UploadValidationError('Het bestand is leeg'),
      'generiek',
      'test',
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Het bestand is leeg' });
  });

  it('keeps an unknown failure a generic 500', async () => {
    const response = uploadErrorResponse(new Error('db down'), 'generiek', 'test');

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'generiek' });
  });
});
