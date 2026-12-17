'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Copy } from 'lucide-react';

import { buildBookingUrl } from '@/lib/utils/booking-domain-utils';
import { usePublicPagesState } from '@/hooks/queries/usePublicPagesState';

// The "Boekings-url" row of the "Reis online boekbaar" section on the trip page: the Rihlaah
// booking address (shown and copied, or its slug edited).
// Card #756: an organization whose website runs on the site API has no Rihlaah booking page, so a
// notice takes the place of the address. The slug stays editable (the website asks for the trip by
// it), without the Rihlaah address in front of it. Until the server has answered nothing shows.

const COPIED_MESSAGE_MS = 2000;

interface BookingAddressRowsProps {
  organizationSlug: string | null;
  tripSlug: string | null | undefined;
  isEditing: boolean;
  slugValue: string;
  onSlugChange: (value: string) => void;
  tripHasDeparted: boolean;
}

function sanitizeSlugInput(rawValue: string): string {
  return rawValue
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
}

function appOrigin(): string {
  return typeof window !== 'undefined' ? window.location.origin : '';
}

function BookingSlugEditRow({
  label,
  slugBase,
  slugValue,
  onSlugChange,
}: {
  label: string;
  slugBase: string;
  slugValue: string;
  onSlugChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center justify-between border-t border-gray-200 pt-2">
      <label htmlFor="trip-booking-slug" className="font-bold text-gray-800">
        {label}
      </label>
      <div className="flex items-center gap-2">
        {slugBase && <span className="text-sm text-gray-500">{slugBase}/</span>}
        <input
          id="trip-booking-slug"
          type="text"
          value={slugValue}
          dir="ltr"
          onChange={(e) => onSlugChange(sanitizeSlugInput(e.target.value))}
          placeholder="reis-slug"
          className="w-72 rounded border border-gray-300 px-3 py-2 text-sm text-gray-700"
        />
      </div>
    </div>
  );
}

function BookingUrlDisplayField({
  bookingUrl,
  copiedUrl,
  onCopy,
}: {
  bookingUrl: string;
  copiedUrl: boolean;
  onCopy: () => void;
}) {
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <>
      <p className="font-bold text-gray-800">{translate('bookingUrl')}</p>
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={bookingUrl}
          dir="ltr"
          readOnly
          className="max-w-[1500px] min-w-[900px] rounded border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700"
        />
        <button
          onClick={onCopy}
          className="rounded p-2 transition-colors hover:bg-gray-100"
          title={translate('copyUrl')}
        >
          <Copy className={`h-5 w-5 ${copiedUrl ? 'text-green-600' : 'text-gray-600'}`} />
        </button>
      </div>
    </>
  );
}

function BookingUrlDisplayRow({
  bookingUrl,
  copiedUrl,
  onCopy,
  note,
}: {
  bookingUrl: string;
  copiedUrl: boolean;
  onCopy: () => void;
  note?: string;
}) {
  return (
    <div className="border-t border-gray-200 pt-2">
      <div className="flex items-center justify-between">
        <BookingUrlDisplayField bookingUrl={bookingUrl} copiedUrl={copiedUrl} onCopy={onCopy} />
      </div>
      {note && <p className="mt-1 text-end text-sm text-gray-600">{note}</p>}
    </div>
  );
}

function PublicPagesOffNotice() {
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <div className="border-t border-gray-200 pt-2">
      <p className="font-bold text-gray-800">{translate('bookingUrl')}</p>
      <p className="mt-1 text-sm text-gray-600">{translate('publicPagesOffNotice')}</p>
    </div>
  );
}

function PublicPagesOffRows({
  isEditing,
  slugValue,
  onSlugChange,
}: Pick<BookingAddressRowsProps, 'isEditing' | 'slugValue' | 'onSlugChange'>) {
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <>
      <PublicPagesOffNotice />
      {isEditing && (
        <BookingSlugEditRow
          label={translate('slugLabel')}
          slugBase=""
          slugValue={slugValue}
          onSlugChange={onSlugChange}
        />
      )}
    </>
  );
}

function RihlaahAddressRows({
  organizationSlug,
  tripSlug,
  isEditing,
  slugValue,
  onSlugChange,
  tripHasDeparted,
}: BookingAddressRowsProps & { organizationSlug: string }) {
  const translate = useTranslations('trips.detail.bookingSettings');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const origin = appOrigin();
  if (isEditing) {
    return (
      <BookingSlugEditRow
        label={translate('bookingUrl')}
        slugBase={origin ? buildBookingUrl(origin, organizationSlug, '').replace(/\/$/, '') : ''}
        slugValue={slugValue}
        onSlugChange={onSlugChange}
      />
    );
  }
  if (!tripSlug) {
    return null;
  }
  const bookingUrl = origin ? buildBookingUrl(origin, organizationSlug, tripSlug) : '';
  const copyBookingUrl = () => {
    navigator.clipboard
      .writeText(buildBookingUrl(origin, organizationSlug, tripSlug))
      .then(() => {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), COPIED_MESSAGE_MS);
      })
      .catch(() => {
        // intentionally ignored
      });
  };
  return (
    <BookingUrlDisplayRow
      bookingUrl={bookingUrl}
      copiedUrl={copiedUrl}
      note={tripHasDeparted ? translate('departedUrlNote') : undefined}
      onCopy={copyBookingUrl}
    />
  );
}

export default function BookingAddressRows(props: BookingAddressRowsProps) {
  const publicPagesState = usePublicPagesState();
  if (publicPagesState === 'loading') {
    return null;
  }
  if (publicPagesState === 'off') {
    return <PublicPagesOffRows {...props} />;
  }
  return props.organizationSlug ? (
    <RihlaahAddressRows {...props} organizationSlug={props.organizationSlug} />
  ) : null;
}
