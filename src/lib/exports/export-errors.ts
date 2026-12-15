import { dutchExportText } from './export-text';

/** Dutch, user-facing copy for a failed export call. Never shows server text. */
export type ExportErrorKind =
  'unauthorized' | 'forbidden' | 'not_found' | 'no_rooms' | 'network' | 'unknown';

const EXPORT_ERROR_MESSAGES: Record<ExportErrorKind, string> = {
  unauthorized: dutchExportText('errors.unauthorized'),
  forbidden: dutchExportText('errors.forbidden'),
  not_found: dutchExportText('errors.not_found'),
  no_rooms: dutchExportText('errors.no_rooms'),
  network: dutchExportText('errors.network'),
  unknown: dutchExportText('errors.unknown'),
};

export class ExportError extends Error {
  readonly kind: ExportErrorKind;

  constructor(kind: ExportErrorKind) {
    super(EXPORT_ERROR_MESSAGES[kind]);
    this.name = 'ExportError';
    this.kind = kind;
  }
}

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_UNPROCESSABLE = 422;

export function exportErrorKindForStatus(status: number): ExportErrorKind {
  if (status === HTTP_UNAUTHORIZED) {
    return 'unauthorized';
  }
  if (status === HTTP_FORBIDDEN) {
    return 'forbidden';
  }
  if (status === HTTP_NOT_FOUND) {
    return 'not_found';
  }
  if (status === HTTP_UNPROCESSABLE) {
    return 'no_rooms';
  }
  return 'unknown';
}

/** The text to show for any thrown value; anything unexpected maps to the generic copy. */
export function exportErrorMessage(error: unknown): string {
  return error instanceof ExportError ? error.message : EXPORT_ERROR_MESSAGES.unknown;
}
