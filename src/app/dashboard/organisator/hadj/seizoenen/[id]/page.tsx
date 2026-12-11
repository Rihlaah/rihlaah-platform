import HajjSeasonFormPage from '@/components/hajj/seasons/HajjSeasonFormPage';

interface PageProps {
  params: Promise<{ id: string }>;
}

// Card #683: one Hajj season of the organisation, to edit and to publish.
export default async function EditHajjSeasonRoute({ params }: PageProps) {
  const { id } = await params;
  return <HajjSeasonFormPage seasonId={id} />;
}
