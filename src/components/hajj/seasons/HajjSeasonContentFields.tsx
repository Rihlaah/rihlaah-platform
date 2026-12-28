import { useTranslations } from 'next-intl';

import HajjDaysEditor from './HajjDaysEditor';
import HajjGuidesEditor from './HajjGuidesEditor';
import HajjQuestionsEditor from './HajjQuestionsEditor';
import HajjReviewsEditor from './HajjReviewsEditor';

import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';

// The organiser's own lists of a season: the days of the hajj, the guides, the pilgrim reviews and
// the extra questions of the form. They show on the public page when the matching switch is on.

function Block({
  title,
  help,
  children,
}: {
  title: string;
  help: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-base font-semibold text-gray-900">{title}</h3>
        <p className="text-sm text-gray-500">{help}</p>
      </div>
      {children}
    </div>
  );
}

export default function HajjSeasonContentFields({
  values,
  errors,
  onChange,
}: SeasonFieldGroupProps) {
  const translate = useTranslations('hajj.seasonForm.content');
  const { content } = values;
  const change = (patch: Partial<typeof content>) =>
    onChange({ content: { ...content, ...patch } });
  return (
    <div className="flex flex-col gap-8">
      <p className="text-sm text-gray-500">{translate('intro')}</p>
      {errors.content?.map((message) => (
        <p key={message} role="alert" className="text-sm text-red-700">
          {message}
        </p>
      ))}
      <Block title={translate('days.title')} help={translate('days.help')}>
        <HajjDaysEditor days={content.days} onChange={(days) => change({ days })} />
      </Block>
      <Block title={translate('guides.title')} help={translate('guides.help')}>
        <HajjGuidesEditor guides={content.guides} onChange={(guides) => change({ guides })} />
      </Block>
      <Block title={translate('reviews.title')} help={translate('reviews.help')}>
        <HajjReviewsEditor reviews={content.reviews} onChange={(reviews) => change({ reviews })} />
      </Block>
      <Block title={translate('questions.title')} help={translate('questions.help')}>
        <HajjQuestionsEditor
          questions={content.questions}
          onChange={(questions) => change({ questions })}
        />
      </Block>
    </div>
  );
}
