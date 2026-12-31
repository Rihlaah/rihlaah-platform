// The Demo Travel Hajj page (design D). This folder is the same in rihlaah-platform (the proxied
// page) and demotravel.nl (the page on the site API): change both. Only the adapters that fill
// HajjPageData and HajjTransport differ.

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { PotentialTransport } from '@/lib/services/hajj-potential-capture/potential-sender';

export type HajjQuestion = 'nusuk' | 'wheelchair' | 'nationality' | 'valid_until' | 'call_me';
export type HajjRequirement = 'required' | 'optional' | 'hidden';
export type HajjPageState = 'not_yet_open' | 'open' | 'closed';

export interface HajjPageFeatures {
  dates: boolean;
  other: boolean;
  updates: boolean;
  device: boolean;
  team: boolean;
  questions: HajjQuestion[];
}

export interface HajjPageStep {
  key: string;
  number: number;
  phase: number;
  title: string;
  place: 'organization' | 'nusuk' | 'wait';
  durationLabel: string | null;
  nusukLabel: string | null;
  intro: string;
  how: string[];
  needs: { term: string; text: string }[];
  nusukRequirements: string[];
  notes: string[];
  videoUrl: string | null;
  cta: { label: string; target: 'photo_tool' | 'status' | 'url'; url?: string | null } | null;
  nextLabel: string | null;
}

export interface HajjGuideMember {
  name: string;
  role: string;
  text: string;
  languages: string;
  photo: string | null;
}

export interface HajjCustomQuestionItem {
  id: string;
  label: string;
  kind: 'text' | 'yes_no';
  required: boolean;
}

export interface HajjReview {
  quote: string;
  author: string;
}

export interface HajjPageData {
  orgSlug: string;
  seasonSlug: string;
  label: string;
  hijriYear: number;
  state: HajjPageState;
  opensAt: string | null;
  isPreview: boolean;
  maxCompanions: number;
  requirements: Record<NusukPhotoKind, HajjRequirement>;
  features: HajjPageFeatures;
  privacyUrl: string;
  whatsappNumber: string | null;
  communityUrl: string | null;
  email: string | null;
  phone: string | null;
  heroTitle: string;
  heroIntro: string;
  guideTitle: string;
  guideIntro: string;
  trust: {
    title: string;
    intro: string;
    items: { title: string; subtitle: string | null; text: string }[];
  };
  price: { title: string; text: string };
  phases: string[];
  faq: { question: string; answer: string }[];
  steps: HajjPageStep[];
  team: { guides: HajjGuideMember[]; reviews: HajjReview[] };
  /** null = the six default days. */
  days: { place: string; text: string }[] | null;
  customQuestions: HajjCustomQuestionItem[];
  images: { hero: string; route: string[] };
}

export interface HajjFailure {
  ok: false;
  code: string | null;
  message: string;
  fields?: Record<string, string>;
  /** An upload that failed for anything but the picture itself; absent counts as the picture. */
  isTechnical?: boolean;
}

export type HajjResult<T = unknown> = ({ ok: true } & T) | HajjFailure;

export interface HajjTransport {
  upload: (kind: NusukPhotoKind, file: File) => Promise<HajjResult<{ path: string }>>;
  submit: (payload: Record<string, unknown>) => Promise<HajjResult<{ registrationNumber: string }>>;
  sendDeviceLink: (email: string, progress: string) => Promise<HajjResult>;
  followPrices: (email: string) => Promise<HajjResult>;
  /** Card #860: saves the form while the visitor types; without it nothing is saved. */
  savePotential?: PotentialTransport['save'];
  /** The same for a page that goes away. */
  beaconPotential?: PotentialTransport['beacon'];
  track?: (type: string, detail?: { stepKey?: string | null; target?: string | null }) => void;
}
