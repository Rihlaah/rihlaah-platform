'use client';

interface CloseButtonProps {
  buttonColor: string;
}

export default function CloseButton({ buttonColor }: CloseButtonProps) {
  return (
    <button
      onClick={() => window.close()}
      className="w-full rounded-lg px-6 py-3 font-semibold text-white transition-colors"
      style={{ backgroundColor: buttonColor }}
    >
      Sluiten
    </button>
  );
}
