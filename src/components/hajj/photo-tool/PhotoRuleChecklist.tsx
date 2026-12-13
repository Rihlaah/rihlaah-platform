import { NUSUK_RULE_LABELS } from '@/lib/hajj-photo/nusuk-photo-rules';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

interface PhotoRuleChecklistProps {
  kind: NusukPhotoKind;
  /** One boolean per rule, in the order of NUSUK_RULE_LABELS. */
  passed: boolean[];
}

export default function PhotoRuleChecklist({ kind, passed }: PhotoRuleChecklistProps) {
  return (
    <ul className="space-y-1 text-sm" aria-label="Controle van de Nusuk-eisen">
      {NUSUK_RULE_LABELS[kind].map((label, index) => (
        <li key={label} className="flex items-center gap-2">
          <span aria-hidden="true" className={passed[index] ? 'text-green-700' : 'text-red-700'}>
            {passed[index] ? '✓' : '✗'}
          </span>
          <span className="sr-only">{passed[index] ? 'Voldoet:' : 'Voldoet niet:'}</span>
          {label}
        </li>
      ))}
    </ul>
  );
}
