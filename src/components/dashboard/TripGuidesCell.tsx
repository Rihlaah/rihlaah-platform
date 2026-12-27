'use client';

import { useTranslations } from 'next-intl';

interface TripGuidesCellProps {
  guidesInfo: string | null | undefined;
}

/** Card #604: the trips list "Begeleiders" cell, muted when no guide is assigned yet. */
export default function TripGuidesCell({ guidesInfo }: TripGuidesCellProps) {
  const translate = useTranslations('trips.guides');
  const guideName = guidesInfo?.trim();
  if (!guideName) {
    return <span className="text-gray-400">{translate('unassigned')}</span>;
  }
  return (
    <>
      <bdi data-ph-mask>{guideName}</bdi>
    </>
  );
}
