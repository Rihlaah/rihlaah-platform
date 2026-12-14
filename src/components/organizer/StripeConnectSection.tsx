import { useTranslations } from 'next-intl';

import type { StripeConnectionState } from '@/lib/services/payment/online-payment-availability';

// The "Stripe Connect" block on Mijn organisatie. "Gekoppeld" means Stripe
// accepts charges (charges_enabled), not merely that an account id exists.

const PRIMARY_BUTTON =
  'rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50';

export interface StripeConnectSectionProps {
  state: StripeConnectionState;
  stripeAuthorizing: boolean;
  stripeConnecting: boolean;
  onConnectStripe: () => void;
}

function Notice(props: { tone: string; children: React.ReactNode }) {
  return (
    <div className={`flex items-center gap-3 rounded-lg p-4 ${props.tone}`}>{props.children}</div>
  );
}

function ReadyNotice() {
  const translate = useTranslations('organization.payments.stripe');
  return (
    <Notice tone="bg-green-50">
      <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
      </svg>
      <p className="font-medium text-green-700">{translate('ready')}</p>
    </Notice>
  );
}

function ConnectActionButton(props: { busy: boolean; label: string; onClick: () => void }) {
  const translate = useTranslations('organization.payments.stripe');
  return (
    <button type="button" onClick={props.onClick} disabled={props.busy} className={PRIMARY_BUTTON}>
      {props.busy ? translate('connecting') : props.label}
    </button>
  );
}

export default function StripeConnectSection(props: StripeConnectSectionProps) {
  const translate = useTranslations('organization.payments.stripe');
  if (props.stripeAuthorizing) {
    return (
      <Notice tone="bg-blue-50">
        <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-blue-600"></div>
        <p className="text-blue-700">{translate('authorizing')}</p>
      </Notice>
    );
  }
  if (props.state === 'ready') {
    return <ReadyNotice />;
  }
  if (props.state === 'unknown') {
    return (
      <Notice tone="bg-gray-50">
        <p className="text-gray-600">{translate('checking')}</p>
      </Notice>
    );
  }
  const incomplete = props.state === 'incomplete';
  return (
    <div className="flex flex-wrap items-center gap-4" data-testid="stripe-connect-action">
      <p className={incomplete ? 'font-medium text-yellow-800' : 'text-gray-600'}>
        {incomplete ? translate('incompleteTitle') : translate('connectPrompt')}
      </p>
      <ConnectActionButton
        busy={props.stripeConnecting}
        label={incomplete ? translate('continue') : translate('connect')}
        onClick={props.onConnectStripe}
      />
    </div>
  );
}
