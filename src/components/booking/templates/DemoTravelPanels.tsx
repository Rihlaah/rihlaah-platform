'use client';

import { useState } from 'react';
import Image from 'next/image';

import DOMPurify from 'dompurify';
import { ChevronDown, ChevronUp } from 'lucide-react';

import { DT_CARD_SHADOW, DT_COLORS, DT_GALLERY } from './DemoTravelTheme';

interface FaqItem {
  id?: string;
  question?: string;
  answer?: string;
}

export function InfoPanel({ longInfo }: { longInfo: string | null }) {
  if (!longInfo) {
    return (
      <p className="max-w-3xl text-base leading-relaxed" style={{ color: DT_COLORS.dark }}>
        Geen extra informatie beschikbaar.
      </p>
    );
  }

  return (
    <div
      className="max-w-3xl text-base leading-relaxed"
      style={{ color: DT_COLORS.dark }}
      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(longInfo) }}
    />
  );
}

function GalleryPhoto({ src, index }: { src: string; index: number }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
      <Image
        src={src}
        alt={`Reisfoto ${index + 1}`}
        fill
        sizes="(max-width: 768px) 50vw, 33vw"
        className="object-cover"
      />
    </div>
  );
}

export function PhotosPanel() {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
      {DT_GALLERY.map((src, index) => (
        <GalleryPhoto key={src} src={src} index={index} />
      ))}
    </div>
  );
}

// Reference FAQ item (card #238): a white 10px-radius card (20px padding,
// 25px on desktop, loop-card shadow) with the 18px / 700 question (24px on
// desktop) and a gold chevron that points UP while closed and DOWN while
// open -- exactly as the reference site has it. The answer is a creamDeep
// block tucked 10px behind the card with 20px bottom corners; items open
// independently of each other.
function FaqAnswer({ answer, isOpen }: { answer?: string; isOpen: boolean }) {
  if (!isOpen) {
    return null;
  }
  return (
    <div
      className="-mt-[10px] rounded-b-[20px] px-5 pt-[30px] pb-[15px] md:px-10 md:pt-10 md:pb-[25px]"
      style={{ backgroundColor: DT_COLORS.creamDeep }}
    >
      <p
        className="text-[16px] leading-[24px] whitespace-pre-line md:text-[18px] md:leading-[27px]"
        style={{ color: DT_COLORS.muted }}
      >
        {answer || 'Geen antwoord beschikbaar.'}
      </p>
    </div>
  );
}

function FaqCard({ item }: { item: FaqItem }) {
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? ChevronDown : ChevronUp;
  return (
    <div>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        className="relative z-10 flex w-full items-center justify-between gap-[10px] rounded-[10px] bg-white p-5 text-left md:p-[25px]"
        style={{ boxShadow: DT_CARD_SHADOW }}
      >
        <span
          className="text-[18px] leading-[1.1] font-bold tracking-[-0.02em] md:text-[24px]"
          style={{ color: DT_COLORS.dark }}
        >
          {item.question || 'Vraag'}
        </span>
        <Chevron
          className="h-[17px] w-[15px] shrink-0"
          strokeWidth={3}
          style={{ color: DT_COLORS.gold }}
        />
      </button>
      <FaqAnswer answer={item.answer} isOpen={isOpen} />
    </div>
  );
}

// The reference list starts 47px under the heading row on mobile and 70px on
// desktop, with 10px between the cards.
function FaqList({ items }: { items: FaqItem[] }) {
  if (items.length === 0) {
    return (
      <p
        className="mt-[47px] text-[16px] leading-[24px] md:mt-[70px] md:text-[18px] md:leading-[27px]"
        style={{ color: DT_COLORS.muted }}
      >
        Geen veelgestelde vragen beschikbaar.
      </p>
    );
  }
  return (
    <div className="mt-[47px] flex flex-col gap-[10px] md:mt-[70px]">
      {items.map((item, index) => (
        <FaqCard key={item.id ?? `${index}-${item.question ?? ''}`} item={item} />
      ))}
    </div>
  );
}

// Reference FAQ tab: the h3 token as heading -- 25px / 500 on mobile, 38px
// on desktop (card #238).
export function FaqPanel({ faq }: { faq?: FaqItem[] }) {
  return (
    <section>
      <h2
        className="text-[25px] leading-[1.1] font-medium md:text-[38px]"
        style={{ color: DT_COLORS.dark }}
      >
        Veelgestelde vragen
      </h2>
      <FaqList items={faq ?? []} />
    </section>
  );
}
