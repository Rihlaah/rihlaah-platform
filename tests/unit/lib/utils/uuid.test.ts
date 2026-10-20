import { describe, expect, it } from 'vitest';

import { isUuid } from '@/lib/utils/uuid';

describe('isUuid', () => {
  it('accepts canonical uuids in either case', () => {
    expect(isUuid('00000000-0000-0000-0000-000000000000')).toBe(true);
    expect(isUuid('3F2504E0-4F89-41D3-9A0C-0305E82C3301')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(isUuid('')).toBe(false);
    expect(isUuid(undefined)).toBe(false);
    expect(isUuid('00000000-0000-0000-0000-00000000000')).toBe(false);
  });
});
