interface ContactMethodsProps {
  email: string | null;
  phone: string | null;
}

// "mailen op {email}", "bellen op {phone}" or both joined by "of". Renders
// nothing for a missing method, so no sentence ever shows a placeholder.
export default function ContactMethods({ email, phone }: ContactMethodsProps) {
  const emailMethod = email ? (
    <>
      mailen op{' '}
      <a href={`mailto:${email}`} className="underline">
        {email}
      </a>
    </>
  ) : null;
  const phoneMethod = phone ? (
    <>
      bellen op{' '}
      <a href={`tel:${phone}`} className="underline">
        {phone}
      </a>
    </>
  ) : null;

  return (
    <>
      {emailMethod}
      {emailMethod && phoneMethod ? ' of ' : null}
      {phoneMethod}
    </>
  );
}
