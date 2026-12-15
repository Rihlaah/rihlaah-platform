import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NUSUK_BACKGROUND_WARNING, NUSUK_PDF_MESSAGE } from '@/lib/hajj-photo/nusuk-photo-rules';
import CropNudgeButtons from '@/components/hajj/photo-tool/CropNudgeButtons';
import PassportCropStep from '@/components/hajj/photo-tool/PassportCropStep';
import PhotoChooseStep from '@/components/hajj/photo-tool/PhotoChooseStep';
import PhotoReviewStep from '@/components/hajj/photo-tool/PhotoReviewStep';
import PhotoToolSteps from '@/components/hajj/photo-tool/PhotoToolSteps';
import { HajjCopyProvider } from '@/components/hajj/shell/HajjCopy';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { NusukPhotoResult } from '@/lib/hajj-photo/build-nusuk-result';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

// Card #703: the Nusuk photo tool in English and Arabic, and the Celebrity Hajj voice that stays Dutch.

vi.mock('@/hooks/hajj-photo/usePassportCropHandlers', () => ({
  usePassportCropHandlers: () => ({ stage: { current: null }, onMove: vi.fn(), onCorner: vi.fn() }),
}));

const RESULT: NusukPhotoResult = {
  file: new File([new Uint8Array(2048)], 'crop.png', { type: 'image/png' }),
  width: 480,
  height: 640,
  previewUrl: 'blob:preview',
  backgroundWarning: NUSUK_BACKGROUND_WARNING,
};

const SOURCE = {
  objectUrl: 'blob:photo',
  dimensions: { width: 800, height: 1000 },
  image: {},
} as unknown as PassportPhotoSource;

const TEXTS: Record<EnabledLocale, Record<string, string>> = {
  nl: {
    pick: 'Foto kiezen',
    selfie: 'Selfie maken',
    help: 'Kies een foto van uzelf. JPG, PNG of HEIC, minimaal 480 x 640 pixels.',
    use: 'Deze foto gebruiken',
    summary: '480 × 640 px · 2 kB · PNG',
    warning: NUSUK_BACKGROUND_WARNING,
    rules: 'Precies 480 x 640 pixels',
    steps: 'Stap 1 van 4 · Foto kiezen',
    corner: 'Hoek linksboven verslepen',
    move: 'Foto naar links',
  },
  en: {
    pick: 'Choose photo',
    selfie: 'Take a selfie',
    help: 'Choose a photo of yourself. JPG, PNG or HEIC, at least 480 x 640 pixels.',
    use: 'Use this photo',
    summary: '480 × 640 px · 2 kB · PNG',
    warning: 'Your background does not look white or plain; Nusuk may refuse the photo.',
    rules: 'Exactly 480 x 640 pixels',
    steps: 'Step 1 of 4 · Choose photo',
    corner: 'Drag the top left corner',
    move: 'Photo to the left',
  },
  ar: {
    pick: 'اختيار الصورة',
    selfie: 'التقاط صورة سيلفي',
    help: 'اختر صورة لنفسك. بصيغة JPG أو PNG أو HEIC، بحجم لا يقل عن ⁨480 x 640⁩ بكسل.',
    use: 'استخدام هذه الصورة',
    summary: '⁨480 × 640⁩ بكسل · 2 كيلوبايت · PNG',
    warning: '',
    rules: 'بالضبط ⁨480 x 640⁩ بكسل',
    steps: 'الخطوة 1 من 4 · اختيار الصورة',
    corner: 'سحب الزاوية العلوية اليسرى',
    move: 'تحريك الصورة إلى اليسار',
  },
};

