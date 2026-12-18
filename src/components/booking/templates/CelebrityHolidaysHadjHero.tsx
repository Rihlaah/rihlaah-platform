'use client';

import { useState } from 'react';
import Image from 'next/image';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { readCoverImageUrls } from '@/lib/booking-settings/trip-photo-lists';
import {
  checkLinesOf,
  CHH_TEXT_LABELS,
  textByLabel,
} from '@/lib/utils/celebrity-hadj-template-content';

import {
  CHH_ASSETS,
  CHH_BUTTON_CLASS,
  CHH_CARD_SHADOW,
  CHH_COLORS,
  CHH_CONTAINER,
  CHH_GALLERY,
} from './CelebrityHolidaysHadjTheme';
import { CheckLine, GreenStar } from './CelebrityHolidaysHadjUi';

import type { TripTextItem } from '@/lib/booking-settings/trip-text-items';

interface HeroModalConfig {
  promotion_label?: string;
  [key: string]: string | undefined;
}

const DEFAULT_RATING = '700+ klanten - 4,8/5';
const DEFAULT_PROMOTION_SUBTITLE = 'Volledig verzorgde umrah';

interface CelebrityHolidaysHadjHeroProps {
  tripName: string;
  formattedPrice: string;
  modalConfig: HeroModalConfig;
  /** The labelled texts of the trip (card #757); a trip without them renders as before. */
  texts?: TripTextItem[];
  headerImageUrl: string | null;
  isSoldOut: boolean;
}

// The gallery shows the trip's own cover photos (card #757); a trip without any keeps the
// curated reference gallery, so a trip's photo never clashes with the reference's look by accident.
function galleryImagesOf(modalConfig: HeroModalConfig): string[] {
  const coverImageUrls = readCoverImageUrls(modalConfig);
  return coverImageUrls.length > 0 ? coverImageUrls : CHH_GALLERY;
}

// Thumbnail strip: five square 145px thumbs, 15px radius, 10px apart, 10px
// below the main image on desktop (card #196). The reference's mobile strip
// shows three 113px thumbs (5px apart, 5px radius) and slides so the active
// one stays in view (card #233).
const MOBILE_VISIBLE_THUMBS = 3;

function thumbWindowStart(activeIndex: number, thumbCount: number): number {
  const lastStart = Math.max(thumbCount - MOBILE_VISIBLE_THUMBS, 0);
  return Math.min(Math.max(activeIndex - 1, 0), lastStart);
}

// Reference arrows: 28x26 white pills, 10px radius, 10px inside the strip's
// edges and centred on it; no shadow.
const THUMB_ARROW_CLASS =
  'absolute top-[calc(50%+5px)] flex h-[26px] w-[28px] -translate-y-1/2 items-center justify-center rounded-[10px] bg-white';

function ThumbArrows({ onPrev, onNext }: { onPrev: () => void; onNext: () => void }) {
  return (
    <>
      <button
        type="button"
        onClick={onPrev}
        aria-label="Vorige foto"
        className={`${THUMB_ARROW_CLASS} left-[10px]`}
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={2.5} style={{ color: CHH_COLORS.dark }} />
      </button>
      <button
        type="button"
        onClick={onNext}
        aria-label="Volgende foto"
        className={`${THUMB_ARROW_CLASS} right-[10px]`}
      >
        <ChevronRight className="h-4 w-4" strokeWidth={2.5} style={{ color: CHH_COLORS.dark }} />
      </button>
    </>
  );
}

function GalleryThumbnail({
  src,
  index,
  isActive,
  onSelect,
}: {
  src: string;
  index: number;
  isActive: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(index)}
      className="relative aspect-square w-[calc((100%-10px)/3)] shrink-0 overflow-hidden rounded-[5px] border-2 transition-opacity duration-300 ease-in-out md:w-[calc((100%-40px)/5)] md:rounded-[15px]"
      style={{
        borderColor: isActive ? CHH_COLORS.gold : 'transparent',
        // Reference site's slider fades non-active thumbs (spec §7).
        opacity: isActive ? 1 : 0.4,
      }}
      aria-label={`Foto ${index + 1}`}
    >
      <Image src={src} alt="" fill sizes="160px" className="object-cover" />
    </button>
  );
}

