'use client';

import { useTranslations } from 'next-intl';

import { type TwoFactorFlow, useTwoFactorFlow } from '@/hooks/useTwoFactorFlow';

import { AccountSection } from '../AccountSection';
import DisablePanel from './DisablePanel';
import EnrollmentPanel from './EnrollmentPanel';
import RecoveryCodesPanel from './RecoveryCodesPanel';

import type { TwoFactorStatus } from '@/lib/services/auth/flows/mfa-client';

const BUTTON_CLASS =
  'rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus:ring-2 focus:ring-yellow-400 focus:outline-none disabled:opacity-50';
const PRIMARY_CLASS =
  'rounded-md bg-yellow-400 px-4 py-3 font-bold text-gray-800 hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:outline-none disabled:opacity-50';

function Notice({ message }: { message: string | null }) {
  return message ? (
    <p
      role="status"
      className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700"
    >
      {message}
    </p>
  ) : null;
}

function IdleOff({ flow }: { flow: TwoFactorFlow }) {
  const translate = useTranslations('profile.twoFactor');
  return (
    <div className="space-y-3">
      <Notice message={flow.flow.notice ? translate('turnedOff') : null} />
      {flow.flow.error && (
        <p role="alert" className="text-sm text-red-600">
          {flow.flow.error}
        </p>
      )}
      <button
        type="button"
        className={PRIMARY_CLASS}
        disabled={flow.flow.busy}
        onClick={() => void flow.begin()}
      >
        {translate('enable')}
      </button>
    </div>
  );
}

function IdleOn({ flow }: { flow: TwoFactorFlow }) {
  const translate = useTranslations('profile.twoFactor');
  return (
    <div className="space-y-3">
      <Notice message={translate('enabledNotice')} />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={BUTTON_CLASS}
          disabled={flow.flow.busy}
          onClick={() => void flow.regenerate()}
        >
          {translate('newCodes')}
        </button>
        <button type="button" className={BUTTON_CLASS} onClick={flow.openDisable}>
          {translate('disable')}
        </button>
      </div>
      {flow.flow.error && (
        <p role="alert" className="text-sm text-red-600">
          {flow.flow.error}
        </p>
      )}
    </div>
  );
}

function StatusUnavailable() {
  const translate = useTranslations('profile.twoFactor');
  return <p className="text-sm text-gray-600">{translate('statusUnavailable')}</p>;
}

function renderIdle(flow: TwoFactorFlow, status: TwoFactorStatus | null) {
  if (!status) {
    return <StatusUnavailable />;
  }
  return status.enabled ? <IdleOn flow={flow} /> : <IdleOff flow={flow} />;
}

function renderStep(flow: TwoFactorFlow) {
  const { step, enrollment, codes, busy, error } = flow.flow;
  if (step === 'enrolling' && enrollment) {
    return (
      <EnrollmentPanel
        enrollment={enrollment}
        busy={busy}
        error={error}
        onSubmit={(code) => void flow.submitCode(code)}
        onCancel={() => void flow.cancel()}
      />
    );
  }
  if (step === 'codes') {
    return (
      <RecoveryCodesPanel
        codes={codes}
        error={error}
        busy={busy}
        onRetry={() => void flow.regenerate()}
        onDone={() => void flow.finish()}
      />
    );
  }
  if (step === 'disabling') {
    return (
      <DisablePanel
        busy={busy}
        error={error}
        onSubmit={(proof) => void flow.turnOff(proof)}
        onCancel={flow.closeDisable}
      />
    );
  }
  return renderIdle(flow, flow.status);
}

/** Card #691: the organizer turns their own 2FA on or off. */
export default function TwoFactorSection() {
  const flow = useTwoFactorFlow();
  const translate = useTranslations('profile.twoFactor');
  return (
    <AccountSection
      id="two-factor-heading"
      title={translate('title')}
      description={translate('description')}
    >
      {renderStep(flow)}
    </AccountSection>
  );
}
