// Card #763: the optional features of a Hajj season (backend #762, `hajj_seasons.features`).
// An empty object means every feature is off: the original public page and form.

export const HAJJ_FEATURE_QUESTIONS = [
  'nusuk',
  'wheelchair',
  'nationality',
  'valid_until',
  'call_me',
] as const;
export type HajjFeatureQuestion = (typeof HAJJ_FEATURE_QUESTIONS)[number];

export const HAJJ_FEATURE_SWITCHES = [
  'dates',
  'other',
  'updates',
  'device',
  'team',
  'packages',
] as const;
export type HajjFeatureSwitch = (typeof HAJJ_FEATURE_SWITCHES)[number];

export interface HajjSeasonFeatures {
  dates: boolean;
  other: boolean;
  updates: boolean;
  device: boolean;
  team: boolean;
  /** The packages overview (hotels, flights, prices) on the public page. */
  packages: boolean;
  /** The extra questions that are asked; empty = the "extra questions" feature is off. */
  questions: HajjFeatureQuestion[];
}

export const NO_HAJJ_FEATURES: HajjSeasonFeatures = {
  dates: false,
  other: false,
  updates: false,
  device: false,
  team: false,
  packages: false,
  questions: [],
};

function isQuestion(value: unknown): value is HajjFeatureQuestion {
  return HAJJ_FEATURE_QUESTIONS.includes(value as HajjFeatureQuestion);
}

/** Whatever the database holds, as a complete features object: a missing or odd value is "off". */
export function normalizeHajjFeatures(raw: unknown): HajjSeasonFeatures {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const questions = Array.isArray(source.questions) ? source.questions.filter(isQuestion) : [];
  return {
    dates: source.dates === true,
    other: source.other === true,
    updates: source.updates === true,
    device: source.device === true,
    team: source.team === true,
    packages: source.packages === true,
    questions: HAJJ_FEATURE_QUESTIONS.filter((question) => questions.includes(question)),
  };
}

/** The jsonb the database stores: only what is on, so a season with nothing on stays `{}`. */
export function hajjFeaturesToJson(features: HajjSeasonFeatures): Record<string, unknown> {
  const json: Record<string, unknown> = {};
  for (const name of HAJJ_FEATURE_SWITCHES) {
    if (features[name]) {
      json[name] = true;
    }
  }
  if (features.questions.length) {
    json.questions = features.questions;
  }
  return json;
}
