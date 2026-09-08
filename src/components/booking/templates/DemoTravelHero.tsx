'use client';

import { useState } from 'react';
import Image from 'next/image';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { DT_ASSETS, DT_COLORS, DT_GALLERY } from './DemoTravelTheme';
import { CheckLine, GreenStar } from './DemoTravelUi';

interface HeroModalConfig {
  promotion_label?: string;
  [key: string]: string | undefined;
}

interface DemoTravelHeroProps {
  tripName: string;
  formattedPrice: string;
  modalConfig: HeroModalConfig;
  headerImageUrl: string | null;
  isSoldOut: boolean;
}

// The template's imagery is fixed by design (curated reference gallery) --
// a trip's DB photo would clash with the reference's curated look, so it is
// never substituted into the gallery.
function useGalleryImages(): string[] {
  return DT_GALLERY;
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
  const goPrev = () => onSelect((activeIndex - 1 + images.length) % images.length);
  const goNext = () => onSelect((activeIndex + 1) % images.length);

  return (
    <div className="relative mt-4">
      <div className="flex gap-3 overflow-hidden">
        {images.slice(0, 5).map((src, index) => (
          <button
            key={src}
            type="button"
            onClick={() => onSelect(index)}
            className="relative h-16 w-1/5 overflow-hidden rounded-xl border-2 transition-opacity duration-300 ease-in-out"
            style={{
              borderColor: index === activeIndex ? DT_COLORS.gold : 'transparent',
              // Reference site's slider fades non-active thumbs (spec §7).
              opacity: index === activeIndex ? 1 : 0.4,
            }}
            aria-label={`Foto ${index + 1}`}
          >
            <Image src={src} alt="" fill sizes="120px" className="object-cover" />
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={goPrev}
        aria-label="Vorige foto"
        className="absolute top-1/2 left-1 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"
      >
        <ChevronLeft className="h-4 w-4" style={{ color: DT_COLORS.dark }} />
      </button>
      <button
        type="button"
        onClick={goNext}
        aria-label="Volgende foto"
        className="absolute top-1/2 right-1 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow"
      >
        <ChevronRight className="h-4 w-4" style={{ color: DT_COLORS.dark }} />
      </button>
    </div>
  );
}

function HeroGallery() {
  const images = useGalleryImages();
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <div>
      <div className="relative h-72 overflow-hidden rounded-2xl sm:h-96">
        <Image
          src={images[activeIndex]}
          alt="Reisfoto"
          fill
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover"
          priority
        />
      </div>
      <GalleryThumbnails images={images} activeIndex={activeIndex} onSelect={setActiveIndex} />
    </div>
  );
}

function ReviewLine() {
  return (
    <div className="mt-2 flex items-center gap-2">
      <span className="text-sm" style={{ color: DT_COLORS.dark }}>
        700+ klanten - 4,8/5
      </span>
      <span className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <GreenStar key={star} className="h-4 w-4" />
        ))}
      </span>
    </div>
  );
}

function SuperDealBox({
  promotionLabel,
  formattedPrice,
  isSoldOut,
}: {
  promotionLabel: string;
  formattedPrice: string;
  isSoldOut: boolean;
}) {
  return (
    <div
      className="mt-4 flex items-start justify-between rounded-[15px] px-4 py-3"
      style={{ backgroundColor: DT_COLORS.creamDeep }}
    >
      <div>
        <div
          className="text-base font-bold"
          style={{ color: isSoldOut ? '#ef4444' : DT_COLORS.dark }}
        >
          {isSoldOut ? 'Uitverkocht' : promotionLabel}
        </div>
        <div className="mt-0.5 text-[16px]" style={{ color: DT_COLORS.dark }}>
          Volledig verzorgde umrah
        </div>
      </div>
      <div className="text-right">
        <div className="text-[16px]" style={{ color: DT_COLORS.dark }}>
          Vanaf p.p.
        </div>
        <div
          className="text-lg font-bold underline decoration-2 underline-offset-4"
          style={{ color: DT_COLORS.dark, textDecorationColor: DT_COLORS.gold }}
        >
          € {formattedPrice},00
        </div>
      </div>
    </div>
  );
}

function UspChecklist({ modalConfig }: { modalConfig: HeroModalConfig }) {
  const uspTexts = [1, 2, 3, 4, 5]
    .map((num) => modalConfig?.[`text_field_${num}`])
    .filter((text): text is string => !!text);

  if (uspTexts.length === 0) {
    return null;
  }
  return (
    <div className="mt-5 space-y-2.5">
      {uspTexts.map((text) => (
        <CheckLine key={text} text={text} />
      ))}
    </div>
  );
}

function scrollToBooking() {
  document.getElementById('prijzen-en-boeken')?.scrollIntoView({ behavior: 'smooth' });
}

function HeroBookingCard(props: DemoTravelHeroProps) {
  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm sm:p-8">
      {/* Product h1 renders at the h3 size token on the reference site: 38px /
          weight 500 / line-height 1.1 desktop, ~28px on mobile (spec §1). */}
      <h1
        className="text-[28px] leading-[1.1] font-medium sm:text-[38px]"
        style={{ color: DT_COLORS.dark }}
      >
        {props.tripName}
      </h1>
      <ReviewLine />
      <SuperDealBox
        promotionLabel={props.modalConfig?.promotion_label || 'Super deal!'}
        formattedPrice={props.formattedPrice}
        isSoldOut={props.isSoldOut}
      />
      <UspChecklist modalConfig={props.modalConfig} />
      {/* Global .elementor-button token: radius 15px, padding 15px 25px, 18px/
          500/0.01em (16px mobile), no hover color change -- just a float lift
          (spec §3). */}
      <button
        type="button"
        onClick={scrollToBooking}
        className="mt-6 w-full rounded-[15px] px-[25px] py-[15px] text-[16px] font-medium tracking-[0.01em] text-white transition-transform duration-200 hover:-translate-y-0.5 sm:text-[18px]"
        style={{ backgroundColor: DT_COLORS.gold }}
      >
        Bekijk pakket
      </button>
    </div>
  );
}

export default function DemoTravelHero(props: DemoTravelHeroProps) {
  return (
    <div
      className="relative"
      style={{
        // The PNG itself fades cream -> white diagonally, so it must sit on
        // WHITE to blend into the white content area below it, not the old
        // page-wide cream (spec §7's background layering).
        backgroundColor: DT_COLORS.white,
        backgroundImage: `url(${DT_ASSETS}/bg-product.png)`,
        // Reference site: a soft diagonal white sweep painted full-width
        // across the product section, widest at the top, anchored top
        // center and scaled to the section's full width (spec §7).
        backgroundPosition: 'top center',
        backgroundRepeat: 'no-repeat',
        backgroundSize: '100% auto',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <nav className="py-4 text-xs" style={{ color: DT_COLORS.dark }} aria-label="Kruimelpad">
          Home &gt; {props.tripName}
        </nav>
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
          <HeroGallery />
          <HeroBookingCard {...props} />
        </div>
      </div>
    </div>
  );
}
