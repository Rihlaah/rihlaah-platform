import { PAGE_CONTAINER, SECTION_SPACING, SECTION_TITLE } from '@/lib/utils/hajj-landing-styles';

import type { HajjSeasonContent } from '@/lib/types/hajj';

export function TrustBlock({ trust }: { trust: HajjSeasonContent['trust'] }) {
  return (
    <section aria-labelledby="trust-title" className={`${PAGE_CONTAINER} ${SECTION_SPACING}`}>
      <h2 id="trust-title" className={SECTION_TITLE}>
        {trust.title}
      </h2>
      <p className="mt-3 max-w-[760px] text-base md:text-lg">{trust.intro}</p>
      <ul className="mt-6 grid gap-4 md:grid-cols-3">
        {trust.items.map((item) => (
          <li key={item.title} className="rounded-[20px] bg-[var(--hajj-surface)] p-5 md:p-6">
            <p className="flex items-start gap-3 text-lg font-bold text-[var(--hajj-ink)]">
              <span
                aria-hidden="true"
                className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--hajj-accent)] text-sm text-[var(--hajj-accent-text)]"
              >
                ✓
              </span>
              {item.title}
            </p>
            <p className="mt-2 text-[15px] leading-snug">{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PriceBlock({ price }: { price: HajjSeasonContent['price'] }) {
  return (
    <section aria-labelledby="price-title" className="bg-[var(--hajj-surface)]">
      <div className={`${PAGE_CONTAINER} ${SECTION_SPACING}`}>
        <h2 id="price-title" className={SECTION_TITLE}>
          {price.title}
        </h2>
        <p className="mt-3 max-w-[760px] text-base leading-relaxed md:text-lg">{price.text}</p>
      </div>
    </section>
  );
}
