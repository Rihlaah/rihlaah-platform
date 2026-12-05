import { hajjFieldId } from '@/lib/utils/hajj-registration-ui';

import type { FieldErrors } from '@/lib/services/hajj-registration-form/registration-step-validation';

/** Lists the errors of the current step with links to their fields; announced on appearance. */
export default function ErrorSummary({ errors }: { errors: FieldErrors }) {
  const entries = Object.entries(errors);
  if (!entries.length) {
    return null;
  }
  return (
    <div role="alert" className="rounded-[14px] border border-red-300 bg-red-50 p-4 text-red-900">
      <p className="font-bold">
        Controleer de volgende {entries.length === 1 ? 'vraag' : 'vragen'}:
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">
        {entries.map(([path, message]) => (
          <li key={path}>
            <a href={`#${hajjFieldId(path)}`} className="underline">
              {message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
