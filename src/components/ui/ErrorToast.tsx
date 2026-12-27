import React from 'react';

interface ErrorToastProps {
  message: string;
  /** The message names a person or an address: hidden in session replays. */
  isPersonal?: boolean;
}

export const ErrorToast = ({ message, isPersonal }: ErrorToastProps) => {
  return (
    <div className="mx-auto flex w-[90vw] max-w-[1200px] items-center justify-center gap-6 rounded-2xl border-4 border-red-200 bg-red-50 p-6 shadow-2xl">
      {/* Groot Icoon */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="currentColor"
        className="h-10 w-10 shrink-0 text-red-600"
      >
        <path
          fillRule="evenodd"
          d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z"
          clipRule="evenodd"
        />
      </svg>

      {/* Grote Tekst */}
      <span
        className="text-center text-2xl leading-tight font-extrabold text-red-800"
        data-ph-mask={isPersonal || undefined}
      >
        {message}
      </span>
    </div>
  );
};
