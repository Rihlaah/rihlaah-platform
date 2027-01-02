import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { LINK_BUTTON } from '../ui/styles';

interface TimeEditorProps {
  /** What happens at this time. */
  what: string;
  time: string;
  onSave: (time: string) => void;
  onCancel: () => void;
}

export function TimeEditor({ what, time, onSave, onCancel }: TimeEditorProps) {
  const translate = useTranslations('trips.create.schedule');
  const [typed, setTyped] = useState(time);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(typed);
      }}
      className="flex items-center gap-2"
    >
      <input
        type="time"
        required
        autoFocus
        value={typed}
        aria-label={translate('newTime', { what })}
        onChange={(event) => setTyped(event.target.value)}
        className="h-10 rounded-lg border border-gray-400 bg-white px-2 font-bold text-gray-900"
      />
      <button type="submit" className={LINK_BUTTON}>
        {translate('save')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded px-1 text-gray-600 hover:underline"
      >
        {translate('cancel')}
      </button>
    </form>
  );
}
