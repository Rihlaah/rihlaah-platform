'use client';

import { useEffect, useRef, useState } from 'react';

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
  } catch (error) {
    console.error(`Failed to log ${eventType} event:`, error);
  }
}

function trackRoomInteraction(
  context: AnalyticsContext,
  loggedRoomIds: React.MutableRefObject<Set<string>>,
  metadata?: Record<string, unknown>,
): Promise<void> | undefined {
  const roomId = (metadata?.roomTypeCountId || metadata?.roomType) as string | undefined;

  if (!roomId) {
    console.warn('interaction_rooms event missing room identifier in metadata');
    return;
  }

  if (loggedRoomIds.current.has(roomId)) {
    return;
  }

  loggedRoomIds.current.add(roomId);
  return sendAnalyticsEvent(context, 'interaction_rooms', metadata);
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
export function useBookingAnalytics(tripId: string): UseBookingAnalyticsReturn {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [deviceType, setDeviceType] = useState<DeviceType>('desktop');
  const hasLoggedView = useRef(false);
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

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const currentSessionId = getOrCreateSessionId();
    const currentDeviceType = detectDeviceType();

    // TODO(5E): refactor to avoid setState in effect body
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessionId(currentSessionId);
    setDeviceType(currentDeviceType);

    if (!hasLoggedView.current) {
      hasLoggedView.current = true;
      const context = { tripId, sessionId: currentSessionId, deviceType: currentDeviceType };
      sendAnalyticsEvent(context, 'view_page');
    }
  }, [tripId]);

  const trackEvent = async (
    eventType: EventType,
    metadata?: Record<string, unknown>,
  ): Promise<void> => {
    if (!sessionId) {
      console.warn('Cannot track event: sessionId not initialized');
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
