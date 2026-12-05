/* eslint-disable no-magic-numbers -- boundaries and scores are the test data */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  evaluatePassword,
  type PasswordContext,
  type PasswordProblem,
} from '@/lib/auth-policy/password-policy';
import { loadPasswordPolicy } from '@/lib/auth-policy/password-policy-loader';

const VECTORS_PATH = path.resolve(
  process.cwd(),
  'src/lib/auth-policy/password-policy.vectors.json',
);
const PINNED_SHA256 = '4f9b026f2831e95a3b0679717bd7d2ef83c3588929d3756542de90d65a6e492c';

interface Vector {
  id: string;
  password: string;
  context: PasswordContext;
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

  it('lists at least 40 vectors for the web', () => {
    expect(webVectors.length).toBeGreaterThanOrEqual(40);
  });
});

describe('password policy against the shared vectors', () => {
  beforeAll(async () => {
    await loadPasswordPolicy();
  });

  it.each(webVectors.map((vector) => [vector.id, vector] as const))('%s', (_id, vector) => {
    const verdict = evaluatePassword(vector.password, vector.context);
    expect(verdict.ok).toBe(vector.ok);
    expect(new Set(verdict.problems)).toEqual(new Set(vector.problems));
    expect(verdict.problems).toEqual(vector.problems);
  });
});
