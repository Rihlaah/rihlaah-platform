import { z } from 'zod';

// Card #819: the bodies of the account endpoints of the site API. Strict, like every other site
// body. The limits are those of the edge functions behind them; what a value means is decided there.

const MAX_TOKEN_LENGTH = 512;
const MAX_PASSWORD_LENGTH = 1024;
const MAX_EMAIL_LENGTH = 1024;
const MAX_CAPTCHA_TOKEN_LENGTH = 2048;
const MAX_LOCALE_LENGTH = 35;

const token = z.string().min(1).max(MAX_TOKEN_LENGTH);
const password = z.string().min(1).max(MAX_PASSWORD_LENGTH);
const captchaToken = z.string().max(MAX_CAPTCHA_TOKEN_LENGTH).optional();

export const siteAccountForgotSchema = z.strictObject({
  email: z.string().min(1).max(MAX_EMAIL_LENGTH),
  captcha_token: captchaToken,
  locale: z.string().max(MAX_LOCALE_LENGTH).optional(),
});

export const siteAccountTokenSchema = z.strictObject({ token });

export const siteAccountPasswordSchema = z.strictObject({ token, password });

export const siteAccountResendSchema = z.strictObject({ token, captcha_token: captchaToken });

export const siteAccountEmailChangeSchema = z.strictObject({
  token,
  purpose: z.enum(['confirm', 'undo']),
});
