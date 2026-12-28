'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { HAJJ_CONTENT_LIMITS } from '@/lib/validations/hajj-season-content.schema';

import { HajjTextAreaField, HajjTextField } from './HajjFormField';
import HajjListEditor from './HajjListEditor';

import type { HajjSeasonContentInput } from '@/lib/validations/hajj-season-content.schema';

type Guide = HajjSeasonContentInput['guides'][number];

function useGuidePhotoUpload(onUploaded: (url: string) => void) {
  const translate = useTranslations('hajj.seasonForm.content.guides');
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function upload(file: File | undefined) {
    if (!file) {
      return;
    }
    setIsBusy(true);
    setFailure(null);
    try {
      // Loaded when a photo is chosen: the client needs the browser session.
      const { uploadHajjGuidePhoto } = await import('@/lib/repositories/hajj-season-admin-client');
      onUploaded(await uploadHajjGuidePhoto(file));
    } catch (error: unknown) {
      setFailure(
        error instanceof Error && error.message ? error.message : translate('photoFailed'),
      );
    } finally {
      setIsBusy(false);
    }
  }
  return { isBusy, failure, upload };
}

interface GuidePhotoProps {
  id: string;
  guide: Guide;
  onChange: (photo: string) => void;
}

function GuidePhoto({ id, guide, onChange }: GuidePhotoProps) {
  const translate = useTranslations('hajj.seasonForm.content.guides');
  const { isBusy, failure, upload } = useGuidePhotoUpload(onChange);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        {translate('photo')}
      </label>
      {guide.photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={guide.photo} alt={guide.name} className="h-24 w-32 rounded-lg object-cover" />
      )}
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={isBusy}
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = '';
        }}
        className="text-sm"
      />
      {isBusy && <p className="text-sm text-gray-500">{translate('photoBusy')}</p>}
      {failure && (
        <p role="alert" className="text-sm text-red-700">
          {failure}
        </p>
      )}
      {guide.photo && (
        <button
          type="button"
          className="self-start text-sm font-medium text-yellow-700 underline"
          onClick={() => onChange('')}
        >
          {translate('photoRemove')}
        </button>
      )}
    </div>
  );
}

interface GuideFieldsProps {
  guide: Guide;
  update: (patch: Partial<Guide>) => void;
  id: string;
}

function GuideFields({ guide, update, id }: GuideFieldsProps) {
  const translate = useTranslations('hajj.seasonForm.content.guides');
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <HajjTextField
          id={`${id}-name`}
          label={translate('name')}
          value={guide.name}
          onChange={(name) => update({ name })}
        />
        <HajjTextField
          id={`${id}-role`}
          label={translate('role')}
          value={guide.role}
          onChange={(role) => update({ role })}
        />
      </div>
      <HajjTextAreaField
        id={`${id}-text`}
        label={translate('text')}
        value={guide.text}
        onChange={(text) => update({ text })}
      />
      <HajjTextField
        id={`${id}-languages`}
        label={translate('languages')}
        help={translate('languagesHelp')}
        value={guide.languages}
        onChange={(languages) => update({ languages })}
      />
      <GuidePhoto id={`${id}-photo`} guide={guide} onChange={(photo) => update({ photo })} />
    </>
  );
}

export default function HajjGuidesEditor({
  guides,
  onChange,
}: {
  guides: Guide[];
  onChange: (guides: Guide[]) => void;
}) {
  const translate = useTranslations('hajj.seasonForm.content.guides');
  return (
    <HajjListEditor
      idPrefix="guide"
      items={guides}
      maxItems={HAJJ_CONTENT_LIMITS.guides}
      addLabel={translate('add')}
      itemTitle={(number) => translate('item', { number })}
      createItem={() => ({ name: '', role: '', text: '', languages: '', photo: '' })}
      onChange={onChange}
      renderItem={(guide, update, id) => <GuideFields guide={guide} update={update} id={id} />}
    />
  );
}
