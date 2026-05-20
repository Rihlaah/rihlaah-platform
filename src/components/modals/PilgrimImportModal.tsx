'use client';

import { useState } from 'react';

interface ImportResult {
  success: Array<{ row: number; name: string; email: string }>;
  errors: Array<{ row: number; name: string; error: string }>;
}

interface PilgrimImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  tripId: string;
  organizationId: string;
  onImportComplete: () => void;
}

async function downloadImportTemplate() {
  const response = await fetch('/api/import/pilgrims');
  if (!response.ok) {
    throw new Error('Kon template niet downloaden');
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pelgrims-import-template.xlsx';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

async function postImportFile(file: File, tripId: string, organizationId: string) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('tripId', tripId);
  formData.append('organizationId', organizationId);
  return fetch('/api/import/pilgrims', { method: 'POST', body: formData });
}

function ImportInstructions() {
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
      <h3 className="mb-2 font-semibold text-blue-900">Instructies</h3>
      <ol className="list-inside list-decimal space-y-1 text-sm text-blue-800">
        <li>Download het Excel template bestand</li>
        <li>Vul de pelgrimgegevens in (1 pelgrim per rij)</li>
        <li>Sla het bestand op als .xlsx</li>
        <li>Upload het bestand hieronder</li>
      </ol>
    </div>
  );
}

function DownloadTemplateButton({ onDownload }: { onDownload: () => void }) {
  return (
    <div>
      <button
        type="button"
        onClick={onDownload}
        className="flex w-full items-center justify-center rounded-lg border-2 border-gray-300 bg-gray-100 px-4 py-3 font-medium text-gray-800 transition-colors hover:bg-gray-200"
      >
        <svg className="mr-2 h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
        Download Excel Template
      </button>
    </div>
  );
}

function FileUploadField({
  selectedFile,
  onFileChange,
}: {
  selectedFile: File | null;
  onFileChange: (file: File) => void;
}) {
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      onFileChange(event.target.files[0]);
    }
  };

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">
        Upload Excel bestand (.xlsx)
      </label>
      <input
        type="file"
        accept=".xlsx,.xls"
        aria-label="Upload Excel bestand"
        onChange={handleChange}
        className="block w-full cursor-pointer text-sm text-gray-500 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-yellow-500"
      />
      {selectedFile && (
        <p className="mt-2 text-sm text-gray-600">Geselecteerd: {selectedFile.name}</p>
      )}
    </div>
  );
}

function ImportSuccessResults({ items }: { items: ImportResult['success'] }) {
  return (
    <div className="rounded-lg border border-green-200 bg-green-50 p-4">
      <h3 className="mb-2 font-semibold text-green-900">Succesvol geimporteerd ({items.length})</h3>
      <div className="max-h-40 overflow-y-auto">
        <ul className="space-y-1 text-sm text-green-800">
          {items.map((item, idx) => (
            <li key={idx}>
              Rij {item.row}: {item.name} ({item.email})
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ImportErrorResults({ items }: { items: ImportResult['errors'] }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <h3 className="mb-2 font-semibold text-red-900">Fouten ({items.length})</h3>
      <div className="max-h-40 overflow-y-auto">
        <ul className="space-y-1 text-sm text-red-800">
          {items.map((item, idx) => (
            <li key={idx}>
              Rij {item.row}: {item.name} - {item.error}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ImportResultsPanel({ result }: { result: ImportResult }) {
  return (
    <div className="space-y-4">
      {result.success.length > 0 && <ImportSuccessResults items={result.success} />}
      {result.errors.length > 0 && <ImportErrorResults items={result.errors} />}
    </div>
  );
}

function ModalCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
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

interface ImportConfig {
  tripId: string;
  organizationId: string;
  onImportComplete: () => void;
  onClose: () => void;
}

async function runImport(
  file: File,
  config: ImportConfig,
  setResult: (result: ImportResult) => void,
) {
  const response = await postImportFile(file, config.tripId, config.organizationId);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Import mislukt');
  }
  setResult(data.results);
  if (data.results.errors.length === 0) {
    setTimeout(() => {
      config.onImportComplete();
      config.onClose();
    }, 2000);
  }
}

async function handleDownloadTemplate() {
  try {
    await downloadImportTemplate();
  } catch (downloadError) {
    console.error('Error downloading template:', downloadError);
    alert('Er is een fout opgetreden bij het downloaden van het template');
  }
}

function usePilgrimImport(config: ImportConfig) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (selectedFile: File) => {
    setFile(selectedFile);
    setResult(null);
    setError(null);
  };

  const handleImport = async () => {
    if (!file) {
      setError('Selecteer eerst een bestand');
      return;
    }
    setUploading(true);
    setError(null);
    setResult(null);
    try {
      await runImport(file, config, setResult);
    } catch (err) {
      console.error('Import error:', err);
      setError(err instanceof Error ? err.message : 'Er is een fout opgetreden');
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setResult(null);
    setError(null);
    config.onClose();
  };

  return { file, uploading, result, error, handleFileChange, handleImport, handleClose };
}

interface ImportModalContentProps {
  file: File | null;
  uploading: boolean;
  result: ImportResult | null;
  error: string | null;
  onFileChange: (file: File) => void;
  onImport: () => void;
  onClose: () => void;
}

function ImportModalContent({
  file,
  uploading,
  result,
  error,
  onFileChange,
  onImport,
  onClose,
}: ImportModalContentProps) {
  return (
    <div
      className="relative mx-4 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-12 shadow-xl"
      onClick={(e) => e.stopPropagation()}
    >
      <ModalCloseButton onClose={onClose} />
      <h3 className="mb-8 text-center text-2xl font-semibold text-yellow-500">
        Pelgrims importeren
      </h3>
      <div className="space-y-6">
        <ImportInstructions />
        <DownloadTemplateButton onDownload={handleDownloadTemplate} />
        <FileUploadField selectedFile={file} onFileChange={onFileChange} />
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="font-medium text-red-800">{error}</p>
          </div>
        )}
        {result && <ImportResultsPanel result={result} />}
      </div>
      {!result && (
        <div className="mt-8 flex justify-end">
          <button
            type="button"
            onClick={onImport}
            disabled={!file || uploading}
            className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? 'Bezig met importeren...' : 'Importeren'}
          </button>
        </div>
      )}
    </div>
  );
}

export default function PilgrimImportModal({
  isOpen,
  onClose,
  tripId,
  organizationId,
  onImportComplete,
}: PilgrimImportModalProps) {
  const { file, uploading, result, error, handleFileChange, handleImport, handleClose } =
    usePilgrimImport({ tripId, organizationId, onImportComplete, onClose });

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20"
      onClick={handleClose}
    >
      <ImportModalContent
        file={file}
        uploading={uploading}
        result={result}
        error={error}
        onFileChange={handleFileChange}
        onImport={handleImport}
        onClose={handleClose}
      />
    </div>
  );
}
