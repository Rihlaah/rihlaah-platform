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

## Accepted for now — follow-up needed

| Rule | Alert | Status |
| --- | --- | --- |
| 10055 | CSP: `script-src` includes `unsafe-inline` | Next.js emits inline bootstrap scripts (`self.__next_f.push`) and the GA init in `OrgAnalytics.tsx` is inline. Dropping `unsafe-inline` needs a per-request nonce set in `src/middleware.ts` plus `'strict-dynamic'`, and every route must render dynamically (prerendered pages such as `/login` cannot carry a nonce). That is a rendering-model change for the whole app, not a header tweak — track it as its own card. |
| 10055 | CSP: `style-src` includes `unsafe-inline` | Radix/shadcn, `next/image` and the booking templates rely on server-rendered `style` attributes, which a nonce cannot cover. Industry norm for Next.js apps is to keep `'unsafe-inline'` on `style-src`; revisit together with the script-src nonce work. |

Both 10055 alerts are intentionally left at ZAP's default `WARN` so they stay
visible in every scan until the nonce work lands.
