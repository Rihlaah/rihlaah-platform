'use client';

import { readCoverImageUrls } from '@/lib/booking-settings/trip-photo-lists';
import { readVideoUrl } from '@/lib/booking-settings/trip-video';
import {
  checkLinesOf,
  CHH_TEXT_LABELS,
  textByLabel,
} from '@/lib/utils/celebrity-hadj-template-content';

import CelebrityHolidaysHadjGallery from './CelebrityHolidaysHadjGallery';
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

const DEFAULT_RATING = '900+ klanten - 4,9/5';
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

function HeroGallery({ modalConfig }: { modalConfig: HeroModalConfig }) {
  return (
    <CelebrityHolidaysHadjGallery
      photos={galleryImagesOf(modalConfig)}
      videoUrl={readVideoUrl(modalConfig)}
    />
  );
}

// "900+ klanten - 4,9/5": 20px / 500 dark, green 20px stars (card #199);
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
