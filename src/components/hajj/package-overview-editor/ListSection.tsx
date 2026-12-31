import type { ReactNode } from 'react';

// One list of the overview (hotels, flight options) with its explanation and its own errors.

interface ListSectionProps {
  title: string;
  help: string;
  errors?: string[];
  children: ReactNode;
}

export default function ListSection({ title, help, errors, children }: ListSectionProps) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-1 font-semibold text-gray-900">{title}</legend>
      <p className="text-sm text-gray-500">{help}</p>
      {errors?.map((message) => (
        <p key={message} className="text-sm text-red-700">
          {message}
        </p>
      ))}
      {children}
    </fieldset>
  );
}
