# Requirements

Status legend: **Foundation** = data model / scaffolding exists (Iteration 1);
**Implemented** = working in Iteration 2; **Planned** = not implemented yet.

## Business requirements (approved)

| ID   | Requirement                                                                     | Status                                                             |
| ---- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| BR-1 | Brand: BubbleRush — "Wholesale Prices. Unlimited Fun."                          | Implemented (storefront branding)                                  |
| BR-2 | Sell bubble guns, bubble blasters, bubble machines and party products           | Implemented (catalogue live; seeded products)                      |
| BR-3 | Serve individual customers and wholesale vendors / bulk buyers                  | Implemented (tiers apply to everyone; no approval needed)          |
| BR-4 | Each product has its own configurable minimum purchase quantity (5, 10, custom) | Implemented (validated on cart, combined across variants)          |
| BR-5 | Configurable quantity-based wholesale price tiers                               | Implemented (per-product tiers, highest qualifying tier applies)   |
| BR-6 | Payment gateway: Bachs                                                          | Researched, see [PAYMENT_INTEGRATION.md](./PAYMENT_INTEGRATION.md) |
| BR-7 | Full online payment                                                             | Foundation (schema), Planned (processing)                          |
| BR-8 | Pay on Delivery with a percentage-based online commitment fee                   | Foundation (schema + CHECKs), Planned (processing)                 |
| BR-9 | Currency NGN (₦)                                                                | Implemented (`formatNaira` throughout)                             |

## Functional requirements (derived)

| ID    | Requirement                                                                         | Status                                                                         |
| ----- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| FR-1  | Customer registration, login, logout, password reset                                | Implemented (reset/email-verify token foundation; email send pending)          |
| FR-2  | Role-based access: `CUSTOMER`, `STAFF`, `ADMIN`                                     | Implemented (`requireAuth`/`requireRole` middleware)                           |
| FR-3  | Address book with a default address                                                 | Implemented (`/customers/me/addresses`)                                        |
| FR-4  | Catalogue: categories (nested), products, variants, images, inventory               | Implemented (public API + admin management)                                    |
| FR-5  | Cart for guests and signed-in users; enforce product minimum quantity               | Implemented (server carts, guest cookie, merge on login, min-qty validation)   |
| FR-6  | Wishlist                                                                            | Implemented (per-user persisted + localStorage guest wishlist merged on login) |
| FR-7  | Pricing engine: base price → variant override → wholesale tier → discounts → coupon | Implemented except automatic discounts & coupons (later iteration)             |
| FR-8  | Checkout producing an immutable order snapshot (prices, address, names)             | Foundation (schema), Planned (Iteration 3)                                     |
| FR-9  | Bachs hosted checkout for full payment or commitment fee; webhook-confirmed         | Planned                                                                        |
| FR-10 | Delivery tracking and recording of the cash/transfer balance collected on delivery  | Foundation (schema)                                                            |
| FR-11 | Refunds through Bachs, webhook-confirmed                                            | Foundation (schema)                                                            |
| FR-12 | Notifications (email, SMS, in-app)                                                  | Foundation (schema)                                                            |
| FR-13 | Admin activity audit log                                                            | Implemented (all catalogue mutations audited)                                  |
| FR-14 | Store settings: payment options enabled, commitment-fee %, defaults                 | Foundation (schema)                                                            |
| FR-15 | Product images: upload, ordering, alt text, variant linking, deletion               | Implemented (StorageProvider + local dev provider + `/uploads`)                |
| FR-16 | Catalogue UX: search, filter, sort, pagination, featured, badges, stock display     | Implemented                                                                    |

## Non-functional requirements

| ID     | Requirement                                                           | Status                       |
| ------ | --------------------------------------------------------------------- | ---------------------------- |
| NFR-1  | TypeScript end to end; strict compiler settings                       | Implemented                  |
| NFR-2  | Validated configuration; fail fast on invalid environment             | Implemented                  |
| NFR-3  | Consistent JSON API envelope and machine-readable error codes         | Implemented                  |
| NFR-4  | Structured JSON logging with request IDs; no secrets in logs          | Implemented                  |
| NFR-5  | Money as fixed-point decimals, never floating point                   | Implemented                  |
| NFR-6  | Security headers, CORS allow-list, body-size limits                   | Implemented                  |
| NFR-7  | Automated tests, lint, format and typecheck in CI                     | Implemented                  |
| NFR-8  | Payment state changes only from verified, deduplicated Bachs webhooks | Foundation (schema), Planned |
| NFR-9  | Accessible, responsive UI in the BubbleRush visual style              | Implemented                  |
| NFR-10 | Server-side pricing — never trust client-submitted prices             | Implemented                  |
| NFR-11 | Rate limiting on credential endpoints                                 | Implemented                  |

## Out of scope for Iteration 2 (deferred to Iterations 3–4)

Checkout workflow, payment processing (Bachs), orders and fulfilment, refunds, notifications
delivery, discounts/coupons engine, and the admin transaction/analytics dashboard.
