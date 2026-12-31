import { describe, expect, it } from 'vitest';

import { documentRequirementOf } from '@/lib/services/hajj/document-requirement';

// Card #861: a photo of the public registration is never required.

describe('documentRequirementOf', () => {
  it.each(['required', 'optional'] as const)('reads a stored %s as optional', (stored) => {
    expect(documentRequirementOf(stored)).toBe('optional');
  });

  it('keeps hidden', () => {
    expect(documentRequirementOf('hidden')).toBe('hidden');
  });
});
