import type { ModalConfig, OrgSettings } from '@/lib/services/booking/booking-page-config';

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

// The cover photo of the trip's information dialog, as the organizer's trip
// page shows it: the resolved dialog photo, else the organization's header image.
export function toSiteCoverImageUrl(
  modalConfig: ModalConfig,
  orgSettings: OrgSettings | null,
): string | null {
  if (nonBlank(modalConfig.header_image_url)) {
    return modalConfig.header_image_url;
  }
  const headerImageUrl = orgSettings?.branding_header_image_url;
  return nonBlank(headerImageUrl) ? headerImageUrl : null;
}

export function toSitePromotion(modalConfig: ModalConfig) {
  return {
    label: nonBlank(modalConfig.promotion_label) ? modalConfig.promotion_label : null,
    text_fields: PROMOTION_TEXT_FIELDS.map((field) => modalConfig[field]).filter(nonBlank),
  };
}

interface RawFaqItem {
  question?: unknown;
  vraag?: unknown;
  answer?: unknown;
  antwoord?: unknown;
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
    }))
    .filter((item) => item.question.length > 0 || item.answer_html.length > 0);
}
