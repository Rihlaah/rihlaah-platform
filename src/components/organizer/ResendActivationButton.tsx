'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

type ResendState =
  { kind: 'idle' | 'sending' } | { kind: 'sent' } | { kind: 'failed'; message: string };

export interface ResendActivationButtonProps {
  email: string;
  firstName: string;
}

async function requestActivationMail(
  props: ResendActivationButtonProps,
  failedMessage: string,
): Promise<ResendState> {
  try {
    const response = await fetch('/api/auth/send-organizer-activation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: props.email, firstName: props.firstName }),
    });
    if (response.ok) {
      return { kind: 'sent' };
    }
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    return { kind: 'failed', message: body.error ?? failedMessage };
  } catch {
    return { kind: 'failed', message: failedMessage };
  }
}

/** "Activatiemail opnieuw sturen" for an organizer who has not signed in yet. */
export default function ResendActivationButton(props: ResendActivationButtonProps) {
  const translate = useTranslations('organizerUsers.resendActivation');
  const [state, setState] = useState<ResendState>({ kind: 'idle' });

  const resend = async () => {
    setState({ kind: 'sending' });
    setState(await requestActivationMail(props, translate('failed')));
  };

  return (
    <div
      className="flex flex-col items-start gap-1"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => void resend()}
        disabled={state.kind === 'sending'}
        className="rounded-lg border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {state.kind === 'sending' ? translate('busy') : translate('label')}
      </button>
      {state.kind === 'sent' && (
        <p className="text-sm text-green-700" role="status">
          {translate('sent')}
        </p>
      )}
      {state.kind === 'failed' && (
        <p className="text-sm text-red-700" role="alert">
          {state.message}
        </p>
      )}
    </div>
  );
}
