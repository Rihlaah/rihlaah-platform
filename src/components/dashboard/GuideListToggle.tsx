export const GUIDE_LIST_TOGGLE_LABEL = 'Toon in pelgrimslijst van begeleider';
export const GUIDE_LIST_TOGGLE_EXPLANATION =
  'Als dit aan staat, ziet de begeleider in de app bij elke pelgrim of deze extra is geboekt. Op reisniveau kunt u de instelling van de organisatie overschrijven.';

interface GuideListToggleProps {
  extraName: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function GuideListToggle({ extraName, checked, onChange }: GuideListToggleProps) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      aria-label={`${GUIDE_LIST_TOGGLE_LABEL}: ${extraName || 'extra'}`}
      className="h-4 w-4 cursor-pointer accent-yellow-400"
    />
  );
}

export function GuideListExplanation() {
  return <p className="text-sm text-gray-500">{GUIDE_LIST_TOGGLE_EXPLANATION}</p>;
}

export function GuideListReadValue({ value }: { value: boolean | undefined }) {
  return <span className="text-gray-600">{value === true ? 'Ja' : 'Nee'}</span>;
}
