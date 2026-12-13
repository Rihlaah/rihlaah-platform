// Card #690: the one place that adds the Turnstile token to a request body.
// No token (widget off, or not asked yet) leaves the body exactly as it was.

export function withCaptchaToken<T extends Record<string, unknown>>(
  body: T,
  captchaToken: string | null | undefined,
): T & { captcha_token?: string } {
  return captchaToken ? { ...body, captcha_token: captchaToken } : body;
}
