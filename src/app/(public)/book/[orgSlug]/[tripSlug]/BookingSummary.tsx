'use client';

import { useTranslations } from 'next-intl';

import { type PersonTypeTexts } from '@/lib/booking-settings/person-type-display';
import { buildPersonTypeLines, type PersonTypeLine } from '@/lib/services/booking/pricing';
import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';
import { formatBookingDateNumeric, formatBookingDateRange } from '@/lib/utils/booking-date-text';
import { resolveFormSurfaceColor } from '@/lib/utils/form-surface-color';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDiscountValidation } from '@/hooks/useDiscountValidation';
import { useLeftToRight, useMinusMoney, useMoney } from '@/hooks/useMoney';
import { usePersonTypeTexts } from '@/hooks/usePersonTypeTexts';

import { calculateBookingPrices, type ExtraItem } from './bookingPriceUtils';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { Translate } from '@/lib/i18n/translate';

type DiscountValidationState = ReturnType<typeof useDiscountValidation>;

interface RoomType {
  id: string;
  room_type?: string;
  room_type_count_id?: string;
  price_per_person?: number;
  is_bookable?: boolean;
  places?: number;
  [key: string]: unknown;
}

type Extra = ExtraItem;

interface BookingSummaryProps {
  tripName: string;
  startDate?: string | null;
  endDate?: string | null;
  durationDays: number;
  personTypes: PersonTypeConfig[];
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
  totalBookedPlaces: number;
  totalSelectedSpots: number;
  bookingStep: 1 | 2;
  setBookingStep: (step: 1 | 2) => void;
  paymentRegulation: 'full' | 'deposit';
  setPaymentRegulation: (method: 'full' | 'deposit') => void;
  tripId: string;
  organizationId: string;
  discountCodeId: string | null;
  discountAmount: number;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountAmount: (amount: number) => void;
  isSoldOut?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

type PersonTexts = (person: PersonTypeConfig) => PersonTypeTexts;

// The stored name keys the travelers, so it stays as it is. Only the label of a
// price line is the shown text (card #703: a shipped default in the reader's
// language, text the organisation typed as typed).
function withShownSingular(personTypes: PersonTypeConfig[], texts: PersonTexts) {
  return personTypes.map((person) => ({ ...person, label_singular: texts(person).singular }));
}

interface InvoiceLine {
  label: string;
  quantity: number;
  price: number;
  roomType: string;
}

interface UniqueExtra {
  extra: Extra;
  originalIndex: number;
}

// ─── Pure helper functions ────────────────────────────────────────────────────

function buildExtraKey(extra: Extra, originalIndex: number): string {
  return `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
}

function deduplicateExtras(extras: Extra[]): UniqueExtra[] {
  const activeExtras = extras.filter((extra) => extra.is_active !== false);
  const seen = new Map<string, UniqueExtra>();

  activeExtras.forEach((extra, index) => {
    const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`;
    if (!seen.has(identifier)) {
      seen.set(identifier, { extra, originalIndex: index });
    }
  });

  return Array.from(seen.values());
}

// Booked places per person type: a type with `room_places: 0` takes no bed
// and is billed by its price rule instead of by a room line.
function buildRemainingPlaces(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): Record<string, number> {
  const remaining: Record<string, number> = {};
  personTypes.forEach((personType) => {
    const places = (travelers[personType.name] || 0) * personType.room_places;
    if (places > 0) {
      remaining[personType.name] = places;
    }
  });
  return remaining;
}

// Person types that take no bed and carry no price rule: they travel on the
// room of the persons they belong to, at no charge (a baby, historically).
function buildRoomlessLines(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
  { translate, isolate }: { translate: Translate; isolate: (text: string) => string },
): InvoiceLine[] {
  return personTypes
    .filter((personType) => personType.room_places === 0)
    .filter((personType) => personType.price_rule.kind === 'none')
    .filter((personType) => (travelers[personType.name] || 0) > 0)
    .map((personType) => ({
      label: translate('summary.roomlessLine', {
        name: isolate(personType.label_singular ?? personType.name),
      }),
      quantity: travelers[personType.name],
      price: 0,
      roomType: 'roomless',
    }));
}

// Fixed charges from the person types, one invoice line per type. Person
// discounts are NOT itemized here — they're deducted in the Korting row
// instead (see `PersonDiscountDetails`), so the invoice table always sums
// to the gross Subtotaal.
function buildPersonRuleLines(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): InvoiceLine[] {
  return buildPersonTypeLines(travelers, personTypes)
    .filter((line) => line.kind === 'fixed')
    .map((line) => ({
      label: line.label,
      quantity: line.quantity,
      price: line.unitAmount,
      roomType: line.kind,
    }));
}

// One muted line per discount-rule person type, rendered directly under the
// Korting row (e.g. "Kind met bed: 1 × € 125,00").
function buildPersonDiscountLines(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): PersonTypeLine[] {
  return buildPersonTypeLines(travelers, personTypes).filter((line) => line.kind === 'discount');
}

function PersonDiscountDetails({ lines }: { lines: PersonTypeLine[] }) {
  const translate = useTranslations('public.booking');
  const money = useMoney();
  const isolate = useLeftToRight();
  if (lines.length === 0) {
    return null;
  }
  return (
    <div className="-mt-1 space-y-1">
      {lines.map((line) => (
        <div key={line.label} className="text-end text-sm text-gray-500">
          {translate('summary.discountLine', {
            label: isolate(line.label),
            quantity: line.quantity,
            amount: money(line.unitAmount),
          })}
        </div>
      ))}
    </div>
  );
}

interface InvoiceLinesInput {
  translate: Translate;
  isolate: (text: string) => string;
  personTexts: PersonTexts;
  roomtypes: RoomType[];
  selectedRooms: Record<string, number>;
  travelers: Record<string, number>;
  personTypes: PersonTypeConfig[];
}

