const FREE_TEXT_DELIMITER = /[,;.\n\r]+/;

function splitFreeText(rawConditions: string): string[] {
  return rawConditions
    .split(FREE_TEXT_DELIMITER)
    .map((condition) => condition.trim())
    .filter((condition) => condition.length > 0);
}

function parseJsonArrayConditions(rawConditions: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(rawConditions);
    if (!Array.isArray(parsed)) {
      return null;
    }
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  } catch {
    return null;
  }
}

/**
 * Normalizes `pilgrims.medical_conditions` into a flat list of condition
 * strings. The column is plain `text` but holds mixed formats in practice:
 * the booking flow stores a JSON-stringified array (e.g.
 * `["Hoge bloeddruk"]`), the admin "nieuw" form stores free text, and null
 * is common. This helper handles all three so callers never see raw JSON
 * syntax or mangled comma-split fragments.
 */
export function parseMedicalConditionsList(value: string | string[] | null | undefined): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => item.trim()).filter((item) => item.length > 0);
  }

  if (!value) {
    return [];
  }

  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return [];
  }

  if (trimmedValue.startsWith('[')) {
    const parsedItems = parseJsonArrayConditions(trimmedValue);
    if (parsedItems !== null) {
      return parsedItems;
    }
  }

  return splitFreeText(trimmedValue);
}
