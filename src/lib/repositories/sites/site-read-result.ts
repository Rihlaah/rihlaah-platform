// Card #756: a failed read in the site API is a server fault (500), never an
// empty answer: "no trips" or "not found" must only mean exactly that.

export class SiteReadError extends Error {
  constructor(context: string) {
    super(`site API read failed: ${context}`);
    this.name = 'SiteReadError';
  }
}

interface ReadResult {
  data: unknown;
  error: unknown;
}

function failOnError(result: ReadResult, context: string): void {
  if (result.error) {
    console.error(`[sites] ${context} failed`, result.error);
    throw new SiteReadError(context);
  }
}

export function rowsOrThrow<Row>(result: ReadResult, context: string): Row[] {
  failOnError(result, context);
  return (result.data as Row[] | null) ?? [];
}

export function rowOrThrow<Row>(result: ReadResult, context: string): Row | null {
  failOnError(result, context);
  return (result.data as Row | null) ?? null;
}
