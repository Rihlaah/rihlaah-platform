import { randomInt } from 'node:crypto';

// Card #683: the invisible `website` field. People never fill it; a bot that does gets a normal
// looking 201 with a made-up number, and nothing is stored or mailed.

const NUMBER_RANGE = 10_000;
const NUMBER_DIGITS = 4;

export function isHoneypotFilled(body: unknown): boolean {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const value = (body as { website?: unknown }).website;
  return typeof value === 'string' && value.trim() !== '';
}

export function honeypotRegistrationNumber(seasonSlug: string): string {
  const sequence = String(randomInt(1, NUMBER_RANGE)).padStart(NUMBER_DIGITS, '0');
  return `HAJ-${seasonSlug.toUpperCase()}-${sequence}`;
}
