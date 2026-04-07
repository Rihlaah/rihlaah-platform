'use client';

interface BookingData {
  organisation: {
    id: string;
    name: string;
    slug: string;
    branding?: Record<string, unknown>;
  };
  trip: {
    id: string;
    slug: string;
    title: string;
    startDate: string | null;
    endDate: string | null;
    isBookable: boolean;
    enableBookingUrl: boolean;
    isSoldOut: boolean;
  };
  roomtypes: Record<string, unknown>[];
  extras: Record<string, unknown>[];
  settings: Record<string, unknown>;
}

type Tab = 'prijzen' | 'reisinformatie' | 'faq';

interface BookingContentProps {
  bookingData: BookingData;
  activeTab: Tab;
}

export default function BookingContent({
  bookingData: _bookingData,
  activeTab,
}: BookingContentProps) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {activeTab === 'prijzen' && (
        <div className="text-center text-gray-600">Booking form will be implemented here</div>
      )}
      {activeTab === 'reisinformatie' && (
        <div className="text-center text-gray-600">
          Reisinformatie content will be implemented here
        </div>
      )}
      {activeTab === 'faq' && (
        <div className="text-center text-gray-600">FAQ content will be implemented here</div>
      )}
    </div>
  );
}
