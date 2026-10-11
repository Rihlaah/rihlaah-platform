import { describe, expect, it } from 'vitest';

import { adminAreaRedirects } from '@/lib/auth/admin-app-redirect';

describe('adminAreaRedirects', () => {
  it('sends the whole retired admin area to the admin app dashboard', () => {
    expect(adminAreaRedirects('https://admin.rihlaah.com')).toEqual([
      {
        source: '/dashboard/admin/:path*',
        destination: 'https://admin.rihlaah.com/dashboard',
        permanent: false,
      },
    ]);
  });

  it('ignores a trailing slash on the admin app URL', () => {
    const [redirect] = adminAreaRedirects('https://admin.rihlaah.com/');

    expect(redirect.destination).toBe('https://admin.rihlaah.com/dashboard');
  });

  it.each([undefined, '', '   '])('falls back to /dashboard when the URL is %j', (adminAppUrl) => {
    const [redirect] = adminAreaRedirects(adminAppUrl);

    expect(redirect.destination).toBe('/dashboard');
  });
});
