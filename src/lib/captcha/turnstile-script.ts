// Card #690: loads Cloudflare's api.js on demand (explicit render), once.
// A failed load is forgotten, so the retry button can try again; nothing here
// retries by itself, so a blocked script never loops.

export const TURNSTILE_SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export interface TurnstileRenderOptions {
  sitekey: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
  'timeout-callback': () => void;
}

export interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let pendingLoad: Promise<TurnstileApi> | null = null;

function injectScript(): Promise<TurnstileApi> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('no api'));
    script.onerror = () => {
      script.remove();
      reject(new Error('turnstile script blocked'));
    };
    document.head.appendChild(script);
  });
}

export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  pendingLoad ??= injectScript().catch((error: unknown) => {
    pendingLoad = null;
    throw error;
  });
  return pendingLoad;
}
