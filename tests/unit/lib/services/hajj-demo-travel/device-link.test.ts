import { describe, expect, it } from 'vitest';

import { progressCode, progressFromHash } from '@/lib/services/hajj-demo-travel/device-link';
import { hajjProgressLinkSchema } from '@/lib/validations/hajj-mail-request.schema';

const STEPS = [
  { key: 'aanmelden', number: 1 },
  { key: 'documenten', number: 2 },
  { key: 'account', number: 3 },
] as never;
const EMPTY = { current: 'aanmelden', done: {} } as never;

describe('the link for another device', () => {
  it('brings the open step and the finished steps to the other device', () => {
    const code = progressCode(STEPS, {
      current: 'account',
      done: { aanmelden: true, documenten: true },
    } as never);

    expect(code).toBe('3.1-2');
    expect(hajjProgressLinkSchema.safeParse({ email: 'a@b.nl', progress: code }).success).toBe(
      true,
    );
    const { progress, isFromHash } = progressFromHash(`#verder=${code}`, STEPS, EMPTY);
    expect(isFromHash).toBe(true);
    expect(progress).toMatchObject({
      current: 'account',
      done: { aanmelden: true, documenten: true },
    });
  });

  it('accepts a link without finished steps', () => {
    expect(progressCode(STEPS, EMPTY)).toBe('1.');
    expect(hajjProgressLinkSchema.safeParse({ email: 'a@b.nl', progress: '1.' }).success).toBe(
      true,
    );
  });

  it('ignores any other hash', () => {
    expect(progressFromHash('#verder=x', STEPS, EMPTY)).toEqual({
      progress: EMPTY,
      isFromHash: false,
    });
  });
});
