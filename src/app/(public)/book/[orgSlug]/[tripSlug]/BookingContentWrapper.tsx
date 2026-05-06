'use client';

import { useState } from 'react';

import BookingContent from './BookingContent';
import TabNavigation from './TabNavigation';

interface BookingData {
  organization: {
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

interface BookingContentWrapperProps {
  bookingData: BookingData;
}

type Tab = 'prijzen' | 'reisinformatie' | 'faq';

export default function BookingContentWrapper({ bookingData }: BookingContentWrapperProps) {
  const [activeTab, _setActiveTab] = useState<Tab>('prijzen');

  return (
    <>
      {/* Tab Navigation */}
      <TabNavigation />

      {/* Tab Content */}
      <BookingContent bookingData={bookingData} activeTab={activeTab} />
    </>
  );
}
