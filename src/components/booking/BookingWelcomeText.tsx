interface BookingWelcomeTextProps {
  text: string | null | undefined;
}

export default function BookingWelcomeText({ text }: BookingWelcomeTextProps) {
  if (!text || text.trim() === '') {
    return null;
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4">
      <p className="rounded-lg bg-white/80 p-4 text-center whitespace-pre-line text-gray-800 shadow-sm">
        {text}
      </p>
    </div>
  );
}
