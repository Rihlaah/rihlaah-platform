// Card #690: the captcha is on only when a site key is configured for this
// build. Without it every form behaves exactly as before.

export function turnstileSiteKey(): string | null {
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  return key ? key : null;
}
