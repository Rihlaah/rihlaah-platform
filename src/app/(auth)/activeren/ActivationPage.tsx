'use client';

import ActivationValidView from './ActivationValidView';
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
        <ActivationValidView
          token={flow.token}
          displayName={state.displayName}
          appOnly={state.appOnly}
          error={error}
          busy={busy}
          serverProblems={flow.weakProblems}
          onSubmit={(password) => void flow.submitPassword(password)}
        />
      );
    case 'success':
      return <SuccessView email={state.email} appOnly={state.appOnly} />;
    case 'expired':
      return (
        <ExpiredView
          reason={state.reason}
          error={error}
          busy={busy}
          captcha={flow.captcha}
          onResend={() => void flow.requestNewLink()}
        />
      );
    case 'resent':
      return <ResentView />;
    case 'used':
      return <UsedView appOnly={state.appOnly} />;
    case 'unavailable':
      return <UnavailableView messageKey={state.messageKey} onRetry={flow.retry} />;
    default:
      return <InvalidView />;
  }
}

export default function ActivationPage() {
  return renderState(useActivationFlow());
}
