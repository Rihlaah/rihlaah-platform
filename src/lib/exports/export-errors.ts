/** Dutch, user-facing copy for a failed export call. Never shows server text. */
export type ExportErrorKind =
  'unauthorized' | 'forbidden' | 'not_found' | 'no_rooms' | 'network' | 'unknown';

const EXPORT_ERROR_MESSAGES: Record<ExportErrorKind, string> = {
  unauthorized: 'Je sessie is verlopen. Log opnieuw in en probeer het nog eens.',
  forbidden:
    'Je hebt geen toegang om deze export te maken. Alleen organisatoren van deze reis kunnen exporteren.',
  not_found:
    'De reis, vlucht of accommodatie is niet gevonden. Vernieuw de pagina en probeer het opnieuw.',
  no_rooms: 'Nog geen kamerindeling voor deze accommodatie.',
  network: 'Geen verbinding met de server. Controleer je internet en probeer het opnieuw.',
  unknown: 'De export is mislukt. Probeer het opnieuw.',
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
