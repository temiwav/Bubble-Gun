# Database Schema

- **Engine:** PostgreSQL (14+ verified locally; 16 recommended in production).
- **Source of truth:** [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma).
- **Migrations:** [`apps/api/prisma/migrations`](../apps/api/prisma/migrations) —
  `20261215235832_init` creates 25 tables plus the CHECK constraints below;
  `20261220090000_integrations_secrets` adds the integration/secret/email tables
  plus the Iteration-6 `users`/`store_settings` columns (idempotent — safe to
  re-apply; written in plain SQL because the naira-sign literal cannot be stored
  in WIN1252-encoded databases, so `currency_symbol` is nullable and the app
  supplies `₦` as a fallback).

## Conventions

| Topic      | Rule                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IDs        | `cuid()` strings. Human-facing identifiers are separate unique columns (`order_number`, `sku`, `slug`, payment `reference`).                                                    |
| Money      | `Decimal(12,2)` in **naira (major units)**. Never floats, never kobo. Percentages `Decimal(5,2)`.                                                                               |
| Currency   | `Char(3)` default `NGN` on orders, payments and settings.                                                                                                                       |
| Naming     | Prisma models in PascalCase/camelCase, mapped to snake_case plural tables and snake_case columns.                                                                               |
| Timestamps | `created_at` / `updated_at` (`@updatedAt`) where rows change.                                                                                                                   |
| Snapshots  | Orders copy prices, product names, SKUs and the delivery address so history survives catalogue edits.                                                                           |
| Deletes    | Child rows of aggregates cascade (cart items, variants, images); financial records `RESTRICT` (payments, refunds, coupons used by redemptions); optional references `SET NULL`. |

## Entity overview

```text
User 1─* Session            User 1─* Address          User 1─* VerificationToken   User 1─1 Cart 1─* CartItem *─1 ProductVariant
User 1─1 Wishlist 1─* WishlistItem *─1 Product
Category 1─* Category (tree)    Category 1─* Product
Product 1─* ProductVariant 1─1 Inventory
Product 1─* ProductImage (*─0..1 ProductVariant)
Product 1─* WholesalePriceTier
Discount *─0..1 Product / Category      Coupon 1─* CouponRedemption 1─1 Order
User 1─* Order 1─* OrderItem
Order 1─* Payment 1─* PaymentEvent       Payment 1─* Refund *─1 Order
Order 1─1 Delivery
User 1─* Notification       User 1─* AdminActivityLog
StoreSettings (single row)
IntegrationConfig 1─* IntegrationSecret (encrypted)       EmailDelivery (log)
```

## Tables

### Identity

| Table                 | Purpose / key columns                                                                                                                                                        | Constraints & indexes                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `users`               | `email`, `phone`, `password_hash` (**nullable** — OAuth users have none), `google_id`, `terms_accepted_at`, names, `role` (`CUSTOMER`/`STAFF`/`ADMIN`), `customer_type` (`INDIVIDUAL`/`WHOLESALE`), `business_name`, `is_active`, `email_verified_at` | unique `email`, `phone`, `google_id`; index `role` |
| `sessions`            | Server-side sessions: SHA-256 `token_hash`, `expires_at`, `revoked_at`, UA/IP                                                                                                | unique `token_hash`; index `user_id`, `expires_at` |
| `verification_tokens` | Single-use `EMAIL_VERIFY`/`PASSWORD_RESET` tokens: SHA-256 `token_hash`, `expires_at`, `used_at`                                                                             | unique `token_hash`; index (`user_id`,`type`)      |
| `addresses`           | Nigerian delivery addresses: `recipient_name`, `phone`, `line1/2`, `city`, `state`, `lga`, `country` (`NG`), `is_default`                                                    | index `user_id`                                    |

### Catalogue

| Table                   | Purpose / key columns                                                                                                     | Constraints & indexes                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `categories`            | Self-referencing tree (`parent_id`), `slug`, `sort_order`, `is_active`                                                    | unique `slug`; index `parent_id`                                     |
| `products`              | `slug`, `status` (`DRAFT`/`ACTIVE`/`ARCHIVED`), `base_price`, `compare_at_price`, **`min_order_quantity`**, `is_featured` | unique `slug`; index `category_id`, (`status`,`is_featured`); CHECKs |
| `product_variants`      | Every product has ≥ 1 variant. `sku`, `options` JSON, `price_override`, `weight_grams`, `is_default`                      | unique `sku`; index `product_id`                                     |
| `product_images`        | `storage_key` (object-storage key), derived `url`, `alt_text`, dimensions, optional `variant_id`                          | index (`product_id`,`sort_order`)                                    |
| `inventory`             | One row per variant: `quantity_on_hand`, `quantity_reserved`, `low_stock_threshold`                                       | unique `variant_id`; CHECK reserved ≤ on hand                        |
| `wholesale_price_tiers` | `min_quantity` → `unit_price` per product, optional `label`                                                               | unique (`product_id`,`min_quantity`); CHECKs                         |

### Promotions

