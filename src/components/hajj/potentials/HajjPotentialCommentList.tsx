'use client';

import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import type { HajjPotentialComment } from '@/lib/services/hajj-potentials/potential-types';

interface HajjPotentialCommentListProps {
  comments: HajjPotentialComment[];
  /** Left out where the comments can only be read. */
  onDelete?: (commentId: string) => void;
}

/** Card #860: who wrote what and when, oldest first. */
export default function HajjPotentialCommentList({
  comments,
  onDelete,
}: HajjPotentialCommentListProps) {
  const translate = useTranslations('hajj.dashboard.potentials.comments');
  return (
    <ul className="divide-y divide-gray-200">
      {comments.map((comment) => {
        const author = comment.authorName || translate('unknownAuthor');
        return (
          <li key={comment.id} className="py-3">
            <p className="flex flex-wrap items-baseline gap-x-3 text-sm text-gray-600">
              <bdi className="font-semibold text-gray-900" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
                {author}
              </bdi>
              <LocalDateTime value={comment.createdAt} />
              {onDelete && (
                <button
                  type="button"
                  aria-label={translate('deleteOf', { author })}
                  onClick={() => onDelete(comment.id)}
                  className="ms-auto font-medium text-red-700 underline"
                >
                  {translate('delete')}
                </button>
              )}
            </p>
            <p
              dir="auto"
              className="mt-1 break-words whitespace-pre-wrap text-gray-900"
              {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}
            >
              {comment.body}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
