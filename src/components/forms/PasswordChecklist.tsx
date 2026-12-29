import { useTranslations } from 'next-intl';

import { passwordProblemKey, passwordProblemValues } from '@/lib/auth-policy/password-messages';

import type { ChecklistItem } from '@/lib/auth-policy/password-form-state';

const MARKERS = { neutral: '•', pass: '✓', fail: '✗' };
const TEXT_CLASS = { neutral: 'text-gray-600', pass: 'text-green-700', fail: 'text-red-600' };

function ChecklistRow({ item }: { item: ChecklistItem }) {
  const translate = useTranslations('auth');
  const text = translate(passwordProblemKey(item.problem), passwordProblemValues(item.problem));
  return (
    <li className={`flex gap-2 text-xs ${TEXT_CLASS[item.status]}`} data-status={item.status}>
      <span aria-hidden="true">{MARKERS[item.status]}</span>
      <span className="sr-only">{translate(`passwordPolicy.status.${item.status}`)}: </span>
      <span>{text}</span>
    </li>
  );
}

export default function PasswordChecklist({ items, id }: { items: ChecklistItem[]; id: string }) {
  const translate = useTranslations('auth');
  return (
    <div id={id}>
      <p className="mb-1 text-xs text-gray-600">{translate('passwordPolicy.checklistTitle')}</p>
      <ul className="space-y-1">
        {items.map((item) => (
          <ChecklistRow key={item.problem} item={item} />
        ))}
      </ul>
    </div>
  );
}
