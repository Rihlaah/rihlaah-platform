import HajjPotentialDetailPage from '@/components/hajj/potentials/HajjPotentialDetailPage';

interface PageProps {
  params: Promise<{ id: string }>;
}

// Card #860: one potential. The data is read in the browser through the organiser API, so nothing
// personal is rendered or cached on the server.
export default async function HajjPotentialRoute({ params }: PageProps) {
  const { id } = await params;
  return <HajjPotentialDetailPage potentialId={id} />;
}
