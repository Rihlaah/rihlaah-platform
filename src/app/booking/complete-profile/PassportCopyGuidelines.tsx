'use client';

// Card #615: how to photograph the passport copy so the Saudi visa platform can read it.
import { useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useAppLocale } from '@/hooks/useAppLocale';

const EXAMPLE_SRC = '/images/booking/paspoortfoto-voorbeeld.webp';
const EXAMPLE_WIDTH = 1400;
const EXAMPLE_HEIGHT = 467;

// The machine-readable lines of a passport start with this mark.
const MACHINE_LINE_MARK = '<<<';

const GUIDELINE_KEYS = [
  'openPassport',
  'machineLines',
  'flat',
  'noGlare',
  'sharp',
  'nothingOver',
  'original',
] as const;

function GuidelineItem({ itemKey }: { itemKey: (typeof GUIDELINE_KEYS)[number] }) {
  const translate = useTranslations('public.completeProfile.guidelines.items');
  const locale = useAppLocale();
  return translate.rich(itemKey, {
    strong: (chunks) => <strong>{chunks}</strong>,
    chevrons: isolateLeftToRight(MACHINE_LINE_MARK, locale),
  });
}

function ExampleImage({ className }: { className?: string }) {
  const translate = useTranslations('public.completeProfile.guidelines');
  return (
    <Image
      src={EXAMPLE_SRC}
      alt={translate('exampleAlt')}
      width={EXAMPLE_WIDTH}
      height={EXAMPLE_HEIGHT}
      loading="lazy"
      unoptimized
      className={className}
    />
  );
}

function EnlargedExample({ onClose }: { onClose: () => void }) {
  const translate = useTranslations('public.completeProfile.guidelines');
  const translateActions = useTranslations('common.actions');
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={translate('enlargedLabel')}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.85)' }}
    >
      <button
        type="button"
        onClick={onClose}
        className="mb-3 self-end rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-900"
      >
        {translateActions('close')}
      </button>
      <div className="max-h-full max-w-full overflow-auto">
        <ExampleImage className="h-auto w-[900px] max-w-none" />
      </div>
    </div>
  );
}

export default function PassportCopyGuidelines() {
  const translate = useTranslations('public.completeProfile.guidelines');
  const [enlarged, setEnlarged] = useState(false);
  return (
    <details
      data-testid="passport-copy-guidelines"
      className="group rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-gray-800"
      open
    >
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-gray-900">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-amber-600">
          <path
            fill="currentColor"
            d="M10 1.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm.9 12.4H9.1V9h1.8v4.9Zm0-6.3H9.1V5.8h1.8v1.8Z"
          />
        </svg>
        {translate('title')}
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="ms-auto h-5 w-5 shrink-0 text-amber-600 transition-transform group-open:rotate-180"
        >
          <path
            fill="currentColor"
            d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z"
          />
        </svg>
      </summary>
      <p className="mt-2">{translate('intro')}</p>
      <button
        type="button"
        onClick={() => setEnlarged(true)}
        aria-label={translate('enlarge')}
        className="mt-3 block w-full cursor-zoom-in"
      >
        <ExampleImage className="h-auto w-full rounded-md" />
      </button>
      <p className="mt-1 text-xs text-gray-500 lg:hidden">{translate('tapToEnlarge')}</p>
      <ul className="mt-3 list-disc space-y-1 ps-5">
        {GUIDELINE_KEYS.map((itemKey) => (
          <li key={itemKey}>
            <GuidelineItem itemKey={itemKey} />
          </li>
        ))}
      </ul>
      {enlarged && <EnlargedExample onClose={() => setEnlarged(false)} />}
    </details>
  );
}
