import { describe, expect, it, vi } from 'vitest';

import { pilgrimService } from '@/lib/repositories/pilgrim-repository';

const { updateSpy } = vi.hoisted(() => ({ updateSpy: vi.fn() }));

vi.mock('@/lib/supabase/client', () => {
  const builder: Record<string, unknown> = {};
  builder.update = (payload: unknown) => {
    updateSpy(payload);
    return builder;
  };
  builder.eq = () => builder;
  builder.select = () => builder;
  builder.single = async () => ({ data: { id: 'p1' }, error: null });
  return { supabase: { from: () => builder } };
});

describe('pilgrimService.update (card #735)', () => {
  it('keeps preferred_language but never writes spoken_languages from the organizer form', async () => {
    await pilgrimService.update('p1', {
      preferred_language: 'Arabisch',
      spoken_languages: ['ar'],
    } as never);

    const payload = updateSpy.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.preferred_language).toBe('Arabisch');
    expect(payload).not.toHaveProperty('spoken_languages');
  });
});