| Table                | Purpose / key columns                                                                                                                    | Constraints & indexes                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `discounts`          | Automatic discounts: `type` (`PERCENTAGE`/`FIXED_AMOUNT`), `value`, `scope` (`STORE`/`CATEGORY`/`PRODUCT`), window `starts_at`–`ends_at` | index (`is_active`,`starts_at`,`ends_at`), `product_id`, `category_id`; CHECK scope ↔ target |
| `coupons`            | Code-based discounts with `min_order_amount`, `max_discount_amount`, `usage_limit`, `usage_limit_per_user`, `times_redeemed`             | unique `code` (stored upper-case)                                                            |
| `coupon_redemptions` | One per order; `discount_amount` applied                                                                                                 | unique `order_id`; index (`coupon_id`,`user_id`)                                             |

### Shopping

| Table            | Purpose                                                                                                 | Constraints                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `carts`          | Belongs to a user **or** a guest token (exactly one). Prices are not stored; they are computed on read. | unique `user_id`, unique `guest_token`; CHECK exactly one owner |
| `cart_items`     | `variant_id`, `quantity`                                                                                | unique (`cart_id`,`variant_id`); CHECK quantity ≥ 1             |
| `wishlists`      | One per user                                                                                            | unique `user_id`                                                |
| `wishlist_items` | Product-level wishes                                                                                    | unique (`wishlist_id`,`product_id`)                             |

### Orders, payments, fulfilment

| Table            | Purpose / key columns                                                                                                                                                                                                                                                            | Constraints & indexes                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `orders`         | `order_number`, contact `email`/`phone`, `status`, `payment_status`, `payment_option`, `subtotal`, `discount_total`, `delivery_fee`, `total`, `commitment_fee_percent`, `commitment_fee_amount`, `amount_due_online`, `amount_due_on_delivery`, `shipping_address` JSON snapshot | unique `order_number`; index (`user_id`,`placed_at`), (`status`,`placed_at`), `payment_status`; CHECKs |
| `order_items`    | Snapshot: `product_name`, `variant_name`, `sku`, `quantity`, `unit_price`, `tier_min_quantity`, `discount_amount`, `line_total`                                                                                                                                                  | index `order_id`, `product_id`                                                                         |
| `payments`       | One collection attempt: `provider` (`BACHS`/`OFFLINE`), `purpose` (`FULL_PAYMENT`/`COMMITMENT_FEE`/`DELIVERY_BALANCE`), `status`, `amount`, `reference`, Bachs `provider_checkout_id`/`provider_charge_id`/`provider_payment_method`, `checkout_url`, `amount_refunded`          | unique `reference`, `provider_checkout_id`, `provider_charge_id`; index `order_id`, `status`           |
| `payment_events` | Raw webhook log: `provider_event_id`, `type`, `payload`, `signature_valid`, `processed_at`, `processing_error`                                                                                                                                                                   | unique (`provider`,`provider_event_id`) for dedupe; index `payment_id`, (`type`,`received_at`)         |
| `refunds`        | `amount`, `reason`, `status`, our `reference`, Bachs `provider_refund_id`, `requested_by_id`                                                                                                                                                                                     | unique `reference`, `provider_refund_id`                                                               |
| `deliveries`     | One per order: `status`, `carrier`, `tracking_number`, schedule/dispatch/delivered timestamps                                                                                                                                                                                    | unique `order_id`; index `status`                                                                      |

### Platform

| Table                 | Purpose                                                                                                                                                                                                                       | Indexes                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `notifications`       | Per-user messages: `channel` (`EMAIL`/`SMS`/`IN_APP`), `type`, `status`, `read_at`                                                                                                                                            | (`user_id`,`read_at`), `status`                                      |
| `admin_activity_logs` | Append-only audit: `actor_id`, `action`, `entity_type`, `entity_id`, `metadata` (before/after)                                                                                                                                | (`entity_type`,`entity_id`), (`actor_id`,`created_at`), `created_at` |
| `store_settings`      | Single row (`id = 1`): store name, tagline, `store_description`, `currency`, `currency_symbol`, `timezone`, `website_url`, `maintenance_mode`, business/support emails, `whatsapp_number`, `support_hours`, social URLs (instagram/facebook/tiktok/x/youtube), support contacts, `default_min_order_quantity`, `full_online_payment_enabled`, `pay_on_delivery_enabled`, `pod_commitment_fee_percent`, `default_low_stock_threshold`, delivery fees/estimates/toggles | —                                                                    |
| `integration_configs` | One row per provider (`supabase`/`resend`/`bachs`/`google`): `enabled`, `environment` (`sandbox`/`live`), non-secret `config` JSONB, `last_tested_at`, `last_test_ok`, `last_test_message`, `last_webhook_at` | unique `provider`                                                    |
| `integration_secrets` | AES-256-GCM encrypted credentials: `config_id`, slot `key` (e.g. `apiKey.live`), `ciphertext`/`iv`/`auth_tag`. Plaintext is never stored or returned. | unique (`config_id`,`key`); cascade on config delete                  |
| `email_deliveries`    | Transactional email log: `to`, `template`, `subject`, `status` (`QUEUED`/`SENT`/`FAILED`), `provider_message_id`, `error`, `related_entity_type`/`id` | index (`status`,`created_at`), `to`                                   |

