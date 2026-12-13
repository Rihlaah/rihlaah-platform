// Card #703: the shape every translator shares: next-intl's useTranslations
// and getTranslations, and translatorFor for routes, services and e-mails.
// Plain services take one of these instead of importing next-intl.
export type Translate = (key: string, values?: Record<string, string | number>) => string;
