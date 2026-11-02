export type BookingImportStatus = 'dry_run' | 'succeeded' | 'partial' | 'failed';

const IMPORT_STATUS_LABELS: Record<BookingImportStatus, string> = {
  dry_run: 'Proefimport',
  succeeded: 'Geslaagd',
  partial: 'Gedeeltelijk geslaagd',
  failed: 'Mislukt',
};

export function getImportStatusLabel(status: BookingImportStatus): string {
  return IMPORT_STATUS_LABELS[status];
}
