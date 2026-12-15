// Card #605: photo requirements of the Saudi visa portal
// (visa.visitsaudi.com/Home/PhotoSpecifications).
import Image from 'next/image';
import { useTranslations } from 'next-intl';

const GUIDELINE_KEYS = ['item1', 'item2', 'item3', 'item4', 'item5', 'item6'] as const;

/** The visa photo rules with a good and three bad examples. */
export default function PassportPhotoGuidelines() {
  const translate = useTranslations('pilgrims.passportPhoto.guidelines');
  return (
    <details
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
      <Image
        src="/images/pasfoto/voorbeelden.webp"
        alt={translate('exampleAlt')}
        width={1400}
        height={553}
        loading="lazy"
        unoptimized
        className="mt-3 h-auto w-full rounded-md"
      />
      <ul className="mt-3 list-disc space-y-1 ps-5">
        {GUIDELINE_KEYS.map((key) => (
          <li key={key}>{translate(key)}</li>
        ))}
      </ul>
      <p className="mt-3">
        <strong>{translate('tipLabel')}</strong> {translate('tip')}
      </p>
    </details>
  );
}
