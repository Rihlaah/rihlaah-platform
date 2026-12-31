// Public Hajj information page (card #683). Hand-written: the repository has no
// generated database types. Nothing here carries a database id, apart from the ids of the listed
// packages (anchors on the page).

import type { HajjPackagesOverview } from './hajj-packages-overview';
import type { HajjSeasonFeatures } from './hajj-season-features';

export type HajjSeasonStatus = 'draft' | 'published' | 'archived';
/** What a public page asks: a photo is never required (card #861). */
export type HajjDocumentRequirement = 'optional' | 'hidden';
/** What a season row may hold; `required` is from before card #861. */
export type StoredHajjDocumentRequirement = 'required' | HajjDocumentRequirement;
export type HajjRegistrationState = 'not_yet_open' | 'open' | 'closed';
export type HajjStepPlace = 'organization' | 'nusuk' | 'wait';
export type HajjStepCtaTarget = 'photo_tool' | 'status' | 'url';

export interface HajjStepNeed {
  term: string;
  text: string;
}

export interface HajjStepCta {
  label: string;
  target: HajjStepCtaTarget;
  url?: string;
}

// One resolved step of the Nusuk guide: every placeholder is already filled in.
// Text may contain [[Chip label]] markers, rendered as Nusuk button chips.
export interface HajjStep {
  key: string;
  number: number;
  phase: number;
  title: string;
  place: HajjStepPlace;
  durationLabel: string | null;
  nusukLabel: string | null;
  intro: string;
  how: string[];
  needs: HajjStepNeed[];
  nusukRequirements: string[];
  notes: string[];
  videoUrl: string | null;
  cta: HajjStepCta | null;
  nextLabel: string | null;
}

// Brand-specific prose must not change the shared Nusuk process or navigation.
export type HajjStepCopy = Partial<Pick<HajjStep, 'title' | 'intro' | 'how' | 'needs' | 'notes'>>;

// One of the four points of "Zo helpt {orgName} u": title, gold sub-title, text.
export interface HajjTrustItem {
  title: string;
  subtitle: string | null;
  text: string;
}

export type HajjHeroTileShape = 'tall' | 'wide' | 'square';

export interface HajjLandingPhoto {
  src: string;
  alt: string;
  // Object-position per hero tile, for a photo that moves from tile to tile.
  position?: Record<HajjHeroTileShape, string>;
}

// Photos of the information page (only a skin with its own photos has them).
export interface HajjLandingPhotos {
  hero: readonly HajjLandingPhoto[];
  help: HajjLandingPhoto;
}

export interface HajjFaqItem {
  question: string;
  answer: string;
}

// Card #763: the people who travel along and what pilgrims said (the "team" feature).
export interface HajjTeamGuide {
  name: string;
  role: string;
  text: string;
  languages: string;
  /** Public https address of the photo; null = the page shows a silhouette. */
  photo: string | null;
}

export interface HajjTeamReview {
  quote: string;
  author: string;
}

export interface HajjTeam {
  guides: HajjTeamGuide[];
  reviews: HajjTeamReview[];
}

// One day of the Hajj as the organiser wrote it. The date and the Hijri day number follow from the
// position in the list.
export interface HajjDayContent {
  place: string;
  text: string;
}

export type HajjCustomQuestionKind = 'text' | 'yes_no';

// A question of the organiser on the registration form; the answer is kept in extras.custom[id].
export interface HajjCustomQuestion {
  id: string;
  label: string;
  kind: HajjCustomQuestionKind;
  required: boolean;
}

export interface HajjSeasonContent {
  heroTitle: string;
  heroIntro: string;
  heroBody: string;
  trust: { title: string; intro: string; items: HajjTrustItem[] };
  price: { title: string; text: string };
  phases: string[];
  guideTitle: string;
  guideIntro: string;
  faq: HajjFaqItem[];
  ritualGuideUrl: string | null;
  team: HajjTeam;
  /** null = the six default days of the Hajj. */
  days: HajjDayContent[] | null;
  customQuestions: HajjCustomQuestion[];
}

export interface PublicHajjBusiness {
  address: string | null;
  postalCode: string | null;
  city: string | null;
  cocNumber: string | null;
  vatNumber: string | null;
}

export interface PublicHajjOrganization {
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  checkoutTemplate: string | null;
  logoUrl: string | null;
  headerBackgroundColor: string | null;
  backgroundColor: string | null;
  buttonColor: string | null;
  textColor: string | null;
  // The cover picture of the booking page; the generic Hajj hero shows it next to its card.
  headerImageUrl: string | null;
  faviconUrl: string | null;
  // Card #763: what the Demo Travel footer shows, as on its booking page.
  business: PublicHajjBusiness;
  analytics: {
    gaMeasurementId: string | null;
    gtmContainerId: string | null;
    metaPixelId: string | null;
  };
}

export interface PublicHajjSeason {
  label: string;
  slug: string;
  hijriYear: number;
  expectedStartDate: string;
  expectedEndDate: string;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  status: HajjSeasonStatus;
  minAge: number | null;
  maxPersons: number;
  privacyUrl: string | null;
  whatsappNumber: string | null;
  communityUrl: string | null;
  saudiPartnerNames: string[];
  passportCopyRequirement: HajjDocumentRequirement;
  photoRequirement: HajjDocumentRequirement;
  // Card #763: the optional features of the season; all off for a season that has none.
  features: HajjSeasonFeatures;
}

export interface PublicHajjSeasonView {
  organization: PublicHajjOrganization;
  season: PublicHajjSeason;
  registrationState: HajjRegistrationState;
  content: HajjSeasonContent;
  steps: HajjStep[];
  // Public URL prefix of this season, without a trailing slash: /hadj/<season>
  // on a custom domain or behind a proxy, /hadj/<org>/<season> elsewhere.
  basePath: string;
  isPreview: boolean;
  // The packages overview ("Hadjpakketten"); null when the season does not show it, or has nothing
  // to show.
  packages: HajjPackagesOverview | null;
}
