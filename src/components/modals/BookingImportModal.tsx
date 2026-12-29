'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { toast } from 'sonner';

import { useImportBookings } from '@/hooks/queries/useBookings';

import type { Translate } from '@/lib/i18n/translate';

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

function CloseButton({ onClose }: { onClose: () => void }) {
  const translateCommon = useTranslations('common');
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={translateCommon('actions.close')}
      className="absolute end-4 top-4 z-10 text-gray-400 transition-colors hover:text-gray-600"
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
  const translate = useTranslations('bookings.list.import');
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
      <h3 className="mb-2 font-semibold text-blue-900">{translate('instructionsTitle')}</h3>
      <ol className="list-inside list-decimal space-y-1 text-sm text-blue-800">
        <li>{translate('step1')}</li>
        <li>{translate('step2')}</li>
        <li>{translate('step3')}</li>
        <li>{translate('step4')}</li>
      </ol>
    </div>
  );
}

function TemplateButton({ onDownload }: { onDownload: () => void }) {
  const translate = useTranslations('bookings.list.import');
  return (
    <button
      type="button"
      onClick={onDownload}
      className="flex w-full items-center justify-center rounded-lg border-2 border-gray-300 bg-gray-100 px-4 py-3 font-medium text-gray-800 transition-colors hover:bg-gray-200"
    >
      {translate('downloadTemplate')}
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
  const translate = useTranslations('bookings.list.import');
  const input = useRef<HTMLInputElement>(null);

  // A dropped file also leaves the input, or picking the same one again would not be noticed.
  useEffect(() => {
    if (!selectedFile && input.current) {
      input.current.value = '';
    }
  }, [selectedFile]);

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">
        {translate('uploadFile')}
      </label>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        aria-label={translate('uploadFile')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            onChange(file);
          }
        }}
        className="block w-full cursor-pointer text-sm text-gray-500 file:me-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-yellow-500"
      />
      {selectedFile && (
        <p className="mt-2 text-sm text-gray-600">
          {translate.rich('selectedFile', {
            name: selectedFile.name,
            bidi: (chunks) => <bdi>{chunks}</bdi>,
          })}
        </p>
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
  const translate = useTranslations('bookings.list.import');
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
      <input
        type="checkbox"
        checked={dryRun}
        onChange={(event) => onToggle(event.target.checked)}
        className="h-4 w-4 rounded border-gray-300"
      />
      {translate('previewToggle')}
    </label>
  );
}

function travellerErrorCount(report: ImportReportDto): number {
  return report.results.reduce((count, result) => count + (result.pilgrimErrors?.length ?? 0), 0);
}

// The server calls a booking whose travellers were refused "succeeded"; staff must not read it so
// (card #819).
function shownStatus(report: ImportReportDto): ImportReportDto['status'] {
  if (report.status === 'succeeded' && travellerErrorCount(report) > 0) {
    return 'partial';
  }
  return report.status;
}

function madeBookings(report: ImportReportDto): boolean {
  return (
    report.status !== 'dry_run' && report.results.some((result) => result.status === 'success')
  );
}

function ImportedCounts({ report }: { report: ImportReportDto }) {
  const translate = useTranslations('bookings.list.import');
  if (report.status === 'dry_run') {
    return null;
  }
  const imported = report.results.filter((result) => result.status === 'success');
  const travellers = imported.reduce((count, result) => count + (result.pilgrimsAttached ?? 0), 0);
  return <div>{translate('summaryImported', { bookings: imported.length, travellers })}</div>;
}

function ReportSummary({ report }: { report: ImportReportDto }) {
  const translate = useTranslations('bookings.list.import');
  const successCount = report.results.filter((result) => result.status === 'success').length;
  const errorCount =
    report.results.filter((result) => result.status === 'error').length +
    report.rowErrors.length +
    report.groupIssues.length +
    travellerErrorCount(report);
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800">
      <div>
        {translate.rich('summaryStatus', {
          status: translate(`status.${shownStatus(report)}`),
          strong: (chunks) => <strong>{chunks}</strong>,
        })}
      </div>
      <div>
        {translate('summaryCounts', { rows: report.totalRows, bookings: report.totalGroups })}
      </div>
      <div>{translate('summaryResult', { success: successCount, errors: errorCount })}</div>
      <ImportedCounts report={report} />
    </div>
  );
}

