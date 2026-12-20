import { useTranslations } from 'next-intl';

import {
  LIST_CARD,
  LIST_SECTION_TITLE,
  PAGE_CONTAINER,
  SECTION_SPACING,
} from '@/lib/utils/hajj-landing-styles';

import type { HajjTeamReview } from '@/lib/types/hajj';

// UC-PLAT-922: what earlier pilgrims said ("Begeleiders en ervaringen"), as the organisation wrote
// it. A review shows also when the season has no guides.

export default function HajjReviewsSection({ reviews }: { reviews: HajjTeamReview[] }) {
  const translate = useTranslations('hajj.public.landing.team');
  if (reviews.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="hajj-reviews-title" className={SECTION_SPACING}>
      <div className={PAGE_CONTAINER}>
        <h2 id="hajj-reviews-title" className={`${LIST_SECTION_TITLE} mb-8`}>
          {translate('reviewsTitle')}
        </h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {reviews.map((review, index) => (
            <li key={index} className={LIST_CARD}>
              <figure>
                <blockquote dir="auto" className="text-lg">
                  {review.quote}
                </blockquote>
                <figcaption dir="auto" className="mt-3 text-sm font-semibold">
                  {review.author}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
