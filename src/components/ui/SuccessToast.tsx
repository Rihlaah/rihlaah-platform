import React from 'react';

interface SuccessToastProps {
  message: string;
  /** The message names a person or an address: hidden in session replays. */
  isPersonal?: boolean;
}

export const SuccessToast = ({ message, isPersonal }: SuccessToastProps) => {
  return (
    <div className="mx-auto flex w-[90vw] max-w-[1200px] items-center justify-center gap-6 rounded-2xl border-4 border-green-200 bg-green-50 p-6 shadow-2xl">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-10 w-10 shrink-0 text-green-600"
      >
        <path
          fillRule="evenodd"
          d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm13.36-1.814a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z"
          clipRule="evenodd"
        />
      </svg>
      <span
        className="text-center text-2xl leading-tight font-extrabold text-green-800"
        data-ph-mask={isPersonal || undefined}
      >
        {message}
      </span>
    </div>
  );
};
