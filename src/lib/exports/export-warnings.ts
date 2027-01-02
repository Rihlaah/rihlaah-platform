import { dutchExportText } from './export-text';

/** Warning shapes shared by every export function's `mode=check` response. */
export interface ExportWarning {
  type: string;
  message: string;
}

export interface PilgrimWarningGroup {
  /** Null for a begeleider on the airline namelist; `guide_id` is then set. */
  pilgrim_id: string | null;
  guide_id?: string;
  name: string;
  warnings: ExportWarning[];
}

export interface ExportCheckWarnings {
  pilgrim_warnings: PilgrimWarningGroup[];
  trip_warnings: ExportWarning[];
}

export function hasExportWarnings(check: ExportCheckWarnings): boolean {
  return check.pilgrim_warnings.length > 0 || check.trip_warnings.length > 0;
}

/** Step-3 button text: "Toch exporteren" once there is something to acknowledge. */
export function exportButtonLabel(hasWarnings: boolean): string {
  return dutchExportText(hasWarnings ? 'footer.exportAnyway' : 'footer.export');
}

/** Export is allowed without warnings, or after the acknowledge checkbox is ticked. */
export function canRunExport(hasWarnings: boolean, acknowledged: boolean): boolean {
  return !hasWarnings || acknowledged;
}

export const WARNINGS_ACKNOWLEDGE_LABEL = dutchExportText('footer.acknowledge');
