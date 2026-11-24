import { buildCommonEventParams, type CommonEventParams } from './booking-event-values';

/** Browser wrapper around buildCommonEventParams; empty outside the browser. */
export function readCommonEventParams(): Partial<CommonEventParams> {
  if (typeof window === 'undefined') {
    return {};
  }
  return buildCommonEventParams({
    title: document.title,
    host: window.location.host,
    pathname: window.location.pathname,
  });
}
