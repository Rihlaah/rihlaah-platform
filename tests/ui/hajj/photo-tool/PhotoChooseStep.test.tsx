import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NUSUK_PDF_MESSAGE } from '@/lib/hajj-photo/nusuk-photo-rules';
import PhotoChooseStep from '@/components/hajj/photo-tool/PhotoChooseStep';
import { PhotoSubjectProvider } from '@/components/hajj/photo-tool/PhotoSubject';
import { HajjCopyProvider } from '@/components/hajj/shell/HajjCopy';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #683 finding 2026-12-11: "Selfie maken" and "Foto maken met camera" only on a phone or
// tablet. On a computer with a mouse (a fine pointer) the camera button is hidden by CSS.

describe('PhotoChooseStep camera button', () => {
  it.each([
    ['pasfoto', 'Selfie maken'],
    ['passport', 'Foto maken met camera'],
  ] as const)('%s: the camera button is hidden for a fine pointer', async (kind, label) => {
    render(<PhotoChooseStep kind={kind} error={null} isBusy={false} onPick={vi.fn()} />, {
      wrapper: await intlWrapper('nl'),
    });

    expect(screen.getByRole('button', { name: label })).toHaveClass(
      '[@media(pointer:fine)]:hidden',
    );
    expect(screen.getByRole('button', { name: 'Foto kiezen' })).not.toHaveClass(
      '[@media(pointer:fine)]:hidden',
    );
  });
});

describe('PhotoChooseStep for a co-traveller', () => {
  async function renderFor(kind: 'pasfoto' | 'passport', locale: 'nl' | 'en' | 'ar' = 'nl') {
    render(
      <HajjCopyProvider informal>
        <PhotoSubjectProvider value="traveller">
          <PhotoChooseStep kind={kind} error={NUSUK_PDF_MESSAGE} isBusy={false} onPick={vi.fn()} />
        </PhotoSubjectProvider>
      </HajjCopyProvider>,
      { wrapper: await intlWrapper(locale) },
    );
  }

  it.each([
    ['nl', /een foto van deze reiziger/],
    ['en', /a photo of this traveller/],
    ['ar', /صورة لهذا المسافر/],
  ] as const)('%s: asks for a photo of that person', async (locale, text) => {
    await renderFor('pasfoto', locale);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('asks for the passport of that person, also in the refusal of a PDF', async () => {
    await renderFor('passport');
    expect(screen.getByText(/het paspoort van deze reiziger\. Een pdf/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Maak een foto van het paspoort.');
    expect(document.body).not.toHaveTextContent(/\b(?:uw|je)\b/);
  });

  it('opens the camera at the back: somebody else is in the picture', async () => {
    await renderFor('pasfoto');
    expect(screen.getByRole('button', { name: 'Foto maken met camera' })).toBeInTheDocument();
    expect(screen.getByTestId('photo-camera-pasfoto')).toHaveAttribute('capture', 'environment');
  });
});
