'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { downloadHajjFile } from '@/lib/repositories/hajj-dashboard-client';
import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';

import type { HajjRegistrationStatus } from '@/lib/services/hajj-dashboard/registration-status';

const EXPORT_PATH = '/api/organizer/hajj/registrations/export';

interface HajjExportButtonProps {
  seasonSlug: string;
  /** The search term that is active in the list; the file holds exactly what the list shows. */
  search: string;
  /** The status filter of the list, if any. */
  status?: HajjRegistrationStatus | null;
  /** The number of registrations the list shows over all its pages. */
  total: number;
}

function exportUrl({ seasonSlug, search, status }: HajjExportButtonProps): string {
  const params = new URLSearchParams({ season: seasonSlug });
  if (search) {
    params.set('q', search);
  }
  if (status) {
    params.set('status', status);
  }
  return `${EXPORT_PATH}?${params.toString()}`;
}

function saveFile(file: { blob: Blob; filename: string }): void {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename;
  link.click();
  URL.revokeObjectURL(url);
}

// A refusal the server worded (a file that is too large) follows the request language already.
function errorMessageOf(error: unknown, genericError: string): string {
  if (error instanceof Error && !(error instanceof HajjDashboardHttpError)) {
    return error.message;
  }
  return genericError;
}

export default function HajjExportButton(props: HajjExportButtonProps) {
  const { search, total } = props;
  const translate = useTranslations('hajj.dashboard.export');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const nothingToExport = total === 0;

  async function runExport() {
    setBusy(true);
    setErrorMessage(null);
    try {
      saveFile(await downloadHajjFile(exportUrl(props)));
    } catch (error: unknown) {
      setErrorMessage(errorMessageOf(error, translate('error')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1 sm:items-end">
      <button
        type="button"
        onClick={runExport}
        disabled={busy || nothingToExport}
        title={nothingToExport ? translate('nothing') : undefined}
        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? translate('busy') : translate('idle')}
      </button>
      {search && <p className="text-xs text-gray-600">{translate('onlySearch', { search })}</p>}
      {errorMessage && (
        <p role="alert" className="text-sm text-red-800">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
