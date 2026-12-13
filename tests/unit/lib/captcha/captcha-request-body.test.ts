import { describe, expect, it } from 'vitest';

import { withCaptchaToken } from '@/lib/captcha/captcha-request-body';

describe('withCaptchaToken', () => {
  it('adds captcha_token when there is a token', () => {
    expect(withCaptchaToken({ email: 'a@b.nl' }, 'tok')).toEqual({
      email: 'a@b.nl',
      captcha_token: 'tok',
    });
  });

  it('leaves the body untouched without a token', () => {
    expect(withCaptchaToken({ email: 'a@b.nl' }, null)).toEqual({ email: 'a@b.nl' });
    expect(withCaptchaToken({ email: 'a@b.nl' }, undefined)).toEqual({ email: 'a@b.nl' });
    expect(withCaptchaToken({ email: 'a@b.nl' }, '')).toEqual({ email: 'a@b.nl' });
  });
});
