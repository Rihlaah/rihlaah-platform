// The password rule (card #686, CONTRACT.md 1), port of the backend's
// `_shared/auth/password-policy.ts`. The backend decides; this copy only gives
// early feedback. Platform and admin keep this file byte for byte identical.
//
//   1. too_short          fewer than 8 Unicode code points
//   2. too_long           more than 72 bytes in UTF-8 (bcrypt limit)
//   3. missing_uppercase  no code point in \p{Lu}
//   4. missing_lowercase  no code point in \p{Ll}
//   5. missing_digit      no code point in \p{Nd}
//   6. missing_symbol     no code point that is a letter, mark, number or whitespace
//   7. leaked             only the server reports this one (HIBP)

export type PasswordProblem =
  | 'too_short'
  | 'too_long'
  | 'missing_uppercase'
  | 'missing_lowercase'
  | 'missing_digit'
  | 'missing_symbol'
  | 'leaked';

export interface PasswordEvaluation {
  ok: boolean;
  problems: PasswordProblem[];
}

export const MIN_PASSWORD_CODE_POINTS = 8;
export const MAX_PASSWORD_BYTES = 72;

const UPPERCASE = /\p{Lu}/u;
const LOWERCASE = /\p{Ll}/u;
const DIGIT = /\p{Nd}/u;
const SYMBOL = /[^\p{L}\p{M}\p{N}\s]/u;

export function codePointLength(value: string): number {
  return Array.from(value).length;
}

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** All local checks in the backend's order. `leaked` is the server's alone. */
export function evaluatePassword(password: string): PasswordEvaluation {
  const failures: [PasswordProblem, boolean][] = [
    ['too_short', codePointLength(password) < MIN_PASSWORD_CODE_POINTS],
    ['too_long', utf8ByteLength(password) > MAX_PASSWORD_BYTES],
    ['missing_uppercase', !UPPERCASE.test(password)],
    ['missing_lowercase', !LOWERCASE.test(password)],
    ['missing_digit', !DIGIT.test(password)],
    ['missing_symbol', !SYMBOL.test(password)],
  ];
  const problems = failures.filter(([, failed]) => failed).map(([problem]) => problem);
  return { ok: problems.length === 0, problems };
}
