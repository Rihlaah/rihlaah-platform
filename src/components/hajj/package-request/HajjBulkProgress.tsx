'use client';

import { useTranslations } from 'next-intl';

import type { HajjBulkState } from '@/hooks/useHajjBulkPackageRequest';
import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

type Results = HajjBulkState['results'];

const countOf = (results: Results, outcome: Results[number]['outcome']) =>
  results.filter((line) => line.outcome === outcome).length;

/** After the number of a mail that failed; a lost link asks the organiser to act. */
function FailedReason({ linkLost }: { linkLost?: boolean }) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  return `: ${linkLost ? translate('failedLineLinkLost') : translate('failedLine')}`;
}

/** What was sent, and by registration number what was not. */
function Summary({ results }: { results: Results }) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const notSent = results.filter((line) => line.outcome !== 'sent');
  return (
    <>
      <p role="status" className="font-medium text-gray-900">
        {translate('summary', {
          sent: countOf(results, 'sent'),
          failed: countOf(results, 'failed'),
          skipped: countOf(results, 'skipped'),
        })}
      </p>
      {notSent.length > 0 && (
        <div className="text-sm text-gray-700">
          <p>{translate('notSent')}</p>
          <ul>
            {notSent.map((line) => (
              <li key={line.id}>
                <bdi>{line.registrationNumber}</bdi>
                {line.outcome === 'failed' && <FailedReason linkLost={line.linkLost} />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

interface ConfirmStepProps {
  requestStep: HajjRequestStep;
  count: number;
  onSend: () => void;
}

function ConfirmStep({ requestStep, count, onSend }: ConfirmStepProps) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  if (count === 0) {
    return <p className="text-gray-700">{translate(`steps.${requestStep}.none`)}</p>;
  }
  return (
    <>
      <p className="text-gray-700">{translate(`steps.${requestStep}.confirm`, { count })}</p>
      <button
        type="button"
        onClick={onSend}
        className="self-start rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
      >
        {translate('send')}
      </button>
    </>
  );
}

/** The body of the dialog, by step. */
export default function HajjBulkProgress({
  requestStep,
  state,
  onSend,
}: {
  requestStep: HajjRequestStep;
  state: HajjBulkState;
  onSend: () => void;
}) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const { step, count, results, error } = state;
  return (
    <div className="flex flex-col gap-3">
      {step === 'counting' && <p className="text-gray-700">{translate('counting')}</p>}
      {step === 'confirm' && (
        <ConfirmStep requestStep={requestStep} count={count} onSend={onSend} />
      )}
      {step === 'sending' && (
        <p role="status" className="text-gray-700">
          {translate('progress', { done: results.length, count })}
        </p>
      )}
      {step === 'done' && results.length > 0 && <Summary results={results} />}
      {step === 'done' && error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
