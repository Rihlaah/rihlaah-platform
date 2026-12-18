// Card #757: a trip can carry one YouTube link, stored as `video_url` in its modal config
// (trip_booking_settings.modal_config_override, trip level only). It is always saved as the
// normalised watch url; a stored value that does not parse counts as no video, so an
// unparsed value never reaches an iframe `src`.

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const NOCOOKIE_HOSTS = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com']);
const SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be']);
const EMBED_PARAMETERS = 'autoplay=1&mute=1&controls=1&fs=1';

function parsedUrlOf(input: string): URL | null {
  const trimmed = input.trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

function validId(candidate: string | null | undefined): string | null {
  return candidate && YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
}

function idAfterPrefix(pathname: string, prefix: string): string | null {
  return pathname.startsWith(prefix) ? validId(pathname.slice(prefix.length)) : null;
}

function idOfYoutubeHost(url: URL): string | null {
  if (url.pathname === '/watch') {
    return validId(url.searchParams.get('v'));
  }
  return idAfterPrefix(url.pathname, '/shorts/') ?? idAfterPrefix(url.pathname, '/embed/');
}

/** The 11-character video id of a YouTube link in any accepted form; null for anything else. */
export function youtubeIdOf(input: unknown): string | null {
  if (typeof input !== 'string' || input.trim() === '') {
    return null;
  }
  const url = parsedUrlOf(input);
  if (!url) {
    return null;
  }
  if (YOUTUBE_HOSTS.has(url.hostname)) {
    return idOfYoutubeHost(url);
  }
  if (NOCOOKIE_HOSTS.has(url.hostname)) {
    return idAfterPrefix(url.pathname, '/embed/');
  }
  return SHORT_HOSTS.has(url.hostname) ? idAfterPrefix(url.pathname, '/') : null;
}

/** `https://www.youtube.com/watch?v=<id>` for an accepted link, else null. */
export function normalisedVideoUrl(input: unknown): string | null {
  const id = youtubeIdOf(input);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

/** The player frame address of a video id. */
export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube.com/embed/${id}?${EMBED_PARAMETERS}`;
}

/** The trip's video link (normalised) from its modal config; null when absent or unusable. */
export function readVideoUrl(config: unknown): string | null {
  if (typeof config !== 'object' || config === null || Array.isArray(config)) {
    return null;
  }
  return normalisedVideoUrl((config as Record<string, unknown>).video_url);
}

/**
 * A copy of the config holding this video link. An empty input removes the key; a refused
 * input leaves the config as it is (callers validate first and show the message).
 */
export function withVideoUrl(config: unknown, input: string): Record<string, unknown> {
  const record =
    typeof config === 'object' && config !== null && !Array.isArray(config)
      ? (config as Record<string, unknown>)
      : {};
  if (input.trim() === '') {
    const { video_url: _removed, ...rest } = record;
    return rest;
  }
  const normalised = normalisedVideoUrl(input);
  return normalised ? { ...record, video_url: normalised } : record;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** 'invalid' when the link being edited is filled in but is not an accepted YouTube link. */
export function findVideoUrlProblem(config: unknown): 'invalid' | null {
  const input = recordOf(config)?.video_url;
  if (typeof input !== 'string' || input.trim() === '') {
    return null;
  }
  return normalisedVideoUrl(input) ? null : 'invalid';
}

/** A save payload whose dialog config holds the normalised link, or no link when it was emptied. */
export function withSavedVideoUrl<T extends object>(payload: T): T {
  const config = recordOf((payload as { modal_config_override?: unknown }).modal_config_override);
  if (!config || !('video_url' in config)) {
    return payload;
  }
  // An unparsed value is dropped, never stored (the dashboard refuses it before it gets here).
  const normalised = normalisedVideoUrl(config.video_url);
  const { video_url: _previous, ...rest } = config;
  return {
    ...payload,
    modal_config_override: normalised ? { ...rest, video_url: normalised } : rest,
  };
}

/** A copy of the config holding the text as typed in the dashboard; it is checked and normalised on save. */
export function withVideoDraft(config: unknown, text: string): Record<string, unknown> {
  return { ...(recordOf(config) ?? {}), video_url: text };
}
