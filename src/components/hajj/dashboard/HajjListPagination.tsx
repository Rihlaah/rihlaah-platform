import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buildHajjListHref, type HajjListState } from '@/lib/utils/hajj-dashboard-paths';

type HajjListPaginationProps = {
  total: number;
  page: number;
  pageSize: number;
} & (
  | {
      /** Season and search the links keep. */
      state: HajjListState;
    }
  /** Another list (card #860) makes its own links. */
  | { hrefOfPage: (page: number) => string }
);

const ENABLED = 'rounded-lg bg-yellow-400 px-4 py-2 font-medium text-on-brand hover:bg-yellow-500';
const DISABLED = 'cursor-not-allowed rounded-lg bg-gray-200 px-4 py-2 font-medium text-gray-400';

function PageLink({ href, label }: { href: string | null; label: string }) {
  if (!href) {
    return (
      <span aria-disabled="true" className={DISABLED}>
        {label}
      </span>
    );
  }
  return (
    <Link href={href} className={ENABLED}>
      {label}
    </Link>
  );
}

export default function HajjListPagination(props: HajjListPaginationProps) {
  const { total, page, pageSize } = props;
  const hrefOf = (target: number) =>
    'hrefOfPage' in props
      ? props.hrefOfPage(target)
      : buildHajjListHref({ ...props.state, page: target });
  const translate = useTranslations('hajj.dashboard.pagination');
  const pageCount = Math.ceil(total / pageSize);
  if (pageCount <= 1) {
    return null;
  }
  const previous = page > 1 ? hrefOf(page - 1) : null;
  const next = page < pageCount ? hrefOf(page + 1) : null;
  return (
    <nav aria-label={translate('label')} className="mt-6 flex items-center justify-center gap-4">
      <PageLink href={previous} label={translate('previous')} />
      <span className="font-medium text-gray-700">{translate('pageOf', { page, pageCount })}</span>
      <PageLink href={next} label={translate('next')} />
    </nav>
  );
}
