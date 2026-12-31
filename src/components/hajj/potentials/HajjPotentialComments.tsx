'use client';

import { type FormEvent, useState } from 'react';
import { useTranslations } from 'next-intl';

import { MAX_COMMENT_LENGTH } from '@/lib/validations/hajj-potential-limits';
import { useHajjPotentialRequests } from '@/hooks/useHajjPotentialRequests';

import HajjPotentialCommentList from './HajjPotentialCommentList';

import type { HajjPotentialDetail } from '@/lib/services/hajj-potentials/potential-types';

function useComments(potentialId: string) {
  const { send, refresh } = useHajjPotentialRequests(potentialId);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const write = async (method: 'POST' | 'DELETE', suffix: string, body?: unknown) => {
    setBusy(true);
    const result = await send(method, suffix, body);
    setFailed(!result?.ok);
    if (result?.ok) {
      await refresh();
    }
    setBusy(false);
    return !!result?.ok;
  };
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await write('POST', '/comments', { body: text.trim() })) {
      setText('');
    }
  };
  const remove = (commentId: string) =>
    void write('DELETE', `/comments/${encodeURIComponent(commentId)}`);
  return { text, setText, add, remove, busy, failed };
}

/** Card #860: the organiser's notes about a potential. */
export default function HajjPotentialComments({ potential }: { potential: HajjPotentialDetail }) {
  const translate = useTranslations('hajj.dashboard.potentials.comments');
  const { text, setText, add, remove, busy, failed } = useComments(potential.id);
  return (
    <section aria-labelledby="hajj-potential-comments" className="rounded-lg bg-white p-6 shadow">
      <h2 id="hajj-potential-comments" className="mb-2 text-xl font-semibold text-gray-900">
        {translate('title')}
      </h2>
      {potential.comments.length ? (
        <HajjPotentialCommentList comments={potential.comments} onDelete={remove} />
      ) : (
        <p className="py-3 text-gray-500">{translate('empty')}</p>
      )}
      <form onSubmit={(event) => void add(event)} className="mt-3 flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-700">
          {translate('label')}
          <textarea
            dir="auto"
            rows={3}
            maxLength={MAX_COMMENT_LENGTH}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-base text-gray-900"
          />
        </label>
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="self-start rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {translate('add')}
        </button>
        {failed && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {translate('failed')}
          </p>
        )}
      </form>
    </section>
  );
}
