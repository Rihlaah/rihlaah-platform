import { NextRequest } from 'next/server';

import { describe, expect, it } from 'vitest';

import { proxy } from '@/proxy';

// NextResponse.next/rewrite({ request }) hands the forwarded request headers
// to Next.js as x-middleware-request-<name> response headers.
const FORWARDED_PREVIEW_HEADER = 'x-middleware-request-x-booking-template-preview';

function requestFor(url: string, headers: Record<string, string> = {}) {
  return new NextRequest(url, { headers: { host: new URL(url).host, ...headers } });
}

// Card #558: ?checkout_template=<key> previews a custom booking 404 template.
describe('proxy — booking template preview header', () => {
  it('forwards the trimmed checkout_template of a booking trip path', async () => {
    const response = await proxy(
      requestFor('https://book.rihlaah.com/acme/no-such-trip?checkout_template=%20demo-travel%20'),
    );

    expect(response.headers.get(FORWARDED_PREVIEW_HEADER)).toBe('demo-travel');
  });

  it('strips a client-sent preview header when the query has no checkout_template', async () => {
    const response = await proxy(
      requestFor('https://book.rihlaah.com/acme/no-such-trip', {
        'x-booking-template-preview': 'demo-travel',
      }),
    );

    expect(response.headers.get(FORWARDED_PREVIEW_HEADER)).toBeNull();
  });

  it('strips an empty checkout_template', async () => {
    const response = await proxy(
      requestFor('https://book.rihlaah.com/acme/no-such-trip?checkout_template=%20'),
    );

    expect(response.headers.get(FORWARDED_PREVIEW_HEADER)).toBeNull();
  });

  it('does not forward the preview outside a booking trip path', async () => {
    const response = await proxy(
      requestFor('https://book.rihlaah.com/booking/success?checkout_template=demo-travel', {
        'x-booking-template-preview': 'demo-travel',
      }),
    );

    expect(response.headers.get(FORWARDED_PREVIEW_HEADER)).toBeNull();
  });
});
