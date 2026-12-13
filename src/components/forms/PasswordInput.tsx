'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

const INPUT_CLASS =
  'w-full rounded-md border border-yellow-300 py-3 pe-24 ps-4 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none disabled:opacity-60';
const TOGGLE_CLASS =
  'absolute inset-y-0 end-0 px-4 text-sm font-medium text-gray-700 hover:text-gray-900 focus:ring-2 focus:ring-yellow-400 focus:outline-none';

interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** `new-password` (default) for a chosen password, `current-password` for the one in use. */
  autoComplete?: 'new-password' | 'current-password';
}

/** A password field with a show/hide button. Paste is allowed. */
export default function PasswordInput({
  id,
  label,
  value,
  onChange,
  describedBy,
  invalid = false,
  disabled = false,
  autoComplete = 'new-password',
}: PasswordInputProps) {
  const translate = useTranslations('auth.passwordPolicy');
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          dir="ltr"
          autoComplete={autoComplete}
          value={value}
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT_CLASS}
        />
        <button type="button" className={TOGGLE_CLASS} onClick={() => setVisible(!visible)}>
          {visible ? translate('hide') : translate('show')}
        </button>
      </div>
    </div>
  );
}
