import { useTranslations } from 'next-intl';

interface ContactMethodsProps {
  email: string | null;
  phone: string | null;
}

// "mailen op {email}", "bellen op {phone}" or both joined by "of". Renders
// nothing for a missing method, so no sentence ever shows a placeholder.
export default function ContactMethods({ email, phone }: ContactMethodsProps) {
  const translate = useTranslations('public.contact');
  const emailMethod = email ? (
    <>
      {translate('byEmail')}{' '}
      <a href={`mailto:${email}`} dir="ltr" className="underline">
        {email}
      </a>
    </>
  ) : null;
  const phoneMethod = phone ? (
    <>
      {translate('byPhone')}{' '}
      <a href={`tel:${phone}`} dir="ltr" className="underline">
        {phone}
      </a>
    </>
  ) : null;

  return (
    <>
      {emailMethod}
      {emailMethod && phoneMethod ? ` ${translate('or')} ` : null}
      {phoneMethod}
    </>
  );
}
