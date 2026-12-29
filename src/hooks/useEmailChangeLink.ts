'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { type LinkKind, unusableLinkKey } from '@/lib/services/auth/flows/auth-flow-messages';
import {
  cancelEmailChange,
  confirmEmailChange,
  type EmailChangeLinkPurpose,
  validateEmailChangeToken,
} from '@/lib/services/auth/flows/email-change-client';
import { flowFailureKey, flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import { useLinkToken } from '@/hooks/useLinkToken';

export type EmailChangeLinkMode = 'confirm' | 'cancel';

export type EmailChangeLinkView =
  | { kind: 'loading' }
  | { kind: 'ready' }
  // `messageKey`: catalog key (namespace `auth`), translated when the view is drawn.
  | { kind: 'unusable'; messageKey: string }
  | { kind: 'error'; messageKey: string }
  | { kind: 'done' };

const LOADING: EmailChangeLinkView = { kind: 'loading' };

interface ModeSettings {
  purpose: EmailChangeLinkPurpose;
  linkKind: LinkKind;
  press: (token: string) => ReturnType<typeof confirmEmailChange>;
}

const MODES: Record<EmailChangeLinkMode, ModeSettings> = {
  confirm: { purpose: 'email_change', linkKind: 'email-change', press: confirmEmailChange },
  cancel: {
    purpose: 'email_change_cancel',
    linkKind: 'email-change-cancel',
    press: cancelEmailChange,
  },
};

function useTokenCheck(token: string | null, mode: ModeSettings) {
  const [checked, setChecked] = useState<EmailChangeLinkView>(LOADING);
  useEffect(() => {
    if (!token) {
      return;
    }
    let cancelled = false;
    void validateEmailChangeToken(token, mode.purpose).then((result) => {
      if (cancelled) {
        return;
      }
      if (!result.ok) {
        setChecked({ kind: 'error', messageKey: flowFailureKey(result) });
      } else if (result.data === 'valid') {
        setChecked({ kind: 'ready' });
      } else {
        setChecked({ kind: 'unusable', messageKey: unusableLinkKey(mode.linkKind, result.data) });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token, mode]);
  return [checked, setChecked] as const;
}

export interface EmailChangeLinkFlow {
  view: EmailChangeLinkView;
  pressing: boolean;
  pressError: string | null;
  press: () => Promise<void>;
}

/** Validates on load (never uses the token up); the button alone calls confirm or cancel. */
export function useEmailChangeLink(modeName: EmailChangeLinkMode): EmailChangeLinkFlow {
  const mode = MODES[modeName];
  const reading = useLinkToken();
  const token = reading.kind === 'token' ? reading.token : null;
  const [checked, setChecked] = useTokenCheck(token, mode);
  const [pressing, setPressing] = useState(false);
  const [pressError, setPressError] = useState<string | null>(null);
  const translate = useTranslations('auth');

  const press = useCallback(async () => {
    if (!token) {
      return;
    }
    setPressing(true);
    setPressError(null);
    const result = await mode.press(token);
    setPressing(false);
    if (result.ok) {
      setChecked({ kind: 'done' });
    } else if (result.errorCode === 'token_not_usable') {
      const messageKey = unusableLinkKey(mode.linkKind, result.status ?? 'invalid');
      setChecked({ kind: 'unusable', messageKey });
    } else {
      setPressError(flowFailureText(translate, result));
    }
  }, [token, mode, setChecked, translate]);

  const noToken = reading.kind === 'missing' || reading.kind === 'legacy';
  let view = checked;
  if (noToken) {
    view = { kind: 'unusable', messageKey: unusableLinkKey(mode.linkKind, 'invalid') };
  } else if (reading.kind === 'reading') {
    view = LOADING;
  }
  return { view, pressing, pressError, press };
}
