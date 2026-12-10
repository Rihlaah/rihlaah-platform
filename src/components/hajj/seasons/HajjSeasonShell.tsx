import OrganizerHeader from '@/components/layout/OrganizerHeader';

// Card #683: the frame of the season pages: the organiser header and a centred column.
export default function HajjSeasonShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="hadj" />
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>
    </div>
  );
}
