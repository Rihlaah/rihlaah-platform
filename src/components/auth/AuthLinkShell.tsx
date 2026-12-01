import Link from 'next/link';

import Logo from '@/components/layout/Logo';

type NoticeTone = 'success' | 'error' | 'neutral';

const TONE_CLASSES: Record<NoticeTone, string> = {
  success: 'border-green-200 bg-green-50 text-green-700',
  error: 'border-red-200 bg-red-50 text-red-700',
  neutral: 'border-gray-200 bg-gray-50 text-gray-700',
};

const LINK_CLASS = 'font-medium text-yellow-600 transition-colors hover:text-yellow-700';

/** Logo and a centred column: the frame of every public link page. */
export function AuthLinkShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        {children}
      </div>
    </div>
  );
}

interface LinkNoticeProps {
  tone: NoticeTone;
  title: string;
  children: React.ReactNode;
}

/** A titled box with one explanation. */
export function LinkNotice({ tone, title, children }: LinkNoticeProps) {
  return (
    <div role="status" className={`rounded-md border px-6 py-4 text-center ${TONE_CLASSES[tone]}`}>
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div className="space-y-3 text-sm">{children}</div>
    </div>
  );
}

export function LinkPageLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <p className="mt-6 text-center">
      <Link href={href} className={LINK_CLASS}>
        {children}
      </Link>
    </p>
  );
}

export function LoadingNotice() {
  return <p className="text-center text-gray-500">Laden...</p>;
}

export function PrimaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="submit"
      {...props}
      className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-gray-800 transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
    />
  );
}

export function FormErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
    >
      {message}
    </div>
  );
}
