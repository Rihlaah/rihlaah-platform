'use client';

import { useState } from 'react';
import Image from 'next/image';

import DOMPurify from 'dompurify';
import { ChevronDown } from 'lucide-react';

import { DT_COLORS, DT_GALLERY } from './DemoTravelTheme';

interface FaqItem {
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

function FaqAnswer({ answer, isOpen }: { answer?: string; isOpen: boolean }) {
  if (!isOpen) {
    return null;
  }
  return (
    <p className="mt-3 text-sm opacity-80" style={{ color: DT_COLORS.dark }}>
      {answer || 'Geen antwoord beschikbaar.'}
    </p>
  );
}

function FaqCard({
  item,
  isOpen,
  onToggle,
}: {
  item: FaqItem;
  isOpen: boolean;
  onToggle: () => void;
}) {
  // Same loop-item card treatment as the room/extras cards (spec §8.2).
  return (
    <div
      className="rounded-[10px] bg-white p-4"
      style={{ boxShadow: '0px 0px 93px 10px rgba(0,0,0,0.051)' }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-4 text-left"
        aria-expanded={isOpen}
      >
        <span className="font-bold" style={{ color: DT_COLORS.dark }}>
          {item.question || 'Vraag'}
        </span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          style={{ color: DT_COLORS.dark }}
        />
      </button>
      <FaqAnswer answer={item.answer} isOpen={isOpen} />
    </div>
  );
}

export function FaqPanel({ faq }: { faq?: FaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (!faq || faq.length === 0) {
    return <p style={{ color: DT_COLORS.dark }}>Geen veelgestelde vragen beschikbaar.</p>;
  }

  return (
    <div className="space-y-3">
      {faq.map((item, index) => (
        <FaqCard
          key={item.question ?? index}
          item={item}
          isOpen={openIndex === index}
          onToggle={() => setOpenIndex(openIndex === index ? null : index)}
        />
      ))}
    </div>
  );
}
