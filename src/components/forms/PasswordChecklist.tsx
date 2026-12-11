import {
  PASSWORD_CHECKLIST_TITLE,
  passwordRequirementLabel,
} from '@/lib/auth-policy/password-messages';

import type { ChecklistItem } from '@/lib/auth-policy/password-form-state';

const MARKERS = { neutral: '•', pass: '✓', fail: '✗' };
const SPOKEN = { neutral: 'Nog niet gecontroleerd', pass: 'Voldoet', fail: 'Voldoet niet' };
const TEXT_CLASS = { neutral: 'text-gray-600', pass: 'text-green-700', fail: 'text-red-600' };

function ChecklistRow({ item }: { item: ChecklistItem }) {
  const text = passwordRequirementLabel(item.problem);
  return (
    <li className={`flex gap-2 text-xs ${TEXT_CLASS[item.status]}`} data-status={item.status}>
      <span aria-hidden="true">{MARKERS[item.status]}</span>
      <span className="sr-only">{SPOKEN[item.status]}: </span>
      <span>{text}</span>
    </li>
  );
}

export default function PasswordChecklist({ items, id }: { items: ChecklistItem[]; id: string }) {
  return (
    <div id={id}>
      <p className="mb-1 text-xs text-gray-600">{PASSWORD_CHECKLIST_TITLE}</p>
      <ul className="space-y-1">
        {items.map((item) => (
          <ChecklistRow key={item.problem} item={item} />
        ))}
      </ul>
    </div>
  );
}
