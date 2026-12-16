# Payment Integration — Bachs

> **Status:** research and design only. No payment processing is implemented in Iteration 1, no
> Bachs SDK is installed and no Bachs credentials are configured.

Source: official documentation at <https://docs.bachs.io> (pages: Authentication, Checkout
sessions, Create checkout session reference, Webhooks overview, Payment method support, Payment
statuses, Refunds, Sandbox, API standards, Node SDK), reviewed December 2026. Anything not found in
those pages is listed under [Open questions](#open-questions) rather than assumed.

## 1. Environments and authentication

| Environment | Base URL                       | Secret key prefix |
| ----------- | ------------------------------ | ----------------- |
| Sandbox     | `https://sandbox-api.bachs.io` | `sk_sandbox_`     |
| Production  | `https://api.bachs.io`         | `sk_live_`        |

- Every request: `Authorization: Bearer <secret key>`.
- Secret keys are server-side only — never in browser code, source control or logs.
- Sandbox and production have separate keys, data and webhook signing secrets.
- Official Node SDK: `@bachs/sdk` (to be evaluated in the payments iteration; plain `fetch` is
  also viable).
- Public `POST`/`PATCH` requests under `/v1/` accept an `Idempotency-Key` header; successful
  responses are cached for matching retries. A timeout or 5xx still requires reconciliation.

## 2. Amounts and currency

- Amounts are **decimal strings in major units** (`"75000.00"`), not minor units (kobo). This
  matches BubbleRush's `Decimal(12,2)` naira storage, so no conversion is needed.
- BubbleRush prices in `NGN`.

## 3. Checkout session creation

`POST /v1/checkout-sessions` returns a hosted `checkout_url` to redirect the customer to.

A checkout accepts **exactly one** pricing source:

- `product_cart` — references products defined in Bachs, or
- `pricing` — an ad-hoc amount: `{ "currency": "NGN", "amount": "…" }`.

**BubbleRush will use `pricing`**: order totals are computed by our pricing engine (tiers,
discounts, coupons, commitment fee), and the catalogue lives in our database, not in Bachs.

Relevant request fields (from the docs):

| Field                  | Notes                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pricing`              | `{ currency, amount }` (optional `currency_options` for fixed FX overrides)                                                                                              |
| `customer`             | e.g. `{ "email": "…" }`                                                                                                                                                  |
| `success_url`          | Customer lands here after paying; `?checkout_id=` is appended. Must be a public `http(s)` URL — `localhost` and private addresses are refused, **including in sandbox**. |
| `cancel_url`           | Customer is sent here on cancel/abandon.                                                                                                                                 |
| `reference`            | Our own order/charge ID. Unique per Bachs organization **forever** (even after expiry). Max 128 chars.                                                                   |
| `metadata`             | Up to 20 key/value pairs, max 10 KB; echoed in webhooks.                                                                                                                 |
| `expires_in_minutes`   | 1–1440, default 60.                                                                                                                                                      |
| `payment_method_types` | Optional restriction, e.g. `["NGN_CARD", "NGN_BANK_TRANSFER"]`.                                                                                                          |

Response includes `checkout_id` (`chk_…`), `checkout_url`, status, `reference` and `expires_at`.

> The redirect to `success_url` is **not** proof of payment. Fulfilment is driven by webhooks.

## 4. Payment references (BubbleRush mapping)

| Bachs value             | Stored in                                                                                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| our `reference`         | `payments.reference` (unique). Generated per payment attempt, e.g. `BR-<orderNumber>-<purpose>-<n>`, never reused because Bachs references are unique forever. |
| `checkout_id` (`chk_…`) | `payments.provider_checkout_id`                                                                                                                                |
| `checkout_url`          | `payments.checkout_url`                                                                                                                                        |
| `charge_id` (`ch_…`)    | `payments.provider_charge_id` — needed for refunds                                                                                                             |
| `payment_method`        | `payments.provider_payment_method`                                                                                                                             |
| event `id` (`evt_…`)    | `payment_events.provider_event_id` (unique per provider)                                                                                                       |
| `refund_id` (`rfnd_…`)  | `refunds.provider_refund_id`                                                                                                                                   |
| our refund `reference`  | `refunds.reference` (unique)                                                                                                                                   |

`Idempotency-Key` for checkout creation will be derived from `payments.id`, so a retried request
cannot create two sessions.

## 5. Webhooks and verification

**Events relevant to BubbleRush**

| Event                  | Meaning / action                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `collection.succeeded` | Payment succeeded. **Source of truth** to mark a payment `SUCCEEDED` and the order `PAID` / `COMMITMENT_PAID`.  |
| `collection.failed`    | Payment failed or expired → payment `FAILED`/`EXPIRED`.                                                         |
| `collection.underpaid` | Amount received was less than expected → flag for manual review.                                                |
| `checkout.completed`   | Customer finished checkout; also sent for free checkouts — check `data.payment_status` before treating as paid. |
| `checkout.expired`     | Session expired without payment.                                                                                |
| `refund.created`       | Refund accepted (`processing`).                                                                                 |
| `refund.paid`          | Refund sent (`success`, final).                                                                                 |
| `refund.failed`        | Refund failed (final); can retry.                                                                               |

**Signature verification (`X-Bachs-Signature-V2`, preferred)**

- Header format: `t=<timestamp>,v1=<signature>[,v1=<signature>…]` — one `v1=` per currently
  valid secret (secret rotation keeps the old secret valid for 24 hours).
- Signed message: `<timestamp>.<raw request body>`; algorithm HMAC-SHA256 with the endpoint's
  signing secret.
- Accept if **any** `v1=` value matches (constant-time compare). Reject if the timestamp is outside
  the tolerance (the documented example uses 300 seconds).
- The raw body must be captured **before** JSON parsing (`express.raw()` on the webhook route only).
- The legacy `X-Bachs-Signature` header is still sent; we will use V2.

**Delivery semantics**

- At-least-once delivery → deduplicate on event `id` (`payment_events` unique
  `(provider, provider_event_id)`).
- Bachs retries on timeouts, 5xx, 408 and 429; other 4xx stop retries. Respond `2xx` quickly after
  persisting the event; return `400` only for invalid signatures.
- Webhook endpoints and signing secrets are managed in the Bachs dashboard (or Webhook Endpoint
  API). Local testing: `bachs listen` forwards events; `bachs trigger <event>` sends signed sample
  events.

## 6. Supported payment methods (NGN)

| Method        | Corridor (`payment_method_types`) | Response `payment_method` | Minimum |
| ------------- | --------------------------------- | ------------------------- | ------- |
| Card          | `NGN_CARD`                        | `CARD`                    | NGN 100 |
| Bank transfer | `NGN_BANK_TRANSFER`               | `NGN_BANK_TRANSFER`       | NGN 100 |
| Pay with OPay | `NGN_OPAY`                        | `NGN_OPAY`                | NGN 200 |

- **OPay payments cannot be refunded** (per docs) — relevant to refund policy.
- Bachs documents **no "pay on delivery" method**. BubbleRush implements Pay on Delivery itself
  (section 8).

## 7. Refunds

- `POST /v1/refunds` with `charge_id`, a unique `reference`, optional `amount` (decimal string;
  omit for full refund) and optional `reason`.
- Asynchronous: response status `processing`, then `refund.paid` (success) or `refund.failed`.
- Payment becomes `refunded` or `partially_refunded`; `auto_refunded` means someone else (e.g. a
  bank after a dispute) refunded it.
- Only one refund can be processing per payment (`409 CONFLICT` otherwise).
- Refunds draw on the merchant balance; insufficient balance → `400 INSUFFICIENT_BALANCE`.
- Bachs charges no refund fee for fiat refunds.
- `refund.paid` means money left Bachs; the customer's bank may take longer to show it.

## 8. BubbleRush payment flows (design)

### Full online payment

1. Create order (`payment_option = FULL_ONLINE`, `amount_due_online = total`,
   `amount_due_on_delivery = 0`).
2. Create `payments` row (`purpose = FULL_PAYMENT`, `provider = BACHS`, `amount = total`).
3. Create Bachs checkout (`pricing.amount = total`, `reference = payments.reference`).
4. On `collection.succeeded`: payment `SUCCEEDED`, order `payment_status = PAID`,
   `status = CONFIRMED`; reserve/decrement inventory.

### Pay on Delivery with commitment fee

1. Only if `store_settings.pay_on_delivery_enabled` and `pod_commitment_fee_percent` is set.
2. Snapshot the percentage on the order; `commitment_fee_amount = round(total × percent / 100, 2)`;
   `amount_due_online = commitment_fee_amount`; `amount_due_on_delivery = total − commitment_fee_amount`
   (enforced by CHECK constraints).
3. Create `payments` row (`purpose = COMMITMENT_FEE`) and a Bachs checkout for the fee.
4. On `collection.succeeded`: order `payment_status = COMMITMENT_PAID`, `status = CONFIRMED`.
5. On delivery, staff record the balance as a `DELIVERY_BALANCE` payment
   (`provider = OFFLINE`); order becomes `PAID` / `DELIVERED`.

Rounding rule (half-up to 2 dp) and the commitment fee's refundability on failed delivery are open
business decisions.

## Open questions

1. Bachs account, sandbox keys and webhook signing secret — required before the payments iteration.
2. Whether a commitment fee below the documented NGN 100 card/transfer minimum should be raised
   to the minimum or block Pay on Delivery for small orders.
3. Whether to restrict `payment_method_types` (e.g. exclude non-refundable `NGN_OPAY`).
4. Whether the delivery balance may also be paid through a Bachs checkout/payment link at the door
   (documented Bachs features exist for payment links, but this flow is not yet designed).
5. Refund policy for commitment fees on cancelled or failed deliveries.
6. Public HTTPS staging URL for `success_url`/`cancel_url` and webhooks (localhost is refused).

## Implementation status (Iteration 3)

- Provider abstraction: `apps/api/src/payments/provider.ts` (`createBachsProvider`,
  `createMockProvider`). Checkout/order code depends only on `PaymentProvider`.
- Checkout-session creation: `POST /v1/checkout-sessions` with Bearer auth and
  `Idempotency-Key` (the payment row id). 15-second timeout; `PaymentProviderError`
  for network/misconfiguration failures.
- Webhooks: `POST /api/v1/webhooks/bachs`, mounted on `express.raw()` before JSON
  parsing. Signature `X-Bachs-Signature-V2` (`t=,v1=`): HMAC-SHA256 over
  `<timestamp>.<rawBody>`, 300 s tolerance, `timingSafeEqual`, multi-v1 support for
  secret rotation. Events deduplicated via `payment_events (provider, provider_event_id)`.
- `collection.succeeded` is the only event that marks a payment SUCCEEDED — the
  reported amount/currency must equal the stored transaction exactly, else the event
  is rejected and recorded for review. `checkout.completed` never confirms payment.
- `collection.failed` / `checkout.expired` release the inventory reservation and
  cancel the pending order; `collection.underpaid` flags the payment for review.
- Mock provider (`PAYMENT_PROVIDER=mock`) drives `POST /payments/simulate` and
  refuses to initialise under `NODE_ENV=production`. Simulation runs the identical
  confirm/fail code path as a verified webhook.
- Still blocked on: real sandbox keys (`BACHS_SECRET_KEY`, `BACHS_WEBHOOK_SECRET`),
  a public HTTPS URL, and the open business decisions above.
