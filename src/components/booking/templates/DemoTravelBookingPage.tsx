'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

import DemoTravelDeparture, {
  type SiblingTrip,
  type TemplateFlightItem,
} from './DemoTravelDeparture';
import DemoTravelExtras from './DemoTravelExtras';
import DemoTravelFooter from './DemoTravelFooter';
import DemoTravelHeader, { type DemoTravelOrgInfo } from './DemoTravelHeader';
import DemoTravelHero from './DemoTravelHero';
import { FaqPanel, InfoPanel, PhotosPanel } from './DemoTravelPanels';
import DemoTravelPersons from './DemoTravelPersons';
import DemoTravelRooms from './DemoTravelRooms';
import DemoTravelStep2 from './DemoTravelStep2';
import DemoTravelSummary from './DemoTravelSummary';
import DemoTravelTabs, { type DemoTab } from './DemoTravelTabs';
import { DT_COLORS, DT_CONTAINER } from './DemoTravelTheme';
import { metropolis } from './MetropolisFont';

import type { PaymentProviders } from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

import {
  calculateBookingPrices,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import {
  type PersonConfig,
  useBookingFormState,
  useBookingHandlers,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';

interface FaqItem {
  question?: string;
  answer?: string;
}

interface ModalConfig {
  promotion_label?: string;
  [key: string]: string | undefined;
}

export interface DemoTravelBookingPageProps {
  trip: {
    id: string;
    trip_name: string;
    start_date: string;
    end_date: string;
  };
  durationDays: number;
  formattedPrice: string;
  modalConfig: ModalConfig;
  longInfo: string | null;
  faq: FaqItem[] | null;
  flights: TemplateFlightItem[];
  personsConfig: PersonConfig[] | string | null;
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentProviders: PaymentProviders;
  roomtypes: RoomTypeItem[];
  extras: ExtraItem[];
  tripId: string;
  organizationId: string;
  isSoldOut: boolean;
  headerImageUrl: string | null;
  org: DemoTravelOrgInfo;
  siblingTrips: SiblingTrip[];
  orgSlug: string;
  tripSlug: string;
}

type BookingState = ReturnType<typeof useBookingFormState>;

function buildHandlerDeps(params: {
  props: DemoTravelBookingPageProps;
  state: BookingState;
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
  router: ReturnType<typeof useRouter>;
}) {
  const { props, state, trackEvent, router } = params;
  return {
    travelers: state.travelers,
    setTravelers: state.setTravelers,
    selectedRooms: state.selectedRooms,
    setSelectedRooms: state.setSelectedRooms,
    selectedExtras: state.selectedExtras,
    setSelectedExtras: state.setSelectedExtras,
    setIsBooking: state.setIsBooking,
    setPostalCode: state.setPostalCode,
    setValidationErrors: state.setValidationErrors,
    aanhef: state.aanhef,
    first_name: state.first_name,
    last_name: state.last_name,
    address: state.address,
    postal_code: state.postal_code,
    city: state.city,
    land: state.land,
    date_of_birth: state.date_of_birth,
    phone: state.phone,
    emailadres: state.emailadres,
    termsAccepted: state.termsAccepted,
    paymentProvider: state.paymentProvider,
    paymentRegulation: state.paymentRegulation,
    tripId: props.tripId,
    organizationId: props.organizationId,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    discountCodeId: state.discountCodeId,
    discountAmount: state.discountAmount,
    roomtypes: props.roomtypes,
    extras: props.extras,
    trackEvent,
    router,
  };
}

function buildFormState(
  state: BookingState,
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'],
) {
  return {
    aanhef: state.aanhef,
    setAanhef: state.setAanhef,
    first_name: state.first_name,
    setFirstName: state.setFirstName,
    last_name: state.last_name,
    setLastName: state.setLastName,
    address: state.address,
    setAddress: state.setAddress,
    postal_code: state.postal_code,
    setPostalCode: state.setPostalCode,
    city: state.city,
    setCity: state.setCity,
    land: state.land,
    setLand: state.setLand,
    date_of_birth: state.date_of_birth,
    setDateOfBirth: state.setDateOfBirth,
    phone: state.phone,
    setPhone: state.setPhone,
    emailadres: state.emailadres,
    setEmailadres: state.setEmailadres,
    validationErrors: state.validationErrors,
    setValidationErrors: state.setValidationErrors,
    trackEvent,
    hasTrackedFormInteraction: state.hasTrackedFormInteraction,
  };
}

function StepOneSections({
  props,
  state,
  handlers,
  trackEvent,
}: {
  props: DemoTravelBookingPageProps;
  state: BookingState;
  handlers: ReturnType<typeof useBookingHandlers>;
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
}) {
  return (
    <div className="space-y-12">
      <DemoTravelDeparture
        tripName={props.trip.trip_name}
        startDate={props.trip.start_date}
        endDate={props.trip.end_date}
        durationDays={props.durationDays}
        flights={props.flights}
        siblingTrips={props.siblingTrips}
        orgSlug={props.orgSlug}
      />
      <DemoTravelPersons
        personsConfig={props.personsConfig}
        travelers={state.travelers}
        updateTraveler={handlers.updateTraveler}
        isSoldOut={props.isSoldOut}
        trackEvent={trackEvent}
      />
      <DemoTravelRooms
        roomtypes={props.roomtypes}
        selectedRooms={state.selectedRooms}
        handleRoomChange={handlers.handleRoomChange}
        isSoldOut={props.isSoldOut}
        trackEvent={trackEvent}
      />
      <DemoTravelExtras
        extras={props.extras}
        selectedExtras={state.selectedExtras}
        updateExtra={handlers.updateExtra}
        isSoldOut={props.isSoldOut}
        trackEvent={trackEvent}
      />
    </div>
  );
}

interface TabContentContext {
  props: DemoTravelBookingPageProps;
  state: BookingState;
  handlers: ReturnType<typeof useBookingHandlers>;
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
}

function StepTwoContent({ props, state, handlers, trackEvent }: TabContentContext) {
  function handleBackToOverview() {
    state.setBookingStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <DemoTravelStep2
      formState={buildFormState(state, trackEvent)}
      paymentProviders={props.paymentProviders}
      paymentProvider={state.paymentProvider}
      setPaymentProvider={state.setPaymentProvider}
      termsAccepted={state.termsAccepted}
      setTermsAccepted={state.setTermsAccepted}
      isBooking={state.isBooking}
      onBook={handlers.submitBooking}
      validationErrorTerms={state.validationErrors.terms}
      onBack={handleBackToOverview}
      trackEvent={trackEvent}
    />
  );
}

function BookingTabContent(context: TabContentContext) {
  const { props, state, handlers, trackEvent } = context;
  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-5">
      <div className="lg:col-span-3">
        {state.bookingStep === 1 ? (
          <StepOneSections
            props={props}
            state={state}
            handlers={handlers}
            trackEvent={trackEvent}
          />
        ) : (
          <StepTwoContent {...context} />
        )}
      </div>
      <div className="lg:col-span-2">
        <DemoTravelSummary {...buildSummaryProps(context)} />
      </div>
    </div>
  );
}

function buildSummaryProps({ props, state, handlers, trackEvent }: TabContentContext) {
  return {
    tripName: props.trip.trip_name,
    startDate: props.trip.start_date,
    endDate: props.trip.end_date,
    durationDays: props.durationDays,
    personsConfig: props.personsConfig,
    travelers: state.travelers,
    roomtypes: props.roomtypes,
    selectedRooms: state.selectedRooms,
    extras: props.extras,
    selectedExtras: state.selectedExtras,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    totalTravelers: handlers.getTotalTravelers(),
    totalSelectedSpots: handlers.getTotalSelectedSpots(),
    bookingStep: state.bookingStep,
    setBookingStep: state.setBookingStep,
    paymentRegulation: state.paymentRegulation,
    setPaymentRegulation: state.setPaymentRegulation,
    tripId: props.tripId,
    organizationId: props.organizationId,
    discountCodeId: state.discountCodeId,
    discountAmount: state.discountAmount,
    setDiscountCodeId: state.setDiscountCodeId,
    setDiscountAmount: state.setDiscountAmount,
    isSoldOut: props.isSoldOut,
    trackEvent,
  };
}

function buildDemoTravelGaConfig(props: DemoTravelBookingPageProps, state: BookingState) {
  // Same pricing formula as TabNavigation.tsx's default checkout flow — just
  // gives the GA funnel mirror a "value" for
  // begin_checkout/add_payment_info/purchase_attempt. mirrorPageView is left
  // at its default (true): this template renders instead of
  // DesktopBookingView/MobileBookingView, never alongside them, so there's
  // no sibling instance to double-count view_item against.
  const { total: bookingTotal } = calculateBookingPrices({
    selectedRooms: state.selectedRooms,
    selectedExtras: state.selectedExtras,
    roomtypes: props.roomtypes,
    extras: props.extras,
  });
  return { tripSlug: props.tripSlug, tripName: props.trip.trip_name, bookingTotal };
}

export default function DemoTravelBookingPage(props: DemoTravelBookingPageProps) {
  const state = useBookingFormState({ personsConfig: props.personsConfig });
  const router = useRouter();
  const { trackEvent } = useBookingAnalytics(
    props.tripId || '',
    buildDemoTravelGaConfig(props, state),
  );
  const handlers = useBookingHandlers(buildHandlerDeps({ props, state, trackEvent, router }));
  const [activeTab, setActiveTab] = useState<DemoTab>('booking');

  return (
    <div
      className={`min-h-screen ${metropolis.className}`}
      style={{
        // Reference site: only the hero's bg-product sweep and the footer
        // are colored -- the tab bar, booking sections, and info/photos/faq
        // panels all sit on plain white (spec §7).
        backgroundColor: DT_COLORS.white,
        fontSize: '18px',
        lineHeight: 1.5,
        letterSpacing: '-0.02em',
        color: DT_COLORS.muted,
      }}
    >
      <DemoTravelHeader org={props.org} />
      <DemoTravelHero
        tripName={props.trip.trip_name}
        formattedPrice={props.formattedPrice}
        modalConfig={props.modalConfig}
        headerImageUrl={props.headerImageUrl}
        isSoldOut={props.isSoldOut}
      />
      <DemoTravelTabs activeTab={activeTab} setActiveTab={setActiveTab} />
      <main className={`${DT_CONTAINER} pt-20 pb-[90px]`}>
        {activeTab === 'booking' && (
          <BookingTabContent
            props={props}
            state={state}
            handlers={handlers}
            trackEvent={trackEvent}
          />
        )}
        {activeTab === 'info' && <InfoPanel longInfo={props.longInfo} />}
        {activeTab === 'photos' && <PhotosPanel />}
        {activeTab === 'faq' && <FaqPanel faq={props.faq ?? undefined} />}
      </main>
      <DemoTravelFooter org={props.org} />
    </div>
  );
}
