'use client';

import { useEffect, useState } from 'react';

import { validateDiscountCode } from '@/lib/actions/validate-discount';

import type { EventType } from '@/hooks/useBookingAnalytics';

interface PersonConfig {
  name: string;
  description?: string;
  active?: boolean;
  sortOrder?: number;
  order?: number;
}

interface RoomType {
  id: string;
  room_type?: string;
  room_type_count_id?: string;
  price_per_person?: number;
  is_bookable?: boolean;
  [key: string]: unknown;
}

interface Extra {
  code?: string;
  id?: string;
  name?: string;
  price_per_person?: number;
  unit_price?: number;
  price_type?: string;
  is_active?: boolean;
  [key: string]: unknown;
}

interface BookingSummaryProps {
  tripName: string;
  startDate?: string | null;
  endDate?: string | null;
  durationDays: number;
  personsConfig: PersonConfig[] | string | null;
  travelers: Record<string, number>;
  roomtypes: RoomType[];
  selectedRooms: Record<string, number>;
  extras: Extra[];
  selectedExtras: Record<string, number>;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  textColor?: string | null;
  headerBackgroundColor?: string | null;
  depositEnabled: boolean;
  depositPercentage: number | null;
  totalTravelers: number;
  totalSelectedSpots: number;
  bookingStep: 1 | 2;
  setBookingStep: (step: 1 | 2) => void;
  paymentRegulation: 'full' | 'deposit';
  setPaymentRegulation: (method: 'full' | 'deposit') => void;
  tripId: string;
  organisationId: string;
  discountCodeId: string | null;
  discountAmount: number;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountAmount: (amount: number) => void;
  isSoldOut?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

export default function BookingSummary({
  tripName = '',
  startDate = null,
  endDate = null,
  durationDays = 0,
  personsConfig,
  travelers = {},
  roomtypes = [],
  selectedRooms = {},
  extras = [],
  selectedExtras = {},
  backgroundColor,
  buttonColor,
  textColor,
  headerBackgroundColor,
  depositEnabled = false,
  depositPercentage = null,
  totalTravelers = 0,
  totalSelectedSpots = 0,
  bookingStep,
  setBookingStep,
  paymentRegulation,
  setPaymentRegulation,
  tripId,
  organisationId,
  discountCodeId,
  discountAmount,
  setDiscountCodeId,
  setDiscountAmount,
  isSoldOut = false,
  trackEvent,
}: BookingSummaryProps) {
  // Discount code state (local UI state only)
  const [discountCode, setDiscountCode] = useState<string>('');
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [discountMessage, setDiscountMessage] = useState<string | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [lastValidatedSubtotal, setLastValidatedSubtotal] = useState<number>(0);
  const [lastValidatedPaxCount, setLastValidatedPaxCount] = useState<number>(0);
  const [showDiscountInput, setShowDiscountInput] = useState<boolean>(false);
  const [lastValidatedCode, setLastValidatedCode] = useState<string | null>(null); // Store the code string for re-validation

  // Parse personsConfig to get list of person types
  const getPersonsList = () => {
    if (!personsConfig) {
      return [
        { name: 'Volwassenen', description: 'Vanaf 12 jaar' },
        { name: 'Kinderen', description: '2 t/m 11 jaar' },
        { name: "Baby's", description: '0 t/m 1 jaar' },
      ];
    }

    let parsed: unknown = personsConfig;
    if (typeof personsConfig === 'string') {
      try {
        parsed = JSON.parse(personsConfig);
      } catch {
        return [];
      }
    }

    if (Array.isArray(parsed)) {
      return parsed
        .filter((person: PersonConfig) => person.active !== false)
        .sort((personA: PersonConfig, personB: PersonConfig) => {
          const orderA = personA.sortOrder ?? personA.order ?? 999;
          const orderB = personB.sortOrder ?? personB.order ?? 999;
          return orderA - orderB;
        });
    }

    return [];
  };

  const personsList = getPersonsList();

  // Format date
  const formatDate = (dateString: string | null): string => {
    if (!dateString) {
      return '';
    }
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('nl-NL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  // Format amount with 2 decimals
  const formatAmount = (amount: number): string => {
    return new Intl.NumberFormat('nl-NL', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  // Calculate subtotal
  const subTotal =
    // Kamers (Aantal kamers * Prijs p.p.)
    Object.entries(selectedRooms).reduce((acc, [id, count]) => {
      const room = roomtypes.find((rt) => rt.id === id);
      return acc + count * (room?.price_per_person || 0);
    }, 0) +
    // Extra's
    Object.entries(selectedExtras).reduce((acc, [key, count]) => {
      // Extract index from key format: extra-{index}-{code/id/name}
      const match = key.match(/^extra-(\d+)-/);
      if (match) {
        const index = parseInt(match[1]);
        // Filter active extras and get unique ones (same logic as rendering)
        const activeExtras = extras.filter((extra) => extra.is_active !== false);
        const seen = new Map<string, { extra: Extra; originalIndex: number }>();
        activeExtras.forEach((extra, idx) => {
          const identifier = extra.code || extra.id || extra.name || `unnamed-${idx}`;
          if (!seen.has(identifier)) {
            seen.set(identifier, { extra, originalIndex: idx });
          }
        });
        const uniqueExtras = Array.from(seen.values());
        const found = uniqueExtras.find(({ originalIndex }) => originalIndex === index);
        const extra = found?.extra;

        if (extra) {
          const price = extra.price_per_person || extra.unit_price || 0;
          const priceType = extra.price_type || 'per_person';

          if (priceType === 'per_booking') {
            // Per booking: just add once if count > 0
            if (count > 0) {
              return acc + price;
            }
          } else {
            // Per person: multiply by count
            return acc + count * price;
          }
        }
      }
      return acc;
    }, 0);

  // Calculate total pax count
  const paxCount = Object.values(travelers).reduce((acc, count) => acc + count, 0);

  // Re-validate discount code when booking details change (instead of resetting)
  useEffect(() => {
    // Only re-validate if we have an applied discount code and the subtotal or pax count changed
    if (
      discountCodeId &&
      lastValidatedCode &&
      (subTotal !== lastValidatedSubtotal || paxCount !== lastValidatedPaxCount)
    ) {
      // Re-validate the existing discount code with the new subtotal/pax count
      const revalidateDiscount = async () => {
        setIsValidating(true);
        setDiscountError(null);
        setDiscountMessage(null);

        try {
          const result = await validateDiscountCode(
            lastValidatedCode,
            organisationId,
            tripId,
            subTotal,
            paxCount,
          );

          if (result.success) {
            // Code is still valid, update the discount amount
            setDiscountAmount(result.discountAmount);
            setDiscountCodeId(result.codeId || null);
            setDiscountMessage(result.message || 'Korting toegepast');
            setDiscountError(null);
            setLastValidatedSubtotal(subTotal);
            setLastValidatedPaxCount(paxCount);
          } else {
            // Code is no longer valid (e.g., minimum amount not met)
            setDiscountAmount(0);
            setDiscountCodeId(null);
            setDiscountError(result.message || 'Code niet meer geldig voor dit bedrag');
            setDiscountMessage(null);
            // Keep the code in the input field so user can see what happened
          }
        } catch (error) {
          console.error('Error re-validating discount code:', error);
          // On error, remove the discount and show a warning
          setDiscountAmount(0);
          setDiscountCodeId(null);
          setDiscountError(
            'Korting kon niet opnieuw worden gevalideerd. Controleer de code opnieuw.',
          );
          setDiscountMessage(null);
        } finally {
          setIsValidating(false);
        }
      };

      revalidateDiscount();
    }
  }, [
    subTotal,
    paxCount,
    discountCodeId,
    lastValidatedSubtotal,
    lastValidatedPaxCount,
    lastValidatedCode,
    organisationId,
    tripId,
    setDiscountAmount,
    setDiscountCodeId,
  ]);

  // Handle discount code application
  const handleApplyDiscount = async () => {
    if (!discountCode.trim()) {
      setDiscountError('Voer een kortingscode in');
      return;
    }

    setIsValidating(true);
    setDiscountError(null);
    setDiscountMessage(null);

    try {
      const result = await validateDiscountCode(
        discountCode.trim(),
        organisationId,
        tripId,
        subTotal,
        paxCount,
      );

      if (result.success) {
        setDiscountAmount(result.discountAmount);
        setDiscountCodeId(result.codeId || null);
        setDiscountMessage(result.message || 'Korting toegepast');
        setDiscountError(null);
        setLastValidatedSubtotal(subTotal);
        setLastValidatedPaxCount(paxCount);
        setLastValidatedCode(discountCode.trim()); // Store the code for re-validation
      } else {
        setDiscountAmount(0);
        setDiscountCodeId(null);
        setDiscountError(result.message || 'Code niet geldig');
        setDiscountMessage(null);
        setLastValidatedCode(null); // Clear stored code on failure
      }
    } catch (error) {
      console.error('Error validating discount code:', error);
      setDiscountAmount(0);
      setDiscountCodeId(null);
      setDiscountError('Er is een fout opgetreden bij het valideren van de code');
      setDiscountMessage(null);
    } finally {
      setIsValidating(false);
    }
  };

  // Calculate total with discount
  const total = Math.max(0, subTotal - discountAmount);

  // Bereken aanbetaling als deposit is geselecteerd
  const depositAmount =
    depositEnabled && depositPercentage && paymentRegulation === 'deposit'
      ? total * (depositPercentage / 100)
      : 0;

  return (
    <div className={`flex w-full flex-col ${bookingStep === 1 ? '' : 'h-full min-h-0'}`}>
      {bookingStep === 1 ? (
        <>
          {/* Header (Buiten de kaart, net als andere secties) */}
          <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
            &nbsp;&nbsp;&nbsp;Boekingssamenvatting
          </h2>

          {/* Ticket Card */}
          <div className="w-full rounded-[32px] border border-gray-100/50 bg-white p-8 shadow-sm">
            <div className="rounded-2xl bg-white p-6 pt-3">
              {/* Reisnaam */}
              <h3
                className="mb-2 text-center text-2xl font-bold"
                style={{ color: textColor || '#000' }}
              >
                {tripName}
              </h3>

              {/* Divider */}
              <div className="my-3 border-b-2 border-dashed border-gray-200"></div>

              {/* Reisdata */}
              <div className="mb-4">
                <h4 className="mb-3 text-lg font-bold" style={{ color: textColor || '#000' }}>
                  Reisdata
                </h4>
                <div className="space-y-2 text-lg">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Aantal dagen:</span>
                    <span className="font-medium" style={{ color: textColor || '#000' }}>
                      {durationDays}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Heenreis:</span>
                    <span className="font-medium" style={{ color: textColor || '#000' }}>
                      {formatDate(startDate)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Terugreis:</span>
                    <span className="font-medium" style={{ color: textColor || '#000' }}>
                      {formatDate(endDate)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Personen */}
              <div className="mb-4">
                <h4 className="mb-3 text-lg font-bold" style={{ color: textColor || '#000' }}>
                  Personen
                </h4>
                <div className="space-y-2 text-lg">
                  {personsList.map((person: PersonConfig) => {
                    const count = travelers[person.name] || 0;
                    return (
                      <div key={person.name} className="flex justify-between">
                        <span className="text-gray-600">{person.name}:</span>
                        <span className="font-medium" style={{ color: textColor || '#000' }}>
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Kamers */}
              <div className="mb-4">
                <h4 className="mb-3 text-lg font-bold" style={{ color: textColor || '#000' }}>
                  Kamers
                </h4>
                <div className="space-y-2 text-lg">
                  {roomtypes.map((room) => {
                    const quantity = selectedRooms[room.room_type_count_id || room.id] || 0;
                    return (
                      <div key={room.id} className="flex justify-between">
                        <span className="text-gray-600">{room.room_type}:</span>
                        <span className="font-medium" style={{ color: textColor || '#000' }}>
                          {quantity}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Extra's */}
              {(() => {
                // Filter active extras and remove duplicates based on code/id/name
                // Use same logic as ExtrasSection
                const activeExtras = extras.filter((extra) => extra.is_active !== false);

                // Remove duplicates by creating a map based on identifier
                const seen = new Map<string, { extra: Extra; originalIndex: number }>();
                activeExtras.forEach((extra, index) => {
                  const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`;
                  if (!seen.has(identifier)) {
                    seen.set(identifier, { extra, originalIndex: index });
                  }
                });

                const uniqueExtras = Array.from(seen.values());

                if (uniqueExtras.length === 0) {
                  return null;
                }

                return (
                  <div className="mb-4">
                    <h4 className="mb-3 text-lg font-bold" style={{ color: textColor || '#000' }}>
                      Extra&apos;s
                    </h4>
                    <div className="space-y-2 text-lg">
                      {uniqueExtras.map(({ extra, originalIndex }) => {
                        // Use same key logic as ExtrasSection
                        const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
                        const quantity = selectedExtras[extraKey] || 0;
                        return (
                          <div key={extraKey} className="flex justify-between">
                            <span className="text-gray-600">{extra.name}:</span>
                            <span className="font-medium" style={{ color: textColor || '#000' }}>
                              {quantity}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Prijsblok */}
              <div
                className="mt-6 rounded-xl p-6"
                style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
              >
                <div className="mb-4 space-y-3">
                  <div className="flex justify-between text-lg">
                    <span className="text-gray-700">Subtotaal</span>
                    <span className="font-medium" style={{ color: textColor || '#000' }}>
                      € {formatAmount(subTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-lg">
                    <span className="text-gray-700">Korting</span>
                    <span
                      className={`font-medium ${discountAmount > 0 ? 'text-green-600' : ''}`}
                      style={discountAmount > 0 ? {} : { color: textColor || '#000' }}
                    >
                      - € {formatAmount(discountAmount)}
                    </span>
                  </div>
                  <div className="mt-3 border-t border-gray-300 pt-3">
                    <div className="flex justify-between">
                      <span className="text-lg font-bold" style={{ color: textColor || '#000' }}>
                        Totaal
                      </span>
                      <span className="text-lg font-bold" style={{ color: textColor || '#000' }}>
                        € {formatAmount(total)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Betaalopties - Alleen tonen als er een keuze is (aanbetaling geactiveerd) */}
                {depositEnabled && depositPercentage && (
                  <div
                    className={`mt-6 space-y-3 ${isSoldOut ? 'pointer-events-none opacity-50' : ''}`}
                  >
                    <label className="flex cursor-pointer items-center">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="deposit"
                        checked={paymentRegulation === 'deposit'}
                        onChange={() => {
                          setPaymentRegulation('deposit');
                          // Track interaction_payment_schedule
                          if (trackEvent) {
                            trackEvent('interaction_payment_schedule', { method: 'deposit' }).catch(
                              () => {},
                            );
                          }
                        }}
                        className="sr-only"
                        disabled={isSoldOut}
                      />
                      <div
                        className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                          paymentRegulation === 'deposit' ? 'border-gray-600' : 'border-gray-300'
                        }`}
                      >
                        {paymentRegulation === 'deposit' && (
                          <div
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: buttonColor || textColor || '#000' }}
                          />
                        )}
                      </div>
                      <span className="text-lg text-gray-700">
                        Aanbetaling ({depositPercentage}%)
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-center">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="full"
                        checked={paymentRegulation === 'full'}
                        onChange={() => {
                          setPaymentRegulation('full');
                          // Track interaction_payment_schedule
                          if (trackEvent) {
                            trackEvent('interaction_payment_schedule', { method: 'full' }).catch(
                              () => {},
                            );
                          }
                        }}
                        className="sr-only"
                        disabled={isSoldOut}
                      />
                      <div
                        className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                          paymentRegulation === 'full' ? 'border-gray-600' : 'border-gray-300'
                        }`}
                      >
                        {paymentRegulation === 'full' && (
                          <div
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: buttonColor || '#000' }}
                          />
                        )}
                      </div>
                      <span className="text-lg text-gray-700">Volledig betalen</span>
                    </label>
                  </div>
                )}

                {/* Kortingscode Toggle en Input - Altijd beschikbaar binnen Prijsblok */}
                <div className={depositEnabled && depositPercentage ? 'mt-4' : 'mt-6'}>
                  {!showDiscountInput ? (
                    <button
                      type="button"
                      onClick={() => setShowDiscountInput(true)}
                      className={`cursor-pointer text-lg text-gray-600 underline transition-colors hover:text-gray-800 ${isSoldOut ? 'pointer-events-none opacity-50' : ''}`}
                      disabled={isSoldOut}
                    >
                      Heb je een kortingscode?
                    </button>
                  ) : (
                    <div
                      className={`space-y-2 ${isSoldOut ? 'pointer-events-none opacity-50' : ''}`}
                    >
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={discountCode}
                          onChange={(e) => {
                            const newCode = e.target.value.toUpperCase();
                            setDiscountCode(newCode);
                            // If user manually changes the code, clear the stored validated code
                            // so it doesn't auto-revalidate with the old code
                            if (newCode !== lastValidatedCode) {
                              setLastValidatedCode(null);
                              // Also clear discount if code is completely removed
                              if (!newCode.trim() && discountCodeId) {
                                setDiscountAmount(0);
                                setDiscountCodeId(null);
                                setDiscountMessage(null);
                                setDiscountError(null);
                              }
                            }
                          }}
                          placeholder="Kortingscode"
                          disabled={isSoldOut || isValidating}
                          className="max-w-[70%] flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-gray-400 focus:outline-none"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleApplyDiscount();
                            }
                          }}
                        />
                        {/* MOBIEL: Alleen tekst (ruimtebesparend) */}
                        <button
                          type="button"
                          onClick={handleApplyDiscount}
                          disabled={isSoldOut || isValidating || !discountCode.trim()}
                          className={`px-3 py-2 font-bold whitespace-nowrap transition-opacity lg:hidden ${
                            isSoldOut || isValidating || !discountCode.trim()
                              ? 'cursor-not-allowed opacity-50'
                              : 'hover:opacity-80'
                          }`}
                          style={{ color: buttonColor || '#000' }}
                        >
                          {isValidating ? '...' : 'Pas toe'}
                        </button>

                        {/* DESKTOP: Originele knop stijl */}
                        <button
                          type="button"
                          onClick={handleApplyDiscount}
                          disabled={isSoldOut || isValidating || !discountCode.trim()}
                          className={`hidden rounded-lg px-4 py-2 font-medium whitespace-nowrap text-white transition-colors lg:block ${
                            isSoldOut || isValidating || !discountCode.trim()
                              ? 'cursor-not-allowed opacity-50'
                              : 'hover:opacity-90'
                          }`}
                          style={{ backgroundColor: buttonColor || '#000' }}
                        >
                          {isValidating ? '...' : 'Pas toe'}
                        </button>
                      </div>

                      {/* Success Message */}
                      {discountMessage && (
                        <div className="flex items-center gap-1 text-sm text-green-600">
                          <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                              clipRule="evenodd"
                            />
                          </svg>
                          {discountMessage}
                        </div>
                      )}

                      {/* Error Message */}
                      {discountError && <div className="text-sm text-red-600">{discountError}</div>}
                    </div>
                  )}
                </div>
              </div>

              {/* Boeken Button */}
              <button
                className={`mt-6 w-full rounded-xl py-4 text-xl font-bold text-white transition-transform active:scale-[0.98] ${
                  bookingStep === 1 &&
                  (totalTravelers === 0 || totalSelectedSpots !== totalTravelers)
                    ? 'cursor-not-allowed opacity-50'
                    : ''
                }`}
                style={{ backgroundColor: buttonColor || '#000' }}
                disabled={
                  bookingStep === 1 &&
                  (totalTravelers === 0 || totalSelectedSpots !== totalTravelers)
                }
                onClick={() => {
                  if (bookingStep === 1) {
                    // Valideer voordat we naar stap 2 gaan
                    if (totalTravelers === 0 || totalSelectedSpots !== totalTravelers) {
                      return; // Button is disabled, maar voor de zekerheid
                    }

                    // Track step_1_completed (only when validation passes and user goes to step 2)
                    if (trackEvent) {
                      trackEvent('step_1_completed', {
                        totalTravelers,
                        totalSelectedSpots,
                        selectedRooms: Object.keys(selectedRooms).filter(
                          (key) => selectedRooms[key] > 0,
                        ).length,
                        selectedExtras: Object.keys(selectedExtras).filter(
                          (key) => selectedExtras[key] > 0,
                        ).length,
                      }).catch(() => {});
                    }

                    setBookingStep(2);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  } else {
                    // Stap 2: Definitief boeken (logica komt later)
                  }
                }}
              >
                {bookingStep === 1 ? 'Verder naar gegevens' : 'Definitief boeken'}
              </button>
            </div>
          </div>
        </>
      ) : (
        /* STAP 2: Nieuwe Layout */
        <div className="flex h-full min-h-0 flex-col rounded-[32px] border border-gray-100/50 bg-white p-8 shadow-sm">
          {/* HEADER */}
          <h2 className="mb-4 text-3xl font-bold" style={{ color: textColor || '#000' }}>
            Uw boeking
          </h2>

          {/* TRIP INFO */}
          <div className="mb-8 text-left">
            <div className="text-xl font-medium" style={{ color: textColor || '#000' }}>
              {tripName}
            </div>
            <div className="mt-1 text-gray-600">
              {startDate && endDate ? (
                <>
                  {new Date(startDate).toLocaleDateString('nl-NL', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}{' '}
                  t/m{' '}
                  {new Date(endDate).toLocaleDateString('nl-NL', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </>
              ) : (
                'Datum niet beschikbaar'
              )}
            </div>
            <div className="text-gray-600">({durationDays} dagen)</div>
          </div>

          {/* BOEKINGSOVERZICHT */}
          <h3 className="mt-8 mb-4 text-xl font-bold" style={{ color: textColor || '#000' }}>
            Boekingsoverzicht
          </h3>

          <div className="space-y-6">
            {/* 1. Reizigers */}
            <div>
              <div className="mb-1 text-lg font-bold" style={{ color: textColor || '#000' }}>
                Aantal reizigers
              </div>
              {personsList.map((person: PersonConfig) => {
                const count = travelers[person.name] || 0;
                if (count === 0) {
                  return null;
                }
                return (
                  <div key={person.name} className="flex items-center pl-0 text-gray-700">
                    <span className="flex-[2]">{person.name}:</span>
                    <span className="w-16 text-center">{count}</span>
                  </div>
                );
              })}
            </div>

            {/* 2. Kamers */}
            <div>
              <div className="mb-1 text-lg font-bold" style={{ color: textColor || '#000' }}>
                Kamerkeuze
              </div>
              {roomtypes.map((room) => {
                const quantity = selectedRooms[room.id] || 0;
                if (quantity === 0) {
                  return null;
                }
                return (
                  <div key={room.id} className="flex items-center pl-0 text-gray-700">
                    <span className="flex-[2]">{room.room_type}:</span>
                    <span className="w-16 text-center">{quantity}</span>
                  </div>
                );
              })}
            </div>

            {/* 3. Extra's */}
            {(() => {
              const activeExtras = extras.filter((extra) => extra.is_active !== false);
              const seen = new Map<string, { extra: Extra; originalIndex: number }>();
              activeExtras.forEach((extra, index) => {
                const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`;
                if (!seen.has(identifier)) {
                  seen.set(identifier, { extra, originalIndex: index });
                }
              });
              const uniqueExtras = Array.from(seen.values());
              const extrasWithQuantity = uniqueExtras.filter(({ extra, originalIndex }) => {
                const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
                return (selectedExtras[extraKey] || 0) > 0;
              });

              if (extrasWithQuantity.length === 0) {
                return null;
              }

              return (
                <div>
                  <div className="mb-1 text-lg font-bold" style={{ color: textColor || '#000' }}>
                    Extra&apos;s
                  </div>
                  {uniqueExtras.map(({ extra, originalIndex }) => {
                    const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
                    const quantity = selectedExtras[extraKey] || 0;
                    if (quantity === 0) {
                      return null;
                    }
                    return (
                      <div key={extraKey} className="flex items-center pl-0 text-gray-700">
                        <span className="flex-[2]">{extra.name}:</span>
                        <span className="w-16 text-center">{quantity}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* BETAALOVERZICHT (Beige Blok) */}
          <div
            className="mt-8 rounded-xl p-6"
            style={{ backgroundColor: headerBackgroundColor || '#F9F4E8' }}
          >
            <h4 className="mb-4 text-xl font-bold" style={{ color: textColor || '#000' }}>
              Betaaloverzicht
            </h4>

            {/* Tabel Headers */}
            <div className="mb-3 flex border-b border-gray-300 pb-2 text-base font-bold">
              <div className="flex-[2] text-left">Product</div>
              <div className="w-16 text-center">Aantal</div>
              <div className="w-20 text-right">Subtotaal</div>
            </div>

            {/* Tabel Rijen */}
            <div className="space-y-2">
              {/* Rijen voor kamers - Generieke Allocation Queue voor alle person types (behalve baby's) */}
              {(() => {
                // Maak allocation queue: kopieer travelers maar filter baby's eruit
                const remainingTravelers: Record<string, number> = {};
                let totalBabies = 0;

                Object.entries(travelers).forEach(([key, count]) => {
                  if (key.toLowerCase().includes('baby')) {
                    totalBabies += count;
                  } else {
                    remainingTravelers[key] = count;
                  }
                });

                // Generate invoice lines for each room type
                const invoiceLines: Array<{
                  label: string;
                  quantity: number;
                  price: number;
                  roomType: string;
                }> = [];

                // Iterate through selected rooms
                roomtypes.forEach((room) => {
                  const roomQuantity = selectedRooms[room.id] || 0;
                  if (roomQuantity === 0) {
                    return;
                  }

                  const roomPricePerPerson = room.price_per_person || 0;
                  const roomTypeLabel = room.room_type || 'Kamer';

                  // Extract occupancy from room_type name (e.g., "3-persoons" -> 3)
                  // Or use roomQuantity as fallback if not parseable
                  const occupancyMatch = roomTypeLabel.match(/(\d+)[- ]persoons?/i);
                  const occupancy = occupancyMatch ? parseInt(occupancyMatch[1]) : roomQuantity;

                  // roomQuantity is the total number of persons for this room type
                  // We need to allocate these persons across rooms using greedy allocation
                  let personsToAllocate = roomQuantity;

                  // Allocate persons across rooms using queue-based allocation
                  while (personsToAllocate > 0) {
                    const personsInThisRoom = Math.min(occupancy, personsToAllocate);
                    let remainingSpaceInRoom = personsInThisRoom;

                    // Loop door alle person types in volgorde (queue-aanpak)
                    for (const [personType, remainingCount] of Object.entries(remainingTravelers)) {
                      if (remainingSpaceInRoom <= 0) {
                        break;
                      }
                      if (remainingCount <= 0) {
                        continue;
                      }

                      // Bepaal hoeveel van dit type in de kamer passen
                      const countToAdd = Math.min(remainingCount, remainingSpaceInRoom);

                      // Update remaining counts
                      remainingTravelers[personType] -= countToAdd;
                      remainingSpaceInRoom -= countToAdd;
                      personsToAllocate -= countToAdd;

                      // Generate invoice line (only if we have persons to allocate)
                      if (countToAdd > 0) {
                        // Gebruik direct het personType zonder aanpassingen
                        const label = `${personType} - ${roomTypeLabel}`;

                        // Check if we already have a line for this room type and person type
                        const existingLine = invoiceLines.find(
                          (line) => line.label === label && line.roomType === roomTypeLabel,
                        );
                        if (existingLine) {
                          existingLine.quantity += countToAdd;
                        } else {
                          invoiceLines.push({
                            label: label,
                            quantity: countToAdd,
                            price: roomPricePerPerson,
                            roomType: roomTypeLabel,
                          });
                        }
                      }
                    }

                    // Safety check: als er nog ruimte is maar geen personen meer, stop de loop
                    if (remainingSpaceInRoom === personsInThisRoom) {
                      break;
                    }
                  }
                });

                // Add baby line if there are babies (they don't take up room spots, price is €0)
                if (totalBabies > 0) {
                  invoiceLines.push({
                    label: 'Baby (op kamer bij ouders)',
                    quantity: totalBabies,
                    price: 0,
                    roomType: 'baby',
                  });
                }

                // Render invoice lines
                return invoiceLines.map((line, index) => {
                  const totalPrice = line.quantity * line.price;
                  return (
                    <div
                      key={`invoice-line-${index}`}
                      className="flex items-center border-b border-gray-200 py-2"
                    >
                      <div className="flex-[2] text-base text-gray-700">{line.label}</div>
                      <div className="w-16 text-center text-base text-gray-700">
                        {line.quantity}
                      </div>
                      <div className="w-20 text-right text-base text-gray-700">
                        € {formatAmount(totalPrice)}
                      </div>
                    </div>
                  );
                });
              })()}

              {/* Rijen voor extra's */}
              {(() => {
                const activeExtras = extras.filter((extra) => extra.is_active !== false);
                const seen = new Map<string, { extra: Extra; originalIndex: number }>();
                activeExtras.forEach((extra, index) => {
                  const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`;
                  if (!seen.has(identifier)) {
                    seen.set(identifier, { extra, originalIndex: index });
                  }
                });
                const uniqueExtras = Array.from(seen.values());

                return uniqueExtras.map(({ extra, originalIndex }) => {
                  const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
                  const quantity = selectedExtras[extraKey] || 0;
                  if (quantity === 0) {
                    return null;
                  }

                  const price = extra.price_per_person || extra.unit_price || 0;
                  const priceType = extra.price_type || 'per_person';
                  const extraTotal = priceType === 'per_booking' ? price : price * quantity;

                  return (
                    <div key={extraKey} className="flex items-center border-b border-gray-200 py-2">
                      <div className="flex-[2] text-base text-gray-700">Extra - {extra.name}</div>
                      <div className="w-16 text-center text-base text-gray-700">{quantity}</div>
                      <div className="w-20 text-right text-base text-gray-700">
                        € {formatAmount(extraTotal)}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Divider */}
            <div className="my-4 border-b border-gray-300"></div>

            {/* Subtotaal */}
            <div className="mb-2 flex justify-between">
              <span className="text-gray-700">Subtotaal</span>
              <span className="text-gray-700">€ {formatAmount(subTotal)}</span>
            </div>

            {/* Korting (alleen tonen als er een korting is) */}
            {discountAmount > 0 && (
              <div className="mb-2 flex justify-between">
                <span className="text-gray-700">Korting</span>
                <span className="text-green-600">- € {formatAmount(discountAmount)}</span>
              </div>
            )}

            {/* Totaal */}
            <div className="flex justify-between">
              <span className="font-bold" style={{ color: textColor || '#000' }}>
                Totaal
              </span>
              <span className="font-bold" style={{ color: textColor || '#000' }}>
                € {formatAmount(total)}
              </span>
            </div>

            {/* Aanbetaling (alleen als deposit is geselecteerd) */}
            {depositEnabled && depositPercentage && paymentRegulation === 'deposit' && (
              <>
                <div className="mt-2 flex justify-between">
                  <span className="text-gray-700">Aanbetaling ({depositPercentage}%)</span>
                  <span className="text-gray-700">€ {formatAmount(depositAmount)}</span>
                </div>

                {/* Divider */}
                <div className="my-4 border-b border-gray-300"></div>

                {/* Nu te betalen */}
                <div className="flex justify-between">
                  <span className="font-bold" style={{ color: textColor || '#000' }}>
                    Nu te betalen:
                  </span>
                  <span className="font-bold" style={{ color: textColor || '#000' }}>
                    € {formatAmount(depositAmount)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
