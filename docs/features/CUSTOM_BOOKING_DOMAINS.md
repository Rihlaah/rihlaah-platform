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

## Where the domains come from

Card #807. A booking host is registered in one of two places:

1. **The database (normal way):** "Boekingsdomein" (`sites.booking_host`) on the
   organization's site in the admin panel. The platform reads the whole list with
   `site_booking_hosts()` (service role only) through
   `src/lib/services/booking/booking-domain-loader.ts`.
2. **`BOOKING_CUSTOM_DOMAINS` (fallback):** `<host>=<orgSlug>` pairs,
   comma-separated. It is merged into the database list; for the same host the
   database wins.

```
BOOKING_CUSTOM_DOMAINS="product.demotravel.nl=demo-travel,product.celebrityhajj.nl=celebrityhajj"
```

A host that is in neither is not a booking host. Together they are the
allowlist, which is what keeps `bookingBaseUrlFor` from returning an
attacker-chosen origin.

### Loading and caching

- The list is kept in memory per server instance for **60 seconds**, so a change
  in the admin panel is live within about a minute, without a redeploy.
- When a read fails (or takes longer than 3 seconds) the last good list stays in
  use and the read is retried after 5 seconds. A new instance that cannot read
  the database has only the environment entries.
- A backend without the function yet counts as an empty database list.
- The helpers in `booking-domain-utils.ts` are synchronous: the proxy and every
  server entry point that uses them await `ensureBookingDomainsLoaded()` first.
  A new entry point has to do the same.

**Removing a domain:** clear it in the admin panel **and** remove it from
`BOOKING_CUSTOM_DOMAINS` (then redeploy). While the variable still names the
host, it stays a booking host.

## Adding an organization

Manual steps, not done by the admin panel:

1. **Their DNS:** `CNAME product → cname.vercel-dns.com`.
   On Cloudflare set the record to **DNS only (grey cloud)** — proxying it puts
   Cloudflare's TLS in front of Vercel's and domain verification fails.
2. **Our Vercel project:** attach the domain to `rihlaah-platform`.

Then set "Boekingsdomein" on the site in the admin panel and walk the checklist
below.

**Documented gap:** `experimental.serverActions.allowedOrigins` in
`next.config.ts` (via `bookingServerActionOrigins()`) is built from
`BOOKING_CUSTOM_DOMAINS` only, at **build** time. Next.js rejects a Server Action
whose `origin` header does not match the forwarded host it sees and answers
**500**. A domain attached directly to Vercel is not affected. A domain that
reaches us through anything else (an organization's own reverse proxy, for
example) must also be in the variable, followed by a redeploy.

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
- Server Action origins still come from the environment variable (see above).
