'use client';

import { useState } from 'react';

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

import type { FlowResult } from '@/lib/services/auth/flows/auth-function-call';

// Card #691: the organizer's own 2FA settings as one small flow:
// idle -> enrolling -> codes -> idle, and idle -> disabling -> idle.

export type TwoFactorStep = 'idle' | 'enrolling' | 'codes' | 'disabling';

export const TURNED_OFF_NOTICE = 'Tweestapsverificatie is uitgezet.';

interface FlowState {
  step: TwoFactorStep;
  enrollment: Enrollment | null;
  codes: string[] | null;
  busy: boolean;
  error: string | null;
  notice: string | null;
}

const IDLE: FlowState = {
  step: 'idle',
  enrollment: null,
  codes: null,
  busy: false,
  error: null,
  notice: null,
};

function errorOf(result: FlowResult<unknown>): string | null {
  return result.ok ? null : result.message;
}

type Patch = (change: Partial<FlowState>) => void;

function useFlowState() {
  const [flow, setFlow] = useState<FlowState>(IDLE);
  const patch: Patch = (change) => setFlow((prev) => ({ ...prev, ...change }));
  const run = async (task: () => Promise<void>) => {
    patch({ busy: true, error: null, notice: null });
    await task();
    patch({ busy: false });
  };
  return { flow, setFlow, patch, run };
}

type FlowBase = ReturnType<typeof useFlowState>;

function useRecoveryCodes({ patch, run }: FlowBase) {
  const showCodes = async () => {
    const result = await generateRecoveryCodes();
    patch({ step: 'codes', codes: result.ok ? result.data : null, error: errorOf(result) });
  };
  return { showCodes, regenerate: () => run(showCodes) };
}

function useEnrollment(base: FlowBase, showCodes: () => Promise<void>) {
  const { flow, setFlow, patch, run } = base;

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

function useDisable({ setFlow, patch, run }: FlowBase, refresh: () => Promise<void>) {
  const turnOff = (proof: DisableProof) =>
    run(async () => {
      const result = await disableTwoFactor(proof);
      if (!result.ok) {
        patch({ error: errorOf(result) });
        return;
      }
      setFlow({ ...IDLE, notice: TURNED_OFF_NOTICE });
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
