import { randomInt } from 'node:crypto';
import type { DeliveryMethod, PrismaClient, User } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import type { CreateOrderInput } from '@bubblerush/shared';
import { HttpError } from '../../lib/http-error.js';
import { generateToken, hashToken } from '../../lib/tokens.js';
import type { PaymentProvider } from '../../payments/provider.js';
import { resolveUnitPrice } from '../pricing/pricing.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';

/** Bachs' documented minimum for NGN card/bank-transfer collections. */
const BACHS_MINIMUM_AMOUNT = new Decimal(100);

export type CheckoutDeps = {
  db: PrismaClient;
  provider: PaymentProvider;
  webBaseUrl: string;
  checkoutTtlMinutes: number;
  guestOrderTokenDays: number;
  notifications?: NotificationsService;
};

/** Round a Decimal to naira 2-dp (half-up). */
const naira = (d: Decimal) => d.toDecimalPlaces(2);

async function getSettings(db: PrismaClient) {
  return db.storeSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

/** Delivery fee from admin-configured settings; Express is always 2× standard. */
export function deliveryFeeFor(
  method: DeliveryMethod,
  settings: { standardDeliveryFee: Decimal; pickupFee: Decimal },
  /** Zone-specific standard fee overriding the global default. */
  standardFeeOverride?: Decimal,
): Decimal {
  const standardFee = standardFeeOverride ?? settings.standardDeliveryFee;
  if (method === 'EXPRESS') return naira(standardFee.mul(2));
  if (method === 'STORE_PICKUP') return naira(settings.pickupFee);
  return naira(standardFee);
}

/** Standard fee for a state: an active delivery-zone row wins over the global fee. */
async function resolveStandardFee(
  db: PrismaClient | Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
  settings: { standardDeliveryFee: Decimal },
  state: string | undefined,
) {
  if (!state) return undefined;
  const zone = await db.deliveryZone.findUnique({ where: { state } });
  return zone?.isActive ? new Decimal(zone.deliveryFee) : undefined;
}

const DELIVERY_METHOD_ENABLED: Record<
  DeliveryMethod,
  'standardDeliveryEnabled' | 'expressDeliveryEnabled' | 'storePickupEnabled'
> = {
  STANDARD: 'standardDeliveryEnabled',
  EXPRESS: 'expressDeliveryEnabled',
  STORE_PICKUP: 'storePickupEnabled',
};

/**
 * Validate a coupon against its limits and compute the discount on the
 * product subtotal (never exceeding it, capped by maxDiscountAmount).
 */
async function resolveCoupon(
  db: PrismaClient,
  code: string,
  userId: string | null,
  subtotal: Decimal,
): Promise<{ couponId: string; code: string; discountAmount: Decimal; failure?: undefined }> {
  const found = await db.coupon.findUnique({ where: { code: code.toUpperCase() } });
  const now = new Date();
  const invalid = (why: string): never => {
    throw HttpError.badRequest(`Coupon ${code.toUpperCase()}: ${why}`);
  };
  if (!found || !found.isActive) invalid('invalid or inactive');
  const coupon = found!;
  if (coupon.startsAt > now) invalid('not yet active');
  if (coupon.endsAt && coupon.endsAt <= now) invalid('expired');
  if (coupon.usageLimit !== null && coupon.timesRedeemed >= coupon.usageLimit) {
    invalid('usage limit reached');
  }
  if (coupon.minOrderAmount !== null && subtotal.lt(coupon.minOrderAmount)) {
    invalid(`requires a minimum order of ₦${new Decimal(coupon.minOrderAmount).toFixed(2)}`);
  }
  if (coupon.usageLimitPerUser !== null) {
    if (!userId) invalid('requires signing in');
    const used = await db.couponRedemption.count({ where: { couponId: coupon.id, userId } });
    if (used >= coupon.usageLimitPerUser) invalid('per-customer usage limit reached');
  }
  const value = new Decimal(coupon.value);
  let discount = coupon.type === 'PERCENTAGE' ? naira(subtotal.mul(value).div(100)) : naira(value);
  if (coupon.maxDiscountAmount !== null) {
    discount = Decimal.min(discount, new Decimal(coupon.maxDiscountAmount));
  }
  discount = Decimal.min(discount, naira(subtotal)); // never exceed the eligible value
  return { couponId: coupon.id, code: coupon.code, discountAmount: discount };
}

export function deliveryEstimateFor(
  method: DeliveryMethod,
  settings: {
    standardDeliveryEstimate: string;
    expressDeliveryEstimate: string;
    pickupEstimate: string;
  },
): string {
  if (method === 'EXPRESS') return settings.expressDeliveryEstimate;
  if (method === 'STORE_PICKUP') return settings.pickupEstimate;
  return settings.standardDeliveryEstimate;
}

/** Unique, hard-to-guess order number: <prefix>-<year>-<random 7 digits>. */
async function generateOrderNumber(db: PrismaClient, prefix: string): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const candidate = `${prefix}-${new Date().getFullYear()}-${randomInt(0, 9_999_999).toString().padStart(7, '0')}`;
    const exists = await db.order.findUnique({ where: { orderNumber: candidate } });
    if (!exists) return candidate;
  }
  throw new HttpError(500, 'INTERNAL', 'Could not allocate an order number');
}