## Business rules

1. **Minimum order quantity** — `products.min_order_quantity ≥ 1`, set per product by an admin
   (e.g. 5, 10, custom). `store_settings.default_min_order_quantity` only pre-fills new products.
   Enforced by the cart/checkout service (planned) against the product's total quantity.
2. **Wholesale tiers** — the tier with the highest `min_quantity` ≤ the product's total cart
   quantity (across variants) sets the unit price; with no qualifying tier, use
   `variant.price_override ?? product.base_price`. One tier per `min_quantity` per product.
3. **No hardcoded prices** — every price is a row managed by admins.
4. **Inventory** — available = `quantity_on_hand − quantity_reserved`; reserved stock never exceeds
   on-hand stock.
5. **Order immutability** — once placed, order items keep the price, tier, names and SKU at the time
   of purchase; catalogue references are nullable (`SET NULL`) so products can be archived or deleted.
6. **Full online payment** — `amount_due_online = total`, `amount_due_on_delivery = 0`, no commitment
   fields.
7. **Pay on Delivery** — `commitment_fee_percent` in (0, 100] snapshotted from settings,
   `amount_due_online = commitment_fee_amount`, and `amount_due_online + amount_due_on_delivery = total`.
   Pay on Delivery cannot be enabled in settings without a commitment-fee percentage.
8. **Payments** — confirmed only by verified Bachs webhooks; each webhook event stored once.
   `amount_refunded ≤ amount`.
9. **Coupons** — one coupon per order (`coupon_redemptions.order_id` unique); per-coupon and per-user
   limits enforced in the service.
10. **Carts** — exactly one owner: a user or a guest token.

## CHECK constraints

Defined at the end of the `init` migration (Prisma cannot express them):

| Constraint                                      | Rule                                                                                                                                                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `products_base_price_check`                     | `base_price ≥ 0`                                                                                                                                                                      |
| `products_compare_at_price_check`               | null or ≥ 0                                                                                                                                                                           |
| `products_min_order_quantity_check`             | `min_order_quantity ≥ 1`                                                                                                                                                              |
| `product_variants_price_override_check`         | null or ≥ 0                                                                                                                                                                           |
| `product_variants_weight_grams_check`           | null or ≥ 0                                                                                                                                                                           |
| `wholesale_price_tiers_min_quantity_check`      | `min_quantity ≥ 1`                                                                                                                                                                    |
| `wholesale_price_tiers_unit_price_check`        | `unit_price ≥ 0`                                                                                                                                                                      |
| `inventory_quantity_on_hand_check`              | ≥ 0                                                                                                                                                                                   |
| `inventory_quantity_reserved_check`             | `0 ≤ reserved ≤ on_hand`                                                                                                                                                              |
| `inventory_low_stock_threshold_check`           | null or ≥ 0                                                                                                                                                                           |
| `discounts_value_check` / `coupons_value_check` | `value > 0`, and ≤ 100 for `PERCENTAGE`                                                                                                                                               |
| `discounts_scope_target_check`                  | `STORE` → no target; `CATEGORY` → only `category_id`; `PRODUCT` → only `product_id`                                                                                                   |
| `discounts_window_check`                        | `ends_at` null or after `starts_at`                                                                                                                                                   |
| `coupons_amounts_check`                         | min order ≥ 0, max discount > 0                                                                                                                                                       |
| `coupons_usage_check`                           | limits ≥ 1 when set; `times_redeemed ≥ 0`                                                                                                                                             |
| `coupon_redemptions_discount_amount_check`      | ≥ 0                                                                                                                                                                                   |
| `carts_owner_check`                             | exactly one of `user_id`, `guest_token`                                                                                                                                               |
| `cart_items_quantity_check`                     | `quantity ≥ 1`                                                                                                                                                                        |
| `orders_amounts_check`                          | all amounts ≥ 0; `amount_due_online + amount_due_on_delivery = total`                                                                                                                 |
| `orders_payment_option_check`                   | `FULL_ONLINE` → no commitment fields, nothing due on delivery; `PAY_ON_DELIVERY` → percent and fee both set, percent in (0,100], fee ≥ 0, `amount_due_online = commitment_fee_amount` |
| `order_items_amounts_check`                     | quantity ≥ 1; prices/discounts/line total ≥ 0; tier min ≥ 1 when set                                                                                                                  |
| `payments_amounts_check`                        | `amount > 0`; `0 ≤ amount_refunded ≤ amount`                                                                                                                                          |
| `refunds_amount_check`                          | `amount > 0`                                                                                                                                                                          |
| `store_settings_singleton_check`                | `id = 1`                                                                                                                                                                              |
| `store_settings_values_check`                   | defaults valid; POD % in (0,100]; POD enabled ⇒ % set                                                                                                                                 |

## Deliberately not modelled yet

- Multi-warehouse stock, stock movement ledger, shipping zones/rates, tax, product reviews,
  wholesale account approval workflow. These will be added only when a requirement needs them.