function RowErrorList({ errors }: { errors: ImportReportDto['rowErrors'] }) {
  const translate = useTranslations('bookings.list.import');
  if (errors.length === 0) {
    return null;
  }
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <h4 className="mb-2 font-semibold text-red-900">
        {translate('rowErrorsTitle', { count: errors.length })}
      </h4>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-sm text-red-800">
        {errors.map((err) => (
          <li key={err.rowNumber}>
            {translate('rowError', { row: err.rowNumber, message: err.message })}
          </li>
        ))}
      </ul>
    </div>
  );
}

function GroupIssuesList({ issues }: { issues: ImportReportDto['groupIssues'] }) {
  const translate = useTranslations('bookings.list.import');
  if (issues.length === 0) {
    return null;
  }
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
      <h4 className="mb-2 font-semibold text-amber-900">
        {translate('issuesTitle', { count: issues.length })}
      </h4>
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

function pilgrimSummary(result: ImportedBookingResultDto, translate: Translate): string {
  if (result.status !== 'success') {
    return '';
  }
  const attached = result.pilgrimsAttached ?? 0;
  const errors = result.pilgrimErrors?.length ?? 0;
  if (errors > 0) {
    return translate('pilgrimsAttachedWithErrors', { attached, errors });
  }
  return translate('pilgrimsAttached', { attached });
}

/** Why travellers of a booking were not added; the count alone does not say it (card #819). */
function PilgrimErrorList({ errors }: { errors: string[] }) {
  if (errors.length === 0) {
    return null;
  }
  return (
    <ul className="ps-4 text-amber-800">
      {errors.map((error, index) => (
        <li key={`${index}-${error}`}>{error}</li>
      ))}
    </ul>
  );
}

function BookingResultsList({ results }: { results: ImportedBookingResultDto[] }) {
  const translate = useTranslations('bookings.list.import');
  if (results.length === 0) {
    return null;
  }
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <h4 className="mb-2 font-semibold text-gray-900">
        {translate('resultsTitle', { count: results.length })}
      </h4>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
        {results.map((result) => (
          <li
            key={result.reference}
            className={result.status === 'success' ? 'text-green-800' : 'text-red-800'}
          >
            {result.reference}: {result.status === 'success' ? result.bookingNumber : result.error}
            {pilgrimSummary(result, translate)}
            <PilgrimErrorList errors={result.pilgrimErrors ?? []} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function submitButtonLabel(translate: Translate, uploading: boolean, dryRun: boolean): string {
  if (uploading) {
    return translate('submitBusy');
  }
  return translate(dryRun ? 'submitPreview' : 'submitImport');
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

function SubmitButton({
  disabled,
  label,
  onSubmit,
}: {
  disabled: boolean;
  label: string;
  onSubmit: () => void;
}) {
  return (
    <div className="mt-8 flex justify-end">
      <button
        type="button"
        onClick={onSubmit}
        disabled={disabled}
        className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {label}
      </button>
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
  const translate = useTranslations('bookings.list.import');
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
        {translate('title')}
      </h3>
      <div className="space-y-6">
        <Instructions />
        <TemplateButton
          onDownload={() =>
            downloadTemplate().catch(() => toast.error(translate('templateFailed')))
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
      <SubmitButton
        disabled={!file || uploading}
        label={submitButtonLabel(translate, uploading, dryRun)}
        onSubmit={onSubmit}
      />
    </div>
  );
}

// Only an import without any error may close the window; otherwise it stays open to show them.
function useImportAnnouncement(onImportComplete: () => void) {
  const translate = useTranslations('bookings.list.import');
  return (report: ImportReportDto) => {
    const status = shownStatus(report);
    if (status === 'succeeded') {
      toast.success(translate('importDone', { status: translate(`status.${status}`) }));
      onImportComplete();
    } else if (status === 'partial') {
      toast.error(translate('importDone', { status: translate(`status.${status}`) }));
    } else if (status === 'failed') {
      toast.error(translate('importFailed'));
    }
  };
}

function useBookingImport(onImportComplete: () => void) {
  const translate = useTranslations('bookings.list.import');
  const [file, setFile] = useState<File | null>(null);
  const [dryRun, setDryRun] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [outcome, setOutcome] = useState<ImportOutcomeDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const importMutation = useImportBookings();
  const announce = useImportAnnouncement(onImportComplete);

  const submit = async () => {
    if (!file) {
      setError(translate('selectFileFirst'));
      return;
    }
    setUploading(true);
    setError(null);
    setOutcome(null);
    try {
      const result = (await importMutation.mutateAsync({ file, dryRun })) as ImportOutcomeDto;
      setOutcome(result);
      // Card #819: submitting the same file again would book its travellers twice.
      if (madeBookings(result.report)) {
        setFile(null);
      }
      announce(result.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : translate('unknownError'));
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
