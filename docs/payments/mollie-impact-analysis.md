# Mollie Impact Analysis — Adding Mollie as a Second Payment Provider

**Trello card:** [#106 — Impact-analyse Mollie naast Stripe](https://trello.com/c/1roiUAS7)
**Date:** 2026-07-17
**Status:** Analysis & plan only — no payment code has been changed.
**Repos in scope:** `rihlaah-platform`, `rihlaah-backend`

This document supersedes the two card attachments (`analysis-payments.md`,
`mollie-implementation-plan.md`) where the code contradicts them. The three
design decisions locked in on the card are **kept**: additive-only DB
migration, a separate `webhook-mollie` endpoint, and separate (non-generic)
provider onboarding routes. Every deviation from the attachments is flagged
in §3.

Stakeholder decisions taken during this analysis (2026-07-17):

1. **Fee model:** organizations connect their **own Mollie account via an
   org-level API key**. No Mollie Connect/OAuth, no split payments. The
   platform commission on Mollie payments is **not withheld at charge time**
   — it is invoiced separately via the existing B2B invoicing flow
   (`organization_invoice_payments` / subscription fees).
2. **v1 scope: minimal pilot.** Admin-set provider flag per organization; no
   self-service onboarding or provider-selection UX. Target: one pilot
   organization (Celebrity Hajj) live on Mollie.
3. **Attachment authority:** keep the locked design choices, correct the
   integration map to the real call sites.
4. Four latent issues found during analysis are raised as separate follow-up
   cards (§8) — they are **not** in scope for the Mollie work.

---

## 1. Verified map of the current Stripe integration

Everything below was verified against the code in this workspace (not taken
from the attachments). File references are exact.

### 1.1 Checkout — three implementations, two of them live

| # | Implementation | Status | Fee | Writes `booking_payments` at initiation? |
|---|---|---|---|---|
| 1 | `rihlaah-backend/supabase/functions/payment-checkout/index.ts` | **LIVE** — called by the public pay page (`rihlaah-platform/src/app/(public)/pay/[id]/PaymentClient.tsx:17`) for organizer-issued payment links | per-org `application_fee_percentage` via `_shared/stripe/stripeFees.ts` | updates the existing row (`stripe_checkout_session_id`, `stripe_status='initiated'`) |
| 2 | `rihlaah-platform/src/lib/services/booking/booking-checkout-service.ts` via `src/app/api/booking/[bookingId]/checkout/route.ts` | **LIVE** — called by the public booking flow (`TabNavigation.tsx:766`, `MobileBookingView.tsx:597`) | **hardcoded `0`** (line 14) | **no** — only a completion token; the webhook reconciles purely from session metadata |
| 3 | `rihlaah-backend/supabase/functions/booking-checkout/index.ts` | **no caller found** in platform or mobile — presumed legacy/dead | per-org percentage | yes, via `rpc_initiate_booking_checkout` |

Additionally `rihlaah-platform/src/lib/services/payment/checkout-service.ts`
is confirmed dead code (zero importers).

Shared characteristics of all live paths:

- `stripe.checkout.sessions.create` only — no PaymentIntents/Invoices
  directly, **no Stripe Elements, no publishable key in the browser**. The
  UX contract is: client fetches an endpoint, receives `{ url }`, does
  `window.location.href = url`. Any second provider only has to satisfy this
  redirect contract — a major simplifier.
- **Direct Charges**: every session is created with
  `{ stripeAccount: organizations.stripe_account_id }`; the platform fee (when
  not zeroed) is withheld via `payment_intent_data.application_fee_amount`.
- Currency hardcoded EUR everywhere; payment methods limited to
  `card` / `ideal` / `bancontact`, mapped from `bookings.payment_provider`
  (which stores the *method*, not the PSP — see naming collision in §3).
- The Flutter mobile app contains no payment code at all.

### 1.2 Webhooks

- Exactly **one** endpoint in the whole stack:
  `rihlaah-backend/supabase/functions/webhook-stripe/index.ts`
  (`verify_jwt = false`; signature check via `stripe-signature` header +
  `STRIPE_WEBHOOK_SECRET`, `constructEventAsync`).
- Events actually handled: `checkout.session.completed` (→
  `rpc_process_checkout_session_completed`, then a synchronous HTTP call back
  into the platform to send the confirmation/receipt email — failures throw so
  Stripe retries) and `payment_intent.payment_failed` (→
  `rpc_process_payment_failed`; its customer email is a `console.log` stub).
  `charge.refunded` and `charge.dispute.created` are TODO stubs.
- Idempotency: `stripe_event_log` is checked for every event, but **only the
  `payment_intent.payment_failed` handler ever writes to it**. The success
  path's idempotency rests entirely on the RPC's internal "already paid"
  guard.
- Handler branching depends on an **undocumented metadata contract**:
  `session.metadata.payment_id` present → payment-link receipt flow;
  absent → initial-booking confirmation flow. A second provider must
  replicate this convention exactly.
- Endpoint registration + signing secret are fully manual per environment
  (Stripe Dashboard + Supabase secrets); no IaC.
- Platform `middleware.ts:7` whitelists a phantom `/api/webhooks` prefix; no
  such route exists.

### 1.3 Refunds / cancellations

- Single refund call site: `stripe.refunds.create` in
  `rihlaah-backend/supabase/functions/cancel-booking/index.ts:330`, inside a
  waterfall that drains the requested refund across the booking's payments
  (Stripe first, then cash, LIFO), issued with `{ stripeAccount }`.
- Organizer-only, only via booking cancellation
  (`CancelBookingModal.tsx`); full / partial / none, no policy engine
  (`cancellationFee = totalPaid - refundAmount`).
- **Stripe-vs-cash discrimination is `stripe_payment_intent_id.startsWith("pi_")`**
  (six call sites in `cancel-booking/index.ts`). A Mollie payment id
  (`tr_...`) would silently fall into the "cash" branch — no API refund would
  be issued. This must be replaced by a provider-column check.
- Credit notes exist (`rpc_create_invoice`, `type='credit_note'`, per-org
  sequential numbering); PDF generation is client-side jsPDF
  (screenshot-to-PDF), never persisted. Credit-note failures are swallowed.
- Because `charge.refunded` is unhandled, refund state is written
  optimistically when the API call returns; refunds issued in the Stripe
  Dashboard never reach the DB. There is no reconciliation pattern to copy
  for Mollie — it must be designed (or the same optimistic model accepted).

### 1.4 Stripe Connect & payouts

- Standard accounts; two parallel onboarding paths in the platform (OAuth
  `stripe.oauth.token` and platform-created account + Account Link), both
  writing only `organizations.stripe_account_id`.
- `charges_enabled` / `payouts_enabled` / `requirements` are **never
  persisted or re-checked**; the "Klaar voor boeking" badge means only "an
  account id exists".
- **There is no payout code anywhere** — money reaches organizers via
  Stripe's own automatic payout schedule on their connected account. Nothing
  to port: under the decided Mollie model, payouts are equally automatic
  (Mollie settles to the organization's own bank account).
- No Connect lifecycle webhooks, no admin tooling for account state.

### 1.5 Database (current shape, post-rename)

The `organisaties → organizations` rename landed in migration
`20260506000001_standardize_to_american_english.sql` (some stragglers remain:
`organization_subscriptions.organisatie_id`, Dutch status values).

Payment-relevant columns:

- `organizations`: `stripe_account_id` (text), `application_fee_percentage`
  (numeric, no default), `iban`.
- `booking_payments`: `stripe_payment_intent_id`, `stripe_checkout_session_id`,
  `stripe_charge_id`, `stripe_status` (all Stripe-named); provider-agnostic:
  `amount` (negative = refund), `currency` (CHECK EUR/USD/GBP), `payment_type`
  (`full|deposit|remainder|refund`), `payment_provider` (free-form **method**
  label: `ideal`, `cash`, `contant`, `imported`, …), `payment_link`,
  `application_fee_amount`.
- `bookings`: `payment_status` CHECK
  (`unpaid|awaiting_payment|paid|deposit_paid|failed|refunded`) — already
  provider-agnostic; `payment_provider` (again: *method*, not PSP).
- `stripe_event_log`: `id` (PK = Stripe event id), `booking_id`,
  `event_type`, timestamps.
- `organization_booking_settings.payment_providers_default` (jsonb): enabled
  payment **methods** per org.
- B2B invoicing already exists: `organization_invoice_payments` (monthly,
  `open|paid`), `organization_subscriptions` (+ `bookings.total_fee`) — this
  is the vehicle for the decided commission model.
- All payment mutations flow through `SECURITY DEFINER` RPCs
  (`rpc_initiate_booking_checkout`, `rpc_process_checkout_session_completed`,
  `rpc_process_payment_failed`, `rpc_create_organizer_payment`,
  `rpc_create_invoice`); the RPCs' *parameter names* are Stripe-specific but
  the status vocabulary they write is provider-agnostic.

### 1.6 Environment variables / secrets

| Name | Where | Role |
|---|---|---|
| `STRIPE_SECRET_KEY` | platform (`booking-checkout-service.ts`, `stripe-connect-service.ts`) + backend (`_shared/stripe/stripeClient.ts`) | API auth |
| `STRIPE_WEBHOOK_SECRET` | backend `webhook-stripe` | signature verification |
| `MOLLI-TEST` | platform `.env` (AGENT_2), **name is malformed** | unused Mollie test key |

`MOLLI-TEST` cannot even be referenced as `process.env.MOLLI-TEST` (hyphen);
it is also missing from `.env.example`. **Proposal: rename to
`MOLLIE_API_KEY_TEST`** (and later `MOLLIE_API_KEY_LIVE` if a platform-level
key is ever needed). Values are never committed anywhere; per the decided
model, *production* Mollie keys are per-organization and live encrypted in
the database, not in env files. No payment secrets are referenced in any
GitHub workflow; the deploy pipeline never provisions function secrets
(manual, per environment).

Version drift worth knowing: backend pins `stripe@14.21.0` / API
`2023-10-16`; platform pins `stripe@^22.3.0` / API `2026-06-24.dahlia`.

---

## 2. What Mollie changes, touchpoint by touchpoint

Under the decided model (org API key, commission by invoice, minimal pilot):

| Touchpoint | Stripe today | Mollie equivalent | Work |
|---|---|---|---|
| Auth | one platform `STRIPE_SECRET_KEY` + `stripeAccount` header per call | **per-organization API key** (Mollie keys are profile-scoped; `test_…` keys are inherently test-mode) | key storage (encrypted) + `resolveProvider(org)` lookup |
| Checkout | `checkout.sessions.create` → hosted page → `{url}` redirect | `POST /v2/payments` → `_links.checkout.href` → same `{url}` redirect contract; `redirectUrl` (+ `cancelUrl`) | MollieProvider.createPayment; UI unchanged |
| Amounts | integer cents | **string decimal** (`{"currency":"EUR","value":"1499.00"}`) | shared conversion utils; rounding tests |
| Fee split | `application_fee_amount` withheld by Stripe | **none** (no Connect/split without partner approval) | commission via existing B2B invoicing; business process needed |
| Payment methods | `card` / `ideal` / `bancontact` | `creditcard` / `ideal` / `bancontact` | method-name mapping table per provider |
| Webhooks | signed payload, event types, retries | **unsigned ping with only the payment id**; truth is re-fetched from the API with the org's key; webhook URL is set **per payment** (no dashboard registration needed — simpler than Stripe). Verify current docs at build time: Mollie has been rolling out signed webhooks for its newer webhook-subscription API | new `webhook-mollie` edge function; fetch-back verification; new idempotency key (no event ids — dedupe on `payment_id + observed status`) |
| Status model | `checkout.session.completed`, `payment_intent.payment_failed`, … | payment statuses `open/pending/authorized/paid/canceled/expired/failed` on the fetched object | normalization map → existing `bookings.payment_status` vocabulary (already provider-agnostic) |
| Refunds | `refunds.create`, effectively synchronous, on connected account | `POST /v2/payments/{id}/refunds` with org key; **async** (`queued/pending/refunded`) and **can fail on insufficient org balance** | MollieProvider.createRefund + explicit error surfacing in cancel-booking |
| Connect onboarding | OAuth / Account Links | **not applicable** — "onboarding" = admin stores + validates the org's API key | minimal admin key-entry (no locked "onboarding routes" needed beyond this in v1) |
| Payouts | Stripe automatic payouts (no code today) | Mollie automatic settlement to the org's own bank (no code needed) | none |
| Disputes | unhandled today | unhandled (parity) | out of scope, as today |

**Normalized status mapping (target):**

| Internal (`bookings.payment_status`) | Stripe source | Mollie source |
|---|---|---|
| `awaiting_payment` | session created | `open` / `pending` |
| `paid` / `deposit_paid` | `checkout.session.completed` | `paid` |
| `failed` | `payment_intent.payment_failed` / session expired | `failed` / `expired` / `canceled` |
| `refunded` | (unhandled webhook; written by cancel-booking) | refund status `refunded` (written by cancel-booking; webhook reconciliation optional parity) |

---

## 3. Deviations from the card attachments

The attachments are directionally sound; these specifics are corrected or
superseded:

1. **Wrong central file.** The plan's Phase 2 migrates
   `booking-checkout/index.ts` — that edge function has **no caller** in
   platform or mobile. The real call sites are `payment-checkout/index.ts`
   (backend) and the platform route
   `/api/booking/[bookingId]/checkout` → `booking-checkout-service.ts`.
2. **Missed live path with fee 0.** The platform booking-flow checkout
   hardcodes `APPLICATION_FEE_PERCENTAGE = 0` and writes no
   `booking_payments` row at initiation. "Migrate call sites" must include
   it; separately it is raised as a follow-up card (§8.1).
3. **OAuth/token columns dropped.** Decision 1 (org API key) removes the
   need for `mollie_access_token`, `mollie_refresh_token`,
   `mollie_organization_id`, `mollie_onboarding_status` and the 60-minute
   token-refresh machinery from attachment §3.1/Phase 3. Replaced by one
   encrypted key reference (§4).
4. **Naming collision fixed.** `bookings.payment_provider` and
   `booking_payments.payment_provider` already exist and store the payment
   *method* (`ideal`, `cash`, …). The attachment's proposed
   `payment_provider = 'stripe'|'mollie'` columns would collide semantically.
   New columns are named **`payment_processor`** instead.
5. **Idempotency claim corrected.** `stripe_event_log` is only written on
   the failure path today (§1.2); the generalization in attachment §3.3
   (add a `provider` column, keep one table) stands, but Mollie needs a
   synthetic key (`mollie:{payment_id}:{status}`) because its classic
   webhooks carry no event id.
6. **`pi_` prefix coupling** (not in the attachments): cancel-booking's
   Stripe-vs-cash branching must move to the new `payment_processor` column
   or Mollie refunds silently no-op (§1.3).
7. **Kept as locked:** additive-only migration; separate `webhook-mollie`
   endpoint (Option A); Stripe onboarding routes untouched. "Separate Mollie
   onboarding routes" shrinks in v1 to a single admin key-entry surface.

---

## 4. Provider abstraction — design and recommendation

### Options considered

- **A. Interface-first (recommended, matches attachment §2/§6):** introduce
  `PaymentProvider` in `rihlaah-backend/supabase/functions/_shared/payments/`
  (`provider.ts`, `stripe-provider.ts`, `mollie-provider.ts`,
  `resolve-provider.ts`), wrap the existing `stripeClient.ts`/`stripeFees.ts`
  behind `StripeProvider` with zero behavior change, then implement
  `MollieProvider`. The platform's live booking route gets a thin mirror of
  the same interface in `src/lib/services/payments/` (the platform/backend
  duplication is pre-existing; consolidating it is out of scope — §8.1/§8.4).
- **B. Branch-per-call-site (`if provider === 'mollie'`)**: fastest to a demo,
  but multiplies the existing three-way duplication and makes the refund
  waterfall unmaintainable. Rejected.
- **C. Consolidate checkout paths first, then abstract:** cleanest end state,
  but touches the live booking flow before any Mollie value ships and
  couples this card to the fee-0 bug fix. Rejected for v1; revisit after the
  pilot.

### Interface (draft, per attachment §6 minus onboarding OAuth)

```typescript
interface PaymentProvider {
  createPayment(input: CreatePaymentInput): Promise<{ externalPaymentId: string; checkoutUrl: string }>;
  createRefund(input: CreateRefundInput): Promise<CreateRefundResult>;
  parseWebhook(req: Request): Promise<NormalizedPaymentEvent>; // Stripe: verify signature; Mollie: fetch-back
}
```

`resolveProvider(organization)` selects on `organizations.payment_processor`.
Normalized events reuse the existing `bookings.payment_status` vocabulary.
The webhook metadata contract (`booking_id`, optional `payment_id`) becomes
an explicit, documented part of `CreatePaymentInput.metadata` for both
providers.

### Database changes (additive only)

```sql
-- organizations
ALTER TABLE organizations ADD COLUMN payment_processor text NOT NULL DEFAULT 'stripe'
  CHECK (payment_processor IN ('stripe','mollie'));
ALTER TABLE organizations ADD COLUMN mollie_api_key_secret_id uuid;  -- Vault reference, see open question Q2

-- booking_payments
ALTER TABLE booking_payments ADD COLUMN payment_processor text;      -- backfill 'stripe' where stripe ids present
ALTER TABLE booking_payments ADD COLUMN external_payment_id text;    -- Mollie tr_… ; also written for new Stripe rows
ALTER TABLE booking_payments ADD COLUMN external_status text;        -- normalized status

-- stripe_event_log (generalized in place, per locked decision)
ALTER TABLE stripe_event_log ADD COLUMN provider text NOT NULL DEFAULT 'stripe';
```

Existing `stripe_*` columns stay untouched; historical rows remain valid.
Webhook-mollie idempotency key: `mollie:{payment_id}:{status}` as `id`.

---

## 5. Risks

1. **Commission leakage.** Mollie payments carry no withheld fee; if the
   invoicing process isn't operational when the pilot starts, the platform
   earns nothing on Mollie volume (note: today the booking-flow path already
   charges 0 on Stripe — §8.1). Owner: business + finance, before go-live.
2. **Refunds can fail on Mollie balance.** Unlike Stripe, a refund may be
   rejected if the organization's Mollie balance is insufficient. The
   cancel-booking UX must surface this instead of marking `refunded`
   optimistically.
3. **Eventless webhook idempotency.** Fetch-back + synthetic keys is a new
   pattern; a bug here double-confirms bookings or double-sends emails.
   Mitigation: reuse the RPCs' existing "already paid" guards as the second
   layer (they are what actually protects Stripe today).
4. **Amount conversion.** cents-integer ↔ decimal-string conversions are a
   classic rounding-bug source; centralize in one utility with tests.
5. **Mixed-processor bookings.** If an org switches processor with in-flight
   bookings, the refund waterfall could face Stripe + Mollie rows in one
   booking. Mitigation: block switching while non-refund `booking_payments`
   rows with `external_status`/`stripe_status` in flight exist (attachment
   Phase 4 policy, pulled forward as a guard in the admin flag task).
6. **Two runtimes.** MollieProvider must work in Deno (edge functions) and
   the platform's Node runtime. Recommendation: implement against Mollie's
   plain REST API with `fetch` (no SDK) — avoids the esm.sh dependency class
   of failures seen with the Stripe SDK, keeps one code shape in both
   runtimes.
7. **Manual secret provisioning.** Same manual-per-environment ritual as
   Stripe's webhook secret, but smaller: Mollie needs no signing secret if
   fetch-back verification is confirmed; org keys are data, not env.

## 6. Open questions

1. **Mollie webhook verification mechanism** — confirm against current Mollie
   docs at build time (classic id-ping + fetch-back vs the newer signed
   webhook subscriptions). Phase 0 answers this empirically.
2. **Key storage**: Supabase Vault vs application-level encryption for the
   org API key. Recommendation: Vault (`vault.secrets` + a `uuid` reference
   column), pending team alignment. (Decides the exact §4 column.)
3. **Commission invoicing process** for Mollie organizations — who bills,
   at what cadence, sourced from which query? (Business, not code.)
4. **Pilot payment methods**: does Celebrity Hajj need `creditcard` and
   `bancontact`, or is `ideal` enough for v1?
5. **Where does the admin enter the pilot org's Mollie key** — minimal admin
   UI, or a documented secure manual operation for the pilot?

---

## 7. Phased execution plan

Each task is sized for one agent / one PR, with a suggested owner model
(conservative floor: architectural/correctness-critical work stays at
Opus-or-above with Fable review; bounded well-specified work goes to Sonnet;
mechanical chores to Haiku). Estimates are focused dev-days, excluding
review latency. **Total: ~10–14 dev-days** across both repos.

### Phase 0 — Validation spike (no product code)

| ID | Task | Repo | Owner | Est | Depends on |
|---|---|---|---|---|---|
| T0.1 | Smoke-test the Mollie test key at runtime only (create → fetch → refund a test payment; observe webhook delivery on a dev URL; document the verification mechanism actually in force). Answers Q1/Q4. No secrets in any committed file. | — (scratch) | Sonnet + human eyes | 0.5–1d | — |

### Phase 1 — Schema

| ID | Task | Repo | Owner | Est | Depends on |
|---|---|---|---|---|---|
| T1.1 | Additive migration per §4 (+ backfill `payment_processor='stripe'`), local-stack tested, lands via PR/deploy pipeline only | backend | Sonnet, **Opus/Fable review** (migration = high stakes) | 0.5–1d | T0.1 (confirms Q2 column shape) |

### Phase 2 — Abstraction, Stripe behind it, zero behavior change

| ID | Task | Repo | Owner | Est | Depends on |
|---|---|---|---|---|---|
| T2.1 | `_shared/payments/` interface + `StripeProvider` wrapping existing `stripeClient`/`stripeFees` + `resolveProvider` factory | backend | **Opus** (architectural) | 1–2d | T1.1 |
| T2.2 | Migrate `payment-checkout` edge fn onto the provider interface (writes `payment_processor`/`external_payment_id` on new rows) | backend | Sonnet (tests required) | 0.5–1d | T2.1 |
| T2.3 | Migrate `cancel-booking` onto `provider.createRefund`; replace all six `pi_`-prefix checks with `payment_processor` checks | backend | **Opus** (business-logic heavy) | 1–2d | T2.1 |
| T2.4 | Thin platform mirror of the interface for the live booking route (`booking-checkout-service.ts`) — no fee behavior change in this card | platform | Sonnet | 1d | T2.1 (interface agreed) |

Acceptance for Phase 2: full Stripe regression (booking flow, pay link,
cancel + refund, webhook) with zero visible change.

### Phase 3 — Mollie implementation

| ID | Task | Repo | Owner | Est | Depends on |
|---|---|---|---|---|---|
| T3.1 | `MollieProvider.createPayment` (plain REST/fetch, amount-conversion utils, method mapping, per-payment `webhookUrl`) | backend | Sonnet, Opus review | 1–2d | T2.1, T0.1 |
| T3.2 | `webhook-mollie` edge function: fetch-back verification, status normalization, synthetic-key idempotency, reuse of existing RPCs + email callback contract; `config.toml` entry | backend | **Opus** (correctness-critical) | 1.5–2d | T3.1, T1.1 |
| T3.3 | `MollieProvider.createRefund` + cancel-booking integration incl. insufficient-balance error surfacing | backend | Sonnet, Opus review | 1d | T2.3, T3.1 |
| T3.4 | Mollie on the platform booking route via T2.4 layer | platform | Sonnet | 0.5–1d | T2.4, T3.1 |
| T3.5 | Env hygiene: `MOLLI-TEST` → `MOLLIE_API_KEY_TEST` (local .env rename — manual, values never committed), add name to `.env.example`, document in repo docs | platform | Haiku | 0.25d | — |

### Phase 4 — Pilot enablement

| ID | Task | Repo | Owner | Est | Depends on |
|---|---|---|---|---|---|
| T4.1 | Admin key entry + validation (per Q5: minimal admin route writing to Vault + a "key works" check via a harmless authenticated Mollie call) + guard: block processor switch with in-flight payments | platform (+backend) | Sonnet | 1d | T1.1 |
| T4.2 | End-to-end pilot test on develop: flag test org → checkout (booking flow + pay link) → webhook → confirmation email → refund → credit note | both | pr-validator agent + human sign-off | 1d | all Phase 3 |
| T4.3 | Rollout runbook + monitoring queries (event log by provider, unprocessed-status sweep) | docs | Haiku | 0.5d | T4.2 |

Dependency chain (critical path): T0.1 → T1.1 → T2.1 → {T2.2, T2.3, T2.4} →
{T3.1 → T3.2/T3.3/T3.4} → T4.2. T3.5 and T4.1 can run any time after T1.1.

Explicitly out of scope for v1 (deferred, matching decisions + attachment
§10): self-service onboarding UI, provider-selection UX, provider switching
beyond the hard guard, dispute/chargeback handling (both providers),
consolidation of the duplicated checkout implementations, Mollie for
historical records.

---

## 8. Side findings → proposed follow-up cards (not this card's scope)

1. **Platform | Booking-flow checkout charges 0% platform fee** —
   `booking-checkout-service.ts:14` hardcodes `APPLICATION_FEE_PERCENTAGE = 0`
   and never reads `organizations.application_fee_percentage`; it also writes
   no `booking_payments` row at initiation. Possibly intentional, possibly
   revenue-relevant bug. Decide + fix.
2. **Backend | `checkout.session.completed` never writes `stripe_event_log`**
   — idempotency relies solely on the RPC guard; the manual test fixture's
   expectations don't hold against the code.
3. **Backend | Payment-failed customer email is a stub** —
   `_shared/email/emailClient.ts` only `console.log`s; no failure email is
   actually sent.
4. **Both | Dead payment code cleanup** — `booking-checkout` edge fn (no
   callers), `src/lib/services/payment/checkout-service.ts` (zero importers),
   phantom `/api/webhooks` prefix in `middleware.ts` and doc references to a
   non-existent `/api/webhooks/stripe` route.
