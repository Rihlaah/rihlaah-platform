import { useTranslations } from 'next-intl';

// Shown next to a disabled "Boeken" button while the terms are unticked, so
// the booker knows why the button does nothing (card #398).
export default function TermsHint({ termsAccepted }: { termsAccepted: boolean }) {
  const translate = useTranslations('public.notices');
  if (termsAccepted) {
    return null;
  }
  return (
    <p role="status" className="mt-2 text-center text-sm text-gray-600">
      {translate('termsHint')}
    </p>
  );
}
