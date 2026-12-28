import { appLocaleHeaders } from '@/lib/i18n/browser-locale';
import { supabase } from '@/lib/supabase/client';
import { withFunctionRegion } from '@/lib/supabase/function-region';

import { ExportError, exportErrorKindForStatus } from './export-errors';

/**
 * POSTs to an organizer export edge function with the session token and the
 * anon apikey. Resolves with the raw response when it is 2xx, otherwise throws
 * an {@link ExportError} carrying only Dutch copy (never the server message).
 */
async function readAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) {
    throw new ExportError('unauthorized');
  }
  return accessToken;
}

function exportFunctionUrl(functionName: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  if (!baseUrl) {
    throw new ExportError('unknown');
  }
  return withFunctionRegion(`${baseUrl}/functions/v1/${functionName}`);
}

async function sendExportRequest(
  functionName: string,
  accessToken: string,
  body: unknown,
): Promise<Response> {
  try {
    return await fetch(exportFunctionUrl(functionName), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
        'Content-Type': 'application/json',
        ...appLocaleHeaders(),
      },
      body: JSON.stringify(body),
    });
  } catch (error: unknown) {
    if (error instanceof ExportError) {
      throw error;
    }
    throw new ExportError('network');
  }
}

export async function postExportRequest(functionName: string, body: unknown): Promise<Response> {
  const accessToken = await readAccessToken();
  const response = await sendExportRequest(functionName, accessToken, body);
  if (!response.ok) {
    throw new ExportError(exportErrorKindForStatus(response.status));
  }
  return response;
}
