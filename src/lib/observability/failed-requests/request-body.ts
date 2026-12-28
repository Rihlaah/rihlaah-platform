import { redactEntries, redactText, redactValue } from './redact';

export interface FileDescription {
  field: string;
  part: string | null;
  name: string;
  type: string;
  size: number;
}

export interface BodyContent {
  fields: Record<string, unknown> | null;
  json: unknown;
  text: string | null;
  files: FileDescription[];
  uploads: { part: string; file: File }[];
}

/** The backend keeps only the metadata of a larger request, so it is not sent at all. */
const BYTES_PER_KILOBYTE = 1024;
const MAX_REQUEST_MEGABYTES = 6;
export const MAX_REQUEST_BYTES = MAX_REQUEST_MEGABYTES * BYTES_PER_KILOBYTE ** 2;
const MAX_TEXT_LENGTH = 100_000;
const TOO_LARGE = '[niet opgeslagen: te groot]';
// On these paths a body that cannot be read may be a bare secret.
const SENSITIVE_ROUTE = /auth|account|activation|password|webhook/;
const FORM_TYPE = /multipart\/form-data|application\/x-www-form-urlencoded/i;

export const EMPTY_BODY: BodyContent = {
  fields: null,
  json: null,
  text: null,
  files: [],
  uploads: [],
};

function formContent(form: FormData): BodyContent {
  const content: BodyContent = { ...EMPTY_BODY, files: [], uploads: [] };
  const fields: [string, unknown][] = [];
  let budget = MAX_REQUEST_BYTES;
  for (const [field, value] of form) {
    if (typeof value === 'string') {
      fields.push([field, value]);
      continue;
    }
    budget -= value.size;
    const part = budget >= 0 ? `file_${content.uploads.length}` : null;
    if (part) {
      content.uploads.push({ part, file: value });
    }
    content.files.push({ field, part, name: value.name, type: value.type, size: value.size });
  }
  return { ...content, fields: redactEntries(fields) };
}

function parsedJson(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return null;
  }
}

function textContent(text: string, route: string): BodyContent {
  if (text === '') {
    return EMPTY_BODY;
  }
  const parsed = parsedJson(text);
  const isStructured = typeof parsed?.value === 'object';
  if (parsed && (isStructured || !SENSITIVE_ROUTE.test(route))) {
    return { ...EMPTY_BODY, json: redactValue(parsed.value) };
  }
  return SENSITIVE_ROUTE.test(route)
    ? EMPTY_BODY
    : { ...EMPTY_BODY, text: redactText(text.slice(0, MAX_TEXT_LENGTH)) };
}

/** Reads a clone of the request. Never rejects: a body that cannot be read is left out. */
export async function readBodyContent(request: Request, route: string): Promise<BodyContent> {
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_REQUEST_BYTES) {
      return { ...EMPTY_BODY, text: TOO_LARGE };
    }
    if (FORM_TYPE.test(request.headers.get('content-type') ?? '')) {
      return formContent(await request.formData());
    }
    const text = await request.text();
    return text.length > MAX_REQUEST_BYTES
      ? { ...EMPTY_BODY, text: TOO_LARGE }
      : textContent(text, route);
  } catch {
    return EMPTY_BODY;
  }
}
