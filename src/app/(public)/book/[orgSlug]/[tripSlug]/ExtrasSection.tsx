'use client';

import Image from 'next/image';

import { Check, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

import type { EventType } from '@/hooks/useBookingAnalytics';

interface Extra {
  code?: string;
  id?: string;
  name?: string;
  text_field_1?: string | null;
  text_field_2?: string | null;
  text_field_3?: string | null;
  image_url?: string | null;
  price_per_person?: number;
  unit_price?: number;
  price_type?: 'per_person' | 'per_booking';
  is_active?: boolean;
  [key: string]: unknown;
}

interface ExtrasSectionProps {
  extras: Extra[];
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  selectedExtras: Record<string, number>;
  updateExtra: (code: string, delta: number) => void;
  isVolgeboekt?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

export default function ExtrasSection({
  extras,
  textColor,
  secondaryColor,
  backgroundColor,
  buttonColor,
  selectedExtras,
  updateExtra,
  isVolgeboekt = false,
  trackEvent,
}: ExtrasSectionProps) {
  // Filter alleen actieve extra's en verwijder duplicaten
  const activeExtras = extras.filter((extra) => extra.is_active !== false);

  // Remove duplicates based on code/id/name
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
    <div>
      {/* Header */}
      <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        3. Extra&apos;s
      </h2>

      {/* Extra Cards */}
      <div className="flex flex-col gap-6">
        {uniqueExtras.map(({ extra, originalIndex }) => {
          // Always use index-based key to ensure uniqueness, even if code/id is duplicated
          // This prevents all extras from sharing the same state
          const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
          const currentCount = selectedExtras[extraKey] || 0;
          const price = extra.price_per_person || extra.unit_price || 0;

          return (
            <div
              key={extraKey}
              className="mb-6 flex flex-col gap-6 rounded-[32px] border border-gray-100/50 p-6 shadow-sm md:flex-row"
              style={{ backgroundColor: secondaryColor || '#fff' }}
            >
              {/* A. IMAGE */}
              <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-2xl bg-gray-100 md:w-48">
                {extra.image_url ? (
                  <Image
                    src={extra.image_url}
                    alt={extra.name || 'Extra foto'}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-gray-300">
                    <Sparkles className="h-10 w-10" />
                  </div>
                )}
              </div>

              {/* B. INFO */}
              <div className="flex-grow pt-2">
                <h3 className="mb-4 text-2xl font-bold" style={{ color: textColor || '#000' }}>
                  {extra.name}
                </h3>

                <div className="flex flex-col gap-3">
                  {[extra.text_field_1, extra.text_field_2, extra.text_field_3].map(
                    (text, i) =>
                      text && (
                        <div key={i} className="flex items-start gap-3">
                          <Check
                            className="mt-0.5 h-5 w-5 shrink-0"
                            style={{ color: buttonColor || textColor || '#000' }}
                          />
                          <span
                            className="text-lg leading-tight"
                            style={{ color: textColor || '#000' }}
                          >
                            {text}
                          </span>
                        </div>
                      ),
                  )}
                </div>
              </div>

              {/* C. PRICE & ACTION */}
              <div className="flex w-full flex-row items-end justify-between pl-4 md:w-auto md:flex-col">
                <div className="mb-0 text-right md:mb-4">
                  <div className="text-2xl font-bold" style={{ color: textColor || '#000' }}>
                    € {Math.round(price)}
                  </div>
                  <div className="text-sm opacity-60" style={{ color: textColor || '#000' }}>
                    {extra.price_type === 'per_booking' ? 'Per boeking' : 'Per persoon'}
                  </div>
                </div>

                {/* Counter */}
                <div
                  className={`flex items-center gap-4 rounded-2xl px-5 py-3 ${isVolgeboekt ? 'opacity-50' : ''}`}
                  style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
                >
                  <span
                    className="w-6 text-center text-2xl font-bold"
                    style={{ color: textColor || '#000' }}
                  >
                    {currentCount}
                  </span>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => {
                        updateExtra(extraKey, 1);
                        // Track interaction_extras when delta > 0
                        if (trackEvent) {
                          trackEvent('interaction_extras', { extraKey, delta: 1 }).catch(() => {});
                        }
                      }}
                      className={`transition-opacity hover:opacity-60 ${isVolgeboekt ? 'cursor-not-allowed opacity-50' : ''}`}
                      type="button"
                      disabled={isVolgeboekt}
                    >
                      <ChevronUp className="h-5 w-5" style={{ color: textColor || '#000' }} />
                    </button>
                    <button
                      onClick={() => updateExtra(extraKey, -1)}
                      className="transition-opacity hover:opacity-60"
                      disabled={isVolgeboekt || currentCount === 0}
                      type="button"
                    >
                      <ChevronDown
                        className="h-5 w-5"
                        style={{
                          color: textColor || '#000',
                          opacity: isVolgeboekt || currentCount === 0 ? 0.3 : 1,
                        }}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
