'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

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

import type { Translate } from '@/lib/i18n/translate';

const TOAST_DURATION_MS = 4000;

type ResendFeedback =
  { kind: 'sent'; message?: string } | { kind: 'failed'; message: string } | null;

export interface AccountActivationResendButtonProps {
  /** public.users.id of the pilgrim or guide in this organization. */
  userId: string | null;
  organizationId: string | null;
  /** Shown as a tooltip and disables the button, e.g. outside the trip window. */
  disabledReason?: string | null;
  /** The caller already knows the account is not activated, so nothing is looked up. */
  knownPending?: boolean;
  /**
   * Shown both for a sent link and for an already activated account, where the
   * caller must not learn which of the two it is.
   */
  uniformNotice?: string;
}

async function readAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function requestNewLink(
  props: AccountActivationResendButtonProps,
  translate: Translate,
): Promise<{ feedback: ResendFeedback; activated: boolean }> {
  const accessToken = await readAccessToken();
  if (!accessToken || !props.userId) {
    return {
      feedback: { kind: 'failed', message: activationErrorMessage('unauthorized', translate) },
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
    feedback: { kind: 'failed', message: activationErrorMessage(result.errorCode, translate) },
    activated: result.errorCode === 'already_activated',
  };
}

function showToast(feedback: ResendFeedback, sentMessage: string) {
  if (!feedback) {
    return;
  }
  const message = feedback.kind === 'sent' ? (feedback.message ?? sentMessage) : feedback.message;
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

// Takes its own line after a wrapping row of buttons, so the buttons stay one height.
const FEEDBACK_LINE = 'order-last w-full text-sm';

function FeedbackLine({ feedback }: { feedback: ResendFeedback }) {
  const translate = useTranslations('pilgrims.activation');
  if (!feedback) {
    return null;
  }
  if (feedback.kind === 'sent') {
    return (
      <span role="status" className={`${FEEDBACK_LINE} text-green-700`}>
        {feedback.message ?? translate('sent')}
      </span>
    );
  }
  return (
    <span role="alert" className={`${FEEDBACK_LINE} text-red-700`}>
      {feedback.message}
    </span>
  );
}

function toShownFeedback(
  outcome: { feedback: ResendFeedback; activated: boolean },
  uniformNotice: string | undefined,
): ResendFeedback {
  const succeeded = outcome.feedback?.kind === 'sent' || outcome.activated;
  return uniformNotice && succeeded ? { kind: 'sent', message: uniformNotice } : outcome.feedback;
}

/**
 * "Activatielink opnieuw versturen" on a pilgrim or guide profile (card #618).
 * Only rendered while the account is not activated; it calls the
 * resend-activation edge function with the organizer's own session.
 */
export default function AccountActivationResendButton(props: AccountActivationResendButtonProps) {
  const queryClient = useQueryClient();
  const translate = useTranslations('pilgrims.activation');
  const translateAuth = useTranslations('auth');
  const translateCommon = useTranslations('common');
  const lookupId = props.knownPending ? null : props.userId;
  const { data: status } = useAccountActivationStatus(lookupId);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<ResendFeedback>(null);

  if (!props.knownPending && (!status || status.activated)) {
    return null;
  }

  const resend = async () => {
    setSending(true);
    const outcome = await requestNewLink(props, translateAuth);
    setSending(false);
    const shown = toShownFeedback(outcome, props.uniformNotice);
    setFeedback(shown);
    showToast(shown, translate('sent'));
    if (outcome.activated) {
      void queryClient.invalidateQueries({ queryKey: accountActivationStatusKey(props.userId) });
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void resend()}
        disabled={sending || Boolean(props.disabledReason)}
        title={props.disabledReason ?? undefined}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {sending ? translateCommon('status.busy') : translate('resend')}
      </button>
      <FeedbackLine feedback={feedback} />
    </>
  );
}
