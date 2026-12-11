import { HAJJ_VISITOR_SOURCES, type HajjVisitorSource } from './hajj-event-types';
import { readStoredValue, writeStoredValue } from './safe-storage';
import { classifyVisitorSource } from './visitor-source';

// Card #687: the source of this session, decided on the first call and kept in sessionStorage
// (internal navigation later in the session must not turn "whatsapp" into "direct").

const SESSION_SOURCE_KEY = 'hajj-analytics:source';

function isVisitorSource(value: string | null): value is HajjVisitorSource {
  return HAJJ_VISITOR_SOURCES.some((source) => source === value);
}

function referrerLocation(): { host: string | null; path: string | null } {
  try {
    const url = document.referrer ? new URL(document.referrer) : null;
    return { host: url?.host ?? null, path: url?.pathname ?? null };
  } catch {
    return { host: null, path: null };
  }
}

function utmSourceOfPage(): string | null {
  try {
    return new URLSearchParams(window.location.search).get('utm_source');
  } catch {
    return null;
  }
}

export function getSessionVisitorSource(websiteHost: string | null = null): HajjVisitorSource {
  const stored = readStoredValue('session', SESSION_SOURCE_KEY);
  if (isVisitorSource(stored)) {
    return stored;
  }
  const referrer = referrerLocation();
  const source = classifyVisitorSource({
    utmSource: utmSourceOfPage(),
    referrerHost: referrer.host,
    referrerPath: referrer.path,
    pageHost: window.location.host,
    pagePath: window.location.pathname,
    websiteHost,
  });
  writeStoredValue('session', SESSION_SOURCE_KEY, source);
  return source;
}
