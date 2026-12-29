import { describe, expect, it } from 'vitest';

import { isPdfFile, loadNusukSource } from '@/lib/hajj-photo/load-nusuk-source';

describe('loadNusukSource', () => {
  it.each([
    new File(['%PDF-1.7'], 'paspoort.pdf', { type: 'application/pdf' }),
    new File(['%PDF-1.7'], 'SCAN.PDF', { type: '' }),
  ])('refuses a PDF with the Nusuk message', async (file) => {
    expect(isPdfFile(file)).toBe(true);
    await expect(loadNusukSource(file, 'passport')).resolves.toEqual({
      source: null,
      error: 'Een pdf werkt niet bij Nusuk. Maak een foto van je paspoort.',
    });
  });

  it('does not take a JPEG for a PDF', () => {
    expect(isPdfFile(new File(['x'], 'foto.jpg', { type: 'image/jpeg' }))).toBe(false);
  });
});
