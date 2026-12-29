// The photo tool of the Demo Travel look speaks to the reader ("uw paspoort"). For the photos of a
// fellow traveller, whom the reader sends in, these texts take the place of the reader's own ones.
// No imports: demotravel.nl loads this file in plain Node, and the platform build refuses the file
// extension that would need.

export const TRAVELLER_PHOTO_COPY = {
  tips: {
    pasfoto: [
      'Kies een foto van deze reiziger. JPG, PNG of HEIC, minimaal 480 x 640 pixels.',
      'Deze reiziger kijkt recht in de camera, met de schouders in beeld.',
      'Maak de foto voor een lichte, effen achtergrond, zoals een witte muur.',
      'Het gezicht is helemaal zichtbaar: geen zonnebril of pet. Een hoofddoek mag, zolang het gezicht vrij blijft.',
    ],
    passport: [
      'Kies een foto van de gegevenspagina van het paspoort van deze reiziger. Een pdf werkt niet.',
      'Leg het paspoort van deze reiziger geopend op een vlakke, effen ondergrond.',
      'Fotografeer de pagina met de foto en de twee regels onderaan (de coderegels).',
      'Zorg voor goed licht, zonder weerspiegeling.',
    ],
  },
  camera: { pasfoto: 'Foto maken met camera', passport: 'Foto maken met camera' },
  // Somebody else takes the photo, so never the front camera.
  facing: 'environment',
  pasfotoCropHelp: 'Zet het gezicht in het midden',
  alt: { pasfoto: 'Pasfoto van deze reiziger', passport: 'Paspoortfoto van deze reiziger' },
  cropAlt: 'Foto van het paspoort van deze reiziger',
  // For the two refusals of the Nusuk rules that speak to the reader.
  messages: {
    pdf: 'Een pdf werkt niet bij Nusuk. Maak een foto van het paspoort.',
    backgroundWarning: 'De achtergrond lijkt niet wit of effen; Nusuk kan de foto weigeren.',
  },
} as const;

/** The reader's own wording of those two messages, as the Nusuk rules write them. */
export interface ReaderMessages {
  pdf: string;
  backgroundWarning: string;
}

/** A refusal or warning of the tool, about the traveller; any other message stays as it is. */
export function travellerPhotoMessage(
  message: string | null | undefined,
  reader: ReaderMessages,
): string | null | undefined {
  const known = (['pdf', 'backgroundWarning'] as const).find((key) => reader[key] === message);
  return known ? TRAVELLER_PHOTO_COPY.messages[known] : message;
}
