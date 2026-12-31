import { trackGaEvent } from '@/lib/analytics/ga';
import {
  HAJJ_EVENT_TYPES,
  type HajjEventType,
} from '@/lib/services/hajj-analytics/hajj-event-types';
import { trackHajjEvent, trackHajjStepView } from '@/lib/services/hajj-analytics/hajj-tracker';
import { createPotentialTransport } from '@/lib/services/hajj-potential-capture/potential-transport';
import {
  createHajjDraftRequest,
  hajjApiBasePath,
  type HajjApiFailure,
  isTechnicalUploadFailure,
  sendHajjMailRequest,
  submitHajjRegistrationRequest,
  uploadHajjDocumentRequest,
} from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  type HajjDraftRef,
  isDraftReusable,
} from '@/lib/services/hajj-registration-form/registration-form-state';

import { createHajjGaTracker, type HajjGaTracker } from './ga-events';

import type { HajjFailure, HajjTransport } from './hajj-page-types';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { PotentialRequest } from '@/lib/services/hajj-potential-capture/potential-sender';

// Card #763: how the Demo Travel Hajj page talks to the platform it is served from (the
// reverse-proxied page). demotravel.nl has its own transport, over the site API.

const FAILURE_TEXT = {
  network: 'Er is geen verbinding. Controleer je internet en probeer het opnieuw.',
  generic: 'Er ging iets mis. Probeer het opnieuw.',
};

function toPageFailure(failure: HajjApiFailure): HajjFailure {
  const { code, fields, message, fallback } = failure;
  return {
    ok: false,
    code,
    fields,
    message: fallback ? FAILURE_TEXT[fallback] : message,
    isTechnical: isTechnicalUploadFailure(failure),
  };
}

/** The photo draft of this page, kept on the device so a reload does not lose the photos. */
class StoredDraft {
  current: HajjDraftRef | null = null;
  private opening: Promise<HajjDraftRef | HajjFailure> | null = null;

  constructor(
    private readonly apiBase: string,
    private readonly storageKey: string,
  ) {}

  read(): HajjDraftRef | null {
    try {
      const draft = JSON.parse(
        window.localStorage.getItem(this.storageKey) ?? 'null',
      ) as HajjDraftRef | null;
      return isDraftReusable(draft) ? draft : null;
    } catch {
      return null;
    }
  }

  forget(): void {
    try {
      window.localStorage.removeItem(this.storageKey);
    } catch {
      // Private mode: nothing was kept.
    }
    this.current = null;
  }

  /** Two photos at once share one draft: the second waits for the first request. */
  open(): Promise<HajjDraftRef | HajjFailure> {
    const draft = this.current ?? this.read();
    if (draft) {
      this.current = draft;
      return Promise.resolve(draft);
    }
    this.opening ??= this.request().finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private async request(): Promise<HajjDraftRef | HajjFailure> {
    const result = await createHajjDraftRequest(this.apiBase);
    if (!result.ok) {
      return toPageFailure(result);
    }
    this.current = result.draft;
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(result.draft));
    } catch {
      // Private mode: the draft lasts for this visit.
    }
    return result.draft;
  }
}

type TrackDetail = { stepKey?: string | null; target?: string | null };

function trackOwnStatistics(type: string, detail: TrackDetail = {}) {
  const eventType = HAJJ_EVENT_TYPES.find((known): known is HajjEventType => known === type);
  if (eventType === 'step_view' && detail.stepKey) {
    trackHajjStepView(detail.stepKey);
  } else if (eventType) {
    trackHajjEvent(eventType, {
      stepKey: detail.stepKey ?? undefined,
      target: detail.target ?? undefined,
    });
  }
}

const trackWith = (ga: HajjGaTracker) => (type: string, detail?: TrackDetail) => {
  trackOwnStatistics(type, detail);
  ga.track(type, detail);
};

/** Card #860: the potential, with the draft its photos are in (the form knows only their paths). */
function potentialRequestsOf(apiBase: string, storedDraft: StoredDraft) {
  const { save, beacon } = createPotentialTransport(`${apiBase}/potentials`);
  const withDraft = (request: PotentialRequest): PotentialRequest => {
    const hasPhotos = 'fields' in request && !!(request.photo_path ?? request.passport_path);
    const draft = hasPhotos ? (storedDraft.current ?? storedDraft.read()) : null;
    return draft ? { ...request, draft_id: draft.id, draft_token: draft.token } : request;
  };
  return {
    savePotential: (request: PotentialRequest) => save(withDraft(request)),
    beaconPotential: (request: PotentialRequest) => beacon(withDraft(request)),
  };
}

export function createPlatformTransport(orgSlug: string, seasonSlug: string): HajjTransport {
  const apiBase = hajjApiBasePath(orgSlug, seasonSlug);
  const storedDraft = new StoredDraft(apiBase, `rihlaah-hajj-concept-${orgSlug}-${seasonSlug}`);

  const ga = createHajjGaTracker(seasonSlug, trackGaEvent);

  const upload = async (kind: NusukPhotoKind, file: File) => {
    const draft = await storedDraft.open();
    if ('ok' in draft) {
      return draft;
    }
    const result = await uploadHajjDocumentRequest({ apiBase, draft, personKey: 0, kind, file });
    if (result.ok) {
      return result;
    }
    if (result.code === 'DRAFT_EXPIRED') {
      storedDraft.forget();
    }
    return toPageFailure(result);
  };

  const submit = async (payload: Record<string, unknown>) => {
    const hasPhotos = !!(payload.photo_path ?? payload.passport_path);
    const draft = hasPhotos ? (storedDraft.current ?? storedDraft.read()) : null;
    const result = await submitHajjRegistrationRequest(apiBase, {
      ...payload,
      draft_id: draft?.id ?? null,
      draft_token: draft?.token ?? null,
    });
    if (result.ok) {
      ga.registered(payload.companion_count);
      storedDraft.forget();
      return { ok: true as const, registrationNumber: result.registration_number };
    }
    if (result.code === 'DRAFT_EXPIRED') {
      storedDraft.forget();
    }
    return toPageFailure(result);
  };

  const mail = async (path: string, body: Record<string, string>) => {
    const result = await sendHajjMailRequest(`${apiBase}/${path}`, body);
    return result.ok ? result : toPageFailure(result);
  };

  return {
    upload,
    submit,
    sendDeviceLink: (email, progress) => mail('progress-link', { email, progress }),
    followPrices: (email) => mail('price-updates', { email }),
    track: trackWith(ga),
    ...potentialRequestsOf(apiBase, storedDraft),
  };
}
