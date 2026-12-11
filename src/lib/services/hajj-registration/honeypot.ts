import { randomInt } from 'node:crypto';

// Card #683: the invisible `website` field. People never fill it; a bot that does gets a normal
// looking 201 with a made-up number, and nothing is stored or mailed.

const SEQUENCE_MIN = 100;
const SEQUENCE_LIMIT = 100_000;
const SEQUENCE_DIGITS = 5;
const YEAR_LENGTH = 4;

export function isHoneypotFilled(body: unknown): boolean {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const value = (body as { website?: unknown }).website;
  return typeof value === 'string' && value.trim() !== '';
}

// Same shape as a real number: HAJJ-<year of the season's expected start>-<5 digits>.
export function honeypotRegistrationNumber(expectedStartDate: string): string {
  const year = expectedStartDate.slice(0, YEAR_LENGTH);
  const sequence = String(randomInt(SEQUENCE_MIN, SEQUENCE_LIMIT)).padStart(SEQUENCE_DIGITS, '0');
  return `HAJJ-${year}-${sequence}`;
}
