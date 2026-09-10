'use client';

import { useEffect } from 'react';
import Image from 'next/image';

import { Loader2 } from 'lucide-react';

import { DT_CHECKOUT_CARD_CLASS, DT_CHECKOUT_CARD_SHADOW, DT_COLORS } from './DemoTravelTheme';

import type { EventType } from '@/hooks/useBookingAnalytics';

import {
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  type PaymentProviders,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

export interface DemoTravelPaymentProps {
  paymentProviders: PaymentProviders;
  paymentProvider: string;
  setPaymentProvider: (value: string) => void;
  setTermsAccepted: (value: boolean) => void;
  isBooking: boolean;
  onBook: () => void;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

interface PaymentLogo {
  src: string;
  alt: string;
  width: number;
}

interface PaymentMethod {
  value: string;
  label: string;
  logos: PaymentLogo[];
}

const PAYMENT_METHODS: Array<{
  isEnabled: (providers: PaymentProviders) => boolean;
  method: PaymentMethod;
}> = [
  {
    isEnabled: isIdealEnabled,
    method: {
      value: 'ideal',
      label: 'iDEAL',
      logos: [{ src: '/logos/ideal_icon.png', alt: 'iDEAL', width: 24 }],
    },
  },
  {
    isEnabled: isBancontactEnabled,
    method: {
      value: 'bancontact',
      label: 'Bancontact',
      logos: [{ src: '/logos/bancontact_logo.png', alt: 'Bancontact', width: 24 }],
    },
  },
  {
    isEnabled: isCreditCardEnabled,
    method: {
      value: 'creditcard',
      label: 'Credit-/Debetkaarten',
      logos: [
        { src: '/logos/mastercard_icon.png', alt: 'Mastercard', width: 24 },
        { src: '/logos/visa_icon.png', alt: 'Visa', width: 24 },
      ],
    },
  },
  {
    isEnabled: isCashEnabled,
    method: {
      value: 'cash',
      label: 'Contant betalen op kantoor.',
      logos: [{ src: '/logos/contant_icon.png', alt: 'Contant betalen', width: 24 }],
    },
  },
];

function listEnabledMethods(providers: PaymentProviders): PaymentMethod[] {
  return PAYMENT_METHODS.filter(({ isEnabled }) => isEnabled(providers)).map(
    ({ method }) => method,
  );
}

// The reference checkout has no consent checkbox (cards #226/#227): the
// statement next to the "Boeking plaatsen" button is the consent, so the
// terms count as accepted for as long as this step is on screen. The
// reference also pre-selects its first payment method.
function useCheckoutDefaults(props: DemoTravelPaymentProps, methods: PaymentMethod[]) {
  const { paymentProvider, setPaymentProvider, setTermsAccepted } = props;
  const firstMethod = methods[0]?.value;
  useEffect(() => {
    setTermsAccepted(true);
    return () => setTermsAccepted(false);
  }, [setTermsAccepted]);
  useEffect(() => {
    if (!paymentProvider && firstMethod) {
      setPaymentProvider(firstMethod);
    }
  }, [paymentProvider, firstMethod, setPaymentProvider]);
}

// Reference option row: a native 13px radio, the label 20px further right at
// 18px / 500 dark, the method's logo flush right, 22px row pitch.
function PaymentMethodRow({
  method,
  checked,
  onSelect,
}: {
  method: PaymentMethod;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <label className="flex h-[22px] cursor-pointer items-center">
      <input
        type="radio"
        name="demo-travel-payment-method"
        value={method.value}
        checked={checked}
        onChange={onSelect}
        className="h-[13px] w-[13px]"
      />
      <span
        className="ml-5 text-[18px] leading-[18px] font-medium tracking-[-0.36px]"
        style={{ color: DT_COLORS.dark }}
      >
        {method.label}
      </span>
      <span className="ml-auto flex items-center gap-2">
        {method.logos.map((logo) => (
          <Image
            key={logo.src}
            src={logo.src}
            alt={logo.alt}
            width={logo.width}
            height={24}
            className="h-6 w-auto max-w-[36px] object-contain"
          />
        ))}
      </span>
    </label>
  );
}

function PlaceOrderButton({
  isBooking,
  disabled,
  onBook,
}: {
  isBooking: boolean;
  disabled: boolean;
  onBook: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onBook}
      disabled={disabled}
      className={`mt-6 flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] text-[18px] leading-[18px] font-medium tracking-[0.18px] text-white transition-transform duration-200 hover:-translate-y-0.5 ${
        disabled ? 'cursor-not-allowed opacity-50 hover:translate-y-0' : ''
      }`}
      style={{ backgroundColor: DT_COLORS.gold }}
    >
      {isBooking && <Loader2 className="h-5 w-5 animate-spin" />}
      {isBooking ? 'Verwerken...' : 'Boeking plaatsen'}
    </button>
  );
}

// Payment card of the reference checkout (card #226): the method radios, the
// privacy statement and the full-width "Boeking plaatsen" button -- no
// heading and no consent checkbox.
export default function DemoTravelPayment(props: DemoTravelPaymentProps) {
  const methods = listEnabledMethods(props.paymentProviders);
  useCheckoutDefaults(props, methods);

  function handleSelect(value: string) {
    props.setPaymentProvider(value);
    props.trackEvent('interaction_payment_method', { method: value }).catch(() => {});
  }

  return (
    <section className={DT_CHECKOUT_CARD_CLASS} style={{ boxShadow: DT_CHECKOUT_CARD_SHADOW }}>
      <div>
        {methods.map((method) => (
          <PaymentMethodRow
            key={method.value}
            method={method}
            checked={props.paymentProvider === method.value}
            onSelect={() => handleSelect(method.value)}
          />
        ))}
      </div>
      <p
        className="mt-[35px] text-[16px] leading-[21px] tracking-[-0.36px]"
        style={{ color: DT_COLORS.dark }}
      >
        Je persoonlijke gegevens worden gebruikt om je bestelling te verwerken, je ervaring op deze
        website te ondersteunen en voor andere doeleinden zoals beschreven in ons privacybeleid.
      </p>
      <PlaceOrderButton
        isBooking={props.isBooking}
        disabled={!props.paymentProvider || props.isBooking}
        onBook={props.onBook}
      />
    </section>
  );
}
