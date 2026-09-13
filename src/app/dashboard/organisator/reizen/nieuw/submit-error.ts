const GENERIC_SUBMIT_ERROR =
  'Er is een fout opgetreden bij het aanmaken van de reis. Probeer het opnieuw.';

export function resolveSubmitError(message: string): string {
  if (message.includes('duplicate key value violates unique constraint')) {
    return 'Er bestaat al een reis met deze trip_code. Probeer het opnieuw.';
  }
  if (message.includes('Database error')) {
    return `Database fout: ${message}`;
  }
  if (!message || message === 'Failed to create trip') {
    return GENERIC_SUBMIT_ERROR;
  }
  return message;
}
