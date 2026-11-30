'use client';

import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';

/** Card #646: the small form controls of the "Boeking wijzigen" wizard (repo button/input styles). */

const BUTTON_CLASSES = {
  primary:
    'rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50',
  secondary:
    'rounded-lg border border-gray-300 bg-white px-4 py-2 font-medium text-gray-800 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50',
  link: 'text-sm font-medium text-gray-700 underline hover:text-gray-900 disabled:opacity-50',
  danger: 'text-sm font-medium text-red-700 underline hover:text-red-800',
} as const;

const FIELD_CLASSES =
  'w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 disabled:bg-gray-100';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON_CLASSES;
};

export function WizardButton({ variant = 'secondary', className = '', ...props }: ButtonProps) {
  return <button type="button" className={`${BUTTON_CLASSES[variant]} ${className}`} {...props} />;
}

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-gray-700">
      {children}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={FIELD_CLASSES} {...props} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={FIELD_CLASSES} {...props} />;
}

const NOTICE_CLASSES = {
  warning: 'border-yellow-300 bg-yellow-50 text-yellow-900',
  error: 'border-red-200 bg-red-50 text-red-800',
  info: 'border-blue-200 bg-blue-50 text-blue-900',
  success: 'border-green-200 bg-green-50 text-green-800',
} as const;

export function WizardNotice({
  tone,
  children,
  testId,
}: {
  tone: keyof typeof NOTICE_CLASSES;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      data-testid={testId}
      className={`rounded-lg border p-3 text-sm ${NOTICE_CLASSES[tone]}`}
    >
      {children}
    </div>
  );
}
