import { normalizeFaqCategory } from '@/lib/booking-settings/trip-faq-items';
import { readCoverImageUrls, readGalleryImageUrls } from '@/lib/booking-settings/trip-photo-lists';

import type { ModalConfig } from '@/lib/services/booking/booking-page-config';

// Card #756: the organizer's texts of a trip page. HTML fields are the
// organizer's rich text exactly as the booking page receives it; a site must
// sanitise them before rendering, as the page does (DOMPurify).

const PROMOTION_TEXT_FIELDS = [
  'text_field_1',
  'text_field_2',
  'text_field_3',
  'text_field_4',
  'text_field_5',
] as const;

function nonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function toSitePromotion(modalConfig: ModalConfig) {
  return {
    label: nonBlank(modalConfig.promotion_label) ? modalConfig.promotion_label : null,
    text_fields: PROMOTION_TEXT_FIELDS.map((field) => modalConfig[field]).filter(nonBlank),
  };
}

/** Card #757: the cover photos of a trip, in order; the first is the main cover. */
export function toSiteCovers(modalConfig: unknown) {
  const coverImageUrls = readCoverImageUrls(modalConfig);
  return { cover_image_urls: coverImageUrls, cover_image_url: coverImageUrls[0] ?? null };
}

/** Card #757: the photos of the trip page's gallery, in order. */
export function toSiteGalleryImageUrls(modalConfig: unknown): string[] {
  return readGalleryImageUrls(modalConfig);
}

interface RawFaqItem {
  question?: unknown;
  vraag?: unknown;
  answer?: unknown;
  antwoord?: unknown;
  category?: unknown;
}

function firstText(...values: unknown[]): string {
  return (values.find(nonBlank) as string | undefined) ?? '';
}

export function toSiteFaq(faq: unknown) {
  if (!Array.isArray(faq)) {
    return [];
  }
  return (faq as RawFaqItem[])
    .filter((item) => typeof item === 'object' && item !== null)
    .map((item) => ({
      question: firstText(item.question, item.vraag),
      answer_html: firstText(item.answer, item.antwoord),
      category: normalizeFaqCategory(item.category),
    }))
    .filter((item) => item.question.length > 0 || item.answer_html.length > 0);
}
