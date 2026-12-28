import SectionTitle from '@/components/layout/SectionTitle';

import { FormErrorBanner, PrimaryButton } from './AuthFormParts';

interface AccountSectionProps {
  id: string;
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
}

/** One card of the profile page: a heading, one sentence and a form. */
export function AccountSection({ id, title, description, children }: AccountSectionProps) {
  return (
    <section aria-labelledby={id} className="rounded-lg bg-white p-8 shadow">
      <div id={id}>
        <SectionTitle title={title} className="!mb-1" />
      </div>
      <p className="mb-6 text-sm text-gray-600">{description}</p>
      {children}
    </section>
  );
}

interface AccountFormProps {
  onSubmit: () => void;
  error: string | null;
  notice?: string | null;
  submitLabel: string;
  busyLabel: string;
  busy: boolean;
  canSubmit: boolean;
  children: React.ReactNode;
}

/** The shared frame of the three forms: fields, a message, one submit button. */
export function AccountForm(props: AccountFormProps) {
  const { onSubmit, error, notice, submitLabel, busyLabel, busy, canSubmit, children } = props;
  return (
    <form
      className="max-w-md space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {error && <FormErrorBanner message={error} />}
      {notice && (
        <p
          role="status"
          className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700"
        >
          {notice}
        </p>
      )}
      {children}
      <PrimaryButton disabled={busy || !canSubmit}>{busy ? busyLabel : submitLabel}</PrimaryButton>
    </form>
  );
}
