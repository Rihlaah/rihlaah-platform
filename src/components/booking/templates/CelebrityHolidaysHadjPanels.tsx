'use client';

import { useState } from 'react';
import Image from 'next/image';

import DOMPurify from 'dompurify';
import { ChevronDown, ChevronUp } from 'lucide-react';

import { CHH_CARD_SHADOW, CHH_COLORS, CHH_GALLERY } from './CelebrityHolidaysHadjTheme';

interface FaqItem {
  id?: string;
  question?: string;
  answer?: string;
  category?: string;
}

const ALL_CATEGORIES = 'Alle';

function faqCategories(items: FaqItem[]): string[] {
  const categories = items
    .map((item) => item.category?.trim())
    .filter((category): category is string => !!category);
  // The live site lists its FAQ groups alphabetically (card #757).
  return Array.from(new Set(categories)).sort((first, second) => first.localeCompare(second, 'nl'));
}

// The live list: 18px / 27px lines with no space between items, bullets 40px in (card #757).
const INFO_TEXT_CLASS =
  'text-[18px] leading-[27px] [&_li]:m-0 [&_p]:m-0 [&_ul]:m-0 [&_ul]:pl-10 [&>ul]:list-disc [&_ul_ul]:list-[circle]';

export function InfoPanel({ longInfo }: { longInfo: string | null }) {
  if (!longInfo) {
    return (
      <p className="max-w-3xl text-base leading-relaxed" style={{ color: CHH_COLORS.dark }}>
        Geen extra informatie beschikbaar.
      </p>
    );
  }

  return (
    <div
      className={INFO_TEXT_CLASS}
      style={{ color: CHH_COLORS.dark }}
      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(longInfo) }}
    />
  );
}

function GalleryPhoto({ src, index }: { src: string; index: number }) {
  return (
    <div className="relative aspect-[3/2] overflow-hidden rounded-[20px]">
      <Image
        src={src}
        alt={`Reisfoto ${index + 1}`}
        fill
        sizes="(max-width: 767px) 50vw, (max-width: 1024px) 33vw, 25vw"
        className="object-cover"
      />
    </div>
  );
}

// The live tab: the trip name as the h3 token (25px mobile, 30px tablet, 38px desktop) above a
// grid of 2 / 3 / 4 columns (10px gaps, 20px from 1025px) with 3:2 pictures (card #757).
// The trip's gallery photos; a trip without any shows the curated photos.
export function PhotosPanel({ imageUrls, tripName }: { imageUrls?: string[]; tripName?: string }) {
  const photos = imageUrls && imageUrls.length > 0 ? imageUrls : CHH_GALLERY;
  return (
    <section className="flex flex-col gap-5">
      {tripName && (
        <h3
          className="text-[25px] leading-[1.1] font-medium min-[1025px]:text-[38px] md:text-[30px]"
          style={{ color: CHH_COLORS.dark }}
        >
          {tripName}
        </h3>
      )}
      <div className="grid grid-cols-2 gap-[10px] min-[1025px]:grid-cols-4 min-[1025px]:gap-5 md:grid-cols-3">
        {photos.map((src, index) => (
          <GalleryPhoto key={src} src={src} index={index} />
        ))}
      </div>
    </section>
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
      style={{ backgroundColor: CHH_COLORS.creamDeep }}
    >
      <p
        className="text-[16px] leading-[24px] whitespace-pre-line md:text-[18px] md:leading-[27px]"
        style={{ color: CHH_COLORS.muted }}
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
        style={{ boxShadow: CHH_CARD_SHADOW }}
      >
        <span
          className="text-[18px] leading-[1.1] font-bold tracking-[-0.02em] md:text-[24px]"
          style={{ color: CHH_COLORS.dark }}
        >
          {item.question || 'Vraag'}
        </span>
        <Chevron
          className="h-[17px] w-[15px] shrink-0"
          strokeWidth={3}
          style={{ color: CHH_COLORS.gold }}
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
        style={{ color: CHH_COLORS.muted }}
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

// Reference category filter (card #238), shown only when the items carry a
// `category`: "Alle" plus each category as a 14px / 500 label (20px on
// desktop) on a 5px underline -- gold for the active one -- 15px apart (30px
// on desktop). On desktop the row sits to the right of the heading.
function FaqCategoryFilter({
  categories,
  active,
  onSelect,
}: {
  categories: string[];
  active: string;
  onSelect: (category: string) => void;
}) {
  if (categories.length === 0) {
    return null;
  }
  return (
    <div
      className="mt-[23px] flex flex-wrap gap-[15px] md:mt-[3px] md:gap-[30px]"
      role="group"
      aria-label="Categorieën"
    >
      {[ALL_CATEGORIES, ...categories].map((category) => (
        <button
          key={category}
          type="button"
          aria-pressed={category === active}
          onClick={() => onSelect(category)}
          className={`border-b-[5px] pb-[5px] text-[14px] leading-[14px] font-medium transition-colors md:text-[20px] md:leading-[20px] ${
            category === active
              ? 'border-[#D2B252] text-[#231F20]'
              : 'border-transparent text-[#6A6965] hover:text-[#231F20]'
          }`}
        >
          {category}
        </button>
      ))}
    </div>
  );
}

// Reference FAQ tab: the h3 token as heading -- 25px / 500 on mobile, 38px
// on desktop (card #238).
export function FaqPanel({ faq }: { faq?: FaqItem[] }) {
  const items = faq ?? [];
  const categories = faqCategories(items);
  const [activeCategory, setActiveCategory] = useState(ALL_CATEGORIES);
  const visibleItems =
    activeCategory === ALL_CATEGORIES
      ? items
      : items.filter((item) => item.category?.trim() === activeCategory);

  return (
    <section>
      <div className="md:flex md:items-start md:justify-between">
        <h2
          className="text-[25px] leading-[1.1] font-medium md:text-[38px]"
          style={{ color: CHH_COLORS.dark }}
        >
          Veelgestelde vragen
        </h2>
        <FaqCategoryFilter
          categories={categories}
          active={activeCategory}
          onSelect={setActiveCategory}
        />
      </div>
      <FaqList items={visibleItems} />
    </section>
  );
}
