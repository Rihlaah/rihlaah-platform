'use client';

// Card #615: how to photograph the passport copy so the Saudi visa platform can read it.
import { useState } from 'react';
import Image from 'next/image';

const EXAMPLE_SRC = '/images/booking/paspoortfoto-voorbeeld.webp';
const EXAMPLE_ALT =
  'Voorbeeld paspoortfoto: goed (recht van boven, alles zichtbaar) en fout (schuin, reflectie, duim in beeld)';
const EXAMPLE_WIDTH = 1400;
const EXAMPLE_HEIGHT = 467;

const GUIDELINES: readonly React.ReactNode[] = [
  <>
    Fotografeer je <strong>opengeslagen paspoort</strong>, zodat de{' '}
    <strong>pagina met je foto en gegevens helemaal zichtbaar</strong> is (alle hoeken). De pagina
    erboven mag er ook op.
  </>,
  <>
    De <strong>twee regels met &lt;&lt;&lt; onderaan</strong> moeten volledig en scherp te zien
    zijn.
  </>,
  <>
    Leg het paspoort plat en fotografeer <strong>recht van boven</strong>, niet schuin. Houd de
    camera dichtbij, zodat het paspoort het beeld zoveel mogelijk vult.
  </>,
  <>
    <strong>Geen flits en geen lichtvlek of reflectie</strong>; gebruik daglicht.
  </>,
  <>
    Alle tekst en je pasfoto moeten <strong>scherp en leesbaar</strong> zijn.
  </>,
  <>Geen vingers, hoesje of andere voorwerpen over de pagina.</>,
  <>
    Stuur een <strong>originele foto in kleur</strong>: geen screenshot of foto die via WhatsApp is
    doorgestuurd.
  </>,
];

function ExampleImage({ className }: { className?: string }) {
  return (
    <Image
      src={EXAMPLE_SRC}
      alt={EXAMPLE_ALT}
      width={EXAMPLE_WIDTH}
      height={EXAMPLE_HEIGHT}
      loading="lazy"
      unoptimized
      className={className}
    />
  );
}

function EnlargedExample({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voorbeeld paspoortfoto"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.85)' }}
    >
      <button
        type="button"
        onClick={onClose}
        className="mb-3 self-end rounded-lg bg-white px-4 py-2 text-sm font-semibold text-gray-900"
      >
        Sluiten
      </button>
      <div className="max-h-full max-w-full overflow-auto">
        <ExampleImage className="h-auto w-[900px] max-w-none" />
      </div>
    </div>
  );
}

export default function PassportCopyGuidelines() {
  const [enlarged, setEnlarged] = useState(false);
  return (
    <details
      data-testid="passport-copy-guidelines"
      className="group rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-gray-800"
      open
    >
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-gray-900">
        <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-amber-600">
          <path
            fill="currentColor"
            d="M10 1.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm.9 12.4H9.1V9h1.8v4.9Zm0-6.3H9.1V5.8h1.8v1.8Z"
          />
        </svg>
        Zo maak je een goede paspoortfoto
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="ml-auto h-5 w-5 shrink-0 text-amber-600 transition-transform group-open:rotate-180"
        >
          <path
            fill="currentColor"
            d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z"
          />
        </svg>
      </summary>
      <p className="mt-2">
        Deze foto wordt gebruikt voor je visumaanvraag en moet automatisch gelezen kunnen worden.
        Let op:
      </p>
      <button
        type="button"
        onClick={() => setEnlarged(true)}
        aria-label="Vergroot voorbeeldafbeelding"
        className="mt-3 block w-full cursor-zoom-in"
      >
        <ExampleImage className="h-auto w-full rounded-md" />
      </button>
      <p className="mt-1 text-xs text-gray-500 lg:hidden">Tik op de afbeelding om te vergroten.</p>
      <ul className="mt-3 list-disc space-y-1 pl-5">
        {GUIDELINES.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
      {enlarged && <EnlargedExample onClose={() => setEnlarged(false)} />}
    </details>
  );
}
