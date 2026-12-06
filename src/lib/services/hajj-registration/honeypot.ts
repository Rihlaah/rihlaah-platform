import { randomInt } from 'node:crypto';

// Card #683: the invisible `website` field. People never fill it; a bot that does gets a normal
// looking 201 with a made-up number, and nothing is stored or mailed.

const NUMBER_RANGE = 10_000;
const NUMBER_DIGITS = 4;
const YEAR_LENGTH = 4;
const MONTH_START = 5;
const MONTH_END = 7;

export function isHoneypotFilled(body: unknown): boolean {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const value = (body as { website?: unknown }).website;
  return typeof value === 'string' && value.trim() !== '';
}

// Same shape as a real number: HAJ-<year>-<month of the season's expected start>-<4 digits>.
export function honeypotRegistrationNumber(expectedStartDate: string): string {
  const year = expectedStartDate.slice(0, YEAR_LENGTH);
  const month = expectedStartDate.slice(MONTH_START, MONTH_END);
  const sequence = String(randomInt(1, NUMBER_RANGE)).padStart(NUMBER_DIGITS, '0');
  return `HAJ-${year}-${month}-${sequence}`;
}
