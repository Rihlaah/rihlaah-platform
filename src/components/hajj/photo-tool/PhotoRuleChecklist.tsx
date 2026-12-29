'use client';

import { NUSUK_RULE_LABELS } from '@/lib/hajj-photo/nusuk-photo-rules';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

interface PhotoRuleChecklistProps {
  kind: NusukPhotoKind;
  /** One boolean per rule, in the order of NUSUK_RULE_LABELS. */
  passed: boolean[];
}

export default function PhotoRuleChecklist({ kind, passed }: PhotoRuleChecklistProps) {
  const copy = useHajjCopy();
  const locale = useAppLocale();
  return (
    <ul className="space-y-1 text-sm" aria-label={copy('photo.checklist.label')}>
      {NUSUK_RULE_LABELS[kind].map((rule, index) => (
        <li key={rule.key} className="flex items-center gap-2">
          <span aria-hidden="true" className={passed[index] ? 'text-green-700' : 'text-red-700'}>
            {passed[index] ? '✓' : '✗'}
          </span>
          <span className="sr-only">
            {copy(passed[index] ? 'photo.checklist.passed' : 'photo.checklist.failed')}
          </span>
          {copy(`photo.checklist.rules.${rule.key}`, isolatedValues(rule.values, locale))}
        </li>
      ))}
    </ul>
  );
}

// Sizes such as "480 x 640" keep their order inside Arabic text.
function isolatedValues(
  values: Record<string, string | number> | undefined,
  locale: ReturnType<typeof useAppLocale>,
) {
  return Object.fromEntries(
    Object.entries(values ?? {}).map(([name, value]) => [
      name,
      typeof value === 'string' ? isolateLeftToRight(value, locale) : value,
    ]),
  );
}
