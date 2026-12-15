import { spokenLanguageNames } from '@/lib/spoken-languages';
import DataField from '@/components/forms/DataField';

const TEXT = {
  label: 'Gesproken talen',
  notGiven: 'Nog niet opgegeven',
  main: 'hoofdtaal',
} as const;

function describeLanguages(languages: readonly string[] | null | undefined): string {
  const names = spokenLanguageNames(languages ?? []);
  if (names.length === 0) {
    return TEXT.notGiven;
  }
  return names.map((name, index) => (index === 0 ? `${name} (${TEXT.main})` : name)).join(', ');
}

/** Card #735: read-only spoken languages of a pilgrim, main language first. */
export default function PilgrimSpokenLanguagesField({
  languages,
}: {
  languages: readonly string[] | null | undefined;
}) {
  return (
    <DataField
      label={TEXT.label}
      value={<span data-testid="pilgrim-spoken-languages">{describeLanguages(languages)}</span>}
    />
  );
}
