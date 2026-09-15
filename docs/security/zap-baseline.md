# OWASP ZAP baseline — alert triage

The DAST jobs in `.github/workflows/ci-develop.yml` and `ci-staging.yml` run
`zaproxy/action-baseline` against the test and staging deployments after every
merge and file the result as a GitHub issue ("ZAP Baseline Scan — …").
This page records what each recurring alert means for this app and what was
decided, so the next reader does not re-investigate from scratch.

Rule dispositions live in `.zap/rules.tsv` (`IGNORE` / `WARN` / `FAIL`).
Only informational alerts are ignored; anything security-relevant stays visible.

## Fixed in `next.config.ts`

| Rule | Alert | Fix |
| --- | --- | --- |
| 90004 | Cross-Origin-Opener-Policy missing | `Cross-Origin-Opener-Policy: same-origin` on every response. The two `window.open` callers (invoice page, `SecureDocumentViewButton`) open same-origin `blob:` URLs, which stay in the opener's browsing-context group, so they keep working. |
| 90004 | Cross-Origin-Embedder-Policy missing | `Cross-Origin-Embedder-Policy: credentialless`. ZAP accepts `credentialless` and `require-corp`; `require-corp` was rejected because Supabase storage images and the GA/GTM scripts send no `Cross-Origin-Resource-Policy` and would be blocked. `credentialless` only strips credentials from those no-cors loads. Verified in Chromium: cross-origin images without CORP load, `window.open` on a blob PDF returns a handle and the PDF renders. |
| 10098 | Cross-Domain Misconfiguration (`Access-Control-Allow-Origin: *`) | Vercel adds the wildcard to prerendered pages and `/_next/static` output. Nothing consumes this app cross-origin (the partner proxies forward `/_next` on their own host, the website talks to Supabase directly), so the header is pinned to the requesting host via a `has: host` rule. `headers()` can set but not remove a header. |

## Ignored (informational, no action)

| Rule | Alert | Why it is noise here |
| --- | --- | --- |
| 10015 | Re-examine Cache-control Directives | Flags `public, max-age=0, must-revalidate` on `/login` and `/forgot-password`. Those are prerendered public pages with no user data; dynamic (authenticated) pages already get `private, no-cache, no-store` from Next.js. |
| 10049 | Storable and Cacheable / Storable but Non-Cacheable Content | Hashed `/_next/static` assets are `immutable` on purpose; HTML documents are `max-age=0`. Both are the intended split. |
| 10050 | Retrieved from Cache | The `Age` header comes from Vercel's CDN serving the hashed static assets. Expected. |

## Fixed by the nonce-based CSP

Alert 10055 (`script-src` / `style-src` include `'unsafe-inline'`) is resolved by
moving the policy out of `next.config.ts` and into `src/middleware.ts`, which
mints a fresh nonce per request. `next.config.ts` can only emit one fixed header
for every response, which is why `'unsafe-inline'` was unavoidable there.

ZAP's check is satisfied by the nonce alone. In the scanner's CSP parser a
directive only "allows all inline" when it has no nonce **and** no hash (and, for
scripts, no `'strict-dynamic'`), so adding the nonce clears both alerts.

What this costs and why it is acceptable here:

- **Every HTML route now renders dynamically.** A nonce only exists per request,
  so a prerendered page would ship inline scripts whose nonce no longer matches
  the policy — a blank page. `src/app/layout.tsx` calls `connection()` to force
  it. The build's static count drops from 34 routes to 2, and the 2 that remain
  are the icon images, not HTML.
- **The traffic that matters was already dynamic.** The public booking page
  `/book/[orgSlug]/[tripSlug]` is server-rendered on demand today, so the usual
  "nonces break CDN caching" objection does not apply to it. The routes that did
  change are the auth pages and the dashboard shells, which are behind a login
  and were never cached for anonymous visitors.
- **No `'strict-dynamic'`.** It would make browsers ignore the host allowlist,
  which still has to load gtag.js and the Vercel toolbar. The nonce on its own
  is what ZAP checks, and it keeps those working.

### Inline styles

Two directives split the work that `style-src` used to do alone:

- `style-src 'self' 'nonce-…'` governs `<style>` elements. This is the directive
  ZAP reads (it resolves `style-src-elem`, which falls back to `style-src`).
- `style-src-attr 'unsafe-inline'` allows inline `style` attributes, which React
  writes for every `style={{ … }}` prop and which **cannot** carry a nonce. ZAP
  does not inspect this directive. It is a CSS-injection surface, never script
  execution, and there is no way to render the booking templates without it.

Sonner is the one library that injects a `<style>` element from JavaScript with
no nonce hook (2.0.8 is the latest release and has no such option). It is allowed
by two SHA-256 hashes instead. `src/app/globals.css` also imports the same
stylesheet from the package, so if a sonner upgrade changes that hash the toasts
stay styled and the only symptom is the CSP violation reappearing in the console.

Regression cover lives in `tests/unit/lib/security/content-security-policy.test.ts`,
which asserts that neither `script-src` nor `style-src` ever carries
`'unsafe-inline'` again.
