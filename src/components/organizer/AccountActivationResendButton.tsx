'use client';

import { useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { resendActivationByOrganizer } from '@/lib/activation/activation-api';
import { activationErrorMessage } from '@/lib/activation/activation-messages';
import { supabase } from '@/lib/supabase/client';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { SuccessToast } from '@/components/ui/SuccessToast';
import {
  accountActivationStatusKey,
  useAccountActivationStatus,
} from '@/hooks/queries/useAccountActivationStatus';

const RESEND_LABEL = 'Activatielink opnieuw versturen';
const SENT_MESSAGE = 'Nieuwe activatielink verstuurd. De vorige link werkt niet meer.';
const TOAST_DURATION_MS = 4000;

type ResendFeedback = { kind: 'sent' } | { kind: 'failed'; message: string } | null;

export interface AccountActivationResendButtonProps {
  /** public.users.id of the pilgrim or guide in this organization. */
  userId: string | null;
  organizationId: string | null;
  /** Shown as a tooltip and disables the button, e.g. outside the trip window. */
  disabledReason?: string | null;
}

async function readAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function requestNewLink(
  props: AccountActivationResendButtonProps,
): Promise<{ feedback: ResendFeedback; activated: boolean }> {
  const accessToken = await readAccessToken();
  if (!accessToken || !props.userId) {
    return {
      feedback: { kind: 'failed', message: activationErrorMessage('unauthorized') },
      activated: false,
    };
  }
  const result = await resendActivationByOrganizer({
    userId: props.userId,
    organizationId: props.organizationId,
    accessToken,
  });
  if (result.ok) {
    return { feedback: { kind: 'sent' }, activated: false };
  }
  return {
    feedback: { kind: 'failed', message: activationErrorMessage(result.errorCode) },
    activated: result.errorCode === 'already_activated',
  };
}

function showToast(feedback: ResendFeedback) {
  if (!feedback) {
    return;
  }
  const message = feedback.kind === 'sent' ? SENT_MESSAGE : feedback.message;
  toast.custom(
    () =>
      feedback.kind === 'sent' ? (
        <SuccessToast message={message} />
      ) : (
        <ErrorToast message={message} />
      ),
    { duration: TOAST_DURATION_MS },
  );
}

function FeedbackLine({ feedback }: { feedback: ResendFeedback }) {
  if (!feedback) {
    return null;
  }
  if (feedback.kind === 'sent') {
    return (
      <span role="status" className="text-sm text-green-700">
        {SENT_MESSAGE}
      </span>
    );
  }
  return (
    <span role="alert" className="text-sm text-red-700">
      {feedback.message}
    </span>
  );
}

/**
 * "Activatielink opnieuw versturen" on a pilgrim or guide profile (card #618).
 * Only rendered while the account is not activated; it calls the
 * resend-activation edge function with the organizer's own session.
 */
export default function AccountActivationResendButton(props: AccountActivationResendButtonProps) {
  const queryClient = useQueryClient();
  const { data: status } = useAccountActivationStatus(props.userId);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<ResendFeedback>(null);

  if (!status || status.activated) {
    return null;
  }

  const resend = async () => {
    setSending(true);
    const outcome = await requestNewLink(props);
    setSending(false);
    setFeedback(outcome.feedback);
    showToast(outcome.feedback);
    if (outcome.activated) {
      void queryClient.invalidateQueries({ queryKey: accountActivationStatusKey(props.userId) });
    }
  };

  return (
    <span className="group relative inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void resend()}
        disabled={sending || Boolean(props.disabledReason)}
        title={props.disabledReason ?? undefined}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {sending ? 'Bezig...' : RESEND_LABEL}
      </button>
      <FeedbackLine feedback={feedback} />
    </span>
  );
}
