'use client';

import { useEffect, useRef, useState } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { type GaMappingContext, mapInternalEventToGa } from '@/lib/analytics/ga-event-mapping';
import { trackMetaEvent } from '@/lib/analytics/meta';
import { mapInternalEventToMeta } from '@/lib/analytics/meta-event-mapping';

import { logAnalyticsEvent } from '@/app/actions/analytics';

// Simple UUID v4 generator (browser-compatible)
function generateUUID(): string {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  // Fallback for older browsers
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const val = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return val.toString(16);
  });
}

export type EventType =
  | 'view_page'
  | 'interaction_start'
  | 'interaction_persons'
  | 'interaction_rooms'
  | 'interaction_extras'
  | 'interaction_payment_schedule'
  | 'step_1_completed'
  | 'interaction_details_form'
  | 'interaction_payment_method'
  | 'step2_details'
  | 'purchase_attempt'
  | 'purchase_completed'
  | 'drop_off';

export type DeviceType = 'mobile' | 'desktop' | 'tablet';

const MOBILE_BREAKPOINT = 768;
const TABLET_BREAKPOINT = 1024;

interface AnalyticsContext {
  tripId: string;
  sessionId: string;
  deviceType: DeviceType;
}

interface UseBookingAnalyticsReturn {
  trackEvent: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
  sessionId: string | null;
  deviceType: DeviceType;
}

// Optional GA4 mirroring context. Callers that don't supply this (e.g. the
// success-page tracker) simply get no GA mirror — mapInternalEventToGa
// no-ops without trip/pricing context. See lib/analytics/ga-event-mapping.ts.
export type UseBookingAnalyticsConfig = GaMappingContext;

// Detect device type with improved tablet detection
function detectDeviceType(): DeviceType {
  if (typeof window === 'undefined') {
    return 'desktop';
  }

  const ua = navigator.userAgent;

  if (isTabletDevice(ua)) {
    return 'tablet';
  }
  if (isMobileDevice(ua)) {
    return 'mobile';
  }

  return detectDeviceByScreenWidth(window.innerWidth);
}

function isTabletDevice(ua: string): boolean {
  const isTabletUA = /(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua);
  const isIpadOS =
    /macintosh/i.test(ua) && navigator.maxTouchPoints && navigator.maxTouchPoints > 1;
  return isTabletUA || !!isIpadOS;
}

function isMobileDevice(ua: string): boolean {
  return /Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(
    ua,
  );
}

function detectDeviceByScreenWidth(width: number): DeviceType {
  if (width < MOBILE_BREAKPOINT) {
    return 'mobile';
  }
  if (width < TABLET_BREAKPOINT) {
    return 'tablet';
  }
  return 'desktop';
}

function getOrCreateSessionId(): string {
  const storageKey = 'analytics_session_id';
  let currentSessionId = sessionStorage.getItem(storageKey);

  if (!currentSessionId) {
    currentSessionId = generateUUID();
    sessionStorage.setItem(storageKey, currentSessionId);
  }

  return currentSessionId;
}

async function sendAnalyticsEvent(
  context: AnalyticsContext,
  eventType: EventType,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    await logAnalyticsEvent({
      tripId: context.tripId,
      sessionId: context.sessionId,
      eventType,
      deviceType: context.deviceType,
      metadata: metadata || null,
    });
  } catch {
    // intentionally ignored
  }
}

function trackRoomInteraction(
  context: AnalyticsContext,
  loggedRoomIds: React.MutableRefObject<Set<string>>,
  metadata?: Record<string, unknown>,
): Promise<void> | undefined {
  const roomId = (metadata?.roomTypeCountId || metadata?.roomType) as string | undefined;

  if (!roomId) {
    return;
  }

  if (loggedRoomIds.current.has(roomId)) {
    return;
  }

  loggedRoomIds.current.add(roomId);
  return sendAnalyticsEvent(context, 'interaction_rooms', metadata);
}

interface MirrorEventToGaOptions {
  eventType: EventType;
  metadata?: Record<string, unknown>;
  gaContext: GaMappingContext;
  // Omitted for call sites (like the view_page mount effect) that can never
  // fire purchase_attempt — the dedup check below is simply skipped then.
  hasFiredPurchaseAttempt?: React.MutableRefObject<boolean>;
  // Same: only trackEvent passes it, the view_page mount effect never pays.
  hasFiredPaymentInfo?: React.MutableRefObject<boolean>;
}

// Sends every GA4 and Meta event the internal event maps to. Returns whether
// anything was sent (the payment-info dedupe relies on it).
function sendMappedEvents(
  eventType: EventType,
  metadata: Record<string, unknown> | undefined,
  gaContext: GaMappingContext,
): boolean {
  const gaEvents = mapInternalEventToGa(eventType, metadata, gaContext);
  const metaEvents = mapInternalEventToMeta(eventType, gaContext);
  gaEvents.forEach((event) => trackGaEvent(event.name, event.params));
  metaEvents.forEach((event) => trackMetaEvent(event.name, event.params));
  return gaEvents.length + metaEvents.length > 0;
}

function isRepeatedPurchaseAttempt(
  hasFiredPurchaseAttempt?: React.MutableRefObject<boolean>,
): boolean {
  if (hasFiredPurchaseAttempt?.current) {
    return true;
  }
  if (hasFiredPurchaseAttempt) {
    hasFiredPurchaseAttempt.current = true;
  }
  return false;
}

