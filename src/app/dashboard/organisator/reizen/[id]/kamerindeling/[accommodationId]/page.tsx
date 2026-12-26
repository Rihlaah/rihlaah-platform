'use client';

import { useTranslations } from 'next-intl';

import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';

import StayBoard, { stayBoardHotels } from './stay/stay-board';
import { useRoomManagement } from './use-room-management';

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />
      <PageContainer>
        <div className="animate-pulse">
          <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
          <div className="mb-6 h-10 w-1/3 rounded bg-gray-200"></div>
          <div className="rounded-lg bg-white shadow">
            <div className="h-12 rounded-t-lg bg-gray-200"></div>
            {[...Array(5)].map((_, idx) => (
              <div key={idx} className="h-16 border-b border-gray-200 bg-gray-100"></div>
            ))}
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

function ErrorScreen({ message, onBack }: { message: string; onBack: () => void }) {
  const translate = useTranslations('trips.rooms.page');
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />
      <PageContainer>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">{message}</p>
          <button
            onClick={onBack}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700"
          >
            {translate('back')}
          </button>
        </div>
      </PageContainer>
    </div>
  );
}

/** The rooms of a stay: its hotel, or both hotels next to each other (cards #803 and #793). */
export default function RoomManagementPage() {
  const { state, handlers } = useRoomManagement();

  // Before the loading screen: a reload after a move must not take the columns away.
  const hotels = stayBoardHotels(state.trip, state.accommodationId);
  if (state.trip && hotels) {
    return <StayBoard tripId={state.tripId} user={state.user} trip={state.trip} hotels={hotels} />;
  }

  if (state.loading || !state.error) {
    return <LoadingScreen />;
  }

  return <ErrorScreen message={state.error} onBack={handlers.handleNavigateBack} />;
}
