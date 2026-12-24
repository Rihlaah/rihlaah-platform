/**
 * Which configured extra a booking line means, resolved the way the database does: the extra
 * that both the line's code and its name point at; else the line's code against code, then id,
 * then name; else the line's name. The price, the limits and the code sent to the database all
 * come from that one extra.
 */

export interface ConfiguredExtra {
  code?: string;
  id?: string;
  name?: string;
  is_active?: boolean;
}

export interface ExtraLine {
  extra_code?: string;
  code?: string;
  name?: string;
}

export type ExtraLineResolution<Extra> =
  | { extra: Extra; code: string }
  /** The code and the name of the line point to different extras. */
  | { refusal: 'mismatch' }
  | { refusal: 'unavailable' };

const IDENTIFIER_KEYS = ['code', 'id', 'name'] as const;

const isActive = (extra: ConfiguredExtra) => extra.is_active !== false;

const sameName = (extra: ConfiguredExtra, name: string) =>
  (extra.name ?? '').trim().toLowerCase() === name.trim().toLowerCase();

/** Active extras first, so an old inactive copy never hides the one on sale. */
function preferActive<Extra extends ConfiguredExtra>(candidates: Extra[]): Extra | undefined {
  return candidates.find(isActive) ?? candidates[0];
}

const pointsAt = (extra: ConfiguredExtra, identifier: string) =>
  IDENTIFIER_KEYS.some((key) => extra[key] === identifier);

function byIdentifier<Extra extends ConfiguredExtra>(
  extras: Extra[],
  identifier: string,
): Extra | undefined {
  for (const key of IDENTIFIER_KEYS) {
    const hits = extras.filter((extra) => extra[key] === identifier);
    if (hits.length > 0) {
      return preferActive(hits);
    }
  }
  return undefined;
}

/** The extra's code, else its name; the id when those would name another extra. */
function ownCode<Extra extends ConfiguredExtra>(extras: Extra[], extra: Extra): string {
  const onSale = extras.filter(isActive);
  const unambiguous = [extra.code, extra.name].find(
    (value) => value && byIdentifier(onSale, value) === extra,
  );
  return unambiguous || extra.id || extra.code || extra.name || '';
}

/** The extra the line means; null when its code and its name point to different extras. */
function matchLine<Extra extends ConfiguredExtra>(
  line: ExtraLine,
  extras: Extra[],
): Extra | null | undefined {
  const identifier = line.extra_code || line.code;
  const byCode = identifier ? byIdentifier(extras, identifier) : undefined;
  const byName = line.name ? extras.filter((extra) => sameName(extra, line.name as string)) : [];
  if (!byCode || byName.length === 0) {
    return byCode ?? preferActive(byName);
  }
  return preferActive(byName.filter((extra) => pointsAt(extra, identifier as string))) ?? null;
}

export function resolveExtraLine<Extra extends ConfiguredExtra>(
  line: ExtraLine,
  extras: Extra[],
): ExtraLineResolution<Extra> {
  const extra = matchLine(line, extras);
  if (extra === null) {
    return { refusal: 'mismatch' };
  }
  if (!extra || !isActive(extra)) {
    return { refusal: 'unavailable' };
  }
  return { extra, code: ownCode(extras, extra) };
}
