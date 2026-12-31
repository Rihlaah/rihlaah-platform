import { describe, expect, it } from 'vitest';

import { isNonProductionDatabase } from '@/lib/supabase/non-production-database';

describe('isNonProductionDatabase', () => {
  it.each([
    'https://xrbciziqiuxjadendhdg.supabase.co',
    'https://XRBCIZIQIUXJADENDHDG.supabase.co/',
    'https://wuvoglhagtozifrocfwy.supabase.co',
    'http://127.0.0.1:54321',
    'http://localhost:54321',
    'http://kong:8000',
  ])('accepts %s', (url) => {
    expect(isNonProductionDatabase(url)).toBe(true);
  });

  it.each([
    ['production', 'https://wtukjbzgkimqfrotrneg.supabase.co'],
    ['an unknown project', 'https://other.supabase.co'],
    ['a host that starts with a known one', 'https://xrbciziqiuxjadendhdg.supabase.co.example.com'],
    ['a host that starts with a known ref', 'https://xrbciziqiuxjadendhdg.example.com'],
    ['a host that starts with localhost', 'https://localhost.example.com'],
    ['a known host in the user part', 'https://localhost@wtukjbzgkimqfrotrneg.supabase.co'],
    ['a known host in the path', 'https://other.supabase.co/xrbciziqiuxjadendhdg.supabase.co'],
    ['an address without a scheme', 'xrbciziqiuxjadendhdg.supabase.co'],
    ['an empty address', ''],
    ['no address', undefined],
  ])('refuses %s', (_label, url) => {
    expect(isNonProductionDatabase(url)).toBe(false);
  });
});
