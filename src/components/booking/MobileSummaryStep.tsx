'use client';

import React from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { ChevronLeft, Loader2, TriangleAlert } from 'lucide-react';

import { COUNTRIES } from '@/lib/constants/countries';
import { countryLabel } from '@/lib/i18n/country-names';
import { resolveFormSurfaceColor } from '@/lib/utils/form-surface-color';
import BookingErrorAlert from '@/components/booking/BookingErrorAlert';
import OnlinePaymentUnavailableNotice from '@/components/booking/OnlinePaymentUnavailableNotice';
import TermsHint from '@/components/booking/TermsHint';
import SearchableSelect from '@/components/forms/SearchableSelect';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { PaymentProviders } from '@/components/booking/DesktopBookingView';
import type { EventType } from '@/hooks/useBookingAnalytics';
import type { Translate } from '@/lib/i18n/translate';
import type { PriceConfirmation } from '@/lib/utils/booking-price-confirmation';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type AanhefValue = 'heer' | 'mevrouw' | '';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TrackEventFn = (eventType: EventType, metadata?: Record<string, any>) => Promise<void>;

export interface MobileSummaryStepProps {
  aanhef: AanhefValue;
  setAanhef: (value: AanhefValue) => void;
  first_name: string;
  setFirstName: (value: string) => void;
  last_name: string;
  setLastName: (value: string) => void;
  address: string;
  setAddress: (value: string) => void;
  postal_code: string;
  handlePostalCodeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  city: string;
  setCity: (value: string) => void;
  land: string;
  setLand: (value: string) => void;
  date_of_birth: string;
  handleBirthdateChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  phone: string;
  setPhone: (value: string) => void;
  emailadres: string;
  setEmailadres: (value: string) => void;
  paymentProvider: string;
  setPaymentProvider: (value: string) => void;
  termsAccepted: boolean;
  setTermsAccepted: (value: boolean) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  isSubmitting: boolean;
  submitError?: string | null;
  setSubmitError?: (value: string | null) => void;
  // Card #297 (#447/#478): set when the server answered a new total to confirm.
  priceConfirmation?: PriceConfirmation | null;
  isFormValid: boolean;
  handleSubmit: (e: React.FormEvent) => void;
  setBookingStep: (step: 1 | 2) => void;
  paymentProviders: PaymentProviders;
  buttonColor: string | null;
  headerBackgroundColor: string;
  trackEvent: TrackEventFn;
  hasTrackedFormInteraction: React.MutableRefObject<boolean>;
}

interface FormFieldProps {
  label: string;
  error?: string;
  children: React.ReactNode;
}

interface RadioOptionProps {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  buttonColor: string | null;
  icon?: React.ReactNode;
}

