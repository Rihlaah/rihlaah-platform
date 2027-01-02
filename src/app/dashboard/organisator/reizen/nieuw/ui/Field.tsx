import { useId } from 'react';

import { LABEL } from './styles';

import type { ReactNode } from 'react';

interface FieldProps {
  label: string;
  help?: string;
  className?: string;
  children: (ids: { id: string; 'aria-describedby'?: string }) => ReactNode;
}

/** A label above its control, with an optional line of help below. */
export function Field({ label, help, className, children }: FieldProps) {
  const id = useId();
  const helpId = help ? `${id}-help` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children({ id, 'aria-describedby': helpId })}
      {help && (
        <p id={helpId} className="mt-1.5 text-sm text-gray-600">
          {help}
        </p>
      )}
    </div>
  );
}
