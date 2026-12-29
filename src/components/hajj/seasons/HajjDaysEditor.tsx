'use client';

import { useTranslations } from 'next-intl';

import { DEFAULT_HAJJ_DAYS } from '@/lib/services/hajj-demo-travel/hajj-days';
import { HAJJ_CONTENT_LIMITS } from '@/lib/validations/hajj-season-content.schema';

import { HajjTextAreaField, HajjTextField } from './HajjFormField';
import HajjListEditor from './HajjListEditor';

import type { HajjSeasonContentInput } from '@/lib/validations/hajj-season-content.schema';

type Day = HajjSeasonContentInput['days'][number];

interface HajjDaysEditorProps {
  days: Day[];
  onChange: (days: Day[]) => void;
}

const LINK_CLASS = 'self-start text-sm font-medium text-yellow-700 underline';

export default function HajjDaysEditor({ days, onChange }: HajjDaysEditorProps) {
  const translate = useTranslations('hajj.seasonForm.content.days');
  if (days.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-gray-500">{translate('defaultNote')}</p>
        <button
          type="button"
          className={LINK_CLASS}
          onClick={() => onChange(DEFAULT_HAJJ_DAYS.map(([place, text]) => ({ place, text })))}
        >
          {translate('customize')}
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <HajjListEditor
        idPrefix="day"
        items={days}
        maxItems={HAJJ_CONTENT_LIMITS.days}
        addLabel={translate('add')}
        itemTitle={(number) => translate('item', { number })}
        createItem={() => ({ place: '', text: '' })}
        onChange={onChange}
        renderItem={(day, update, id) => (
          <>
            <HajjTextField
              id={`${id}-place`}
              label={translate('place')}
              value={day.place}
              onChange={(place) => update({ place })}
            />
            <HajjTextAreaField
              id={`${id}-text`}
              label={translate('text')}
              value={day.text}
              onChange={(text) => update({ text })}
            />
          </>
        )}
      />
      <button type="button" className={LINK_CLASS} onClick={() => onChange([])}>
        {translate('reset')}
      </button>
    </div>
  );
}
