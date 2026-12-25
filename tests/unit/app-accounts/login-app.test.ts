import { describe, expect, it } from 'vitest';

import { isPlatformLoginRow, type LoginAppRow } from '@/lib/auth/login-app';

describe('isPlatformLoginRow', () => {
  it('allows a row of the Rihlaah login', () => {
    expect(isPlatformLoginRow({ login_app_id: null })).toBe(true);
  });

  it('refuses a row of an app login', () => {
    expect(isPlatformLoginRow({ login_app_id: 'demotravel' })).toBe(false);
  });

  // Card #817: a guard that forgets to select the column must refuse, not allow.
  it('refuses a row whose login_app_id was not selected', () => {
    expect(isPlatformLoginRow({} as LoginAppRow)).toBe(false);
  });
});
