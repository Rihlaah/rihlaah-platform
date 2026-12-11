/* eslint-disable no-magic-numbers -- boundaries and scores are the test data */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { evaluatePassword, type PasswordProblem } from '@/lib/auth-policy/password-policy';

const VECTORS_PATH = path.resolve(
  process.cwd(),
  'src/lib/auth-policy/password-policy.vectors.json',
);
const PINNED_SHA256 = '0f2977a0128a51d57f19ee6ecff758eeabab8f5ebad97c2bc7c26cf7ba21f7df';

interface Vector {
  id: string;
  password: string;
  context: Record<string, never>;
  platforms: string[];
  ok: boolean;
  problems: PasswordProblem[];
}

const rawFile = readFileSync(VECTORS_PATH);
const vectors = (JSON.parse(rawFile.toString('utf8')) as { vectors: Vector[] }).vectors;
const webVectors = vectors.filter((vector) => vector.platforms.includes('web'));

describe('password policy vectors file', () => {
  it('is the backend file byte for byte (SHA-256 pin)', () => {
    expect(createHash('sha256').update(rawFile).digest('hex')).toBe(PINNED_SHA256);
  });

  it('lists at least 20 vectors for the web', () => {
    expect(webVectors.length).toBeGreaterThanOrEqual(20);
  });
});

describe('password policy against the shared vectors', () => {
  it.each(webVectors.map((vector) => [vector.id, vector] as const))('%s', (_id, vector) => {
    const verdict = evaluatePassword(vector.password);
    expect(verdict.ok).toBe(vector.ok);
    expect(new Set(verdict.problems)).toEqual(new Set(vector.problems));
    expect(verdict.problems).toEqual(vector.problems);
  });
});
