import Link from 'next/link';

import { HAJJ_NEW_SEASON_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';

export type HajjEmptyKind = 'no-season' | 'no-registrations' | 'no-results' | 'empty-page';

interface HajjRegistrationsEmptyStateProps {
  kind: HajjEmptyKind;
  search?: string;
}

function messageFor(kind: HajjEmptyKind, search: string): string {
  switch (kind) {
    case 'no-season':
      return 'Deze organisatie heeft nog geen Hadj-seizoen.';
    case 'no-registrations':
      return 'Er zijn nog geen aanmeldingen voor dit seizoen.';
    case 'no-results':
      return `Geen aanmeldingen gevonden voor “${search}”.`;
    case 'empty-page':
      return 'Er zijn geen aanmeldingen op deze pagina.';
  }
}

export default function HajjRegistrationsEmptyState({
  kind,
  search = '',
}: HajjRegistrationsEmptyStateProps) {
  return (
    <div className="py-12 text-center">
      <p className="text-base text-gray-500">{messageFor(kind, search)}</p>
      {kind === 'no-season' && (
        <Link
          href={HAJJ_NEW_SEASON_PATH}
          className="mt-4 inline-block rounded-lg bg-yellow-500 px-5 py-2 font-medium text-white hover:bg-yellow-600"
        >
          Nieuw seizoen
        </Link>
      )}
    </div>
  );
}
