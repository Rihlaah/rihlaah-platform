'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { copyRecoveryCodes, downloadRecoveryCodes } from '@/lib/auth/recovery-codes-file';

import { FormErrorBanner } from '../AuthFormParts';

// Card #691: the 10 recovery codes are shown once. The user must confirm
// they saved them before the panel (and the codes) disappear.

const ACTION_CLASS =
  'rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus:ring-2 focus:ring-yellow-400 focus:outline-none';

interface RecoveryCodesPanelProps {
  codes: string[] | null;
  error: string | null;
  busy: boolean;
  onRetry: () => void;
  onDone: () => void;
}

function CodeList({ codes }: { codes: string[] }) {
  const translate = useTranslations('profile.twoFactor.recovery');
  const [copied, setCopied] = useState(false);
  const copy = async () => setCopied(await copyRecoveryCodes(codes));
  return (
    <>
      <ul
        dir="ltr"
        className="grid grid-cols-2 gap-2 rounded-md border border-gray-200 bg-gray-50 p-4 font-mono text-sm"
      >
        {codes.map((code) => (
          <li key={code} data-testid="recovery-code">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex gap-3">
        <button type="button" className={ACTION_CLASS} onClick={() => void copy()}>
          {translate('copy')}
        </button>
        <button
          type="button"
          className={ACTION_CLASS}
          onClick={() => downloadRecoveryCodes(codes, translate('fileHeader'))}
        >
          {translate('download')}
        </button>
      </div>
      {copied && (
        <p role="status" className="text-sm text-green-700">
          {translate('copied')}
        </p>
      )}
    </>
  );
}

function ConfirmSaved({ onDone }: { onDone: () => void }) {
  const translate = useTranslations('profile.twoFactor.recovery');
  const [saved, setSaved] = useState(false);
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm text-gray-800">
        <input
          type="checkbox"
          checked={saved}
          onChange={(event) => setSaved(event.target.checked)}
        />
        {translate('saved')}
      </label>
      <button
        type="button"
        disabled={!saved}
        onClick={onDone}
        className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-gray-800 hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translate('done')}
      </button>
    </div>
  );
}

export default function RecoveryCodesPanel(props: RecoveryCodesPanelProps) {
  const { codes, error, busy, onRetry, onDone } = props;
  const translate = useTranslations('profile.twoFactor.recovery');
  const translateCommon = useTranslations('common.actions');
  return (
    <div className="max-w-md space-y-4">
      {error && <FormErrorBanner message={error} />}
      {codes ? (
        <>
          <p className="text-sm text-gray-700">{translate('intro')}</p>
          <CodeList codes={codes} />
          <ConfirmSaved onDone={onDone} />
        </>
      ) : (
        <div className="flex gap-3">
          <button type="button" className={ACTION_CLASS} disabled={busy} onClick={onRetry}>
            {translate('regenerate')}
          </button>
          <button type="button" className={ACTION_CLASS} onClick={onDone}>
            {translateCommon('close')}
          </button>
        </div>
      )}
    </div>
  );
}
