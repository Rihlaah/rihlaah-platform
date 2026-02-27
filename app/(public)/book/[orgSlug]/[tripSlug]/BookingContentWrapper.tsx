'use client';

import { useState } from 'react';

import BookingContent from './BookingContent';
import TabNavigation from './TabNavigation';

interface BookingData {
  organisation: {
    id: string;
    name: string;
    slug: string;
    branding?: any;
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
  roomtypes: any[];
  extras: any[];
  settings: any;
}

interface BookingContentWrapperProps {
  bookingData: BookingData;
}

type Tab = 'prijzen' | 'reisinformatie' | 'faq';

export default function BookingContentWrapper({ bookingData }: BookingContentWrapperProps) {
  const [activeTab, setActiveTab] = useState<Tab>('prijzen');

  return (
    <>
      {/* Tab Navigation */}
      <TabNavigation activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Tab Content */}
      <BookingContent bookingData={bookingData} activeTab={activeTab} />
    </>
  );
}
