'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { Loader2 } from 'lucide-react';

import { hasOfferedPaymentMethod } from '@/lib/utils/payment-method-options';
import {
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
  type PaymentProviders,
} from '@/lib/utils/payment-provider-enablement';
import BookingErrorAlert from '@/components/booking/BookingErrorAlert';
import OnlinePaymentUnavailableNotice from '@/components/booking/OnlinePaymentUnavailableNotice';
import TermsHint from '@/components/booking/TermsHint';
import { type EventType } from '@/hooks/useBookingAnalytics';

export type { PaymentProviders } from '@/lib/utils/payment-provider-enablement';

interface PaymentSectionProps {
  paymentProviders: PaymentProviders;
  paymentProvider: string;
  setPaymentProvider: (value: string) => void;
  termsAccepted: boolean;
  setTermsAccepted: (value: boolean) => void;
  isBooking: boolean;
  onBook: () => void;
  bookingError?: string | null;
  onDismissBookingError?: () => void;
  // Card #297 (#447/#478): the server answered a new total to confirm.
  confirmationRequired?: boolean;
  validationErrorTerms?: string;
  buttonColor?: string | null;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

interface PaymentOptionProps {
  value: string;
  label: string;
  logoSrc: string;
  logoAlt: string;
  logoWidth: number;
  logoHeight: number;
  isSelected: boolean;
  onSelect: (value: string) => void;
  buttonColor?: string | null;
  extraLogos?: React.ReactNode;
}

function PaymentOption({
  value,
  label,
  logoSrc,
  logoAlt,
  logoWidth,
  logoHeight,
  isSelected,
  onSelect,
  buttonColor,
  extraLogos,
}: PaymentOptionProps) {
  return (
    <label className="flex cursor-pointer items-center">
      <input
        type="radio"
        name="paymentMethod"
        value={value}
        checked={isSelected}
        onChange={() => onSelect(value)}
        className="sr-only"
      />
      <div
        className={`me-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
          isSelected ? `border-[${buttonColor || '#C5A065'}]` : 'border-gray-300'
        }`}
        style={isSelected ? { borderColor: buttonColor || '#C5A065' } : {}}
      >
        {isSelected && (
          <div
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: buttonColor || '#C5A065' }}
          />
        )}
      </div>
      <span className={`${isSelected ? 'font-bold text-black' : 'text-gray-500'}`}>{label}</span>
      {extraLogos ?? (
        <Image src={logoSrc} alt={logoAlt} width={logoWidth} height={logoHeight} className="ms-3" />
      )}
    </label>
  );
}

function TermsCheckbox({
  termsAccepted,
  setTermsAccepted,
  buttonColor,
}: Pick<PaymentSectionProps, 'termsAccepted' | 'setTermsAccepted' | 'buttonColor'>) {
  const translate = useTranslations('public.booking.payment');
  return (
    <label className="mb-6 flex cursor-pointer items-start">
      <input
        type="checkbox"
        checked={termsAccepted}
        onChange={(e) => setTermsAccepted(e.target.checked)}
        className="sr-only"
      />
      <div
        className={`me-3 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 ${
          termsAccepted ? `border-[${buttonColor || '#C5A065'}]` : 'border-gray-300'
        }`}
        style={
          termsAccepted
            ? { borderColor: buttonColor || '#C5A065', backgroundColor: buttonColor || '#C5A065' }
            : {}
        }
      >
        {termsAccepted && (
          <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        )}
      </div>
      <span className="text-base text-gray-700">
        {translate.rich('terms', {
          terms: (chunks) => (
            <a href="#" className="underline">
              {chunks}
            </a>
          ),
        })}
      </span>
    </label>
  );
}

export function BookButton({
  termsAccepted,
  paymentProvider,
  isBooking,
  onBook,
  buttonColor,
  confirmationRequired,
}: Pick<
  PaymentSectionProps,
  | 'termsAccepted'
  | 'paymentProvider'
  | 'isBooking'
  | 'onBook'
  | 'buttonColor'
  | 'confirmationRequired'
>) {
  const translate = useTranslations('public.booking.payment');
  const isDisabled = !termsAccepted || !paymentProvider || isBooking;

  return (
    <>
      <button
        className={`mt-6 flex w-full transform items-center justify-center gap-2 rounded-xl py-4 text-xl font-bold text-white shadow-lg transition-all active:scale-[0.99] ${
          isDisabled ? 'cursor-not-allowed opacity-50' : ''
        }`}
        style={{ backgroundColor: buttonColor || '#000' }}
        disabled={isDisabled}
        onClick={onBook}
      >
        {isBooking ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            {translate('processing')}
          </>
        ) : (
          translate(confirmationRequired ? 'confirmAndPay' : 'book')
        )}
      </button>
      <TermsHint termsAccepted={termsAccepted} />
    </>
  );
}

