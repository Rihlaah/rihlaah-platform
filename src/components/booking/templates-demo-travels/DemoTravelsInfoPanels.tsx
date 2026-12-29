'use client';

// Demo Travel checkout template: "Over deze reis" and "Veelgestelde vragen" under step 1.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { useEffect, useState } from 'react';

import DOMPurify from 'dompurify';

import { Icon } from './DemoTravelsIcons';

import type { CustomCheckoutTemplateProps } from '@/components/booking/templates/TemplateRegistry';

type FaqItem = NonNullable<CustomCheckoutTemplateProps['faq']>[number];

// The organizer's HTML is sanitized in the browser (DOMPurify has no DOM on the server), so the
// text shows right after hydration.
function useSanitizedHtml(html: string | null): string {
  const [sanitized, setSanitized] = useState('');
  useEffect(() => {
    setSanitized(html ? DOMPurify.sanitize(html) : '');
  }, [html]);
  return sanitized;
}

function TripInfoTile({ html }: { html: string | null }) {
  const sanitized = useSanitizedHtml(html);
  if (!html) {
    return null;
  }
  return (
    <section className="form-tile" aria-labelledby="tile-about">
      <h2 className="form-tile__title h3" id="tile-about">
        Over deze reis
      </h2>
      <div className="prose" dangerouslySetInnerHTML={{ __html: sanitized }} />
    </section>
  );
}

function FaqTile({ items }: { items: FaqItem[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <section className="form-tile" aria-labelledby="tile-faq">
      <h2 className="form-tile__title h3" id="tile-faq">
        Veelgestelde vragen
      </h2>
      <div className="faq">
        {items.map((item, index) => (
          <details key={item.id ?? item.question ?? index} className="faq__item">
            <summary className="faq__summary">
              <span>{item.question}</span>
              <Icon name="chevron-down" />
            </summary>
            <div className="faq__answer">
              <p>{item.answer || 'Geen antwoord beschikbaar.'}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

export default function DemoTravelsInfoPanels({
  longInfo,
  faq,
}: {
  longInfo: string | null;
  faq: FaqItem[] | null;
}) {
  return (
    <>
      <TripInfoTile html={longInfo} />
      <FaqTile items={(faq ?? []).filter((item) => item.question)} />
    </>
  );
}
