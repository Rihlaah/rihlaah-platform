import hajjCatalogNl from '@/lib/i18n/messages/nl/hajj.json';

import { keepPlaceholders } from './default-season-placeholders';

import type { Translate } from '@/lib/i18n/translate';
import type { HajjStep, HajjStepCtaTarget, HajjStepPlace } from '@/lib/types/hajj';

// The 11 steps of the Nusuk guide. Their texts live in the catalog
// (hajj.public.defaults.steps.<key>, one group per step); this file holds what does not change
// with the language: the order, the phase, where the step happens and where its button goes.
// Placeholders in {braces} are filled in by resolveSeasonContent. [[Label]] renders as a Nusuk
// button chip. Facts about Nusuk are listed in the card #683 report for the client to confirm.
export type StepTemplate = Omit<HajjStep, 'number'>;

interface StepStructure {
  key: string;
  phase: number;
  place: HajjStepPlace;
  // Nusuk's own English name for the screen; never translated.
  nusukLabel: string | null;
  cta: { target: HajjStepCtaTarget; url?: string } | null;
}

const NUSUK_URL = 'https://hajj.nusuk.sa';

const STEP_STRUCTURE: StepStructure[] = [
  { key: 'aanmelden', phase: 1, place: 'organization', nusukLabel: null, cta: null },
  { key: 'documenten-klaarzetten', phase: 1, place: 'organization', nusukLabel: null, cta: null },
  {
    key: 'nusuk-account',
    phase: 2,
    place: 'nusuk',
    nusukLabel: null,
    cta: { target: 'url', url: NUSUK_URL },
  },
  {
    key: 'paspoort-en-pasfoto',
    phase: 2,
    place: 'nusuk',
    nusukLabel: 'Upload your Documents',
    cta: { target: 'photo_tool' },
  },
  { key: 'aanvraag-invullen', phase: 2, place: 'nusuk', nusukLabel: null, cta: null },
  { key: 'wachten-op-controle', phase: 2, place: 'wait', nusukLabel: null, cta: null },
  { key: 'voorkeur-kiezen', phase: 2, place: 'nusuk', nusukLabel: null, cta: null },
  { key: 'e-wallet', phase: 3, place: 'nusuk', nusukLabel: 'E-wallet', cta: null },
  { key: 'aanbieder-kiezen', phase: 3, place: 'nusuk', nusukLabel: null, cta: null },
  { key: 'pakket-boeken', phase: 3, place: 'wait', nusukLabel: null, cta: null },
  { key: 'bevestiging-doorgeven', phase: 3, place: 'nusuk', nusukLabel: null, cta: null },
];

// What the catalog holds per step: which optional texts exist and how long each list is. The nl
// catalog is the shape (the catalog test keeps en and ar equal to it).
interface StepCatalogEntry {
  duration?: string;
  nextLabel?: string;
  cta?: string;
  how?: Record<string, string>;
  needs?: Record<string, { term: string; text: string }>;
  requirements?: Record<string, string>;
  notes?: Record<string, string>;
}

const CATALOG_STEPS = hajjCatalogNl.public.defaults.steps as unknown as Record<
  string,
  StepCatalogEntry
>;

function lengthOf(list: Record<string, unknown> | undefined): number {
  return Object.keys(list ?? {}).length;
}

function numbered(length: number): number[] {
  return Array.from({ length }, (_, index) => index + 1);
}

function stepOf({ key, phase, place, nusukLabel, cta }: StepStructure, text: Translate) {
  const entry = CATALOG_STEPS[key] ?? {};
  const at = (path: string) => text(`steps.${key}.${path}`);
  const lines = (list: string, length: number | undefined) =>
    numbered(length ?? 0).map((position) => at(`${list}.${position}`));
  return {
    key,
    phase,
    place,
    title: at('title'),
    durationLabel: entry.duration ? at('duration') : null,
    nusukLabel,
    intro: at('intro'),
    how: lines('how', lengthOf(entry.how)),
    needs: numbered(lengthOf(entry.needs)).map((position) => ({
      term: at(`needs.${position}.term`),
      text: at(`needs.${position}.text`),
    })),
    nusukRequirements: lines('requirements', lengthOf(entry.requirements)),
    notes: lines('notes', lengthOf(entry.notes)),
    videoUrl: null,
    cta: cta ? { label: at('cta'), ...cta } : null,
    nextLabel: entry.nextLabel ? at('nextLabel') : null,
  };
}

/** The 11 step templates in the language of `defaults` (a hajj.public.defaults translator). */
export function defaultStepTemplates(defaults: Translate): StepTemplate[] {
  const text = keepPlaceholders(defaults);
  return STEP_STRUCTURE.map((structure) => stepOf(structure, text));
}