interface PaymentMethodConfig {
  value: string;
  label: string;
  isAvailable: boolean;
  icon: React.ReactNode;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function BackButton({ onClick }: { onClick: () => void }) {
  const translate = useTranslations('public.booking');
  return (
    <div className="mb-4 px-4">
      <button
        onClick={onClick}
        className="flex items-center text-sm font-medium text-gray-600 hover:text-gray-900"
      >
        <ChevronLeft className="me-1 h-4 w-4 rtl:rotate-180" />
        {translate('backToOverview')}
      </button>
    </div>
  );
}

function WarningBlock() {
  const translate = useTranslations('public.booking.form');
  return (
    <div className="mb-8 flex items-start gap-3 rounded-xl bg-[#F9F4E8] p-4">
      <TriangleAlert className="mt-0.5 h-6 w-6 shrink-0 text-[#B89B5F]" />
      <div>
        <p className="mb-0.5 text-sm font-bold text-gray-900">{translate('passportNoticeTitle')}</p>
        <p className="text-xs leading-relaxed text-gray-700">{translate('passportNotice')}</p>
      </div>
    </div>
  );
}

function FormField({ label, error, children }: FormFieldProps) {
  return (
    <div className="grid grid-cols-[30%_70%] items-center gap-4">
      <label className="text-sm font-bold text-gray-700">{label}</label>
      <div className="w-full">
        {children}
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      </div>
    </div>
  );
}

function RadioCircle({ checked, buttonColor }: { checked: boolean; buttonColor: string | null }) {
  const defaultColor = '#C5A065';
  const color = buttonColor || defaultColor;

  return (
    <div
      className={`me-2 flex h-4 w-4 items-center justify-center rounded-full border-2 transition-colors ${checked ? '' : 'border-gray-300'}`}
      style={checked ? { borderColor: color } : {}}
    >
      {checked && <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />}
    </div>
  );
}

function RadioOption({
  name,
  value,
  checked,
  onChange,
  label,
  buttonColor,
  icon,
}: RadioOptionProps) {
  return (
    <label className="flex cursor-pointer items-center">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <RadioCircle checked={checked} buttonColor={buttonColor} />
      <span className="text-sm text-gray-700 capitalize">{label}</span>
      {icon}
    </label>
  );
}

function PaymentRadioCircle({
  checked,
  buttonColor,
}: {
  checked: boolean;
  buttonColor: string | null;
}) {
  const color = buttonColor || '#C5A065';

  return (
    <div
      className={`me-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? '' : 'border-gray-300'}`}
      style={checked ? { borderColor: color } : {}}
    >
      {checked && <div className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />}
    </div>
  );
}

function PaymentRadioOption({
  value,
  label,
  checked,
  onChange,
  buttonColor,
  icon,
}: {
  value: string;
  label: string;
  checked: boolean;
  onChange: () => void;
  buttonColor: string | null;
  icon: React.ReactNode;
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
      />
      <PaymentRadioCircle checked={checked} buttonColor={buttonColor} />
      <span className={`flex-1 ${checked ? 'font-bold text-black' : 'text-gray-500'}`}>
        {label}
      </span>
      {icon}
    </label>
  );
}

function IdealIcon() {
  return (
    <Image
      src="/logos/ideal_icon.png"
      alt="iDEAL"
      width={24}
      height={24}
      className="h-6 w-auto object-contain"
    />
  );
}

function BancontactIcon() {
  return (
    <Image
      src="/logos/bancontact_logo.png"
      alt="Bancontact"
      width={24}
      height={24}
      className="h-6 w-auto object-contain"
    />
  );
}

function CreditCardIcons() {
  return (
    <div className="flex items-center gap-2">
      <Image
        src="/logos/mastercard_icon.png"
        alt="Mastercard"
        width={24}
        height={24}
        className="h-6 w-auto object-contain"
      />
      <Image
        src="/logos/visa_icon.png"
        alt="Visa"
        width={14}
        height={14}
        className="h-3.5 w-auto object-contain"
      />
    </div>
  );
}

function isIdealAvailable(providers: PaymentProviders): boolean {
  return !!(providers.ideal || providers.IDEAL || providers.ideal_payment);
}

function isBancontactAvailable(providers: PaymentProviders): boolean {
  return !!(providers.bancontact || providers.Bancontact || providers.bancontact_payment);
}

function isCreditCardAvailable(providers: PaymentProviders): boolean {
  return !!(
    providers.credit_card ||
    providers.credit_debit ||
    providers['credit-/debetkaarten_(eer)'] ||
    providers.creditcard ||
    providers.credit__debetkaarten__eer_
  );
}

function isCashAvailable(providers: PaymentProviders): boolean {
  return !!(providers.cash || providers.contant_betaling || providers.contante_betaling);
}

// `translate` reads the whole `public` catalog.
function buildPaymentMethods(
  providers: PaymentProviders,
  translate: Translate,
): PaymentMethodConfig[] {
  return [
    {
      value: 'online',
      label: translate('paymentMethods.online'),
      isAvailable: !!providers.online,
      icon: <></>,
    },
    {
      value: 'ideal',
      label: translate('paymentMethods.ideal'),
      isAvailable: isIdealAvailable(providers),
      icon: <IdealIcon />,
    },
    {
      value: 'bancontact',
      label: translate('paymentMethods.bancontact'),
      isAvailable: isBancontactAvailable(providers),
      icon: <BancontactIcon />,
    },
    {
      value: 'creditcard',
      label: translate('paymentMethods.cards'),
      isAvailable: isCreditCardAvailable(providers),
      icon: <CreditCardIcons />,
    },
    {
      value: 'cash',
      label: translate('booking.mobile.cash'),
      isAvailable: isCashAvailable(providers),
      icon: <></>,
    },
  ];
}

function PaymentMethodSection({
  paymentProviders,
  paymentProvider,
  buttonColor,
  onSelectMethod,
  validationError,
}: {
  paymentProviders: PaymentProviders;
  paymentProvider: string;
  buttonColor: string | null;
  onSelectMethod: (method: string) => void;
  validationError?: string;
}) {
  const translate = useTranslations('public');
  const methods = buildPaymentMethods(paymentProviders, translate).filter(
    (method) => method.isAvailable,
  );

  return (
    <div className="mx-4 mt-8 rounded-[32px] border border-gray-100 bg-white p-6 shadow-sm">
      <h3 className="mb-6 text-xl font-bold text-gray-900">
        {translate('booking.payment.methodsTitle')}
      </h3>
      {methods.length === 0 && <OnlinePaymentUnavailableNotice className="text-sm text-gray-700" />}
      <div className="space-y-4">
        {methods.map((method) => (
          <PaymentRadioOption
            key={method.value}
            value={method.value}
            label={method.label}
            checked={paymentProvider === method.value}
            onChange={() => onSelectMethod(method.value)}
            buttonColor={buttonColor}
            icon={method.icon}
          />
        ))}
      </div>
      {validationError && <p className="mt-2 text-xs text-red-500">{validationError}</p>}
    </div>
  );
}

function CheckboxIcon() {
  return (
    <svg
      className="pointer-events-none absolute top-1/2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 transition-opacity peer-checked:opacity-100"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function TermsCheckbox({
  termsAccepted,
  buttonColor,
  hasError,
  onChange,
}: {
  termsAccepted: boolean;
  buttonColor: string | null;
  hasError: boolean;
  onChange: (checked: boolean) => void;
}) {
  const checkedStyle = termsAccepted
    ? { borderColor: buttonColor || '#C5A065', backgroundColor: buttonColor || '#C5A065' }
    : {};

  return (
    <label
      className={`flex cursor-pointer items-start gap-3 transition-colors ${hasError ? 'rounded-xl border border-red-100 bg-red-50 p-4' : ''}`}
    >
      <div className="relative flex items-center">
        <input
          type="checkbox"
          checked={termsAccepted}
          onChange={(e) => onChange(e.target.checked)}
          className="peer h-5 w-5 cursor-pointer appearance-none rounded border border-gray-300 transition-all"
          style={checkedStyle}
        />
        <CheckboxIcon />
      </div>
      <TermsText />
    </label>
  );
}

function TermsText() {
  const translate = useTranslations('public.booking.mobile');
  const link = (chunks: React.ReactNode) => (
    <a href="#" className="font-medium text-gray-900 underline">
      {chunks}
    </a>
  );
  return (
    <span className="text-sm leading-snug text-gray-600">
      {translate.rich('termsAndPrivacy', { terms: link, privacy: link })}
    </span>
  );
}

function SubmitButton({
  isSubmitting,
  isFormValid,
  buttonColor,
  onClick,
  confirmationRequired,
}: {
  isSubmitting: boolean;
  isFormValid: boolean;
  buttonColor: string | null;
  onClick: (e: React.FormEvent) => void;
  confirmationRequired?: boolean;
}) {
  const translate = useTranslations('public.booking');
  const isDisabled = isSubmitting || !isFormValid;

  return (
    <div className="pt-6">
      <button
        type="button"
        onClick={onClick}
        disabled={isDisabled}
        className={`flex w-full items-center justify-center rounded-xl py-4 text-lg font-bold text-white shadow-lg transition-all ${isDisabled ? 'cursor-not-allowed opacity-50 shadow-none' : 'hover:shadow-xl active:scale-[0.98]'}`}
        style={{ backgroundColor: buttonColor || '#bf9b30' }}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="me-2 h-5 w-5 animate-spin" />
            {translate('mobile.processing')}
          </>
        ) : (
          translate(confirmationRequired ? 'payment.confirmAndPay' : 'payment.book')
        )}
      </button>
    </div>
  );
}

function SubmitErrorNotice({
  submitError,
  onRetry,
  onDismiss,
  confirmationRequired,
}: {
  submitError?: string | null;
  onRetry: (e: React.FormEvent) => void;
  onDismiss: () => void;
  confirmationRequired?: boolean;
}) {
  const translate = useTranslations('public.booking.payment');
  if (!submitError) {
    return null;
  }
  return (
    <BookingErrorAlert
      className="mx-4 mt-4"
      message={submitError}
      onRetry={() => onRetry({ preventDefault: () => {} } as React.FormEvent)}
      onDismiss={onDismiss}
      retryLabel={confirmationRequired ? translate('confirmAndPay') : undefined}
    />
  );
}

function TermsError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return <p className="mt-2 px-1 text-xs font-medium text-red-500">{message}</p>;
}

