import { describe, expect, it, vi } from 'vitest';

import { pilgrimService } from '@/lib/repositories/pilgrim-repository';

const { updateSpy, stored } = vi.hoisted(() => ({
  updateSpy: vi.fn(),
  stored: { row: { id: 'p1' } as Record<string, unknown> },
}));

vi.mock('@/lib/supabase/client', () => {
  const builder: Record<string, unknown> = {};
  builder.update = (payload: unknown) => {
    updateSpy(payload);
    return builder;
  };
  builder.eq = () => builder;
  builder.select = () => builder;
  builder.single = async () => ({ data: stored.row, error: null });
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

describe('pilgrimService.setMainSpokenLanguage (card #735 findings)', () => {
  it('moves the chosen language to the front of the stored list and keeps the rest', async () => {
    updateSpy.mockClear();
    stored.row = { id: 'p1', spoken_languages: ['nl', 'ar', 'sw'] };
    await pilgrimService.setMainSpokenLanguage('p1', 'sw');
    expect(updateSpy).toHaveBeenCalledWith({ spoken_languages: ['sw', 'nl', 'ar'] });
  });

  it('adds the language in front when the pilgrim did not choose it yet', async () => {
    updateSpy.mockClear();
    stored.row = { id: 'p1', spoken_languages: [] };
    await pilgrimService.setMainSpokenLanguage('p1', 'ary');
    expect(updateSpy).toHaveBeenCalledWith({ spoken_languages: ['ary'] });
  });
});
