# Project Overview

**BubbleRush — Wholesale Prices. Unlimited Fun.**

BubbleRush is a wholesale-focused e-commerce platform for bubble guns, bubble blasters, bubble
machines and party products, priced in Nigerian Naira (₦, `NGN`).

## Who it serves

| Customer                        | What they need                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------- |
| Individual customers            | Simple browsing and checkout for small quantities (subject to product minimums). |
| Wholesale vendors / bulk buyers | Per-product minimum order quantities and quantity-based price tiers.             |
| Administrators / staff          | Catalogue, pricing, inventory, orders, deliveries, refunds and store settings.   |

## Core commercial rules

- **Per-product minimum order quantity.** Every product stores its own `minOrderQuantity`
  (e.g. 5, 10, or any custom value an administrator sets).
- **Quantity-based wholesale pricing.** A product can have any number of price tiers
  (`minQuantity` → `unitPrice`). The tier with the highest `minQuantity` that does not exceed the
  purchased quantity applies; otherwise the product's base price applies.
- **No hardcoded prices.** All prices, tiers, discounts, coupon values and the commitment-fee
  percentage are data managed by administrators.
- **Payment options.**
  - _Full online payment_ via Bachs.
  - _Pay on Delivery_: the customer pays a configurable percentage of the order total online
    (the **commitment fee**) via Bachs; the balance is collected on delivery.
- **Currency.** NGN only, stored as `Decimal(12,2)` in naira (major units).

## Brand direction

Energetic, playful, modern and trustworthy. Vibrant blue, electric purple and aqua with tasteful
neon accents (pink, lime, yellow) on a deep ink background. Display font _Baloo 2_, body font
_Inter_. The dinosaur water-gun image supplied with the brief is visual inspiration only and is not
a catalogue product.

## Repository layout

```text
apps/web         React + Vite + Tailwind frontend
apps/api         Express + Prisma backend
packages/shared  Shared constants, types and Zod schemas
docs             Technical documentation (this folder)
```

See [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) for details and
[ITERATION_PROGRESS.md](./ITERATION_PROGRESS.md) for delivery status.