function TermsAndSubmit({
  termsAccepted,
  setTermsAccepted,
  validationErrors,
  setValidationErrors,
  isSubmitting,
  isFormValid,
  buttonColor,
  handleSubmit,
  confirmationRequired,
}: {
  termsAccepted: boolean;
  setTermsAccepted: (value: boolean) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  isSubmitting: boolean;
  isFormValid: boolean;
  buttonColor: string | null;
  handleSubmit: (e: React.FormEvent) => void;
  confirmationRequired?: boolean;
}) {
  const handleTermsChange = (checked: boolean) => {
    setTermsAccepted(checked);
    if (validationErrors.termsAccepted) {
      setValidationErrors((prev) => ({ ...prev, termsAccepted: '' }));
    }
  };

  return (
    <div className="mx-4 mt-8 rounded-[32px] border border-gray-100 bg-white p-6 shadow-sm">
      <TermsCheckbox
        termsAccepted={termsAccepted}
        buttonColor={buttonColor}
        hasError={!!validationErrors.termsAccepted}
        onChange={handleTermsChange}
      />
      <TermsError message={validationErrors.termsAccepted} />
      <SubmitButton
        isSubmitting={isSubmitting}
        isFormValid={isFormValid}
        buttonColor={buttonColor}
        onClick={handleSubmit}
        confirmationRequired={confirmationRequired}
      />
      <TermsHint termsAccepted={termsAccepted} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helper: track form interaction once
// ---------------------------------------------------------------------------

function trackFirstInteraction(
  field: string,
  trackEvent: MobileSummaryStepProps['trackEvent'],
  hasTrackedFormInteraction: React.MutableRefObject<boolean>,
) {
  if (!hasTrackedFormInteraction.current && trackEvent) {
    hasTrackedFormInteraction.current = true;
    void trackEvent('interaction_details_form', { field });
  }
}

// ---------------------------------------------------------------------------
// Helper: create onChange with validation clearing + tracking
// ---------------------------------------------------------------------------

interface InputHandlerConfig {
  fieldName: string;
  setter: (value: string) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  trackEvent?: MobileSummaryStepProps['trackEvent'];
  hasTrackedFormInteraction?: React.MutableRefObject<boolean>;
}

function createInputHandler(config: InputHandlerConfig) {
  return (e: React.ChangeEvent<HTMLInputElement>) => {
    config.setter(e.target.value);
    if (config.validationErrors[config.fieldName]) {
      config.setValidationErrors((prev) => ({ ...prev, [config.fieldName]: '' }));
    }
    if (config.trackEvent && config.hasTrackedFormInteraction) {
      trackFirstInteraction(config.fieldName, config.trackEvent, config.hasTrackedFormInteraction);
    }
  };
}

// ---------------------------------------------------------------------------
// Form input style helpers
// ---------------------------------------------------------------------------

function getInputClassName(hasError: boolean): string {
  return `w-full rounded-lg border-none p-3 text-sm text-gray-900 focus:ring-1 ${hasError ? 'ring-2 ring-red-500' : ''}`;
}

function getInputStyle(headerBackgroundColor: string, buttonColor?: string | null) {
  return buttonColor
    ? {
        backgroundColor: resolveFormSurfaceColor(headerBackgroundColor, '#F3F1EC'),
        outlineColor: buttonColor,
      }
    : { backgroundColor: resolveFormSurfaceColor(headerBackgroundColor, '#F3F1EC') };
}

// ---------------------------------------------------------------------------
// Aanhef field sub-component
// ---------------------------------------------------------------------------

function AanhefField({
  aanhef,
  setAanhef,
  buttonColor,
  trackEvent,
  hasTrackedFormInteraction,
}: {
  aanhef: AanhefValue;
  setAanhef: (value: AanhefValue) => void;
  buttonColor: string | null;
  trackEvent: MobileSummaryStepProps['trackEvent'];
  hasTrackedFormInteraction: React.MutableRefObject<boolean>;
}) {
  const translate = useTranslations('public.booking.form');
  const handleSelect = (type: 'heer' | 'mevrouw') => {
    setAanhef(type);
    trackFirstInteraction('aanhef', trackEvent, hasTrackedFormInteraction);
  };

  return (
    <div className="grid grid-cols-[30%_70%] items-center gap-4">
      <label className="text-sm font-bold text-gray-700">{translate('fields.salutation')}</label>
      <div className="flex gap-4">
        {(['heer', 'mevrouw'] as const).map((type) => (
          <RadioOption
            key={type}
            name="aanhef"
            value={type}
            checked={aanhef === type}
            onChange={() => handleSelect(type)}
            label={translate(type === 'heer' ? 'salutationMr' : 'salutationMrs')}
            buttonColor={buttonColor}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Country field sub-component
// ---------------------------------------------------------------------------

function CountryField({
  land,
  setLand,
  headerBackgroundColor,
  validationErrors,
  setValidationErrors,
}: {
  land: string;
  setLand: (value: string) => void;
  headerBackgroundColor: string;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}) {
  const translate = useTranslations('public.booking.form');
  const locale = useAppLocale();
  const handleChange = (val: string | string[]) => {
    setLand(typeof val === 'string' ? val : val[0] || '');
    if (validationErrors.land) {
      setValidationErrors((prev) => ({ ...prev, land: '' }));
    }
  };

  return (
    <>
      <div className="grid grid-cols-[30%_70%] items-center gap-4">
        <label className="text-sm font-bold text-gray-700">{translate('fields.country')}</label>
        <div
          className={`relative w-full rounded-lg ${validationErrors.land ? 'ring-2 ring-red-500' : ''}`}
          style={{ backgroundColor: resolveFormSurfaceColor(headerBackgroundColor, '#F3F1EC') }}
        >
          <SearchableSelect
            options={COUNTRIES}
            value={land}
            onChange={handleChange}
            getOptionLabel={(country) => countryLabel(country, locale)}
            placeholder={translate('placeholders.country')}
            className="w-full border-none bg-transparent p-3 text-sm shadow-none outline-none placeholder:text-gray-400"
            style={{ minHeight: '44px' }}
          />
        </div>
      </div>
      {validationErrors.land && (
        <div className="col-start-2">
          <p className="mt-1 text-xs text-red-500">{validationErrors.land}</p>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function MobileSummaryStep(props: MobileSummaryStepProps) {
  const handleBackClick = () => {
    props.setBookingStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <BackButton onClick={handleBackClick} />
      <FormCard {...props} />
      <PaymentSection props={props} />
      <TermsAndSubmit
        termsAccepted={props.termsAccepted}
        setTermsAccepted={props.setTermsAccepted}
        validationErrors={props.validationErrors}
        setValidationErrors={props.setValidationErrors}
        isSubmitting={props.isSubmitting}
        isFormValid={props.isFormValid}
        buttonColor={props.buttonColor}
        handleSubmit={props.handleSubmit}
        confirmationRequired={Boolean(props.priceConfirmation)}
      />
      <SubmitErrorNotice
        submitError={props.submitError}
        onRetry={props.handleSubmit}
        onDismiss={() => props.setSubmitError?.(null)}
        confirmationRequired={Boolean(props.priceConfirmation)}
      />
    </>
  );
}

function PaymentSection({ props }: { props: MobileSummaryStepProps }) {
  const handlePaymentSelect = (method: string) => {
    props.setPaymentProvider(method);
    if (props.validationErrors.paymentProvider) {
      props.setValidationErrors((prev) => ({ ...prev, paymentProvider: '' }));
    }
    void props.trackEvent('interaction_payment_method', { method });
  };

  return (
    <PaymentMethodSection
      paymentProviders={props.paymentProviders}
      paymentProvider={props.paymentProvider}
      buttonColor={props.buttonColor}
      onSelectMethod={handlePaymentSelect}
      validationError={props.validationErrors.paymentProvider}
    />
  );
}

// ---------------------------------------------------------------------------
// Form card (white container with all input fields)
// ---------------------------------------------------------------------------

function FormCard(props: MobileSummaryStepProps) {
  return (
    <div className="mx-4 rounded-[32px] border border-gray-100 bg-white p-6 shadow-sm">
      <FormCardHeader />
      <form onSubmit={props.handleSubmit} className="space-y-4">
        <AanhefField
          aanhef={props.aanhef}
          setAanhef={props.setAanhef}
          buttonColor={props.buttonColor}
          trackEvent={props.trackEvent}
          hasTrackedFormInteraction={props.hasTrackedFormInteraction}
        />
        <TextInputFields fieldProps={props} />
      </form>
    </div>
  );
}

function FormCardHeader() {
  const mobileTranslate = useTranslations('public.booking.mobile');
  const translate = useTranslations('public.booking.form');
  return (
    <>
      <h2 className="mb-6 text-2xl font-bold text-gray-900">{mobileTranslate('formTitle')}</h2>
      <WarningBlock />
      <h3 className="mb-6 font-bold text-gray-900">{translate('title')}</h3>
    </>
  );
}

// ---------------------------------------------------------------------------
// Text input fields group
// ---------------------------------------------------------------------------

function TextInputFields({ fieldProps }: { fieldProps: MobileSummaryStepProps }) {
  const { validationErrors, setValidationErrors, trackEvent, hasTrackedFormInteraction } =
    fieldProps;

  const tracked = (field: string, setter: (v: string) => void) =>
    createInputHandler({
      fieldName: field,
      setter,
      validationErrors,
      setValidationErrors,
      trackEvent,
      hasTrackedFormInteraction,
    });

  const simple = (field: string, setter: (v: string) => void) =>
    createInputHandler({ fieldName: field, setter, validationErrors, setValidationErrors });

  return (
    <>
      <PersonalInfoFields fieldProps={fieldProps} tracked={tracked} />
      <AddressFields fieldProps={fieldProps} tracked={tracked} simple={simple} />
      <CountryField
        land={fieldProps.land}
        setLand={fieldProps.setLand}
        headerBackgroundColor={fieldProps.headerBackgroundColor}
        validationErrors={validationErrors}
        setValidationErrors={setValidationErrors}
      />
      <ContactFields fieldProps={fieldProps} tracked={tracked} simple={simple} />
    </>
  );
}

type HandlerFactory = (
  field: string,
  setter: (v: string) => void,
) => (e: React.ChangeEvent<HTMLInputElement>) => void;

function PersonalInfoFields({
  fieldProps,
  tracked,
}: {
  fieldProps: MobileSummaryStepProps;
  tracked: HandlerFactory;
}) {
  const {
    first_name,
    setFirstName,
    last_name,
    setLastName,
    validationErrors,
    headerBackgroundColor,
    buttonColor,
  } = fieldProps;
  const translate = useTranslations('public.booking.form');
  return (
    <>
      <TrackedTextField
        label={translate('fields.firstName')}
        type="text"
        placeholder={translate('placeholders.firstName')}
        value={first_name}
        onChange={tracked('first_name', setFirstName)}
        error={validationErrors.first_name}
        headerBackgroundColor={headerBackgroundColor}
        buttonColor={buttonColor}
      />
      <TrackedTextField
        label={translate('fields.lastName')}
        type="text"
        placeholder={translate('placeholders.lastName')}
        value={last_name}
        onChange={tracked('last_name', setLastName)}
        error={validationErrors.last_name}
        headerBackgroundColor={headerBackgroundColor}
      />
    </>
  );
}

function AddressFields({
  fieldProps,
  tracked,
  simple,
}: {
  fieldProps: MobileSummaryStepProps;
  tracked: HandlerFactory;
  simple: HandlerFactory;
}) {
  const { address, setAddress, postal_code, handlePostalCodeChange, city, setCity } = fieldProps;
  const { validationErrors, headerBackgroundColor } = fieldProps;
  const translate = useTranslations('public.booking.form');
  return (
    <>
      <TrackedTextField
        label={translate('fields.address')}
        type="text"
        placeholder={translate('placeholders.address')}
        value={address}
        onChange={tracked('address', setAddress)}
        error={validationErrors.address}
        headerBackgroundColor={headerBackgroundColor}
      />
      <TrackedTextField
        label={translate('fields.postalCode')}
        type="text"
        placeholder={translate('placeholders.postalCode')}
        dir="ltr"
        value={postal_code}
        onChange={handlePostalCodeChange}
        error={validationErrors.postal_code}
        headerBackgroundColor={headerBackgroundColor}
      />
      <TrackedTextField
        label={translate('fields.city')}
        type="text"
        placeholder={translate('placeholders.city')}
        value={city}
        onChange={simple('city', setCity)}
        error={validationErrors.city}
        headerBackgroundColor={headerBackgroundColor}
      />
    </>
  );
}

function BirthdateField({
  fieldProps,
  headerBg,
}: {
  fieldProps: MobileSummaryStepProps;
  headerBg: string;
}) {
  const translate = useTranslations('public.booking');
  return (
    <TrackedTextField
      label={translate('form.fields.dateOfBirth')}
      type="text"
      dir="ltr"
      placeholder={translate('mobile.birthdatePlaceholder')}
      value={fieldProps.date_of_birth}
      onChange={fieldProps.handleBirthdateChange}
      maxLength={10}
      error={fieldProps.validationErrors.date_of_birth}
      headerBackgroundColor={headerBg}
    />
  );
}

function ContactFields({
  fieldProps,
  tracked,
  simple,
}: {
  fieldProps: MobileSummaryStepProps;
  tracked: HandlerFactory;
  simple: HandlerFactory;
}) {
  const { phone, setPhone, emailadres, setEmailadres } = fieldProps;
  const { validationErrors, headerBackgroundColor } = fieldProps;
  const translate = useTranslations('public.booking.form');
  return (
    <>
      <BirthdateField fieldProps={fieldProps} headerBg={headerBackgroundColor} />
      <TrackedTextField
        label={translate('fields.phone')}
        type="tel"
        placeholder={translate('placeholders.phone')}
        value={phone}
        onChange={simple('phone', setPhone)}
        error={validationErrors.phone}
        headerBackgroundColor={headerBackgroundColor}
      />
      <TrackedTextField
        label={translate('fields.email')}
        type="email"
        placeholder={translate('placeholders.email')}
        value={emailadres}
        onChange={tracked('emailadres', setEmailadres)}
        error={validationErrors.emailadres}
        headerBackgroundColor={headerBackgroundColor}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Single tracked text field
// ---------------------------------------------------------------------------

function TrackedTextField({
  label,
  type,
  placeholder,
  value,
  onChange,
  error,
  headerBackgroundColor,
  buttonColor,
  maxLength,
  dir,
}: {
  label: string;
  type: string;
  dir?: 'ltr' | 'auto';
  placeholder: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  headerBackgroundColor: string;
  buttonColor?: string | null;
  maxLength?: number;
}) {
  return (
    <FormField label={label} error={error}>
      <input
        type={type}
        dir={dir ?? (type === 'email' || type === 'tel' ? 'ltr' : 'auto')}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        maxLength={maxLength}
        className={getInputClassName(!!error)}
        style={getInputStyle(headerBackgroundColor, buttonColor)}
      />
    </FormField>
  );
}
