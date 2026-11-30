import { TRIP_CREATE_FAILED_MESSAGE } from '@/lib/services/trip/trip-refusals';

const GENERIC_SUBMIT_ERROR = TRIP_CREATE_FAILED_MESSAGE;
const OPAQUE_SERVER_MESSAGES = ['Failed to create trip', 'Internal server error'];

export function resolveSubmitError(message: string): string {
  if (message.includes('duplicate key value violates unique constraint')) {
    return 'Er bestaat al een reis met deze trip_code. Probeer het opnieuw.';
  }
  if (message.includes('Database error')) {
    return `Database fout: ${message}`;
  }
  if (!message || OPAQUE_SERVER_MESSAGES.includes(message)) {
    return GENERIC_SUBMIT_ERROR;
  }
  return message;
}