// Checkout templates pre-select a payment method, and add_payment_info is
// otherwise only mirrored when the visitor changes it — so a visitor who kept
// the default never reported it. Submitting the booking is when the payment
// info is final, so it is sent then (with the submitted method) unless a
// change already sent it on this page load.
function mirrorPendingPaymentInfo(options: MirrorEventToGaOptions): void {
  const { metadata, gaContext, hasFiredPaymentInfo } = options;
  if (!hasFiredPaymentInfo || hasFiredPaymentInfo.current) {
    return;
  }
  hasFiredPaymentInfo.current = sendMappedEvents('interaction_payment_method', metadata, gaContext);
}

// Mirrors an internal booking-funnel event to GA4 and the Meta pixel
// (trackMetaEvent, a no-op without the pixel). trackGaEvent pushes to the
// GTM dataLayer or calls gtag, depending on what OrgAnalytics loaded for this
// organization; a no-op when it loaded neither). purchase_attempt
// isn't deduplicated by trackDeduplicatedEvent below (see its call site), so
// it gets its own once-per-page-load guard here for the GA mirror.
function mirrorEventToGa(options: MirrorEventToGaOptions): void {
  const { eventType, metadata, gaContext, hasFiredPaymentInfo } = options;

  if (eventType === 'purchase_attempt') {
    if (isRepeatedPurchaseAttempt(options.hasFiredPurchaseAttempt)) {
      return;
    }
    mirrorPendingPaymentInfo(options);
  }

  const sent = sendMappedEvents(eventType, metadata, gaContext);
  if (sent && eventType === 'interaction_payment_method' && hasFiredPaymentInfo) {
    hasFiredPaymentInfo.current = true;
  }
}

// Keeps a ref pointed at the latest gaConfig without re-running on every
// render — the mount effect and trackEvent below both need the current
// pricing/trip context, but neither should re-fire just because the caller
// passed a new gaConfig object reference (refs may only be written outside
// of render, so this update happens in an effect with no dependency array).
function useLatestGaContext(gaConfig: GaMappingContext): React.MutableRefObject<GaMappingContext> {
  const gaContextRef = useRef<GaMappingContext>(gaConfig);
  useEffect(() => {
    gaContextRef.current = gaConfig;
  });
  return gaContextRef;
}

function useSessionAndViewTracking(params: {
  tripId: string;
  gaContextRef: React.MutableRefObject<GaMappingContext>;
}): { sessionId: string | null; deviceType: DeviceType } {
  const { tripId, gaContextRef } = params;
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [deviceType, setDeviceType] = useState<DeviceType>('desktop');
  const hasLoggedView = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const currentSessionId = getOrCreateSessionId();
    const currentDeviceType = detectDeviceType();

    // TODO(5E): refactor to avoid setState in effect body
    setSessionId(currentSessionId);
    setDeviceType(currentDeviceType);

    if (!hasLoggedView.current) {
      hasLoggedView.current = true;
      const context = { tripId, sessionId: currentSessionId, deviceType: currentDeviceType };
      sendAnalyticsEvent(context, 'view_page');
      mirrorEventToGa({ eventType: 'view_page', gaContext: gaContextRef.current });
    }
  }, [tripId, gaContextRef]);

  return { sessionId, deviceType };
}

interface DeduplicatedEventOptions {
  context: AnalyticsContext;
  eventType: EventType;
  deduplicationMap: Record<string, React.MutableRefObject<boolean>>;
  metadata?: Record<string, unknown>;
}

function trackDeduplicatedEvent(options: DeduplicatedEventOptions): Promise<void> | undefined {
  const ref = options.deduplicationMap[options.eventType];

  if (ref?.current) {
    return;
  }

  if (ref) {
    ref.current = true;
  }

  return sendAnalyticsEvent(options.context, options.eventType, options.metadata);
}

/**
 * Custom hook for tracking booking analytics events
 *
 * Features:
 * - Session management via sessionStorage
 * - Device type detection (mobile/desktop/tablet)
 * - Auto-log view_page event on mount
 * - Helper function to track custom events
 */
export function useBookingAnalytics(
  tripId: string,
  gaConfig: UseBookingAnalyticsConfig = {},
): UseBookingAnalyticsReturn {
  const gaContextRef = useLatestGaContext(gaConfig);
  const hasFiredGaPurchaseAttempt = useRef(false);
  const hasFiredGaPaymentInfo = useRef(false);
  const loggedRoomInteractionIds = useRef<Set<string>>(new Set());

  const deduplicationRefs = {
    interaction_start: useRef(false),
    interaction_persons: useRef(false),
    interaction_extras: useRef(false),
    interaction_payment_schedule: useRef(false),
    step_1_completed: useRef(false),
    interaction_details_form: useRef(false),
    interaction_payment_method: useRef(false),
  };

  const { sessionId, deviceType } = useSessionAndViewTracking({ tripId, gaContextRef });

  const trackEvent = async (
    eventType: EventType,
    metadata?: Record<string, unknown>,
  ): Promise<void> => {
    mirrorEventToGa({
      eventType,
      metadata,
      gaContext: gaContextRef.current,
      hasFiredPurchaseAttempt: hasFiredGaPurchaseAttempt,
      hasFiredPaymentInfo: hasFiredGaPaymentInfo,
    });

    if (!sessionId) {
      return;
    }

    const context: AnalyticsContext = { tripId, sessionId, deviceType };

    if (eventType === 'interaction_rooms') {
      await trackRoomInteraction(context, loggedRoomInteractionIds, metadata);
      return;
    }

    await trackDeduplicatedEvent({
      context,
      eventType,
      deduplicationMap: deduplicationRefs,
      metadata,
    });
  };

  return { trackEvent, sessionId, deviceType };
}
