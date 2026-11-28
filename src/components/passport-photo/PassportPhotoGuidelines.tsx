// Card #605: photo requirements of the Saudi visa portal
// (visa.visitsaudi.com/Home/PhotoSpecifications), in Dutch.
import Image from 'next/image';

export const PASSPORT_PHOTO_GUIDELINES: readonly string[] = [
  'Formaat: de foto wordt automatisch 200 x 200 pixels, tussen 5 en 100 KB.',
  'Close-up van het gezicht en de bovenkant van de schouders. Het gezicht vult 70% tot 80% van de foto (ongeveer 1,4" x 1,6" van kin tot kruin) en staat in het midden.',
  'Het hele hoofd is zichtbaar, inclusief kapsel, van de punt van de kin tot de kruin en van linkerkant tot rechterkant van het gezicht. Bij veel haar blijft het hoofd volledig in beeld, zonder dat het gezicht kleiner wordt.',
  'Recht in de camera kijken, hoofd recht (niet gedraaid of schuin, geen portretstijl), zodat beide oren en wangen goed te zien zijn.',
  'Witte achtergrond, zonder patroon, zonder schaduwen op de achtergrond. Alleen de persoon zelf in beeld, geen andere mensen of voorwerpen.',
  'Geen schaduwen op het gezicht.',
  'Foto is niet ouder dan zes maanden.',
  'Hoofddeksel is in principe niet toegestaan. Voor religieuze redenen zijn uitzonderingen mogelijk: zusters uploaden een foto met hoofddoek, waarbij het gezicht van de onderkant van de kin tot het voorhoofd zichtbaar is en zonder schaduwen op het gezicht.',
  'Tip: liever geen selfie op armlengte maar een foto die iemand anders neemt, tegen een witte muur.',
];

const EXAMPLE_ALT = 'Voorbeeld pasfoto: correct, te donker, onscherp en gezicht niet gecentreerd';

/** The visa photo rules with a good and three bad examples. */
export default function PassportPhotoGuidelines() {
  return (
    <details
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
        Zo maak je een goede pasfoto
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
      <Image
        src="/images/pasfoto/voorbeelden.webp"
        alt={EXAMPLE_ALT}
        width={1400}
        height={553}
        loading="lazy"
        unoptimized
        className="mt-3 h-auto w-full rounded-md"
      />
      <ul className="mt-3 list-disc space-y-1 pl-5">
        {PASSPORT_PHOTO_GUIDELINES.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}
