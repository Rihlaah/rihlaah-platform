// Card #683: the frame of the season pages: a centred column (the organiser header and the
// section tabs come from the Hajj layout).
export default function HajjSeasonShell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>;
}
