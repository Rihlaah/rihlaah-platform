import { HAJJ_VISITOR_SOURCES, type HajjVisitorSource } from './hajj-event-types';
import { readStoredValue, writeStoredValue } from './safe-storage';
import { classifyVisitorSource } from './visitor-source';

// Card #687: the source of this session, decided on the first call and kept in sessionStorage
// (internal navigation later in the session must not turn "whatsapp" into "direct").

const SESSION_SOURCE_KEY = 'hajj-analytics:source';

function isVisitorSource(value: string | null): value is HajjVisitorSource {
  return HAJJ_VISITOR_SOURCES.some((source) => source === value);
}

function hostOfReferrer(): string | null {
  try {
    return document.referrer ? new URL(document.referrer).host : null;
  } catch {
    return null;
  }
}

function utmSourceOfPage(): string | null {
  try {
    return new URLSearchParams(window.location.search).get('utm_source');
  } catch {
    return null;
  }
}

export function getSessionVisitorSource(): HajjVisitorSource {
  const stored = readStoredValue('session', SESSION_SOURCE_KEY);
  if (isVisitorSource(stored)) {
    return stored;
  }
  const source = classifyVisitorSource({
    utmSource: utmSourceOfPage(),
    referrerHost: hostOfReferrer(),
    ownHosts: [window.location.host],
  });
  writeStoredValue('session', SESSION_SOURCE_KEY, source);
  return source;
}