function textsOf(locale: EnabledLocale) {
  return TEXTS[locale] ?? {};
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('choose a photo', () => {
  it.each(['nl', 'en', 'ar'] as const)(
    '%s: writes the help, the buttons and the guidance',
    async (locale) => {
      render(<PhotoChooseStep kind="pasfoto" error={null} isBusy={false} onPick={vi.fn()} />, {
        wrapper: await intlWrapper(locale),
      });
      const texts = textsOf(locale);

      expect(screen.getByText(texts.help ?? '')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: texts.pick ?? '' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: texts.selfie ?? '' })).toBeInTheDocument();
      expect(screen.getAllByRole('listitem')).toHaveLength(3);
    },
  );

  it.each([
    ['en', 'Remove the file: this file type is not supported.'],
    ['ar', 'ملف PDF غير مقبول'],
  ] as const)(
    '%s: shows a Nusuk refusal in the language of the visitor and passes other text through',
    async (locale, other) => {
      const { rerender } = render(
        <PhotoChooseStep
          kind="passport"
          error={NUSUK_PDF_MESSAGE}
          isBusy={false}
          onPick={vi.fn()}
        />,
        { wrapper: await intlWrapper(locale) },
      );
      expect(screen.getByRole('alert')).not.toHaveTextContent(NUSUK_PDF_MESSAGE);
      expect(screen.getByRole('alert')).toHaveTextContent(/PDF/);

      rerender(<PhotoChooseStep kind="passport" error={other} isBusy={false} onPick={vi.fn()} />);
      expect(screen.getByRole('alert')).toHaveTextContent(other);
    },
  );

  it('keeps the Celebrity Hajj voice for Dutch and the catalog for English', async () => {
    const view = render(
      <HajjCopyProvider informal>
        <PhotoChooseStep kind="pasfoto" error={null} isBusy={false} onPick={vi.fn()} />
      </HajjCopyProvider>,
      { wrapper: await intlWrapper('nl') },
    );
    expect(
      screen.getByText('Kies een foto van jezelf. JPG, PNG of HEIC, minimaal 480 x 640 pixels.'),
    ).toBeInTheDocument();
    view.unmount();

    render(
      <HajjCopyProvider informal>
        <PhotoChooseStep kind="pasfoto" error={null} isBusy={false} onPick={vi.fn()} />
      </HajjCopyProvider>,
      { wrapper: await intlWrapper('en') },
    );
    expect(screen.getByText(TEXTS.en?.help ?? '')).toBeInTheDocument();
  });
});

describe('review', () => {
  it.each(['nl', 'en', 'ar'] as const)(
    '%s: writes the result line, the checklist and the warning',
    async (locale) => {
      render(
        <PhotoReviewStep
          kind="pasfoto"
          result={RESULT}
          fileName="nusuk-pasfoto.png"
          showDownload
          isUsing={false}
          onUse={vi.fn()}
          onBack={vi.fn()}
          onStartOver={vi.fn()}
        />,
        { wrapper: await intlWrapper(locale) },
      );
      const texts = textsOf(locale);

      expect(screen.getByTestId('photo-summary')).toHaveTextContent(texts.summary ?? '');
      expect(screen.getByRole('button', { name: texts.use ?? '' })).toBeInTheDocument();
      expect(screen.getByText(texts.rules ?? '')).toBeInTheDocument();
      const warning = screen.getByTestId('background-warning');
      if (locale === 'ar') {
        expect(warning).not.toHaveTextContent(NUSUK_BACKGROUND_WARNING);
      } else {
        expect(warning).toHaveTextContent(texts.warning ?? '');
      }
    },
  );

  it('keeps the file name left to right inside Arabic text', async () => {
    render(
      <PhotoReviewStep
        kind="pasfoto"
        result={RESULT}
        fileName="nusuk-pasfoto.png"
        showDownload
        isUsing={false}
        onBack={vi.fn()}
        onStartOver={vi.fn()}
      />,
      { wrapper: await intlWrapper('ar') },
    );

    expect(screen.getByText(/الملف:/).textContent).toBe('الملف: ⁨nusuk-pasfoto.png⁩');
  });
});

describe('steps and crop', () => {
  it.each(['nl', 'en', 'ar'] as const)('%s: writes the compact step line', async (locale) => {
    render(<PhotoToolSteps current="choose" />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByText(textsOf(locale).steps ?? '')).toBeInTheDocument();
  });

  it.each(['nl', 'en', 'ar'] as const)(
    '%s: labels the corner handles and the arrow pad',
    async (locale) => {
      render(
        <PassportCropStep
          source={SOURCE}
          rect={{ x: 0, y: 0, width: 800, height: 1000 }}
          onRectChange={vi.fn()}
          onRotate={vi.fn()}
          onReset={vi.fn()}
        />,
        { wrapper: await intlWrapper(locale) },
      );

      expect(
        screen.getByRole('button', { name: textsOf(locale).corner ?? '' }),
      ).toBeInTheDocument();
    },
  );

  it.each(['nl', 'en', 'ar'] as const)('%s: keeps the arrow pad left to right', async (locale) => {
    render(<CropNudgeButtons onMove={vi.fn()} onZoom={vi.fn()} />, {
      wrapper: await intlWrapper(locale),
    });

    const pad = screen.getByRole('group');
    expect(pad).toHaveAttribute('dir', 'ltr');
    expect(within(pad).getByRole('button', { name: textsOf(locale).move ?? '' })).toHaveTextContent(
      '←',
    );
  });
});
