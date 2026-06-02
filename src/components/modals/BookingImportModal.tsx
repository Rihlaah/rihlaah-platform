'use client';

import { useState } from 'react';

import { toast } from 'sonner';

import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

interface ImportedBookingResultDto {
  reference: string;
  status: 'success' | 'error';
  bookingId?: string;
  bookingNumber?: string;
  error?: string;
  pilgrimsAttached?: number;
  pilgrimErrors?: string[];
}

interface ImportReportDto {
  totalRows: number;
  totalGroups: number;
  status: 'dry_run' | 'succeeded' | 'partial' | 'failed';
  rowErrors: Array<{ rowNumber: number; message: string }>;
  groupIssues: Array<{ reference: string; message: string }>;
  results: ImportedBookingResultDto[];
}

interface ImportOutcomeDto {
  report: ImportReportDto;
  importId: string;
}

interface BookingImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: () => void;
}

async function downloadTemplate(): Promise<void> {
  const response = await fetch('/api/import/bookings');
  if (!response.ok) {
    throw new Error('Kon template niet downloaden');
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'boekingen-import-template.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

async function postImport(file: File, dryRun: boolean): Promise<ImportOutcomeDto> {
  const session = (await supabase.auth.getSession()).data.session;
  const formData = new FormData();
  formData.append('file', file);
  formData.append('dryRun', dryRun ? 'true' : 'false');
  const organizationId = getCurrentOrganizationId();
  const headers: Record<string, string> = {};
  if (session) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  if (organizationId) {
    headers['X-Organization-Id'] = organizationId;
  }
  const response = await fetch('/api/import/bookings', {
    method: 'POST',
    body: formData,
    headers,
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(json.error ?? 'Import mislukt');
  }
  return json as ImportOutcomeDto;
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Sluiten"
      className="absolute top-4 right-4 z-10 text-gray-400 transition-colors hover:text-gray-600"
    >
      <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M6 18L18 6M6 6l12 12"
        />
      </svg>
    </button>
  );
}

function Instructions() {
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
      <h3 className="mb-2 font-semibold text-blue-900">Instructies (alleen dev/staging)</h3>
      <ol className="list-inside list-decimal space-y-1 text-sm text-blue-800">
        <li>Download het CSV template</li>
        <li>
          Vul één rij per pelgrim in; gebruik dezelfde booking_reference voor pelgrims in dezelfde
          boeking
        </li>
        <li>Schakel preview in om eerst te valideren zonder op te slaan</li>
        <li>Upload het bestand</li>
      </ol>
    </div>
  );
}

function TemplateButton({ onDownload }: { onDownload: () => void }) {
  return (
    <button
      type="button"
      onClick={onDownload}
      className="flex w-full items-center justify-center rounded-lg border-2 border-gray-300 bg-gray-100 px-4 py-3 font-medium text-gray-800 transition-colors hover:bg-gray-200"
    >
      Download CSV template
    </button>
  );
}

function FilePicker({
  selectedFile,
  onChange,
}: {
  selectedFile: File | null;
  onChange: (file: File) => void;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">Upload CSV bestand</label>
      <input
        type="file"
        accept=".csv,text/csv"
        aria-label="Upload CSV bestand"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            onChange(file);
          }
        }}
        className="block w-full cursor-pointer text-sm text-gray-500 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-yellow-500"
      />
      {selectedFile && (
        <p className="mt-2 text-sm text-gray-600">Geselecteerd: {selectedFile.name}</p>
      )}
    </div>
  );
}

function DryRunToggle({
  dryRun,
  onToggle,
}: {
  dryRun: boolean;
  onToggle: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
      <input
        type="checkbox"
        checked={dryRun}
        onChange={(event) => onToggle(event.target.checked)}
        className="h-4 w-4 rounded border-gray-300"
      />
      Preview (geen wijzigingen opslaan)
    </label>
  );
}

function ReportSummary({ report }: { report: ImportReportDto }) {
  const successCount = report.results.filter((result) => result.status === 'success').length;
  const errorCount =
    report.results.filter((result) => result.status === 'error').length +
    report.rowErrors.length +
    report.groupIssues.length;
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800">
      <div>
        Status: <strong>{report.status}</strong>
      </div>
      <div>
        Rijen: {report.totalRows} · Boekingen: {report.totalGroups}
      </div>
      <div>
        Succes: {successCount} · Fouten: {errorCount}
      </div>
    </div>
  );
}