function buildRoomInvoiceLines(input: InvoiceLinesInput): InvoiceLine[] {
  const { roomtypes, selectedRooms, travelers, personTypes, translate, isolate, personTexts } =
    input;
  const remainingTravelers = buildRemainingPlaces(travelers, personTypes);
  const shownNames = Object.fromEntries(
    personTypes.map((person) => [person.name, personTexts(person).name]),
  );
  const shownPersonTypes = withShownSingular(personTypes, personTexts);
  const invoiceLines: InvoiceLine[] = [];

  roomtypes.forEach((room) => {
    const roomQuantity = selectedRooms[room.id] || 0;
    if (roomQuantity === 0) {
      return;
    }

    allocatePersonsToRoom({
      roomQuantity,
      occupancy: room.places ?? 1,
      roomTypeLabel: room.room_type || translate('summary.roomFallback'),
      isolate,
      roomPricePerPerson: room.price_per_person || 0,
      remainingTravelers,
      shownNames,
      invoiceLines,
    });
  });

  return [
    ...invoiceLines,
    ...buildRoomlessLines(travelers, shownPersonTypes, { translate, isolate }),
    ...buildPersonRuleLines(travelers, shownPersonTypes),
  ];
}

function allocatePersonsToRoom(params: {
  roomQuantity: number;
  occupancy: number;
  roomTypeLabel: string;
  isolate: (text: string) => string;
  roomPricePerPerson: number;
  remainingTravelers: Record<string, number>;
  shownNames: Record<string, string>;
  invoiceLines: InvoiceLine[];
}): void {
  const {
    roomQuantity,
    occupancy,
    roomTypeLabel,
    isolate,
    roomPricePerPerson,
    remainingTravelers,
    shownNames,
    invoiceLines,
  } = params;
  let personsToAllocate = roomQuantity;

  while (personsToAllocate > 0) {
    const personsInThisRoom = Math.min(occupancy, personsToAllocate);
    let remainingSpaceInRoom = personsInThisRoom;

    for (const [personType, remainingCount] of Object.entries(remainingTravelers)) {
      if (remainingSpaceInRoom <= 0) {
        break;
      }
      if (remainingCount <= 0) {
        continue;
      }

      const countToAdd = Math.min(remainingCount, remainingSpaceInRoom);
      remainingTravelers[personType] -= countToAdd;
      remainingSpaceInRoom -= countToAdd;
      personsToAllocate -= countToAdd;

      if (countToAdd > 0) {
        addOrMergeInvoiceLine({
          invoiceLines,
          label: `${shownNames[personType] ?? personType} - ${isolate(roomTypeLabel)}`,
          roomType: roomTypeLabel,
          countToAdd,
          price: roomPricePerPerson,
        });
      }
    }

    if (remainingSpaceInRoom === personsInThisRoom) {
      break;
    }
  }
}

function addOrMergeInvoiceLine(params: {
  invoiceLines: InvoiceLine[];
  label: string;
  roomType: string;
  countToAdd: number;
  price: number;
}): void {
  const { invoiceLines, label, roomType, countToAdd, price } = params;
  const existingLine = invoiceLines.find(
    (line) => line.label === label && line.roomType === roomType,
  );

  if (existingLine) {
    existingLine.quantity += countToAdd;
  } else {
    invoiceLines.push({ label, quantity: countToAdd, price, roomType });
  }
}

// ─── Sub-components: Step 1 ───────────────────────────────────────────────────

interface ThemeProps {
  textColor?: string | null;
  buttonColor?: string | null;
  backgroundColor?: string | null;
}

