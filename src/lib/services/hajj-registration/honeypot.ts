import { randomInt } from 'node:crypto';

// Card #683: the invisible `website` field. People never fill it; a bot that does gets a normal
// looking 201 with a made-up number, and nothing is stored or mailed.

const NUMBER_RANGE = 10_000;
const NUMBER_DIGITS = 4;
const YEAR_LENGTH = 4;

export function isHoneypotFilled(body: unknown): boolean {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const value = (body as { website?: unknown }).website;
  return typeof value === 'string' && value.trim() !== '';
}

// Same shape as a real number: HAJ-<year of the season's expected start>-<4 digits>.
export function honeypotRegistrationNumber(expectedStartDate: string): string {
  const year = expectedStartDate.slice(0, YEAR_LENGTH);
  const sequence = String(randomInt(1, NUMBER_RANGE)).padStart(NUMBER_DIGITS, '0');
  return `HAJ-${year}-${sequence}`;
}