function GalleryThumbnails({
  images,
  activeIndex,
  onSelect,
}: {
  images: string[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  const thumbs = images.slice(0, 5);
  const goPrev = () => onSelect((activeIndex - 1 + images.length) % images.length);
  const goNext = () => onSelect((activeIndex + 1) % images.length);

  return (
    <div className="relative pt-[10px]">
      <div className="overflow-hidden">
        {/* One mobile step = a third of the strip plus a third of the 5px gap. */}
        <div
          className="flex gap-[5px] transition-transform duration-300 max-md:[transform:translateX(calc(var(--thumb-shift)*(-33.333%_-_1.667px)))] md:gap-[10px]"
          style={
            { '--thumb-shift': thumbWindowStart(activeIndex, thumbs.length) } as React.CSSProperties
          }
        >
          {thumbs.map((src, index) => (
            <GalleryThumbnail
              key={src}
              src={src}
              index={index}
              isActive={index === activeIndex}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
      <ThumbArrows onPrev={goPrev} onNext={goNext} />
    </div>
  );
}

// Main product image: 767x564 on the reference (aspect 1.36), 30px radius;
// 350x200 (7:4) with a 15px radius below its 768px mobile breakpoint.
function HeroGallery({ modalConfig }: { modalConfig: HeroModalConfig }) {
  const images = galleryImagesOf(modalConfig);
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <div>
      <div className="relative aspect-[7/4] overflow-hidden rounded-[15px] md:aspect-[767/564] md:rounded-[30px]">
        <Image
          src={images[activeIndex]}
          alt="Reisfoto"
          fill
          sizes="(max-width: 1024px) 100vw, 767px"
          className="object-cover"
          priority
        />
      </div>
      <GalleryThumbnails images={images} activeIndex={activeIndex} onSelect={setActiveIndex} />
    </div>
  );
}

// "700+ klanten - 4,8/5": 20px / 500 dark, green 20px stars (card #199);
// 18px text and stars, 20px apart, below the 768px mobile breakpoint (#234).
function ReviewLine({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-5 md:gap-2.5">
      <span
        className="text-[18px] leading-none font-medium md:text-[20px]"
        style={{ color: CHH_COLORS.dark }}
      >
        {text}
      </span>
      <span className="flex gap-1 md:gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <GreenStar key={star} className="h-[18px] w-[18px] md:h-5 md:w-5" />
        ))}
      </span>
    </div>
  );
}

// Promotion box (card #200): creamDeep, 20px padding, 20px radius; title
// 24px / 700, sub-line 16px / 500 muted; "Vanaf p.p." 16px / 500 dark above
// the 24px / 700 price that sits on a 5px gold rule spanning the column.
// Mobile (card #234): title 18px, sub-line 14px, price 20px / lh 22.
function SuperDealBox({
  promotionLabel,
  subtitle,
  formattedPrice,
  isSoldOut,
}: {
  promotionLabel: string;
  subtitle: string;
  formattedPrice: string;
  isSoldOut: boolean;
}) {
  return (
    <div
      className="flex items-start justify-between gap-4 rounded-[20px] p-5"
      style={{ backgroundColor: CHH_COLORS.creamDeep }}
    >
      <div>
        <h3
          className="text-[18px] leading-[1.1] font-bold md:text-[24px]"
          style={{ color: isSoldOut ? '#ef4444' : CHH_COLORS.dark }}
        >
          {isSoldOut ? 'Uitverkocht' : promotionLabel}
        </h3>
        <div
          className="mt-[10px] text-[14px] leading-none font-medium md:text-[16px]"
          style={{ color: CHH_COLORS.muted }}
        >
          {subtitle}
        </div>
      </div>
      <div className="shrink-0">
        <div className="text-[16px] leading-[24px] font-medium" style={{ color: CHH_COLORS.dark }}>
          Vanaf p.p.
        </div>
        <div
          className="mt-[5px] border-b-[5px] text-[20px] leading-[22px] font-bold md:text-[24px] md:leading-[1.1]"
          style={{ color: CHH_COLORS.dark, borderColor: CHH_COLORS.gold }}
        >
          € {formattedPrice},00
        </div>
      </div>
    </div>
  );
}

function UspChecklist({
  modalConfig,
  texts,
}: {
  modalConfig: HeroModalConfig;
  texts?: TripTextItem[];
}) {
  const uspTexts = checkLinesOf(texts, modalConfig);

  if (uspTexts.length === 0) {
    return null;
  }
  // 18px / 500 lines, 8px apart, 20px gold check (card #202).
  return (
    <div className="flex flex-col gap-2">
      {uspTexts.map((text) => (
        <CheckLine key={text} text={text} variant="hero" />
      ))}
    </div>
  );
}

function scrollToBooking() {
  document.getElementById('prijzen-en-boeken')?.scrollIntoView({ behavior: 'smooth' });
}

// Product card: white, 50px padding (30px 20px on mobile), 10px radius,
// loop-card shadow; every block inside is 20px apart (the reference
// container's flex gap).
function HeroBookingCard(props: CelebrityHolidaysHadjHeroProps) {
  return (
    <div
      className="flex flex-col gap-5 rounded-[10px] bg-white px-5 py-[30px] md:p-[50px]"
      style={{ boxShadow: CHH_CARD_SHADOW }}
    >
      {/* Product h1 renders at the h3 size token on the reference site: 38px /
          weight 500 / line-height 1.1 desktop, 25px on mobile (spec §1, #234). */}
      <h1
        className="text-[25px] leading-[1.1] font-medium md:text-[38px]"
        style={{ color: CHH_COLORS.dark }}
      >
        {props.tripName}
      </h1>
      <ReviewLine text={textByLabel(props.texts, CHH_TEXT_LABELS.rating) ?? DEFAULT_RATING} />
      <SuperDealBox
        promotionLabel={props.modalConfig?.promotion_label || 'Super deal!'}
        subtitle={
          textByLabel(props.texts, CHH_TEXT_LABELS.promotionSubtitle) ?? DEFAULT_PROMOTION_SUBTITLE
        }
        formattedPrice={props.formattedPrice}
        isSoldOut={props.isSoldOut}
      />
      <UspChecklist modalConfig={props.modalConfig} texts={props.texts} />
      <button
        type="button"
        onClick={scrollToBooking}
        className={`w-full ${CHH_BUTTON_CLASS}`}
        style={{ backgroundColor: CHH_COLORS.gold }}
      >
        Bekijk pakket
      </button>
    </div>
  );
}

export default function CelebrityHolidaysHadjHero(props: CelebrityHolidaysHadjHeroProps) {
  return (
    <div
      className="relative"
      style={{
        // The PNG itself fades cream -> white diagonally, so it must sit on
        // WHITE to blend into the white content area below it, not the old
        // page-wide cream (spec §7's background layering).
        backgroundColor: CHH_COLORS.white,
        backgroundImage: `url(${CHH_ASSETS}/bg-product.png)`,
        // Reference site: a soft diagonal white sweep painted full-width
        // across the product section, widest at the top, anchored top
        // center and scaled to the section's full width (spec §7).
        backgroundPosition: 'top center',
        backgroundRepeat: 'no-repeat',
        backgroundSize: '100% auto',
      }}
    >
      <div className={`${CHH_CONTAINER} pt-5`}>
        {/* Breadcrumb: 16px / 400 dark, 26px above the product grid (card #201).
            The reference hides it below its 768px mobile breakpoint (card #232). */}
        <nav
          className="hidden pt-[5px] pb-[26px] text-[16px] leading-none md:block"
          style={{ color: CHH_COLORS.dark }}
          aria-label="Kruimelpad"
        >
          Home &gt; {props.tripName}
        </nav>
        {/* 767 / 555 columns with an 18px gutter on the reference (card #196/#198). */}
        <div className="grid grid-cols-1 items-start gap-[18px] lg:grid-cols-[767fr_555fr]">
          <HeroGallery modalConfig={props.modalConfig} />
          <HeroBookingCard {...props} />
        </div>
      </div>
    </div>
  );
}
