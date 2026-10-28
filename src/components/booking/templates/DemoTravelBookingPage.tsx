'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';
import { type DiscountValidationState, useDiscountValidation } from '@/hooks/useDiscountValidation';

import DemoTravelDeparture, { type TemplateFlightItem } from './DemoTravelDeparture';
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
import type { PersonTypeConfig } from '@/lib/types/person-type';

import {
  calculateBookingPrices,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import {
  useBookingFormState,
  useBookingHandlers,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';

interface FaqItem {
  id?: string;
  question?: string;
  answer?: string;
  // Optional: when present, the FAQ tab shows the reference's category filter.
  category?: string;
}

interface ModalConfig {
  promotion_label?: string;
  [key: string]: string | undefined;
}

// Part of the CustomCheckoutTemplateProps contract. This template no longer
// renders the "Andere reisdata" list (Trello #207), so the value is accepted
// but unused here.
export interface SiblingTrip {
  slug: string;
  tripName: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  minPrice: number | null;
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
  personTypes: PersonTypeConfig[];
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
    setBookingError: state.setBookingError,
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
    setDiscountCodeId: state.setDiscountCodeId,
    setDiscountAmount: state.setDiscountAmount,
    priceConfirmation: state.priceConfirmation,
    setPriceConfirmation: state.setPriceConfirmation,
    roomtypes: props.roomtypes,
    extras: props.extras,
    personTypes: props.personTypes,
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
      />
      <DemoTravelPersons
        personTypes={props.personTypes}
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
  discount: DiscountValidationState;
}

function StepTwoContent(context: TabContentContext) {
  const { state, trackEvent, discount } = context;
  return (
    <DemoTravelStep2
      formState={buildFormState(state, trackEvent)}
      order={buildOrderProps(context)}
      discount={discount}
      payment={buildPaymentProps(context)}
      companyName={context.props.org.companyName}
      termsError={state.validationErrors.terms}
    />
  );
}

function buildPaymentProps({ props, state, handlers, trackEvent }: TabContentContext) {
  return {
    paymentProviders: props.paymentProviders,
    paymentProvider: state.paymentProvider,
    setPaymentProvider: state.setPaymentProvider,
    setTermsAccepted: state.setTermsAccepted,
    isBooking: state.isBooking,
    onBook: handlers.submitBooking,
    bookingError: state.bookingError,
    onDismissBookingError: () => state.setBookingError(null),
    confirmationRequired: state.priceConfirmation !== null,
    trackEvent,
  };
}

function buildOrderProps({ props, state }: TabContentContext) {
  return {
    tripName: props.trip.trip_name,
    personTypes: props.personTypes,
    travelers: state.travelers,
    roomtypes: props.roomtypes,
    selectedRooms: state.selectedRooms,
    extras: props.extras,
    selectedExtras: state.selectedExtras,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    paymentRegulation: state.paymentRegulation,
    discountAmount: state.discountAmount,
  };
}

// Reference layout: 793 / 529 columns with an 18px gutter. The "Uw
// selectie" panel top-aligns with the first card, not with the "1.
// Vertrekdatum" heading above it (Trello #204) -- the heading is 42px tall
// with a 30px gap, hence the 72px offset.
function BookingTabContent(context: TabContentContext) {
  const { props, state, handlers, trackEvent } = context;
  return (
    <div className="grid grid-cols-1 items-start gap-[18px] lg:grid-cols-[793fr_529fr]">
      <StepOneSections props={props} state={state} handlers={handlers} trackEvent={trackEvent} />
      <div className="lg:mt-[72px]">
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
    personTypes: props.personTypes,
    travelers: state.travelers,
    roomtypes: props.roomtypes,
    selectedRooms: state.selectedRooms,
    extras: props.extras,
    selectedExtras: state.selectedExtras,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    totalTravelers: handlers.getRoomPersonCount(),
    totalBookedPlaces: handlers.getBookedPlaceCount(),
    totalSelectedSpots: handlers.getTotalSelectedSpots(),
    bookingStep: state.bookingStep,
    setBookingStep: state.setBookingStep,
    paymentRegulation: state.paymentRegulation,
    setPaymentRegulation: state.setPaymentRegulation,
    discountAmount: state.discountAmount,
    isSoldOut: props.isSoldOut,
    trackEvent,
  };
}

function buildDemoTravelGaConfig(props: DemoTravelBookingPageProps, bookingTotal: number) {
  // Same pricing formula as TabNavigation.tsx's default checkout flow — just
  // gives the GA funnel mirror a "value" for
  // begin_checkout/add_payment_info/purchase_attempt. mirrorPageView is left
  // at its default (true): this template renders instead of
  // DesktopBookingView/MobileBookingView, never alongside them, so there's
  // no sibling instance to double-count view_item against.
  return { tripSlug: props.tripSlug, tripName: props.trip.trip_name, bookingTotal };
}

// The discount code is entered on step 2 (Trello #213) but its state has to
// outlive the step switch, so the validation hook lives here and is handed
// down to both the step-2 field and (as the amount) the summary panel.
// `discountValidationBase` must be the amount the customer pays BEFORE the
// promo code -- i.e. gross subTotal minus any person-type discounts -- so
// minimum-amount/percentage promo math matches BookingSummary.tsx and
// doesn't shift just because subTotal became gross of person discounts
// (card #240 follow-up).
function useTemplateDiscount(
  props: DemoTravelBookingPageProps,
  state: BookingState,
  discountValidationBase: number,
): DiscountValidationState {
  return useDiscountValidation({
    organizationId: props.organizationId,
    tripId: props.tripId,
    subTotal: discountValidationBase,
    paxCount: Object.values(state.travelers).reduce((sum, count) => sum + count, 0),
    discountCodeId: state.discountCodeId,
    setDiscountCodeId: state.setDiscountCodeId,
    setDiscountAmount: state.setDiscountAmount,
  });
}

// Step 1 is the reference product page: hero, tab bar and the tab panels.
// The details step (Trello #223) renders none of these -- only the form.
function ProductPage({
  activeTab,
  setActiveTab,
  ...context
}: TabContentContext & { activeTab: DemoTab; setActiveTab: (tab: DemoTab) => void }) {
  const { props } = context;
  return (
    <>
      <DemoTravelHero
        tripName={props.trip.trip_name}
        formattedPrice={props.formattedPrice}
        modalConfig={props.modalConfig}
        headerImageUrl={props.headerImageUrl}
        isSoldOut={props.isSoldOut}
      />
      <DemoTravelTabs activeTab={activeTab} setActiveTab={setActiveTab} />
      {/* Tab panels start 80px under the tab bar on the reference, 40px on mobile. */}
      <main className={`${DT_CONTAINER} pt-10 pb-[90px] md:pt-20`}>
        {activeTab === 'booking' && <BookingTabContent {...context} />}
        {activeTab === 'info' && <InfoPanel longInfo={props.longInfo} />}
        {activeTab === 'photos' && <PhotosPanel />}
        {activeTab === 'faq' && <FaqPanel faq={props.faq ?? undefined} />}
      </main>
    </>
  );
}

// The reference checkout is a separate URL, so its only way back to the
// product page is the browser's Back button; the details step has no
// "Terug" link (Trello #223). Mirror that: push a history entry when step 2
// opens and step back on popstate. Next.js patches pushState, so the
// router's own state survives the extra entry. The guard keeps React's
// double-invoked dev effects from pushing twice.
function useStepTwoHistory(state: BookingState) {
  const { bookingStep, setBookingStep } = state;
  useEffect(() => {
    if (bookingStep !== 2) {
      return undefined;
    }
    if (window.history.state?.demoTravelStep !== 2) {
      window.history.pushState({ demoTravelStep: 2 }, '');
    }
    function handlePopState() {
      setBookingStep(1);
      window.scrollTo({ top: 0 });
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [bookingStep, setBookingStep]);
}

export default function DemoTravelBookingPage(props: DemoTravelBookingPageProps) {
  const state = useBookingFormState({ personTypes: props.personTypes });
  const router = useRouter();
  const {
    subTotal,
    discount: personsDiscountAmount,
    total,
  } = calculateBookingPrices({
    selectedRooms: state.selectedRooms,
    selectedExtras: state.selectedExtras,
    roomtypes: props.roomtypes,
    extras: props.extras,
    travelers: state.travelers,
    personTypes: props.personTypes,
  });
  const { trackEvent } = useBookingAnalytics(
    props.tripId || '',
    buildDemoTravelGaConfig(props, total),
  );
  const handlers = useBookingHandlers(buildHandlerDeps({ props, state, trackEvent, router }));
  const discount = useTemplateDiscount(props, state, subTotal - personsDiscountAmount);
  const [activeTab, setActiveTab] = useState<DemoTab>('booking');
  const context = { props, state, handlers, trackEvent, discount };
  useStepTwoHistory(state);
  const isDetailsStep = state.bookingStep === 2;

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
      {isDetailsStep ? (
        <StepTwoContent {...context} />
      ) : (
        <ProductPage {...context} activeTab={activeTab} setActiveTab={setActiveTab} />
      )}
      <DemoTravelFooter org={props.org} />
    </div>
  );
}
