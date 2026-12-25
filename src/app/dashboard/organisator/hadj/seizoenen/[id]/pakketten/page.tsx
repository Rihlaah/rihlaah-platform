import HajjPackagesPage from '@/components/hajj/packages/HajjPackagesPage';

interface PageProps {
  params: Promise<{ id: string }>;
}

// Card #765: the packages of one Hajj season.
export default async function HajjSeasonPackagesRoute({ params }: PageProps) {
  const { id } = await params;
  return <HajjPackagesPage seasonId={id} />;
}
