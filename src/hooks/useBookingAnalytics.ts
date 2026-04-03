'use client';

import { useEffect, useRef, useState } from 'react';

import { logAnalyticsEvent } from '@/app/actions/analytics';

// Simple UUID v4 generator (browser-compatible)
function generateUUID(): string {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  // Fallback for older browsers
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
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

interface UseBookingAnalyticsReturn {
  trackEvent: (eventType: EventType, metadata?: Record<string, any>) => Promise<void>;
  sessionId: string | null;
  deviceType: DeviceType;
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
  const hasLoggedInteraction = useRef(false);
  const hasLoggedInteractionPersons = useRef(false);
  const loggedRoomInteractionIds = useRef<Set<string>>(new Set());
  const hasLoggedInteractionExtras = useRef(false);
  const hasLoggedInteractionPaymentSchedule = useRef(false);
  const hasLoggedStep1Completed = useRef(false);
  const hasLoggedInteractionDetailsForm = useRef(false);
  const hasLoggedInteractionPaymentMethod = useRef(false);

  // Detect device type with improved tablet detection
  const detectDeviceType = (): DeviceType => {
    if (typeof window === 'undefined') {
      return 'desktop';
    }

    const ua = navigator.userAgent;
    const width = window.innerWidth;

    // 1. Check specifieke tablet strings in User Agent
    const isTabletUA = /(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua);

    // 2. CRUCIAAL: Check voor iPadOS 13+ (Doet zich voor als Macintosh, maar heeft touch)
    // Als het 'Macintosh' is EN maxTouchPoints > 0, is het een iPad.
    const isIpadOS =
      /macintosh/i.test(ua) && navigator.maxTouchPoints && navigator.maxTouchPoints > 1;

    if (isTabletUA || isIpadOS) {
      return 'tablet';
    }

    // 3. Check mobiele strings
    const isMobileUA =
      /Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(
        ua,
      );

    if (isMobileUA) {
      return 'mobile';
    }

    // 4. Fallback op schermbreedte (voor gevallen waar UA onduidelijk is)
    // Mobile: < 768px
    // Tablet: >= 768px en < 1024px
    // Desktop: >= 1024px
    if (width < 768) {
      return 'mobile';
    }
    if (width >= 768 && width < 1024) {
      return 'tablet';
    }

    return 'desktop';
  };

  // Initialize session and device type on mount
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    // Get or create session ID
    const storageKey = 'analytics_session_id';
    let currentSessionId = sessionStorage.getItem(storageKey);

    if (!currentSessionId) {
      currentSessionId = generateUUID();
      sessionStorage.setItem(storageKey, currentSessionId);
    }

    // TODO(5E): refactor to avoid setState in effect body
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessionId(currentSessionId);

    setDeviceType(detectDeviceType());

    // Auto-log view_page event (only once per page load)
    if (!hasLoggedView.current && currentSessionId) {
      hasLoggedView.current = true;
      logAnalyticsEvent({
        tripId,
        sessionId: currentSessionId,
        eventType: 'view_page',
        deviceType: detectDeviceType(),
        metadata: null,
      }).catch((error) => {
        console.error('Failed to log view_page event:', error);
      });
    }
  }, [tripId]);

  // Track custom events
  const trackEvent = async (
    eventType: EventType,
    metadata?: Record<string, any>,
  ): Promise<void> => {
    if (!sessionId) {
      console.warn('Cannot track event: sessionId not initialized');
      return;
    }

    // Special handling for interaction_rooms: deduplicate per room ID
    if (eventType === 'interaction_rooms') {
      // Extract room identifier from metadata (prefer roomTypeCountId, fallback to roomType)
      const roomId = metadata?.roomTypeCountId || metadata?.roomType;

      if (!roomId) {
        console.warn('interaction_rooms event missing room identifier in metadata');
        return;
      }

      // Check if this specific room has already been logged in this session
      if (loggedRoomInteractionIds.current.has(roomId)) {
        return; // Already logged this room in this session
      }

      // Mark this room as logged
      loggedRoomInteractionIds.current.add(roomId);

      try {
        await logAnalyticsEvent({
          tripId,
          sessionId,
          eventType,
          deviceType,
          metadata: metadata || null,
        });
      } catch (error) {
        console.error(`Failed to log ${eventType} event:`, error);
        // Don't throw error to prevent breaking user experience
      }
      return;
    }

    // Prevent duplicate events (1x per session) for other event types
    const deduplicationMap: Record<string, React.MutableRefObject<boolean>> = {
      interaction_start: hasLoggedInteraction,
      interaction_persons: hasLoggedInteractionPersons,
      interaction_extras: hasLoggedInteractionExtras,
      interaction_payment_schedule: hasLoggedInteractionPaymentSchedule,
      step_1_completed: hasLoggedStep1Completed,
      interaction_details_form: hasLoggedInteractionDetailsForm,
      interaction_payment_method: hasLoggedInteractionPaymentMethod,
    };

    const ref = deduplicationMap[eventType];
    if (ref && ref.current) {
      return; // Already logged this event type in this session
    }

    // Mark as logged for deduplication
    if (ref) {
      ref.current = true;
    }

    try {
      await logAnalyticsEvent({
        tripId,
        sessionId,
        eventType,
        deviceType,
        metadata: metadata || null,
      });
    } catch (error) {
      console.error(`Failed to log ${eventType} event:`, error);
      // Don't throw error to prevent breaking user experience
    }
  };

  return {
    trackEvent,
    sessionId,
    deviceType,
  };
}