function CreditCardLogos() {
  return (
    <div className="ms-3 flex items-center gap-2">
      <Image
        src="/logos/mastercard_icon.png"
        alt="Mastercard"
        width={24}
        height={24}
        className="object-contain"
      />
      <Image
        src="/logos/visa_icon.png"
        alt="Visa"
        width={24}
        height={14}
        className="object-contain"
      />
    </div>
  );
}

interface PaymentMethodsListProps {
  paymentProviders: PaymentProviders;
  paymentProvider: string;
  onSelect: (value: string) => void;
  buttonColor?: string | null;
}

function OnlinePaymentOption({
  paymentProvider,
  onSelect,
  buttonColor,
}: Omit<PaymentMethodsListProps, 'paymentProviders'>) {
  const translate = useTranslations('public.paymentMethods');
  return (
    <PaymentOption
      value="online"
      label={translate('online')}
      logoSrc=""
      logoAlt=""
      logoWidth={0}
      logoHeight={0}
      isSelected={paymentProvider === 'online'}
      onSelect={onSelect}
      buttonColor={buttonColor}
      extraLogos={<></>}
    />
  );
}

function IdealPaymentOption({
  paymentProvider,
  onSelect,
  buttonColor,
}: Omit<PaymentMethodsListProps, 'paymentProviders'>) {
  return (
    <PaymentOption
      value="ideal"
      label="iDEAL"
      logoSrc="/logos/ideal_icon.png"
      logoAlt="iDEAL"
      logoWidth={24}
      logoHeight={24}
      isSelected={paymentProvider === 'ideal'}
      onSelect={onSelect}
      buttonColor={buttonColor}
    />
  );
}

function BancontactPaymentOption({
  paymentProvider,
  onSelect,
  buttonColor,
}: Omit<PaymentMethodsListProps, 'paymentProviders'>) {
  return (
    <PaymentOption
      value="bancontact"
      label="Bancontact"
      logoSrc="/logos/bancontact_logo.png"
      logoAlt="Bancontact"
      logoWidth={24}
      logoHeight={24}
      isSelected={paymentProvider === 'bancontact'}
      onSelect={onSelect}
      buttonColor={buttonColor}
    />
  );
}

function CreditCardPaymentOption({
  paymentProvider,
  onSelect,
  buttonColor,
}: Omit<PaymentMethodsListProps, 'paymentProviders'>) {
  const translate = useTranslations('public.paymentMethods');
  return (
    <PaymentOption
      value="creditcard"
      label={translate('cards')}
      logoSrc=""
      logoAlt=""
      logoWidth={0}
      logoHeight={0}
      isSelected={paymentProvider === 'creditcard'}
      onSelect={onSelect}
      buttonColor={buttonColor}
      extraLogos={<CreditCardLogos />}
    />
  );
}

function CashPaymentOption({
  paymentProvider,
  onSelect,
  buttonColor,
}: Omit<PaymentMethodsListProps, 'paymentProviders'>) {
  const translate = useTranslations('public.paymentMethods');
  const paymentTranslate = useTranslations('public.booking.payment');
  return (
    <PaymentOption
      value="cash"
      label={translate('cash')}
      logoSrc="/logos/contant_icon.png"
      logoAlt={paymentTranslate('cashLogoAlt')}
      logoWidth={24}
      logoHeight={24}
      isSelected={paymentProvider === 'cash'}
      onSelect={onSelect}
      buttonColor={buttonColor}
    />
  );
}

export function PaymentMethodsList({
  paymentProviders,
  paymentProvider,
  onSelect,
  buttonColor,
}: PaymentMethodsListProps) {
  if (!hasOfferedPaymentMethod(paymentProviders)) {
    return <OnlinePaymentUnavailableNotice />;
  }
  return (
    <div className="space-y-4">
      {isOnlineEnabled(paymentProviders) && (
        <OnlinePaymentOption
          paymentProvider={paymentProvider}
          onSelect={onSelect}
          buttonColor={buttonColor}
        />
      )}
      {isIdealEnabled(paymentProviders) && (
        <IdealPaymentOption
          paymentProvider={paymentProvider}
          onSelect={onSelect}
          buttonColor={buttonColor}
        />
      )}
      {isBancontactEnabled(paymentProviders) && (
        <BancontactPaymentOption
          paymentProvider={paymentProvider}
          onSelect={onSelect}
          buttonColor={buttonColor}
        />
      )}
      {isCreditCardEnabled(paymentProviders) && (
        <CreditCardPaymentOption
          paymentProvider={paymentProvider}
          onSelect={onSelect}
          buttonColor={buttonColor}
        />
      )}
      {isCashEnabled(paymentProviders) && (
        <CashPaymentOption
          paymentProvider={paymentProvider}
          onSelect={onSelect}
          buttonColor={buttonColor}
        />
      )}
    </div>
  );
}

