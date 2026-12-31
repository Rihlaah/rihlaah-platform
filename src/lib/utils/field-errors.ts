import type { ZodError } from 'zod';

// Messages of a nested form, keyed by the path of the field: `stays.0.checkInDate`.

export function fieldsByPath(error: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join('.');
    fields[path] = [...(fields[path] ?? []), issue.message];
  }
  return fields;
}

/** The messages below `path`, with the path taken off their keys. */
export function errorsBelow(
  errors: Record<string, string[]>,
  path: string,
): Record<string, string[]> {
  const prefix = `${path}.`;
  return Object.fromEntries(
    Object.entries(errors)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, messages]) => [key.slice(prefix.length), messages]),
  );
}
