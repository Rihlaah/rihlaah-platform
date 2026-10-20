export const TERMS_HINT_TEXT = 'Ga akkoord met de algemene voorwaarden om te boeken';

// Shown next to a disabled "Boeken" button while the terms are unticked, so
// the booker knows why the button does nothing (card #398).
export default function TermsHint({ termsAccepted }: { termsAccepted: boolean }) {
  if (termsAccepted) {
    return null;
  }
  return (
    <p role="status" className="mt-2 text-center text-sm text-gray-600">
      {TERMS_HINT_TEXT}
    </p>
  );
}
