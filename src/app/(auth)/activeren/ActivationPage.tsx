'use client';

import ActivationPasswordForm from './ActivationPasswordForm';
import {
  ExpiredView,
  InvalidView,
  LoadingView,
  ResentView,
  SuccessView,
  UnavailableView,
  UsedView,
} from './ActivationViews';
import { type ActivationFlow, useActivationFlow } from './useActivationFlow';

// Public /activeren page (card #618): the link of every activation mail.
// States: valid (password form) → success; expired/revoked → resend; used;
// invalid. See src/lib/activation/activation-page-state.ts.

function renderState(flow: ActivationFlow) {
  const { state, error, busy } = flow;
  switch (state.kind) {
    case 'loading':
      return <LoadingView />;
    case 'valid':
      return (
        <ActivationPasswordForm
          displayName={state.displayName}
          error={error}
          busy={busy}
          onSubmit={(password, confirmation) => void flow.submitPassword(password, confirmation)}
        />
      );
    case 'success':
      return <SuccessView email={state.email} />;
    case 'expired':
      return (
        <ExpiredView
          reason={state.reason}
          error={error}
          busy={busy}
          onResend={() => void flow.requestNewLink()}
        />
      );
    case 'resent':
      return <ResentView />;
    case 'used':
      return <UsedView />;
    case 'unavailable':
      return <UnavailableView message={state.message} />;
    default:
      return <InvalidView />;
  }
}

export default function ActivationPage() {
  return renderState(useActivationFlow());
}
