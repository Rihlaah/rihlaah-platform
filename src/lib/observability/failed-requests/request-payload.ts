import { REDACTED, redactEntries, redactText } from './redact';
import { type BodyContent } from './request-body';
import { allowedHeaders } from './request-meta';

const MAX_MESSAGE_LENGTH = 2_000;
// What Stripe and Mollie Connect send back in the URL. Only there: a discount `code` in a body stays.
const ONE_TIME_QUERY_NAMES = new Set(['code', 'state']);

export interface FailedRequestPayload {
  url_path: string;
  query: Record<string, unknown>;
  headers: Record<string, string>;
  content_type: string | null;
  fields: BodyContent['fields'];
  json: unknown;
  text: string | null;
  files: BodyContent['files'];
  error_message: string | null;
  response_body: unknown;
}

function queryOf(params: URLSearchParams): Record<string, unknown> {
  return redactEntries(
    [...params].map(([name, value]): [string, unknown] => [
      name,
      ONE_TIME_QUERY_NAMES.has(name.toLowerCase()) ? REDACTED : value,
    ]),
  );
}

function messageOf(error: unknown): string | null {
  if (error === undefined || error === null) {
    return null;
  }
  const { name, message } = error as { name?: string; message?: string };
  const described = message ? [name, message].filter(Boolean).join(': ') : String(error);
  return redactText(described.slice(0, MAX_MESSAGE_LENGTH));
}

export function buildPayload(input: {
  request: Request;
  content: BodyContent;
  error: unknown;
  responseBody: unknown;
}): FailedRequestPayload {
  const { request, content } = input;
  const url = new URL(request.url);
  const { fields, json, text, files } = content;
  return {
    url_path: url.pathname,
    query: queryOf(url.searchParams),
    headers: allowedHeaders(request.headers),
    content_type: request.headers.get('content-type'),
    fields,
    json,
    text,
    files,
    error_message: messageOf(input.error),
    response_body: input.responseBody,
  };
}
