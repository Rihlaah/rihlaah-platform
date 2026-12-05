import { PAGE_CONTAINER, SECTION_SPACING, SECTION_TITLE } from '@/lib/utils/hajj-landing-styles';

import type { HajjFaqItem } from '@/lib/types/hajj';

export default function FaqBlock({ items }: { items: HajjFaqItem[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="faq-title" className={`${PAGE_CONTAINER} ${SECTION_SPACING}`}>
      <h2 id="faq-title" className={SECTION_TITLE}>
        Veelgestelde vragen
      </h2>
      <div className="mt-6 max-w-[860px] divide-y divide-[var(--hajj-line)] border-y border-[var(--hajj-line)]">
        {items.map((item) => (
          <details key={item.question} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-bold text-[var(--hajj-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] [&::-webkit-details-marker]:hidden">
              {item.question}
              <span
                aria-hidden="true"
                className="text-2xl transition-transform group-open:rotate-45 motion-reduce:transition-none"
              >
                +
              </span>
            </summary>
            <p className="pb-4 text-base leading-relaxed">{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
