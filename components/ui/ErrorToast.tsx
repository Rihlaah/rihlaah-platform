import React from 'react';

interface ErrorToastProps {
  message: string;
}

export const ErrorToast = ({ message }: ErrorToastProps) => {
  return (
    <div className="w-[90vw] max-w-[1200px] mx-auto bg-red-50 border-4 border-red-200 shadow-2xl rounded-2xl p-6 flex items-center justify-center gap-6">
      {/* Groot Icoon */}
      <svg 
        xmlns="http://www.w3.org/2000/svg" 
        viewBox="0 0 24 24" 
        fill="currentColor" 
        className="w-10 h-10 text-red-600 shrink-0"
      >
        <path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z" clipRule="evenodd" />
      </svg>
      
      {/* Grote Tekst */}
      <span className="text-2xl font-extrabold text-red-800 leading-tight text-center">
        {message}
      </span>
    </div>
  );
};

