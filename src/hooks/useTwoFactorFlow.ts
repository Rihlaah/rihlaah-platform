'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { dutchText } from '@/lib/i18n/dutch-text';
import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import {
  cancelEnrollment,
  type DisableProof,
  disableTwoFactor,
  type Enrollment,
  generateRecoveryCodes,
  startEnrollment,
  verifyEnrollment,
} from '@/lib/services/auth/flows/mfa-client';
import { useTwoFactorStatus } from '@/hooks/useTwoFactorStatus';

import type { Translate } from '@/lib/i18n/translate';
import type { FlowResult } from '@/lib/services/auth/flows/auth-function-call';

// Card #691: the organizer's own 2FA settings as one small flow:
// idle -> enrolling -> codes -> idle, and idle -> disabling -> idle.

export type TwoFactorStep = 'idle' | 'enrolling' | 'codes' | 'disabling';

export const TURNED_OFF_NOTICE = dutchText('profile')('twoFactor.turnedOff');

/** The notice is a key: `turnedOff` is translated by the section that shows it. */
export type TwoFactorNotice = 'turnedOff';

interface FlowState {
  step: TwoFactorStep;
  enrollment: Enrollment | null;
  codes: string[] | null;
  busy: boolean;
  error: string | null;
  notice: TwoFactorNotice | null;
}

const IDLE: FlowState = {
  step: 'idle',
  enrollment: null,
  codes: null,
  busy: false,
  error: null,
  notice: null,
};

type ErrorText = (result: FlowResult<unknown>) => string | null;

function errorTextOf(translate: Translate): ErrorText {
  return (result) => (result.ok ? null : flowFailureText(translate, result));
}

type Patch = (change: Partial<FlowState>) => void;

function useFlowState() {
  const errorOf = errorTextOf(useTranslations('auth'));
  const [flow, setFlow] = useState<FlowState>(IDLE);
  const patch: Patch = (change) => setFlow((prev) => ({ ...prev, ...change }));
  const run = async (task: () => Promise<void>) => {
    patch({ busy: true, error: null, notice: null });
    await task();
    patch({ busy: false });
  };
  return { flow, setFlow, patch, run, errorOf };
}

type FlowBase = ReturnType<typeof useFlowState>;

function useRecoveryCodes({ patch, run, errorOf }: FlowBase) {
  const showCodes = async () => {
    const result = await generateRecoveryCodes();
    patch({ step: 'codes', codes: result.ok ? result.data : null, error: errorOf(result) });
  };
  return { showCodes, regenerate: () => run(showCodes) };
}

function useEnrollment(base: FlowBase, showCodes: () => Promise<void>) {
  const { flow, setFlow, patch, run, errorOf } = base;

  const begin = () =>
    run(async () => {
      const result = await startEnrollment();
      patch(
        result.ok ? { step: 'enrolling', enrollment: result.data } : { error: errorOf(result) },
      );
    });

  const submitCode = (code: string) =>
    run(async () => {
      const verified = await verifyEnrollment(flow.enrollment?.factorId ?? '', code);
      if (!verified.ok) {
        patch({ error: errorOf(verified) });
        return;
      }
      patch({ enrollment: null });
      await showCodes();
    });

  const cancel = async () => {
    if (flow.enrollment) {
      await cancelEnrollment(flow.enrollment.factorId);
    }
    setFlow(IDLE);
  };

  return { begin, submitCode, cancel };
}

function useDisable({ setFlow, patch, run, errorOf }: FlowBase, refresh: () => Promise<void>) {
  const turnOff = (proof: DisableProof) =>
    run(async () => {
      const result = await disableTwoFactor(proof);
      if (!result.ok) {
        patch({ error: errorOf(result) });
        return;
      }
      setFlow({ ...IDLE, notice: 'turnedOff' });
      await refresh();
    });

  return {
    turnOff,
    openDisable: () => patch({ step: 'disabling', error: null, notice: null }),
    closeDisable: () => setFlow(IDLE),
  };
}

export function useTwoFactorFlow() {
  const { status, refresh } = useTwoFactorStatus();
  const base = useFlowState();
  const recovery = useRecoveryCodes(base);
  const enrollment = useEnrollment(base, recovery.showCodes);
  const disable = useDisable(base, refresh);

  const finish = async () => {
    base.setFlow(IDLE);
    await refresh();
  };

  return {
    status,
    flow: base.flow,
    finish,
    regenerate: recovery.regenerate,
    ...enrollment,
    ...disable,
  };
}

export type TwoFactorFlow = ReturnType<typeof useTwoFactorFlow>;