export function createCheckoutService(deps: CheckoutDeps) {
  const { db } = deps;

  /** Cart lookup without creating one — guests/users get null when there is none. */
  async function findCart(userId: string | null, guestToken: string | undefined) {
    if (userId) return db.cart.findUnique({ where: { userId } });
    if (guestToken) return db.cart.findUnique({ where: { guestToken } });
    return null;
  }

  /**
   * Server-side checkout quote: cart prices + delivery fee + COD commitment
   * breakdown. Never accepts any amounts from the client.
   */
  async function getQuote(
    cartId: string,
    input: { deliveryMethod: DeliveryMethod; state?: string; couponCode?: string },
    userId: string | null = null,
  ) {
    const { deliveryMethod, state, couponCode } = input;
    const cart = await db.cart.findUnique({
      where: { id: cartId },
      include: {
        items: {
          include: {
            variant: { include: { product: { include: { priceTiers: true } }, inventory: true } },
          },
        },
      },
    });
    if (!cart) throw HttpError.notFound('Cart not found');
    const settings = await getSettings(db);
    const zoneFee = await resolveStandardFee(db, settings, state);
    const deliveryFee = deliveryFeeFor(deliveryMethod, settings, zoneFee);

    // Re-price each line server-side (same rules as the cart view).
    const productQuantities = new Map<string, number>();
    for (const item of cart.items) {
      const pid = item.variant.productId;
      productQuantities.set(pid, (productQuantities.get(pid) ?? 0) + item.quantity);
    }
    let subtotal = new Decimal(0);
    const items = cart.items.map((item) => {
      const qty = productQuantities.get(item.variant.productId) ?? item.quantity;
      const priced = resolveUnitPrice(item.variant.product, item.variant, qty);
      const available = item.variant.inventory
        ? item.variant.inventory.quantityOnHand - item.variant.inventory.quantityReserved
        : 0;
      const line = naira(priced.unitPrice.mul(item.quantity));
      subtotal = subtotal.add(line);
      return {
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: priced.unitPrice.toFixed(2),
        lineTotal: line.toFixed(2),
        meetsMinimumQuantity: qty >= item.variant.product.minOrderQuantity,
        inStock: available >= item.quantity,
      };
    });
    // Optional coupon preview — a bad code reports the error rather than failing.
    let coupon: { code: string; discountAmount: string } | null = null;
    let couponError: string | null = null;
    let discountTotal = new Decimal(0);
    if (couponCode) {
      try {
        const resolved = await resolveCoupon(db, couponCode, userId, subtotal);
        coupon = { code: resolved.code, discountAmount: resolved.discountAmount.toFixed(2) };
        discountTotal = resolved.discountAmount;
      } catch (e) {
        couponError = e instanceof HttpError ? e.message : 'Invalid coupon';
      }
    }
    const discountedSubtotal = subtotal.sub(discountTotal);
    const total = naira(discountedSubtotal.add(deliveryFee));

    const commitmentPercent = settings.podCommitmentFeePercent
      ? new Decimal(settings.podCommitmentFeePercent)
      : null;
    const commitmentFee = commitmentPercent ? naira(total.mul(commitmentPercent).div(100)) : null;
    const codAvailable =
      settings.payOnDeliveryEnabled &&
      commitmentFee !== null &&
      commitmentFee.gte(BACHS_MINIMUM_AMOUNT);

    return {
      items,
      itemCount: items.reduce((n, i) => n + i.quantity, 0),
      subtotal: naira(subtotal).toFixed(2),
      discountTotal: discountTotal.toFixed(2),
      coupon,
      couponError,
      deliveryMethod,
      deliveryEstimate: deliveryEstimateFor(deliveryMethod, settings),
      deliveryFee: deliveryFee.toFixed(2),
      deliveryMethods: {
        STANDARD: settings.standardDeliveryEnabled,
        EXPRESS: settings.expressDeliveryEnabled,
        STORE_PICKUP: settings.storePickupEnabled,
      },
      total: total.toFixed(2),
      currency: 'NGN',
      valid: items.length > 0 && items.every((i) => i.meetsMinimumQuantity && i.inStock),
      paymentOptions: {
        fullOnline: settings.fullOnlinePaymentEnabled,
        payOnDelivery: {
          enabled: codAvailable,
          commitmentFeePercent: commitmentPercent?.toString() ?? null,
          commitmentFeeAmount: commitmentFee?.toFixed(2) ?? null,
          balanceOnDelivery: commitmentFee ? naira(total.sub(commitmentFee)).toFixed(2) : null,
          disabledReason:
            !settings.payOnDeliveryEnabled || commitmentFee === null
              ? 'Pay on Delivery is not enabled'
              : commitmentFee.lt(BACHS_MINIMUM_AMOUNT)
                ? `The commitment fee (₦${commitmentFee.toFixed(2)}) is below the ₦100 minimum online payment`
                : null,
        },
      },
    };
  }

  /**
   * Validate the cart, reserve stock atomically and create the pending order,
   * then start the payment session. The frontend supplies NO prices — every
   * figure is recomputed from the database.
   */
  async function createOrder(
    user: User | null,
    guestCartToken: string | undefined,
    input: CreateOrderInput,
  ) {
    const cart = user
      ? await db.cart.findUnique({
          where: { userId: user.id },
          include: {
            items: {
              include: {
                variant: {
                  include: {
                    product: { include: { priceTiers: true } },
                    inventory: true,
                    images: { orderBy: { sortOrder: 'asc' }, take: 1 },
                  },
                },
              },
            },
          },
        })
      : guestCartToken
        ? await db.cart.findUnique({
            where: { guestToken: guestCartToken },
            include: {
              items: {
                include: {
                  variant: {
                    include: {
                      product: { include: { priceTiers: true } },
                      inventory: true,
                      images: { orderBy: { sortOrder: 'asc' }, take: 1 },
                    },
                  },
                },
              },
            },
          })
        : null;
    if (!cart || cart.items.length === 0) throw HttpError.badRequest('Your cart is empty');

    // Address: saved address (must belong to the customer) or a supplied one.
    let shippingAddress: Record<string, unknown>;
    if (input.addressId) {
      if (!user) throw HttpError.unauthorized('Sign in to use a saved address');
      const saved = await db.address.findFirst({ where: { id: input.addressId, userId: user.id } });
      if (!saved) throw HttpError.notFound('Saved address not found');
      shippingAddress = {
        recipientName: saved.recipientName,
        phone: saved.phone,
        line1: saved.line1,
        line2: saved.line2,
        city: saved.city,
        state: saved.state,
        lga: saved.lga,
        deliveryInstructions: saved.deliveryInstructions,
      };
    } else if (input.address) {
      shippingAddress = input.address;
    } else {
      throw HttpError.badRequest('A delivery address is required');
    }
    // The contact's name travels inside the immutable address snapshot.
    shippingAddress.fullName = input.contact.fullName;

    const settings = await getSettings(db);
    if (input.paymentOption === 'FULL_ONLINE' && !settings.fullOnlinePaymentEnabled) {
      throw HttpError.badRequest('Online payment is currently disabled');
    }
    if (!settings[DELIVERY_METHOD_ENABLED[input.deliveryMethod]]) {
      throw HttpError.badRequest('This delivery method is currently unavailable');
    }

    // Price the cart server-side.
    const productQuantities = new Map<string, number>();
    for (const item of cart.items) {
      const pid = item.variant.productId;
      productQuantities.set(pid, (productQuantities.get(pid) ?? 0) + item.quantity);
    }
    const lines: {
      variantId: string;
      productId: string;
      productName: string;
      variantName: string;
      sku: string;
      quantity: number;
      unitPrice: Decimal;
      tierMinQuantity: number | null;
      lineTotal: Decimal;
    }[] = [];
    let subtotal = new Decimal(0);
    for (const item of cart.items) {
      const product = item.variant.product;
      if (product.status !== 'ACTIVE' || !item.variant.isActive) {
        throw HttpError.conflict(`${product.name} is no longer available`);
      }
      const combined = productQuantities.get(product.id) ?? item.quantity;
      if (combined < product.minOrderQuantity) {
        throw HttpError.conflict(
          `${product.name} requires a minimum of ${product.minOrderQuantity} units`,
        );
      }
      const priced = resolveUnitPrice(product, item.variant, combined);
      const lineTotal = naira(priced.unitPrice.mul(item.quantity));
      subtotal = subtotal.add(lineTotal);
      lines.push({
        variantId: item.variantId,
        productId: product.id,
        productName: product.name,
        variantName: item.variant.name,
        sku: item.variant.sku,
        quantity: item.quantity,
        unitPrice: priced.unitPrice,
        tierMinQuantity: priced.appliedTier?.minQuantity ?? null,
        lineTotal,
      });
    }

    const zoneFee = await resolveStandardFee(
      db,
      settings,
      shippingAddress.state as string | undefined,
    );
    const deliveryFee = deliveryFeeFor(input.deliveryMethod, settings, zoneFee);

    // Coupon — validated and priced server-side only.
    let coupon: { couponId: string; code: string; discountAmount: Decimal } | null = null;
    let discountTotal = new Decimal(0);
    if (input.couponCode) {
      coupon = await resolveCoupon(db, input.couponCode, user?.id ?? null, subtotal);
      discountTotal = coupon.discountAmount;
    }
    const discountedSubtotal = naira(subtotal.sub(discountTotal));
    const total = naira(discountedSubtotal.add(deliveryFee));

    // COD commitment fee — percentage from settings only, and never silently
    // raised to the provider minimum.
    let commitmentFeePercent: Decimal | null = null;
    let commitmentFeeAmount: Decimal | null = null;
    let amountDueOnline = total;
    let amountDueOnDelivery = new Decimal(0);
    if (input.paymentOption === 'PAY_ON_DELIVERY') {
      if (!settings.payOnDeliveryEnabled || !settings.podCommitmentFeePercent) {
        throw HttpError.badRequest('Pay on Delivery is not enabled');
      }
      commitmentFeePercent = new Decimal(settings.podCommitmentFeePercent);
      commitmentFeeAmount = naira(total.mul(commitmentFeePercent).div(100));
      if (commitmentFeeAmount.lt(BACHS_MINIMUM_AMOUNT)) {
        throw HttpError.badRequest(
          `Pay on Delivery is unavailable: the commitment fee (₦${commitmentFeeAmount.toFixed(2)}) is below the ₦100 minimum online payment`,
        );
      }
      amountDueOnline = commitmentFeeAmount;
      amountDueOnDelivery = naira(total.sub(commitmentFeeAmount));
    }

    const orderNumber = await generateOrderNumber(db, settings.orderNumberPrefix || 'BR');
    const rawAccessToken = user ? null : generateToken();
    const reservationExpiry = new Date(Date.now() + deps.checkoutTtlMinutes * 60_000);
    const paymentReference = `${orderNumber}-${input.paymentOption === 'PAY_ON_DELIVERY' ? 'COMMIT' : 'FULL'}-1`;

    const order = await db.$transaction(async (tx) => {
      // Atomic stock check-and-reserve per line; any failure aborts the order.
      const reservationIds: string[] = [];
      for (const line of lines) {
        const updated = await tx.$executeRaw`
          UPDATE inventory
          SET quantity_reserved = quantity_reserved + ${line.quantity}, updated_at = NOW()
          WHERE variant_id = ${line.variantId}
            AND quantity_on_hand - quantity_reserved >= ${line.quantity}
        `;
        if (updated !== 1) {
          throw HttpError.conflict(`Insufficient stock for ${line.productName}`);
        }
        const reservation = await tx.inventoryReservation.create({
          data: {
            variantId: line.variantId,
            quantity: line.quantity,
            expiresAt: reservationExpiry,
          },
        });
        reservationIds.push(reservation.id);
      }

      const created = await tx.order.create({
        data: {
          orderNumber,
          userId: user?.id ?? null,
          email: input.contact.email,
          phone: input.contact.phone,
          paymentOption: input.paymentOption,
          subtotal,
          discountTotal,
          couponId: coupon?.couponId ?? null,
          deliveryFee,
          total,
          commitmentFeePercent,
          commitmentFeeAmount,
          amountDueOnline,
          amountDueOnDelivery,
          shippingAddress: shippingAddress as never,
          deliveryMethod: input.deliveryMethod,
          deliveryEstimate: deliveryEstimateFor(input.deliveryMethod, settings),
          customerNote: input.orderNote,
          accessTokenHash: rawAccessToken ? hashToken(rawAccessToken) : null,
          accessTokenExpiresAt: rawAccessToken
            ? new Date(Date.now() + deps.guestOrderTokenDays * 24 * 60 * 60 * 1000)
            : null,
          items: {
            create: lines.map((line) => ({
              productId: line.productId,
              variantId: line.variantId,
              productName: line.productName,
              variantName: line.variantName,
              sku: line.sku,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              tierMinQuantity: line.tierMinQuantity,
              lineTotal: line.lineTotal,
            })),
          },
          delivery: { create: {} },
          statusHistory: { create: { status: 'PENDING_PAYMENT' } },
        },
      });

      // Link the reservations we created to this order.
      await tx.inventoryReservation.updateMany({
        where: { id: { in: reservationIds } },
        data: { orderId: created.id },
      });

      // Record the redemption and consume one use — all inside the same tx.
      if (coupon) {
        await tx.couponRedemption.create({
          data: {
            couponId: coupon.couponId,
            orderId: created.id,
            userId: user?.id ?? null,
            discountAmount: discountTotal,
          },
        });
        await tx.coupon.update({
          where: { id: coupon.couponId },
          data: { timesRedeemed: { increment: 1 } },
        });
      }
      return created;
    });

    // Payment record + provider session (outside the DB transaction).
    const payment = await db.payment.create({
      data: {
        orderId: order.id,
        provider: 'BACHS',
        purpose: input.paymentOption === 'PAY_ON_DELIVERY' ? 'COMMITMENT_FEE' : 'FULL_PAYMENT',
        amount: amountDueOnline,
        reference: paymentReference,
        expiresAt: reservationExpiry,
      },
    });
    await deps.provider.refreshCredentials?.();
    const session = await deps.provider.createCheckoutSession({
      amount: amountDueOnline.toFixed(2),
      currency: 'NGN',
      reference: paymentReference,
      customerEmail: input.contact.email,
      successUrl: `${deps.webBaseUrl}/payment/result?order=${orderNumber}&reference=${paymentReference}`,
      cancelUrl: `${deps.webBaseUrl}/payment/result?order=${orderNumber}&reference=${paymentReference}&cancelled=1`,
      metadata: { orderNumber, paymentId: payment.id },
      expiresInMinutes: deps.checkoutTtlMinutes,
      idempotencyKey: payment.id,
    });
    await db.payment.update({
      where: { id: payment.id },
      data: {
        providerCheckoutId: session.checkoutId,
        checkoutUrl: session.checkoutUrl,
        expiresAt: session.expiresAt ?? reservationExpiry,
      },
    });

    // Empty the customer's cart — its contents are now an order.
    await db.cartItem.deleteMany({ where: { cartId: cart.id } });
    if (!user && cart.guestToken) {
      await db.cart.delete({ where: { id: cart.id } }).catch(() => undefined);
    }

    const notifications = deps.notifications;
    await notifications?.emit({ userId: user?.id, email: input.contact.email }, 'order.placed', {
      orderNumber,
      payUrl: session.checkoutUrl,
    });

    return {
      order: {
        ...order,
        payments: [await db.payment.findUniqueOrThrow({ where: { id: payment.id } })],
      },
      checkoutUrl: session.checkoutUrl,
      guestAccessToken: rawAccessToken,
    };
  }

  return { getQuote, createOrder, findCart };
}

export type CheckoutService = ReturnType<typeof createCheckoutService>;
