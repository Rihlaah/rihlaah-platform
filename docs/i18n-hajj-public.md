# The public Hajj page in three languages

Card #703. General rules and the request-language chain are in `docs/i18n.md`; this page covers only the public
Hajj page (`/hadj/<org>/<season>`), its API (`/api/public/hajj/<org>/<season>/...`) and the photo tool.

## 1. Who gets which page

| Organisation | Page | Language |
| --- | --- | --- |
| Own Hajj skin: checkout template `celebrity-holidays-hajj` (the legacy keys `celebrity-holidays-hadj` and `demo-travel` are normalised to it) | the template's own components | Dutch only, `lang="nl"`, `dir="ltr"`, no language switcher, whatever the cookie or browser says |
| Everything else: no template, `basic`, `demo-travels` (with an s: not the legacy `demo-travel`), an unknown key | the generic page | cookie, then browser, then organisation default (signed out), then English; switcher in the header; `<html lang dir>`; Arabic is right-to-left |

The single rule is `rendersCustomHajjTemplate` (`src/lib/utils/checkout-templates.ts`). It is read in three places
that must agree:

- **Request language** (`readPublicPageLocaleFacts`, `src/lib/i18n/server/public-page-locale.ts`): a `hajj-page`
  context forces Dutch for an own-skin organisation. The context is set by the proxy from the path (`/hadj/...`).
- **Public API** (`hajjApiLanguage`, `src/lib/services/hajj-registration/hajj-api-language.ts`): the route path names
  the organisation, so the answer does not depend on a `Referer` that a partner proxy may drop. An unreadable
  organisation answers Dutch.
- **Season view** (`buildPublicHajjSeasonView`): an own-skin organisation is forced to Dutch again here, so a caller
  that passes another language cannot translate its stored content.

`tests/unit/lib/i18n/hajj-custom-template-entry-points.test.ts` walks every entry point (page, sub-page, old month
redirect, branded 404, the organisation's own domain, registration, draft and upload calls).
`tests/api/public/hajj-api-language.test.ts` checks the answers of the four API routes in the three languages and for
an own skin.

## 2. Where the texts live

All texts of this area are one group, `hajj.public`, the last key of `src/lib/i18n/messages/{nl,en,ar}/hajj.json`:

| Subgroup | Used by |
| --- | --- |
| `shell`, `landing` | header, footer, hero, FAQ, help, registration notice |
| `defaults` (`content`, `steps.<key>`, `specs`, `names`) | the default season texts, see 3 |
| `registration`, `validation`, `api` | the form of guide step 1, zod messages, API answers |
| `guide` | guide, steps, drawer, "Waar bent u nu?" |
| `photo`, `devicePhotos`, `nusuk` | photo tool, photos per person, Nusuk refusals |

Components read them with `useHajjCopy()` / `<HajjText id>` (`src/components/hajj/shell/HajjCopy.tsx`); server code
with `getTranslations` or `translatorFor(locale, 'hajj.public')`. Placeholders are ICU: `{name}`, `{count}`, plurals
(Arabic has all six forms).

### Celebrity voice (informal Dutch)

The own skin speaks informal "je" Dutch for the shared form, guide and photo-tool controls. Those texts are not in
the catalog: `src/lib/hajj/informal-copy.ts` maps a catalog key to its informal Dutch text. `useHajjCopy` uses it only
when the provider is informal **and** the locale is `nl`; every other case reads the catalog. Add a key there only
when the Celebrity site had a different text than the formal one.

## 3. Default season texts

A season without its own texts shows the defaults (hero, trust block, prices, 11 steps). They are catalog keys under
`hajj.public.defaults`, chosen by the language of the request (`SeasonLanguage = { locale, translate }`).

- The structure of a step (key, phase, place, Nusuk label, call-to-action target) stays in code
  (`default-season-steps.ts`); only the texts are catalog keys. List lengths come from the nl catalog.
- `{orgName}`, `{seasonLabel}`, `{dates}`, `{partnerNames}` are filled by `interpolateText`, also in stored content.
  The organisation and season names are isolated with `isolateLeftToRight`, so Latin names stay in order in Arabic.
- Month names of the season label follow the visitor's language (`seasonDisplayLabel`).
- The Dutch output is byte-identical to before the card: `tests/unit/lib/services/hajj/default-season-text-languages.test.ts`
  and `build-public-season-view.test.ts` compare it.

## 4. What stays as the organisation wrote it

Never translated: season name, package names and descriptions, price lists, FAQ, terms, contacts, the typed intro and
step texts of a season that has its own content, WhatsApp prefilled texts (`hajj-step-text.ts`: they go to the
organisation), names and the brand. Typed multi-word text gets `dir="auto"`; e-mail, phone, passport number and
codes get `dir="ltr"`.

The Nusuk button names inside step texts (`[[Start Registration]]`, `[[Upload your Documents]]`, `E-wallet`) are
verbatim English on every language: they are what the visitor sees in Nusuk.

## 5. Right to left

- Logical Tailwind utilities (`ms-`, `ps-`, `start-`, `text-start`, `border-s`) and `gap` instead of `space-x-*`.
  Celebrity-only classes (`[[data-hajj-skin=celebrity]_&]:...`) stay physical: that skin is always Dutch left to right.
- Exceptions on purpose: the corner handles and overlay of the passport crop and the crop image positions are tied
  to the corners of a photo, which is never mirrored; the arrow pad of the pasfoto crop is `dir="ltr"` because its
  arrows mean "photo to the left/right of the screen"; the honeypot uses `-start-[10000px]` so it does not widen an
  Arabic page.
- Text arrows in buttons are catalog text (`← Vorige` / Arabic `→ السابق`), so the button name stays the same
  in Dutch and points the right way in Arabic.
- Pixel sizes, file sizes, file names and organisation names go through `isolateLeftToRight` before they enter an
  Arabic sentence.

## 6. The photo tool

The tool runs in the browser. Its refusals are Dutch constants (`nusuk-photo-rules.ts`) that the server validator and
the tests compare with; a screen shows them through `translateNusukMessage` (`nusuk-messages.ts`), a text that is not
one of them passes through unchanged. The review line is `describePhotoResult(kind, result, { locale, translate })`:
Dutch `1,25 MB`, English `1.25 MB`, Arabic with Arabic unit words and Western digits. File names
(`nusuk-pasfoto.png`, `nusuk-paspoort-medereiziger-1.jpg`) are technical and stay as they are.

## 7. Tracking does not change

`HajjClickTracker`, `HajjViewTracker`, GA4, Meta and PostHog events keep their names and properties in every
language. `tests/ui/hajj/landing/HajjLandingLanguages.test.tsx` (landing), `tests/ui/hajj/guide/HajjGuideLanguages.test.tsx`
(steps) and `tests/ui/hajj/registration/HajjRegistrationFormLanguages.test.tsx` (the registration send) compare the
payloads in nl, en and ar.

## 8. Adding or changing a text

1. Add the key to `hajj.public` in nl, en and ar (same keys, same ICU argument names; the catalog tests check this).
2. Arabic: Modern Standard Arabic, formal, no diacritics, Western digits, a verbal noun or "يرجى + مصدر" instead of a
   bare imperative that needs a shadda.
3. English: sentence case; "organizer" for the role, "organisation" for the company.
4. A Celebrity-specific wording goes in `informal-copy.ts`, never in the catalog.
5. Run `pnpm vitest run tests/unit/lib/i18n tests/ui/hajj`.
