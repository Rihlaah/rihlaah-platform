'use client'

interface CloseButtonProps {
  buttonColor: string
}

export default function CloseButton({ buttonColor }: CloseButtonProps) {
  return (
    <button
      onClick={() => window.close()}
      className="w-full py-3 px-6 rounded-lg font-semibold text-white transition-colors"
      style={{ backgroundColor: buttonColor }}
    >
      Sluiten
    </button>
  )
}

