'use client';

import { useTranslations } from 'next-intl';

import { HAJJ_CONTENT_LIMITS } from '@/lib/validations/hajj-season-content.schema';

import { HajjTextAreaField, HajjTextField } from './HajjFormField';
import HajjListEditor from './HajjListEditor';

import type { HajjSeasonContentInput } from '@/lib/validations/hajj-season-content.schema';

type Review = HajjSeasonContentInput['reviews'][number];

export default function HajjReviewsEditor({
  reviews,
  onChange,
}: {
  reviews: Review[];
  onChange: (reviews: Review[]) => void;
}) {
  const translate = useTranslations('hajj.seasonForm.content.reviews');
  return (
    <HajjListEditor
      idPrefix="review"
      items={reviews}
      maxItems={HAJJ_CONTENT_LIMITS.reviews}
      addLabel={translate('add')}
      itemTitle={(number) => translate('item', { number })}
      createItem={() => ({ quote: '', author: '' })}
      onChange={onChange}
      renderItem={(review, update, id) => (
        <>
          <HajjTextAreaField
            id={`${id}-quote`}
            label={translate('quote')}
            value={review.quote}
            onChange={(quote) => update({ quote })}
          />
          <HajjTextField
            id={`${id}-author`}
            label={translate('author')}
            help={translate('authorHelp')}
            value={review.author}
            onChange={(author) => update({ author })}
          />
        </>
      )}
    />
  );
}
