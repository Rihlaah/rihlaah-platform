import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isOwnStorageUrl, loadInvoiceLogo } from '@/lib/services/invoice/invoice-pdf-logo';

vi.mock('server-only', () => ({}));

const PROJECT_URL = 'https://project.supabase.co';
const LOGO_URL = `${PROJECT_URL}/storage/v1/object/public/branding/logo.png`;
const PNG_BYTES = Uint8Array.from(Buffer.from('89504e470d0a1a0a', 'hex'));

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', PROJECT_URL);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('loadInvoiceLogo', () => {
  it('reads a PNG logo from the project storage', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(PNG_BYTES)));

    const logo = await loadInvoiceLogo(LOGO_URL);

    expect(logo?.format).toBe('PNG');
  });

  it('never fetches a URL outside the project storage', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(isOwnStorageUrl('https://evil.example/logo.png')).toBe(false);
    expect(await loadInvoiceLogo('https://evil.example/logo.png')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to no logo for an unknown format or a failed fetch', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<svg/>')));
    expect(await loadInvoiceLogo(LOGO_URL)).toBeNull();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await loadInvoiceLogo(LOGO_URL)).toBeNull();
  });
});
