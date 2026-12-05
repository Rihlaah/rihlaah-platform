// The Nusuk photo limits as shown in prose, kept in ONE place so the guide
// text never types them twice. The numbers mirror NUSUK_PASFOTO_RULES and
// NUSUK_PASSPORT_RULES in src/lib/hajj-photo/nusuk-photo-rules.ts (photo tool,
// same card). Once both branches are merged, derive these from those rules.
const PASFOTO_WIDTH_PX = 480;
const PASFOTO_HEIGHT_PX = 640;
const PASSPORT_MAX_SIDE_PX = 1200;
const MAX_FILE_SIZE_LABEL = '1 MB';

export const NUSUK_SPEC_LABELS = {
  pasfotoSpec: `PNG van precies ${PASFOTO_WIDTH_PX} × ${PASFOTO_HEIGHT_PX} pixels, maximaal ${MAX_FILE_SIZE_LABEL}, op een witte achtergrond`,
  passportSpec: `JPG, de langste zijde maximaal ${PASSPORT_MAX_SIDE_PX} pixels en maximaal ${MAX_FILE_SIZE_LABEL}`,
  pasfotoFile: 'nusuk-pasfoto.png',
  passportFile: 'nusuk-paspoort.jpg',
} as const;

export type NusukSpecLabels = typeof NUSUK_SPEC_LABELS;
