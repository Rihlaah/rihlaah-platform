'use client';

import { useId, useState } from 'react';

import { ChevronDown } from 'lucide-react';

import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';
import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';

import type { CelebrityFaqQuestion } from '@/lib/services/hajj/celebrity-faq';

const QUESTION_TEXT = 'font-bold tracking-[-0.02em] text-[var(--hajj-ink)]';

interface FaqQuestionRowProps {
  item: CelebrityFaqQuestion;
  /** Position in the whole FAQ, from 1: the target of the analytics event. */
  number: number;
  isInitiallyOpen: boolean;
}

// From 768 px every answer is open: question on the left, answer on the right. Below that the
// question is a button that opens and closes its answer. CSS decides which of the two shows, so the
// server renders both layouts right and nothing jumps when the script loads.
export default function FaqQuestionRow({ item, number, isInitiallyOpen }: FaqQuestionRowProps) {
  const answerId = useId();
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  const toggle = () => {
    setIsOpen(!isOpen);
    if (!isOpen) {
      trackHajjEvent('faq_open', { target: `q${number}` });
    }
  };
  return (
    <div className="border-b border-[#E6DCB9] md:flex md:gap-12 md:py-[22px] md:last:border-b-0">
      <h4
        className={`${QUESTION_TEXT} hidden flex-[1_1_280px] text-[22px] leading-[1.25] text-balance md:block`}
      >
        {item.question}
      </h4>
      <h4 className="md:hidden">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={answerId}
          onClick={toggle}
          className={`${FOCUS_RING} ${QUESTION_TEXT} flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 py-4 text-start text-[18px] leading-[1.3]`}
        >
          {item.question}
          <ChevronDown
            aria-hidden="true"
            strokeWidth={3.5}
            className={`h-[18px] w-[18px] shrink-0 text-[#A9862A] ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </h4>
      <div
        id={answerId}
        className={`flex-[2_1_300px] pb-[22px] text-[17px] leading-[1.6] tracking-normal text-[#4A4846] md:block md:pb-0 md:leading-[1.55] md:tracking-[-0.01em] ${isOpen ? '' : 'hidden'}`}
      >
        <p className="max-w-[800px]">
          <AnswerText answer={item.answer} strongText={item.strongText} />
        </p>
      </div>
    </div>
  );
}

function AnswerText({ answer, strongText }: { answer: string; strongText?: string }) {
  if (!strongText) {
    return answer;
  }
  const [before, after] = answer.split(strongText);
  return (
    <>
      {before}
      <strong className="font-bold text-[var(--hajj-ink)]">{strongText}</strong>
      {after}
    </>
  );
}
