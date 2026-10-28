# Custom booking domains

**Card:** [#184 Proxy/custom domain for public booking page](https://trello.com/c/CqIjI7v6)

An organization can serve the public booking flow from a domain it owns, so its
customers never see they left the organization's site:

```
https://product.celebrityhajj.nl/umrah-september-2026
    → renders /book/celebrityhajj/umrah-september-2026
```

There is no proxy. The domain is attached directly to this Vercel project, so
the request arrives with `Host: product.celebrityhajj.nl` and everything —
Server Actions, `/_next`, images, CSP, Stripe return URLs — is same-origin.

## Adding an organization

1. **Their DNS:** `CNAME product → cname.vercel-dns.com`.
   On Cloudflare set the record to **DNS only (grey cloud)** — proxying it puts
   Cloudflare's TLS in front of Vercel's and domain verification fails.
2. **Our Vercel project:** attach the domain to `rihlaah-platform`.
3. **`BOOKING_CUSTOM_DOMAINS`** — append `<host>=<orgSlug>`:
   ```
   BOOKING_CUSTOM_DOMAINS="product.demotravel.nl=umrah-travel,product.celebrityhajj.nl=celebrityhajj"
   ```
   Server-side only, read at request time in `src/lib/utils/booking-domain-utils.ts`.
   Unregistered hosts are ignored entirely — the variable is the allowlist, which
   is what keeps `bookingBaseUrlFor` from returning an attacker-chosen origin.
4. Redeploy so the new value is live, then walk the checklist below.

The same allowlist feeds `experimental.serverActions.allowedOrigins` in
`next.config.ts` (via `bookingServerActionOrigins()`). Next.js rejects a Server
Action whose `origin` header does not match the forwarded host it sees and
answers **500** — so a domain that reaches us through anything other than a
direct Vercel attachment (an organization's own reverse proxy, for example)
needs to be registered before its booking page works. That value is read at
**build** time, which is why step 4's redeploy is not optional.

⚠️ If the organization's apex sends `Strict-Transport-Security` with
`includeSubDomains` (celebrityhajj.nl does), any browser that has visited the
main site will refuse the subdomain over plain HTTP **and** refuse to click
through a certificate warning. The Vercel certificate must be issued and green
before the first visitor is sent there.

## URL shapes

The organization is implied by the host, so the bare trip slug is canonical.
`middleware.ts` resolves all of this before any auth code runs.

| Request | Result |
|---|---|
| `/<tripSlug>` | rewrite → `/book/<org>/<tripSlug>` (canonical) |
| `/<org>/<tripSlug>` | 308 → `/<tripSlug>` |
| `/book/<org>/<tripSlug>` | 308 → `/<tripSlug>` |
| `/booking/*`, `/pay/*`, `/api/booking/*`, `/api/public/*`, `/api/health`, `/_next/*`, `/favicon.ico` | served as-is |
| another organization's slug | 404 |
| anything else (`/`, `/login`, `/dashboard/*`) | 404 |

The last two rows are deliberate. Serving another org from this domain would
leak their trips onto a customer's site, and the booking-apex behaviour of
redirecting unknown paths to `app.rihlaah.com` would both expose our hostname
and look broken on a domain we do not own.

## Verifying a new domain

- [ ] `/<tripSlug>` renders the booking page
- [ ] `/<org>/<tripSlug>` and `/book/<org>/<tripSlug>` both 308 onto `/<tripSlug>`
- [ ] A different org's slug returns 404
- [ ] Discount code validates (Server Action, same-origin — no 500)
- [ ] **Pay end-to-end.** Stripe must return to
      `https://<custom domain>/booking/success?...`, not to `app.rihlaah.com`.
      This is what `bookingBaseUrlFor` fixes; it is the one failure that only
      shows up at the conversion moment.

## Known gaps

- `buildBookingUrl()` still emits `book.rihlaah.com` links. Its only caller is a
  client component, where the server-side registry is not readable, so the
  organizer dashboard's share link needs a separate mechanism (a
  `NEXT_PUBLIC_` mirror or passing the domain down as a prop).
- The registry is an environment variable. Move it to
  `organization_booking_settings` once more than a handful of organizations use
  it, so adding one stops requiring a redeploy.
