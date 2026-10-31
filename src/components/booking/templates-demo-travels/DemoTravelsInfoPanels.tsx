'use client';

// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { type ReactNode, useState } from 'react';

import DOMPurify from 'dompurify';

import { DTS_COLORS, DTS_FONT_SIZES, DTS_HEADING_STYLE } from './DemoTravelsTheme';
import { DemoTravelsCard } from './DemoTravelsUi';

import type { CustomCheckoutTemplateProps } from '@/components/booking/templates/TemplateRegistry';

type FaqItem = NonNullable<CustomCheckoutTemplateProps['faq']>[number];

function Chevron({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

// Card whose title toggles the body. The body mounts only once opened, so
// the sanitizer below never runs during server rendering.
function CollapsibleCard({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <DemoTravelsCard labelledBy={id} spacing="gap-[18px]">
      <h2
        id={id}
        className="m-0"
        style={{ ...DTS_HEADING_STYLE, fontSize: DTS_FONT_SIZES.cardTitle }}
      >
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={`${id}-body`}
          className="flex w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent p-0 text-left"
          style={{ font: 'inherit', color: 'inherit', letterSpacing: 'inherit' }}
          onClick={() => setIsOpen(!isOpen)}
        >
          {title}
          <Chevron isOpen={isOpen} />
        </button>
      </h2>
      {isOpen && <div id={`${id}-body`}>{children}</div>}
    </DemoTravelsCard>
  );
}

// Sanitizes inside its own render: as a child built by the parent, the call
// would run during server rendering even while the card is collapsed, and
// DOMPurify has no DOM to work with on the server.
function SanitizedTripInfo({ html }: { html: string }) {
  return (
    <div
      className="[&_a]:text-[#b8933f] [&_p]:mb-[13.2px]"
      style={{ fontSize: DTS_FONT_SIZES.base }}
      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(html) }}
    />
  );
}

function FaqList({ items }: { items: FaqItem[] }) {
  return (
    <div className="flex flex-col">
      {items.map((item, index) => (
        <details
          key={item.id ?? item.question ?? index}
          className="py-3"
          style={{ borderTop: index === 0 ? 'none' : `1px solid ${DTS_COLORS.divider}` }}
        >
          <summary
            className="cursor-pointer"
            style={{ fontSize: DTS_FONT_SIZES.body, fontWeight: 500 }}
          >
            {item.question}
          </summary>
          <p
            className="mt-2 mb-0"
            style={{ fontSize: DTS_FONT_SIZES.base, color: DTS_COLORS.muted }}
          >
            {item.answer || 'Geen antwoord beschikbaar.'}
          </p>
        </details>
      ))}
    </div>
  );
}

// Optional "Reisinformatie" (the trip's long info HTML, sanitized like the
// other templates do) and "Veelgestelde vragen" cards under step 1.
export default function DemoTravelsInfoPanels({
  longInfo,
  faq,
}: {
  longInfo: string | null;
  faq: FaqItem[] | null;
}) {
  const faqItems = (faq ?? []).filter((item) => item.question);
  return (
    <>
      {longInfo && (
        <CollapsibleCard id="dts-trip-info" title="Reisinformatie">
          <SanitizedTripInfo html={longInfo} />
        </CollapsibleCard>
      )}
      {faqItems.length > 0 && (
        <CollapsibleCard id="dts-faq" title="Veelgestelde vragen">
          <FaqList items={faqItems} />
        </CollapsibleCard>
      )}
    </>
  );
}
