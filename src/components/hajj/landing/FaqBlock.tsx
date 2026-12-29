'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { ChevronDown, ChevronUp } from 'lucide-react';

import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';
import {
  BODY_TEXT,
  FAQ_QUESTION,
  FAQ_TITLE,
  PAGE_CONTAINER,
  SECTION_SPACING,
} from '@/lib/utils/hajj-landing-styles';

import type { HajjFaqItem } from '@/lib/types/hajj';

const ROW_BUTTON =
  'relative z-10 flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-gray-100/50 bg-white p-5 text-start shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] md:p-6 [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:border-0 [[data-hajj-skin=celebrity]_&]:shadow-[0_0_93px_10px_rgba(0,0,0,0.05)] md:[[data-hajj-skin=celebrity]_&]:p-[25px]';
const ANSWER_PANEL =
  'relative -mt-2.5 rounded-b-2xl bg-[var(--hajj-surface-deep)] px-5 pt-[30px] pb-[15px] md:px-10 md:pt-10 md:pb-[25px] [[data-hajj-skin=celebrity]_&]:rounded-b-[20px]';

// Soft white rows (the booking page's cards), an accent chevron, the answer in a cream panel tucked under the row.
// One row open at a time; every row is a button with aria-expanded / aria-controls.
export default function FaqBlock({ items }: { items: HajjFaqItem[] }) {
  const translate = useTranslations('hajj.public.landing');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const toggleRow = (index: number) => {
    const isOpening = openIndex !== index;
    setOpenIndex(isOpening ? index : null);
    if (isOpening) {
      trackHajjEvent('faq_open', { target: `q${index + 1}` });
    }
  };
  if (items.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="faq-title" className={`${PAGE_CONTAINER} ${SECTION_SPACING}`}>
      <h2 id="faq-title" className={FAQ_TITLE}>
        {translate('faqTitle')}
      </h2>
      <div className="mt-10 flex flex-col gap-2.5 md:mt-[70px]">
        {items.map((item, index) => (
          <FaqRow
            key={item.question}
            item={item}
            index={index}
            isOpen={openIndex === index}
            onToggle={() => toggleRow(index)}
          />
        ))}
      </div>
    </section>
  );
}

interface FaqRowProps {
  item: HajjFaqItem;
  index: number;
  isOpen: boolean;
  onToggle: () => void;
}

function FaqRow({ item, index, isOpen, onToggle }: FaqRowProps) {
  const Chevron = isOpen ? ChevronDown : ChevronUp;
  return (
    <div>
      <button
        type="button"
        id={`faq-question-${index}`}
        aria-expanded={isOpen}
        aria-controls={`faq-answer-${index}`}
        onClick={onToggle}
        className={ROW_BUTTON}
      >
        <span dir="auto" className={FAQ_QUESTION}>
          {item.question}
        </span>
        <Chevron
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-[var(--hajj-accent-dark)] [[data-hajj-skin=celebrity]_&]:text-[var(--hajj-accent)]"
          strokeWidth={3.5}
        />
      </button>
      <div
        id={`faq-answer-${index}`}
        role="region"
        aria-labelledby={`faq-question-${index}`}
        hidden={!isOpen}
        dir="auto"
        className={`${ANSWER_PANEL} ${BODY_TEXT}`}
      >
        {item.answer}
      </div>
    </div>
  );
}