function TripDatesSummary({
  durationDays,
  startDate,
  endDate,
  textColor,
}: {
  durationDays: number;
  startDate?: string | null;
  endDate?: string | null;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const locale = useAppLocale();
  return (
    <div className="mb-4">
      <h4 className="mb-3 text-lg font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.tripDates')}
      </h4>
      <div className="space-y-2 text-lg">
        <div className="flex justify-between">
          <span className="text-gray-600">{translate('summary.daysLabel')}</span>
          <span className="font-medium" style={{ color: textColor || '#000' }}>
            {durationDays}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">{translate('summary.outbound')}</span>
          <span className="font-medium" style={{ color: textColor || '#000' }}>
            {formatBookingDateNumeric(startDate ?? null, locale)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">{translate('summary.inbound')}</span>
          <span className="font-medium" style={{ color: textColor || '#000' }}>
            {formatBookingDateNumeric(endDate ?? null, locale)}
          </span>
        </div>
      </div>
    </div>
  );
}

function TravelersSummaryStep1({
  personsList,
  travelers,
  textColor,
}: {
  personsList: PersonTypeConfig[];
  travelers: Record<string, number>;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const personTexts = usePersonTypeTexts();
  return (
    <div className="mb-4">
      <h4 className="mb-3 text-lg font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.persons')}
      </h4>
      <div className="space-y-2 text-lg">
        {personsList.map((person: PersonTypeConfig) => (
          <div key={person.name} className="flex justify-between">
            <span className="text-gray-600">{personTexts(person).name}:</span>
            <span className="font-medium" style={{ color: textColor || '#000' }}>
              {travelers[person.name] || 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RoomsSummaryStep1({
  roomtypes,
  selectedRooms,
  textColor,
}: {
  roomtypes: RoomType[];
  selectedRooms: Record<string, number>;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const isolate = useLeftToRight();
  return (
    <div className="mb-4">
      <h4 className="mb-3 text-lg font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.rooms')}
      </h4>
      <div className="space-y-2 text-lg">
        {roomtypes.map((room) => (
          <div key={room.id} className="flex justify-between">
            <span className="text-gray-600">{isolate(room.room_type ?? '')}:</span>
            <span className="font-medium" style={{ color: textColor || '#000' }}>
              {selectedRooms[room.room_type_count_id || room.id] || 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExtrasSummaryStep1({
  extras,
  selectedExtras,
  textColor,
}: {
  extras: Extra[];
  selectedExtras: Record<string, number>;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const uniqueExtras = deduplicateExtras(extras);
  if (uniqueExtras.length === 0) {
    return null;
  }

  return (
    <div className="mb-4">
      <h4 className="mb-3 text-lg font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.extras')}
      </h4>
      <div className="space-y-2 text-lg">
        {uniqueExtras.map(({ extra, originalIndex }) => {
          const extraKey = buildExtraKey(extra, originalIndex);
          return (
            <div key={extraKey} className="flex justify-between gap-3">
              <span className="text-gray-600">
                <bdi>{extra.name}</bdi>:
              </span>
              <span className="font-medium" style={{ color: textColor || '#000' }}>
                {selectedExtras[extraKey] || 0}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PricingRows({
  subTotal,
  discountAmount,
  personDiscountLines,
  total,
  textColor,
}: {
  subTotal: number;
  discountAmount: number;
  personDiscountLines: PersonTypeLine[];
  total: number;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const money = useMoney();
  const minusMoney = useMinusMoney();
  return (
    <div className="mb-4 space-y-3">
      <div className="flex justify-between text-lg">
        <span className="text-gray-700">{translate('summary.subtotal')}</span>
        <span className="font-medium" style={{ color: textColor || '#000' }}>
          {money(subTotal)}
        </span>
      </div>
      <div className="flex justify-between text-lg">
        <span className="text-gray-700">{translate('summary.discount')}</span>
        <span
          className={`font-medium ${discountAmount > 0 ? 'text-green-600' : ''}`}
          style={discountAmount > 0 ? {} : { color: textColor || '#000' }}
        >
          {minusMoney(discountAmount)}
        </span>
      </div>
      <PersonDiscountDetails lines={personDiscountLines} />
      <div className="mt-3 border-t border-gray-300 pt-3">
        <div className="flex justify-between">
          <span className="text-lg font-bold" style={{ color: textColor || '#000' }}>
            {translate('summary.total')}
          </span>
          <span className="text-lg font-bold" style={{ color: textColor || '#000' }}>
            {money(total)}
          </span>
        </div>
      </div>
    </div>
  );
}

function RadioOption({
  value,
  checked,
  label,
  indicatorColor,
  isSoldOut,
  onChange,
}: {
  value: string;
  checked: boolean;
  label: string;
  indicatorColor: string;
  isSoldOut?: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center">
      <input
        type="radio"
        name="paymentMethod"
        value={value}
        checked={checked}
        onChange={onChange}
        className="sr-only"
        disabled={isSoldOut}
      />
      <div
        className={`me-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
          checked ? 'border-gray-600' : 'border-gray-300'
        }`}
      >
        {checked && (
          <div className="h-3 w-3 rounded-full" style={{ backgroundColor: indicatorColor }} />
        )}
      </div>
      <span className="text-lg text-gray-700">{label}</span>
    </label>
  );
}

function PaymentRegulationSection({
  depositPercentage,
  paymentRegulation,
  setPaymentRegulation,
  buttonColor,
  textColor,
  isSoldOut,
  trackEvent,
}: {
  depositPercentage: number;
  paymentRegulation: 'full' | 'deposit';
  setPaymentRegulation: (method: 'full' | 'deposit') => void;
  buttonColor?: string | null;
  textColor?: string | null;
  isSoldOut?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}) {
  const translate = useTranslations('public.booking');
  const handleChange = (method: 'full' | 'deposit') => {
    setPaymentRegulation(method);
    if (trackEvent) {
      trackEvent('interaction_payment_schedule', { method }).catch(() => {});
    }
  };

  return (
    <div className={`mt-6 space-y-3 ${isSoldOut ? 'pointer-events-none opacity-50' : ''}`}>
      <RadioOption
        value="deposit"
        checked={paymentRegulation === 'deposit'}
        label={translate('summary.deposit', { percentage: depositPercentage })}
        indicatorColor={buttonColor || textColor || '#000'}
        isSoldOut={isSoldOut}
        onChange={() => handleChange('deposit')}
      />
      <RadioOption
        value="full"
        checked={paymentRegulation === 'full'}
        label={translate('summary.payInFull')}
        indicatorColor={buttonColor || '#000'}
        isSoldOut={isSoldOut}
        onChange={() => handleChange('full')}
      />
    </div>
  );
}

function resolveCodeChange(params: {
  rawValue: string;
  lastValidatedCode: string | null;
  discountCodeId: string | null;
  onCodeChange: (code: string, next: string | null) => void;
}): void {
  const newCode = params.rawValue.toUpperCase();
  if (!newCode.trim() && params.discountCodeId) {
    params.onCodeChange('', null);
  } else {
    params.onCodeChange(
      newCode,
      newCode !== params.lastValidatedCode ? null : params.lastValidatedCode,
    );
  }
}

function ApplyButton({
  isDisabled,
  isValidating,
  buttonColor,
  onClick,
}: {
  isDisabled: boolean;
  isValidating: boolean;
  buttonColor?: string | null;
  onClick: () => void;
}) {
  const translate = useTranslations('public.booking');
  const label = isValidating ? '...' : translate('summary.apply');
  const disabledClass = isDisabled ? 'cursor-not-allowed opacity-50' : '';
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={isDisabled}
        className={`px-3 py-2 font-bold whitespace-nowrap transition-opacity lg:hidden ${disabledClass || 'hover:opacity-80'}`}
        style={{ color: buttonColor || '#000' }}
      >
        {label}
      </button>
      <button
        type="button"
        onClick={onClick}
        disabled={isDisabled}
        className={`hidden rounded-lg px-4 py-2 font-medium whitespace-nowrap text-white transition-colors lg:block ${disabledClass || 'hover:opacity-90'}`}
        style={{ backgroundColor: buttonColor || '#000' }}
      >
        {label}
      </button>
    </>
  );
}

function DiscountTextInput({
  discountCode,
  isValidating,
  isSoldOut,
  discountCodeId,
  lastValidatedCode,
  onCodeChange,
  onApply,
}: {
  discountCode: string;
  isValidating: boolean;
  isSoldOut?: boolean;
  discountCodeId: string | null;
  lastValidatedCode: string | null;
  onCodeChange: (code: string, lastValidatedCode: string | null) => void;
  onApply: () => void;
}) {
  const translate = useTranslations('public.booking');
  return (
    <input
      type="text"
      dir="ltr"
      value={discountCode}
      onChange={(event) =>
        resolveCodeChange({
          rawValue: event.target.value,
          lastValidatedCode,
          discountCodeId,
          onCodeChange,
        })
      }
      placeholder={translate('summary.codePlaceholder')}
      disabled={isSoldOut || isValidating}
      className="max-w-[70%] flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-gray-400 focus:outline-none"
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          onApply();
        }
      }}
    />
  );
}

function DiscountCodeInput({
  discountCode,
  isValidating,
  isSoldOut,
  discountCodeId,
  lastValidatedCode,
  buttonColor,
  onCodeChange,
  onApply,
}: {
  discountCode: string;
  isValidating: boolean;
  isSoldOut?: boolean;
  discountCodeId: string | null;
  lastValidatedCode: string | null;
  buttonColor?: string | null;
  onCodeChange: (code: string, lastValidatedCode: string | null) => void;
  onApply: () => void;
}) {
  const isDisabled = isSoldOut || isValidating || !discountCode.trim();

  return (
    <div className="flex gap-2">
      <DiscountTextInput
        discountCode={discountCode}
        isValidating={isValidating}
        isSoldOut={isSoldOut}
        discountCodeId={discountCodeId}
        lastValidatedCode={lastValidatedCode}
        onCodeChange={onCodeChange}
        onApply={onApply}
      />
      <ApplyButton
        isDisabled={isDisabled}
        isValidating={isValidating}
        buttonColor={buttonColor}
        onClick={onApply}
      />
    </div>
  );
}

function DiscountFeedback({
  discountMessage,
  discountError,
}: {
  discountMessage: string | null;
  discountError: string | null;
}) {
  return (
    <>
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
      {discountError && <div className="text-sm text-red-600">{discountError}</div>}
    </>
  );
}

interface DiscountCodeSectionProps {
  showDiscountInput: boolean;
  discountCode: string;
  isValidating: boolean;
  isSoldOut?: boolean;
  discountCodeId: string | null;
  lastValidatedCode: string | null;
  discountMessage: string | null;
  discountError: string | null;
  buttonColor?: string | null;
  hasDepositOption: boolean;
  setShowDiscountInput: (show: boolean) => void;
  setDiscountCode: (code: string) => void;
  setLastValidatedCode: (code: string | null) => void;
  setDiscountAmount: (amount: number) => void;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountMessage: (msg: string | null) => void;
  setDiscountError: (err: string | null) => void;
  onApply: () => void;
}

function applyCodeChange(
  code: string,
  nextLastValidatedCode: string | null,
  props: DiscountCodeSectionProps,
): void {
  props.setDiscountCode(code);
  props.setLastValidatedCode(nextLastValidatedCode);
  if (!code) {
    props.setDiscountAmount(0);
    props.setDiscountCodeId(null);
    props.setDiscountMessage(null);
    props.setDiscountError(null);
  }
}

function DiscountCodeSection(props: DiscountCodeSectionProps) {
  const translate = useTranslations('public.booking');
  const {
    showDiscountInput,
    discountCode,
    isValidating,
    isSoldOut,
    discountCodeId,
    lastValidatedCode,
    discountMessage,
    discountError,
    buttonColor,
    hasDepositOption,
    setShowDiscountInput,
    onApply,
  } = props;

  return (
    <div className={hasDepositOption ? 'mt-4' : 'mt-6'}>
      {!showDiscountInput ? (
        <button
          type="button"
          onClick={() => setShowDiscountInput(true)}
          className={`cursor-pointer text-lg text-gray-600 underline transition-colors hover:text-gray-800 ${isSoldOut ? 'pointer-events-none opacity-50' : ''}`}
          disabled={isSoldOut}
        >
          {translate('summary.haveCode')}
        </button>
      ) : (
        <div className={`space-y-2 ${isSoldOut ? 'pointer-events-none opacity-50' : ''}`}>
          <DiscountCodeInput
            discountCode={discountCode}
            isValidating={isValidating}
            isSoldOut={isSoldOut}
            discountCodeId={discountCodeId}
            lastValidatedCode={lastValidatedCode}
            buttonColor={buttonColor}
            onCodeChange={(code, next) => applyCodeChange(code, next, props)}
            onApply={onApply}
          />
          <DiscountFeedback discountMessage={discountMessage} discountError={discountError} />
        </div>
      )}
    </div>
  );
}

interface PricingBlockProps extends ThemeProps {
  subTotal: number;
  discountAmount: number;
  personDiscountLines: PersonTypeLine[];
  total: number;
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentRegulation: 'full' | 'deposit';
  setPaymentRegulation: (method: 'full' | 'deposit') => void;
  isSoldOut?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
  onApplyDiscount: () => void;
  showDiscountInput: boolean;
  discountCode: string;
  isValidating: boolean;
  discountCodeId: string | null;
  lastValidatedCode: string | null;
  discountMessage: string | null;
  discountError: string | null;
  setShowDiscountInput: (show: boolean) => void;
  setDiscountCode: (code: string) => void;
  setLastValidatedCode: (code: string | null) => void;
  setDiscountAmount: (amount: number) => void;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountMessage: (msg: string | null) => void;
  setDiscountError: (err: string | null) => void;
}

function PricingBlock(props: PricingBlockProps) {
  const {
    subTotal,
    discountAmount,
    personDiscountLines,
    total,
    depositEnabled,
    depositPercentage,
    paymentRegulation,
    setPaymentRegulation,
    backgroundColor,
    buttonColor,
    textColor,
    isSoldOut,
    trackEvent,
    onApplyDiscount,
  } = props;

  const hasDepositOption = depositEnabled && !!depositPercentage;

  return (
    <div className="mt-6 rounded-xl p-6" style={{ backgroundColor: backgroundColor || '#f3f4f6' }}>
      <PricingRows
        subTotal={subTotal}
        discountAmount={discountAmount}
        personDiscountLines={personDiscountLines}
        total={total}
        textColor={textColor}
      />
      {hasDepositOption && (
        <PaymentRegulationSection
          depositPercentage={depositPercentage!}
          paymentRegulation={paymentRegulation}
          setPaymentRegulation={setPaymentRegulation}
          buttonColor={buttonColor}
          textColor={textColor}
          isSoldOut={isSoldOut}
          trackEvent={trackEvent}
        />
      )}
      <DiscountCodeSection
        {...props}
        hasDepositOption={hasDepositOption}
        onApply={onApplyDiscount}
      />
    </div>
  );
}

function trackStepOneCompleted(input: {
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
  totalTravelers: number;
  totalSelectedSpots: number;
  selectedRooms: Record<string, number>;
  selectedExtras: Record<string, number>;
}): void {
  if (!input.trackEvent) {
    return;
  }
  input
    .trackEvent('step_1_completed', {
      totalTravelers: input.totalTravelers,
      totalSelectedSpots: input.totalSelectedSpots,
      selectedRooms: countPositive(input.selectedRooms),
      selectedExtras: countPositive(input.selectedExtras),
    })
    .catch(() => {});
}

function countPositive(counts: Record<string, number>): number {
  return Object.values(counts).filter((count) => count > 0).length;
}

interface ActionButtonProps {
  bookingStep: 1 | 2;
  totalTravelers: number;
  totalBookedPlaces: number;
  totalSelectedSpots: number;
  buttonColor?: string | null;
  selectedRooms: Record<string, number>;
  selectedExtras: Record<string, number>;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
  setBookingStep: (step: 1 | 2) => void;
}

function ActionButton({
  bookingStep,
  totalTravelers,
  totalBookedPlaces,
  totalSelectedSpots,
  buttonColor,
  selectedRooms,
  selectedExtras,
  trackEvent,
  setBookingStep,
}: ActionButtonProps) {
  const translate = useTranslations('public.booking');
  const isStep1Incomplete =
    bookingStep === 1 && (totalTravelers === 0 || totalSelectedSpots !== totalBookedPlaces);

  const handleClick = () => {
    if (bookingStep !== 1 || isStep1Incomplete) {
      return;
    }

    trackStepOneCompleted({
      trackEvent,
      totalTravelers,
      totalSelectedSpots,
      selectedRooms,
      selectedExtras,
    });

    setBookingStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <button
      type="button"
      className={`mt-6 w-full rounded-xl py-4 text-xl font-bold text-white transition-transform active:scale-[0.98] ${
        isStep1Incomplete ? 'cursor-not-allowed opacity-50' : ''
      }`}
      style={{ backgroundColor: buttonColor || '#000' }}
      disabled={isStep1Incomplete}
      onClick={handleClick}
    >
      {translate(bookingStep === 1 ? 'summary.continue' : 'summary.finalize')}
    </button>
  );
}

// ─── Sub-components: Step 2 ───────────────────────────────────────────────────

function TripInfoStep2({
  tripName,
  startDate,
  endDate,
  durationDays,
  textColor,
}: {
  tripName: string;
  startDate?: string | null;
  endDate?: string | null;
  durationDays: number;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const locale = useAppLocale();
  const hasDateRange = startDate && endDate;

  return (
    <div className="mb-8 text-start">
      <div className="text-xl font-medium" style={{ color: textColor || '#000' }}>
        <bdi>{tripName}</bdi>
      </div>
      <div className="mt-1 text-gray-600">
        {hasDateRange ? (
          <>
            {formatBookingDateRange(startDate, endDate, {
              locale,
              translate: (key, values) => translate(`hero.${key}`, values),
            })}
          </>
        ) : (
          translate('summary.dateUnavailable')
        )}
      </div>
      <div className="text-gray-600">{translate('hero.duration', { count: durationDays })}</div>
    </div>
  );
}

function TravelersOverviewStep2({
  personsList,
  travelers,
  textColor,
}: {
  personsList: PersonTypeConfig[];
  travelers: Record<string, number>;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const personTexts = usePersonTypeTexts();
  return (
    <div>
      <div className="mb-1 text-lg font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.travelerCount')}
      </div>
      {personsList.map((person: PersonTypeConfig) => {
        const count = travelers[person.name] || 0;
        if (count === 0) {
          return null;
        }
        return (
          <div key={person.name} className="flex items-center pl-0 text-gray-700">
            <span className="flex-[2]">{personTexts(person).name}:</span>
            <span className="w-16 text-center">{count}</span>
          </div>
        );
      })}
    </div>
  );
}

function RoomsOverviewStep2({
  roomtypes,
  selectedRooms,
  textColor,
}: {
  roomtypes: RoomType[];
  selectedRooms: Record<string, number>;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const isolate = useLeftToRight();
  return (
    <div>
      <div className="mb-1 text-lg font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.roomChoice')}
      </div>
      {roomtypes.map((room) => {
        const quantity = selectedRooms[room.id] || 0;
        if (quantity === 0) {
          return null;
        }
        return (
          <div key={room.id} className="flex items-center pl-0 text-gray-700">
            <span className="flex-[2]">{isolate(room.room_type ?? '')}:</span>
            <span className="w-16 text-center">{quantity}</span>
          </div>
        );
      })}
    </div>
  );
}

function ExtrasOverviewStep2({
  extras,
  selectedExtras,
  textColor,
}: {
  extras: Extra[];
  selectedExtras: Record<string, number>;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const uniqueExtras = deduplicateExtras(extras);
  const extrasWithQuantity = uniqueExtras.filter(({ extra, originalIndex }) => {
    const extraKey = buildExtraKey(extra, originalIndex);
    return (selectedExtras[extraKey] || 0) > 0;
  });

  if (extrasWithQuantity.length === 0) {
    return null;
  }

  return (
    <div>
      <div className="mb-1 text-lg font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.extras')}
      </div>
      {uniqueExtras.map(({ extra, originalIndex }) => {
        const extraKey = buildExtraKey(extra, originalIndex);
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
}

function calculateExtraTotal(extra: Extra, quantity: number): number {
  const price = extra.price_per_person || extra.unit_price || 0;
  const priceType = extra.price_type || 'per_person';
  return priceType === 'per_booking' ? price : price * quantity;
}

function InvoiceRow({
  label,
  quantity,
  amount,
}: {
  label: string;
  quantity: number;
  amount: number;
}) {
  const money = useMoney();
  return (
    <div className="flex items-center border-b border-gray-200 py-2">
      <div className="flex-[2] text-base text-gray-700">{label}</div>
      <div className="w-16 text-center text-base text-gray-700">{quantity}</div>
      <div className="w-20 text-end text-base text-gray-700">{money(amount)}</div>
    </div>
  );
}

function ExtraInvoiceRows({
  extras,
  selectedExtras,
}: {
  extras: Extra[];
  selectedExtras: Record<string, number>;
}) {
  const translate = useTranslations('public.booking');
  const isolate = useLeftToRight();
  const uniqueExtras = deduplicateExtras(extras);

  return (
    <>
      {uniqueExtras.map(({ extra, originalIndex }) => {
        const extraKey = buildExtraKey(extra, originalIndex);
        const quantity = selectedExtras[extraKey] || 0;
        if (quantity === 0) {
          return null;
        }
        return (
          <InvoiceRow
            key={extraKey}
            label={translate('summary.extraLine', { name: isolate(extra.name ?? '') })}
            quantity={quantity}
            amount={calculateExtraTotal(extra, quantity)}
          />
        );
      })}
    </>
  );
}

function InvoiceLinesTable({
  roomtypes,
  selectedRooms,
  travelers,
  personTypes,
  extras,
  selectedExtras,
}: {
  roomtypes: RoomType[];
  selectedRooms: Record<string, number>;
  travelers: Record<string, number>;
  personTypes: PersonTypeConfig[];
  extras: Extra[];
  selectedExtras: Record<string, number>;
}) {
  const translate = useTranslations('public.booking');
  const personTexts = usePersonTypeTexts();
  const isolate = useLeftToRight();
  const invoiceLines = buildRoomInvoiceLines({
    roomtypes,
    selectedRooms,
    travelers,
    personTypes,
    translate,
    isolate,
    personTexts,
  });

  return (
    <div className="space-y-2">
      {invoiceLines.map((line, index) => (
        <InvoiceRow
          key={`invoice-line-${index}`}
          label={line.label}
          quantity={line.quantity}
          amount={line.quantity * line.price}
        />
      ))}
      <ExtraInvoiceRows extras={extras} selectedExtras={selectedExtras} />
    </div>
  );
}

interface PaymentDetailsBlockProps {
  subTotal: number;
  discountAmount: number;
  personDiscountLines: PersonTypeLine[];
  total: number;
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentRegulation: 'full' | 'deposit';
  depositAmount: number;
  headerBackgroundColor?: string | null;
  textColor?: string | null;
  roomtypes: RoomType[];
  selectedRooms: Record<string, number>;
  travelers: Record<string, number>;
  personTypes: PersonTypeConfig[];
  extras: Extra[];
  selectedExtras: Record<string, number>;
}

function DepositRows({
  depositPercentage,
  depositAmount,
  textColor,
}: {
  depositPercentage: number;
  depositAmount: number;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const money = useMoney();
  return (
    <>
      <div className="mt-2 flex justify-between">
        <span className="text-gray-700">
          {translate('summary.deposit', { percentage: depositPercentage })}
        </span>
        <span className="text-gray-700">{money(depositAmount)}</span>
      </div>
      <div className="my-4 border-b border-gray-300" />
      <div className="flex justify-between">
        <span className="font-bold" style={{ color: textColor || '#000' }}>
          {translate('summary.payNow')}
        </span>
        <span className="font-bold" style={{ color: textColor || '#000' }}>
          {money(depositAmount)}
        </span>
      </div>
    </>
  );
}

function PaymentTotalsSection({
  subTotal,
  discountAmount,
  personDiscountLines,
  total,
  textColor,
}: {
  subTotal: number;
  discountAmount: number;
  personDiscountLines: PersonTypeLine[];
  total: number;
  textColor?: string | null;
}) {
  const translate = useTranslations('public.booking');
  const money = useMoney();
  const minusMoney = useMinusMoney();
  return (
    <>
      <div className="mb-2 flex justify-between">
        <span className="text-gray-700">{translate('summary.subtotal')}</span>
        <span className="text-gray-700">{money(subTotal)}</span>
      </div>
      {discountAmount > 0 && (
        <div className="mb-2 flex justify-between">
          <span className="text-gray-700">{translate('summary.discount')}</span>
          <span className="text-green-600">{minusMoney(discountAmount)}</span>
        </div>
      )}
      {discountAmount > 0 && (
        <div className="mb-2">
          <PersonDiscountDetails lines={personDiscountLines} />
        </div>
      )}
      <div className="flex justify-between">
        <span className="font-bold" style={{ color: textColor || '#000' }}>
          {translate('summary.total')}
        </span>
        <span className="font-bold" style={{ color: textColor || '#000' }}>
          {money(total)}
        </span>
      </div>
    </>
  );
}

function PaymentDetailsBlock(props: PaymentDetailsBlockProps) {
  const {
    depositEnabled,
    depositPercentage,
    paymentRegulation,
    depositAmount,
    headerBackgroundColor,
    textColor,
  } = props;
  const translate = useTranslations('public.booking');
  const showDepositRow = depositEnabled && depositPercentage && paymentRegulation === 'deposit';

  return (
    <div
      className="mt-8 rounded-xl p-6"
      style={{ backgroundColor: resolveFormSurfaceColor(headerBackgroundColor, '#F9F4E8') }}
    >
      <h4 className="mb-4 text-xl font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.paymentOverview')}
      </h4>
      <div className="mb-3 flex border-b border-gray-300 pb-2 text-base font-bold">
        <div className="flex-[2] text-start">{translate('summary.columnProduct')}</div>
        <div className="w-16 text-center">{translate('summary.columnQuantity')}</div>
        <div className="w-20 text-end">{translate('summary.subtotal')}</div>
      </div>
      <InvoiceLinesTable {...props} />
      <div className="my-4 border-b border-gray-300" />
      <PaymentTotalsSection
        subTotal={props.subTotal}
        discountAmount={props.discountAmount}
        personDiscountLines={props.personDiscountLines}
        total={props.total}
        textColor={textColor}
      />
      {showDepositRow && (
        <DepositRows
          depositPercentage={depositPercentage!}
          depositAmount={depositAmount}
          textColor={textColor}
        />
      )}
    </div>
  );
}

// ─── Step layout components ───────────────────────────────────────────────────

interface Step1LayoutProps extends SharedLayoutProps {
  setPaymentRegulation: (method: 'full' | 'deposit') => void;
  isSoldOut?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
  showDiscountInput: boolean;
  discountCode: string;
  isValidating: boolean;
  discountCodeId: string | null;
  lastValidatedCode: string | null;
  discountMessage: string | null;
  discountError: string | null;
  setShowDiscountInput: (show: boolean) => void;
  setDiscountCode: (code: string) => void;
  setLastValidatedCode: (code: string | null) => void;
  setDiscountAmount: (amount: number) => void;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountMessage: (msg: string | null) => void;
  setDiscountError: (err: string | null) => void;
  onApplyDiscount: () => void;
  bookingStep: 1 | 2;
  totalTravelers: number;
  totalBookedPlaces: number;
  totalSelectedSpots: number;
  setBookingStep: (step: 1 | 2) => void;
}

function Step1Layout(props: Step1LayoutProps) {
  const { textColor, tripName } = props;
  const translate = useTranslations('public.booking');

  return (
    <>
      <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        <span className="ps-6">{translate('summary.title')}</span>
      </h2>
      <div className="w-full rounded-[32px] border border-gray-100/50 bg-white p-8 shadow-sm">
        <div className="rounded-2xl bg-white p-6 pt-3">
          <h3
            className="mb-2 text-center text-2xl font-bold"
            style={{ color: textColor || '#000' }}
          >
            <bdi>{tripName}</bdi>
          </h3>
          <div className="my-3 border-b-2 border-dashed border-gray-200" />
          <TripDatesSummary {...props} />
          <TravelersSummaryStep1 {...props} />
          <RoomsSummaryStep1 {...props} />
          <ExtrasSummaryStep1 {...props} />
          <PricingBlock {...props} />
          <ActionButton {...props} />
        </div>
      </div>
    </>
  );
}

interface Step2LayoutProps extends SharedLayoutProps {
  depositAmount: number;
  headerBackgroundColor?: string | null;
}

function Step2Layout(props: Step2LayoutProps) {
  const { textColor } = props;
  const translate = useTranslations('public.booking');

  return (
    <div className="flex h-full min-h-0 flex-col rounded-[32px] border border-gray-100/50 bg-white p-8 shadow-sm">
      <h2 className="mb-4 text-3xl font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.title2')}
      </h2>
      <TripInfoStep2 {...props} />
      <h3 className="mt-8 mb-4 text-xl font-bold" style={{ color: textColor || '#000' }}>
        {translate('summary.overview')}
      </h3>
      <div className="space-y-6">
        <TravelersOverviewStep2 {...props} />
        <RoomsOverviewStep2 {...props} />
        <ExtrasOverviewStep2 {...props} />
      </div>
      <PaymentDetailsBlock {...props} />
    </div>
  );
}

// ─── Shared props builder ─────────────────────────────────────────────────────

interface SharedLayoutProps extends ThemeProps {
  tripName: string;
  startDate?: string | null;
  endDate?: string | null;
  durationDays: number;
  personsList: PersonTypeConfig[];
  personTypes: PersonTypeConfig[];
  travelers: Record<string, number>;
  roomtypes: RoomType[];
  selectedRooms: Record<string, number>;
  extras: Extra[];
  selectedExtras: Record<string, number>;
  subTotal: number;
  discountAmount: number;
  personDiscountLines: PersonTypeLine[];
  total: number;
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentRegulation: 'full' | 'deposit';
}

function buildSharedProps(params: {
  props: BookingSummaryProps;
  personsList: PersonTypeConfig[];
  subTotal: number;
  discountAmount: number;
  personDiscountLines: PersonTypeLine[];
  total: number;
}): SharedLayoutProps {
  const { props, personsList, subTotal, discountAmount, personDiscountLines, total } = params;
  return {
    tripName: props.tripName,
    startDate: props.startDate,
    endDate: props.endDate,
    durationDays: props.durationDays,
    personsList,
    personTypes: props.personTypes,
    travelers: props.travelers,
    roomtypes: props.roomtypes,
    selectedRooms: props.selectedRooms,
    extras: props.extras,
    selectedExtras: props.selectedExtras,
    subTotal,
    discountAmount,
    personDiscountLines,
    total,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    paymentRegulation: props.paymentRegulation,
    backgroundColor: props.backgroundColor,
    buttonColor: props.buttonColor,
    textColor: props.textColor,
  };
}

type Step1ExtraProps = Omit<Step1LayoutProps, keyof SharedLayoutProps | 'bookingStep'>;

function buildStep1ExtraProps(
  props: BookingSummaryProps,
  discount: DiscountValidationState,
): Step1ExtraProps {
  return {
    setPaymentRegulation: props.setPaymentRegulation,
    isSoldOut: props.isSoldOut,
    trackEvent: props.trackEvent,
    showDiscountInput: discount.showDiscountInput,
    discountCode: discount.discountCode,
    isValidating: discount.isValidating,
    discountCodeId: props.discountCodeId,
    lastValidatedCode: discount.lastValidatedCode,
    discountMessage: discount.discountMessage,
    discountError: discount.discountError,
    setShowDiscountInput: discount.setShowDiscountInput,
    setDiscountCode: discount.setDiscountCode,
    setLastValidatedCode: discount.setLastValidatedCode,
    setDiscountAmount: props.setDiscountAmount,
    setDiscountCodeId: props.setDiscountCodeId,
    setDiscountMessage: discount.setDiscountMessage,
    setDiscountError: discount.setDiscountError,
    onApplyDiscount: discount.handleApplyDiscount,
    totalTravelers: props.totalTravelers ?? 0,
    totalBookedPlaces: props.totalBookedPlaces ?? 0,
    totalSelectedSpots: props.totalSelectedSpots ?? 0,
    setBookingStep: props.setBookingStep,
  };
}

// ─── Main component ───────────────────────────────────────────────────────────

function computeBookingTotals(props: BookingSummaryProps, personTexts: PersonTexts) {
  const {
    personTypes,
    travelers,
    roomtypes,
    selectedRooms,
    extras,
    selectedExtras,
    depositEnabled = false,
    depositPercentage = null,
    paymentRegulation,
    discountAmount,
  } = props;

  const personsList = activePersonTypes(personTypes);
  const paxCount = Object.values(travelers).reduce((acc, count) => acc + count, 0);
  const { subTotal, discount: personsDiscountAmount } = calculateBookingPrices({
    selectedRooms,
    selectedExtras,
    roomtypes,
    extras,
    travelers,
    personTypes,
  });
  // The promo-code validation base stays what "subTotal" meant before this
  // card (gross minus person discounts) so minimum-amount/percentage promo
  // math doesn't shift just because the Subtotaal/Korting split changed.
  const discountValidationBase = subTotal - personsDiscountAmount;
  const kortingAmount = personsDiscountAmount + discountAmount;
  const total = Math.max(0, subTotal - kortingAmount);
  const depositAmount =
    depositEnabled && depositPercentage && paymentRegulation === 'deposit'
      ? total * (depositPercentage / 100)
      : 0;
  const personDiscountLines = buildPersonDiscountLines(
    travelers,
    withShownSingular(personTypes, personTexts),
  );

  return {
    personsList,
    paxCount,
    subTotal,
    discountValidationBase,
    kortingAmount,
    personDiscountLines,
    total,
    depositAmount,
  };
}

// Wires the computed totals into `useDiscountValidation` and the shared
// layout props. Split out of `BookingSummary` so the component body itself
// stays a thin render (max-lines-per-function).
function useBookingSummaryState(props: BookingSummaryProps) {
  const { tripId, organizationId, discountCodeId, setDiscountCodeId, setDiscountAmount } = props;
  const {
    personsList,
    paxCount,
    subTotal,
    discountValidationBase,
    kortingAmount,
    personDiscountLines,
    total,
    depositAmount,
  } = computeBookingTotals(props, usePersonTypeTexts());

  const discount = useDiscountValidation({
    organizationId,
    tripId,
    subTotal: discountValidationBase,
    paxCount,
    discountCodeId,
    setDiscountCodeId,
    setDiscountAmount,
  });

  const shared = buildSharedProps({
    props,
    personsList,
    subTotal,
    discountAmount: kortingAmount,
    personDiscountLines,
    total,
  });

  return { shared, discount, depositAmount };
}

export default function BookingSummary(props: BookingSummaryProps) {
  const { bookingStep, headerBackgroundColor } = props;
  const { shared, discount, depositAmount } = useBookingSummaryState(props);

  return (
    <div className={`flex w-full flex-col ${bookingStep === 1 ? '' : 'h-full min-h-0'}`}>
      {bookingStep === 1 ? (
        <Step1Layout
          {...shared}
          {...buildStep1ExtraProps(props, discount)}
          bookingStep={bookingStep}
        />
      ) : (
        <Step2Layout
          {...shared}
          depositAmount={depositAmount}
          headerBackgroundColor={headerBackgroundColor}
        />
      )}
    </div>
  );
}
