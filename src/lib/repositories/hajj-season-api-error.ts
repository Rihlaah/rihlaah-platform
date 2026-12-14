// Card #683: a season API call that did not succeed. Kept apart from the browser client so a form
// can test for it without loading the Supabase client.

const GENERIC_MESSAGE = 'Er is iets misgegaan. Probeer het later opnieuw.';

export type HajjSeasonFieldErrors = Record<string, string[]>;

export class HajjSeasonApiError extends Error {
  readonly status: number;
  readonly fields: HajjSeasonFieldErrors;
  /** True when the server sent no message, so the Dutch default above stands in for it. */
  readonly usesGenericMessage: boolean;

  constructor(
    status: number,
    message: string = GENERIC_MESSAGE,
    fields: HajjSeasonFieldErrors = {},
  ) {
    super(message);
    this.usesGenericMessage = message === GENERIC_MESSAGE;
    this.name = 'HajjSeasonApiError';
    this.status = status;
    this.fields = fields;
  }
}
