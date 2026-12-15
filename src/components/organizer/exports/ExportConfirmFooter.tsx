import { canRunExport } from '@/lib/exports/export-warnings';
import { useExportText } from '@/hooks/useExportText';

interface ExportConfirmFooterProps {
  hasWarnings: boolean;
  acknowledged: boolean;
  onAcknowledgedChange: (acknowledged: boolean) => void;
  isExporting: boolean;
  onExport: () => void;
  onBack: () => void;
  /** Extra reason to block the export button, e.g. a check that is still running. */
  exportBlocked?: boolean;
}

/** Step 3 of every export modal: acknowledge checkbox (only with warnings) + export button. */
export default function ExportConfirmFooter({
  hasWarnings,
  acknowledged,
  onAcknowledgedChange,
  isExporting,
  onExport,
  onBack,
  exportBlocked = false,
}: ExportConfirmFooterProps) {
  const { translate } = useExportText();
  const exportDisabled = isExporting || exportBlocked || !canRunExport(hasWarnings, acknowledged);
  return (
    <div className="space-y-4">
      {hasWarnings && (
        <label className="flex items-center gap-2 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => onAcknowledgedChange(event.target.checked)}
            className="h-4 w-4 accent-yellow-500"
          />
          {translate('footer.acknowledge')}
        </label>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={isExporting}
          className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
        >
          {translate('footer.back')}
        </button>
        <button
          type="button"
          onClick={onExport}
          disabled={exportDisabled}
          className="min-w-[140px] rounded-lg bg-yellow-400 px-8 py-3 font-medium text-gray-900 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isExporting
            ? translate('footer.exporting')
            : translate(hasWarnings ? 'footer.exportAnyway' : 'footer.export')}
        </button>
      </div>
    </div>
  );
}
