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

const EXAMPLE_PX = 96;

function ExampleImage({ src, label, alt }: { src: string; label: string; alt: string }) {
  return (
    <figure className="flex flex-col items-center gap-1">
      <Image src={src} alt={alt} width={EXAMPLE_PX} height={EXAMPLE_PX} unoptimized />
      <figcaption className="text-xs font-medium text-gray-700">{label}</figcaption>
    </figure>
  );
}

/** The visa photo rules with a good and a bad example. */
export default function PassportPhotoGuidelines() {
  return (
    <details className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm" open>
      <summary className="cursor-pointer font-medium text-gray-800">Eisen aan de pasfoto</summary>
      <div className="mt-3 flex gap-4">
        <ExampleImage
          src="/images/pasfoto/voorbeeld-goed.svg"
          label="Goed"
          alt="Goed voorbeeld: recht in de camera, witte achtergrond"
        />
        <ExampleImage
          src="/images/pasfoto/voorbeeld-fout.svg"
          label="Fout"
          alt="Fout voorbeeld: hoofd gedraaid, gekleurde achtergrond, gezicht te klein"
        />
      </div>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-gray-700">
        {PASSPORT_PHOTO_GUIDELINES.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}