function PaymentMethodsPanel({
  paymentProviders,
  paymentProvider,
  onSelect,
  buttonColor,
}: PaymentMethodsListProps) {
  const translate = useTranslations('public.booking.payment');
  return (
    <div className="flex-1">
      <h3 className="mb-6 text-xl font-bold text-gray-900">{translate('methodsTitle')}</h3>
      <PaymentMethodsList
        paymentProviders={paymentProviders}
        paymentProvider={paymentProvider}
        onSelect={onSelect}
        buttonColor={buttonColor}
      />
    </div>
  );
}

function PrivacyNotice() {
  const translate = useTranslations('public.booking.payment');
  return (
    <p className="mb-4 text-base text-gray-500">
      {translate.rich('privacy', {
        privacy: (chunks) => (
          <a href="#" className="underline">
            {chunks}
          </a>
        ),
      })}
    </p>
  );
}

interface BookingConfirmationPanelProps {
  termsAccepted: boolean;
  setTermsAccepted: (value: boolean) => void;
  paymentProvider: string;
  isBooking: boolean;
  onBook: () => void;
  bookingError?: string | null;
  onDismissBookingError?: () => void;
  confirmationRequired?: boolean;
  buttonColor?: string | null;
  validationErrorTerms?: string;
}

function BookingConfirmationPanel({
  termsAccepted,
  setTermsAccepted,
  paymentProvider,
  isBooking,
  onBook,
  bookingError,
  onDismissBookingError,
  confirmationRequired,
  buttonColor,
  validationErrorTerms,
}: BookingConfirmationPanelProps) {
  const translate = useTranslations('public.booking.payment');
  return (
    <div className="w-full lg:w-[40%]">
      <PrivacyNotice />
      <TermsCheckbox
        termsAccepted={termsAccepted}
        setTermsAccepted={setTermsAccepted}
        buttonColor={buttonColor}
      />
      <BookButton
        termsAccepted={termsAccepted}
        paymentProvider={paymentProvider}
        isBooking={isBooking}
        onBook={onBook}
        buttonColor={buttonColor}
        confirmationRequired={confirmationRequired}
      />
      {validationErrorTerms && <p className="mt-2 text-sm text-red-600">{validationErrorTerms}</p>}
      {bookingError && onDismissBookingError && (
        <BookingErrorAlert
          className="mt-4"
          message={bookingError}
          onRetry={onBook}
          onDismiss={onDismissBookingError}
          retryLabel={confirmationRequired ? translate('confirmAndPay') : undefined}
        />
      )}
    </div>
  );
}

export default function PaymentSection({
  paymentProviders,
  paymentProvider,
  setPaymentProvider,
  termsAccepted,
  setTermsAccepted,
  isBooking,
  onBook,
  bookingError,
  onDismissBookingError,
  confirmationRequired,
  validationErrorTerms,
  buttonColor,
  trackEvent,
}: PaymentSectionProps) {
  function handleSelectProvider(value: string) {
    setPaymentProvider(value);
    trackEvent('interaction_payment_method', { method: value }).catch(() => {});
  }

  return (
    <div className="mt-12 mb-24 w-full">
      <div className="flex flex-col items-start justify-between gap-12 rounded-[32px] border border-gray-100 bg-white p-10 shadow-sm lg:flex-row">
        <PaymentMethodsPanel
          paymentProviders={paymentProviders}
          paymentProvider={paymentProvider}
          onSelect={handleSelectProvider}
          buttonColor={buttonColor}
        />
        <BookingConfirmationPanel
          termsAccepted={termsAccepted}
          setTermsAccepted={setTermsAccepted}
          paymentProvider={paymentProvider}
          isBooking={isBooking}
          onBook={onBook}
          bookingError={bookingError}
          onDismissBookingError={onDismissBookingError}
          confirmationRequired={confirmationRequired}
          buttonColor={buttonColor}
          validationErrorTerms={validationErrorTerms}
        />
      </div>
    </div>
  );
}
