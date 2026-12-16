# Requirements

Status legend: **Foundation** = data model / scaffolding exists (Iteration 1);
**Planned** = not implemented yet.

## Business requirements (approved)

| ID   | Requirement                                                                     | Status                                                             |
| ---- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| BR-1 | Brand: BubbleRush — "Wholesale Prices. Unlimited Fun."                          | Foundation                                                         |
| BR-2 | Sell bubble guns, bubble blasters, bubble machines and party products           | Foundation (schema)                                                |
| BR-3 | Serve individual customers and wholesale vendors / bulk buyers                  | Foundation (`CustomerType`)                                        |
| BR-4 | Each product has its own configurable minimum purchase quantity (5, 10, custom) | Foundation (`products.min_order_quantity`, CHECK ≥ 1)              |
| BR-5 | Configurable quantity-based wholesale price tiers                               | Foundation (`wholesale_price_tiers`)                               |
| BR-6 | Payment gateway: Bachs                                                          | Researched, see [PAYMENT_INTEGRATION.md](./PAYMENT_INTEGRATION.md) |
| BR-7 | Full online payment                                                             | Foundation (schema), Planned (processing)                          |
| BR-8 | Pay on Delivery with a percentage-based online commitment fee                   | Foundation (schema + CHECKs), Planned (processing)                 |
| BR-9 | Currency NGN (₦)                                                                | Foundation (shared `CURRENCY`, `formatNaira`)                      |

## Functional requirements (derived)

| ID    | Requirement                                                                         | Status                               |
| ----- | ----------------------------------------------------------------------------------- | ------------------------------------ |
| FR-1  | Customer registration, login, logout, password reset                                | Planned                              |
| FR-2  | Role-based access: `CUSTOMER`, `STAFF`, `ADMIN`                                     | Foundation (schema)                  |
| FR-3  | Address book with a default address                                                 | Foundation (schema)                  |
| FR-4  | Catalogue: categories (nested), products, variants, images, inventory               | Foundation (schema)                  |
| FR-5  | Cart for guests and signed-in users; enforce product minimum quantity               | Foundation (schema), Planned (rules) |
| FR-6  | Wishlist                                                                            | Foundation (schema)                  |
| FR-7  | Pricing engine: base price → variant override → wholesale tier → discounts → coupon | Planned                              |
| FR-8  | Checkout producing an immutable order snapshot (prices, address, names)             | Foundation (schema)                  |
| FR-9  | Bachs hosted checkout for full payment or commitment fee; webhook-confirmed         | Planned                              |
| FR-10 | Delivery tracking and recording of the cash/transfer balance collected on delivery  | Foundation (schema)                  |
| FR-11 | Refunds through Bachs, webhook-confirmed                                            | Foundation (schema)                  |
| FR-12 | Notifications (email, SMS, in-app)                                                  | Foundation (schema)                  |
| FR-13 | Admin activity audit log                                                            | Foundation (schema)                  |
| FR-14 | Store settings: payment options enabled, commitment-fee %, defaults                 | Foundation (schema)                  |

## Non-functional requirements

| ID    | Requirement                                                           | Status                       |
| ----- | --------------------------------------------------------------------- | ---------------------------- |
| NFR-1 | TypeScript end to end; strict compiler settings                       | Foundation                   |
| NFR-2 | Validated configuration; fail fast on invalid environment             | Foundation                   |
| NFR-3 | Consistent JSON API envelope and machine-readable error codes         | Foundation                   |
| NFR-4 | Structured JSON logging with request IDs; no secrets in logs          | Foundation                   |
| NFR-5 | Money as fixed-point decimals, never floating point                   | Foundation                   |
| NFR-6 | Security headers, CORS allow-list, body-size limits                   | Foundation                   |
| NFR-7 | Automated tests, lint, format and typecheck in CI                     | Foundation                   |
| NFR-8 | Payment state changes only from verified, deduplicated Bachs webhooks | Foundation (schema), Planned |
| NFR-9 | Accessible, responsive UI in the BubbleRush visual style              | Foundation                   |

## Out of scope for Iteration 1

Complete storefront, authentication flows, admin UI, pricing engine, cart/checkout APIs, and any
payment processing.
