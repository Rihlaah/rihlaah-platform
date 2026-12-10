'use client';

import { useState } from 'react';

import { downloadHajjFile } from '@/lib/repositories/hajj-dashboard-client';
import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';

const EXPORT_PATH = '/api/organizer/hajj/registrations/export';
const IDLE_LABEL = 'Exporteren (CSV)';
const BUSY_LABEL = 'Exporteren…';
const NOTHING_TO_EXPORT = 'Er zijn geen aanmeldingen om te exporteren.';
const GENERIC_ERROR = 'Er is een fout opgetreden bij het exporteren van de aanmeldingen.';

interface HajjExportButtonProps {
  seasonSlug: string;
  /** The search term that is active in the list; the file holds exactly what the list shows. */
  search: string;
  /** The number of registrations the list shows over all its pages. */
  total: number;
}

function exportUrl(seasonSlug: string, search: string): string {
  const params = new URLSearchParams({ season: seasonSlug });
  if (search) {
    params.set('q', search);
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

function errorMessageOf(error: unknown): string {
  if (error instanceof Error && !(error instanceof HajjDashboardHttpError)) {
    return error.message;
  }
  return GENERIC_ERROR;
}

export default function HajjExportButton({ seasonSlug, search, total }: HajjExportButtonProps) {
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const nothingToExport = total === 0;

  async function runExport() {
    setBusy(true);
    setErrorMessage(null);
    try {
      saveFile(await downloadHajjFile(exportUrl(seasonSlug, search)));
    } catch (error: unknown) {
      setErrorMessage(errorMessageOf(error));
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
        title={nothingToExport ? NOTHING_TO_EXPORT : undefined}
        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? BUSY_LABEL : IDLE_LABEL}
      </button>
      {search && (
        <p className="text-xs text-gray-600">
          Exporteert alleen de aanmeldingen die bij “{search}” passen.
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="text-sm text-red-800">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
