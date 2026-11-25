export const UNASSIGNED_GUIDE_LABEL = 'Nog niet toegewezen';

interface TripGuidesCellProps {
  guidesInfo: string | null | undefined;
}

/** Card #604: the trips list "Begeleiders" cell, muted when no guide is assigned yet. */
export default function TripGuidesCell({ guidesInfo }: TripGuidesCellProps) {
  const guideName = guidesInfo?.trim();
  if (!guideName) {
    return <span className="text-gray-400">{UNASSIGNED_GUIDE_LABEL}</span>;
  }
  return <>{guideName}</>;
}
