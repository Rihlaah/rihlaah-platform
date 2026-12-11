import HajjRegistrationDetailPage from '@/components/hajj/dashboard/HajjRegistrationDetailPage';

interface PageProps {
  params: Promise<{ id: string }>;
}

// Card #683: one Hajj registration. The data is read in the browser through the organiser API, so
// nothing personal is rendered or cached on the server.
export default async function HajjRegistrationPage({ params }: PageProps) {
  const { id } = await params;
  return <HajjRegistrationDetailPage registrationId={id} />;
}