function RowErrorList({ errors }: { errors: ImportReportDto['rowErrors'] }) {
  if (errors.length === 0) {
    return null;
  }
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <h4 className="mb-2 font-semibold text-red-900">Rij-fouten ({errors.length})</h4>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-sm text-red-800">
        {errors.map((err) => (
          <li key={err.rowNumber}>
            Rij {err.rowNumber}: {err.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

function GroupIssuesList({ issues }: { issues: ImportReportDto['groupIssues'] }) {
  if (issues.length === 0) {
    return null;
  }
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
      <h4 className="mb-2 font-semibold text-amber-900">Boekings-issues ({issues.length})</h4>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-sm text-amber-800">
        {issues.map((issue, index) => (
          <li key={`${issue.reference}-${index}`}>
            {issue.reference}: {issue.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

function pilgrimSummary(result: ImportedBookingResultDto): string {
  if (result.status !== 'success') {
    return '';
  }
  const attached = result.pilgrimsAttached ?? 0;
  const errors = result.pilgrimErrors?.length ?? 0;
  if (errors > 0) {
    return ` · ${attached} pelgrims gekoppeld, ${errors} fout(en)`;
  }
  return ` · ${attached} pelgrims gekoppeld`;
}

function BookingResultsList({ results }: { results: ImportedBookingResultDto[] }) {
  if (results.length === 0) {
    return null;
  }
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <h4 className="mb-2 font-semibold text-gray-900">Boekingen ({results.length})</h4>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
        {results.map((result) => (
          <li
            key={result.reference}
            className={result.status === 'success' ? 'text-green-800' : 'text-red-800'}
          >
            {result.reference}: {result.status === 'success' ? result.bookingNumber : result.error}
            {pilgrimSummary(result)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function submitButtonLabel(uploading: boolean, dryRun: boolean): string {
  if (uploading) {
    return 'Bezig...';
  }
  return dryRun ? 'Preview tonen' : 'Importeren';
}

function ResultsPanel({ report }: { report: ImportReportDto }) {
  return (
    <div className="space-y-4">
      <ReportSummary report={report} />
      <RowErrorList errors={report.rowErrors} />
      <GroupIssuesList issues={report.groupIssues} />
      <BookingResultsList results={report.results} />
    </div>
  );
}

interface ModalContentProps {
  file: File | null;
  dryRun: boolean;
  uploading: boolean;
  outcome: ImportOutcomeDto | null;
  error: string | null;
  onFileChange: (file: File) => void;
  onDryRunChange: (value: boolean) => void;
  onSubmit: () => void;
  onClose: () => void;
}

function ModalContent(props: ModalContentProps) {
  const {
    file,
    dryRun,
    uploading,
    outcome,
    error,
    onFileChange,
    onDryRunChange,
    onSubmit,
    onClose,
  } = props;
  return (
    <div
      className="relative mx-4 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-12 shadow-xl"
      onClick={(event) => event.stopPropagation()}
    >
      <CloseButton onClose={onClose} />
      <h3 className="mb-8 text-center text-2xl font-semibold text-yellow-500">
        Boekingen importeren (dev/staging)
      </h3>
      <div className="space-y-6">
        <Instructions />
        <TemplateButton
          onDownload={() =>
            downloadTemplate().catch(() => toast.error('Template download mislukt'))
          }
        />
        <FilePicker selectedFile={file} onChange={onFileChange} />
        <DryRunToggle dryRun={dryRun} onToggle={onDryRunChange} />
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="font-medium text-red-800">{error}</p>
          </div>
        )}
        {outcome && <ResultsPanel report={outcome.report} />}
      </div>
      <div className="mt-8 flex justify-end">
        <button
          type="button"
          onClick={onSubmit}
          disabled={!file || uploading}
          className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitButtonLabel(uploading, dryRun)}
        </button>
      </div>
    </div>
  );
}

function useBookingImport(onImportComplete: () => void) {
  const [file, setFile] = useState<File | null>(null);
  const [dryRun, setDryRun] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [outcome, setOutcome] = useState<ImportOutcomeDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!file) {
      setError('Selecteer eerst een bestand');
      return;
    }
    setUploading(true);
    setError(null);
    setOutcome(null);
    try {
      const result = await postImport(file, dryRun);
      setOutcome(result);
      if (result.report.status === 'succeeded' || result.report.status === 'partial') {
        toast.success(`Import voltooid: ${result.report.status}`);
        onImportComplete();
      } else if (result.report.status === 'failed') {
        toast.error('Import mislukt');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Onbekende fout');
    } finally {
      setUploading(false);
    }
  };

  return {
    file,
    setFile,
    dryRun,
    setDryRun,
    uploading,
    outcome,
    error,
    submit,
    setError,
    setOutcome,
  };
}

export default function BookingImportModal({
  isOpen,
  onClose,
  onImportComplete,
}: BookingImportModalProps) {
  const state = useBookingImport(onImportComplete);

  if (!isOpen) {
    return null;
  }

  const handleClose = () => {
    state.setError(null);
    state.setOutcome(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20"
      onClick={handleClose}
    >
      <ModalContent
        file={state.file}
        dryRun={state.dryRun}
        uploading={state.uploading}
        outcome={state.outcome}
        error={state.error}
        onFileChange={state.setFile}
        onDryRunChange={state.setDryRun}
        onSubmit={state.submit}
        onClose={handleClose}
      />
    </div>
  );
}
