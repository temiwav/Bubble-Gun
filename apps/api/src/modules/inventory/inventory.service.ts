import type { PrismaClient } from '@prisma/client';

/**
 * Inventory reservation service — the strategy checkout (Iteration 3) will use
 * to prevent overselling.
 *
 * Strategy: optimistic reservation with a single atomic UPDATE. A reservation
 * succeeds only when `quantity_on_hand - quantity_reserved >= requested`, and
 * the whole cart's items are reserved in one transaction — if any line fails,
 * the transaction rolls back and nothing is oversold. Reservations are released
 * on order cancellation/expiry and converted to a decrement of `quantity_on_hand`
 * on fulfilment.
 *
 * The UPDATE … WHERE pattern is race-safe: two concurrent checkouts serialise on
 * the inventory row lock, so the second one sees the first's committed
 * `quantity_reserved` before its own guard is evaluated.
 */
export function createInventoryService(db: PrismaClient) {
  /**
   * Atomically reserve `quantity` units for `variantId`.
   * Returns true on success, false when available stock is insufficient.
   */
  async function reserveStock(variantId: string, quantity: number): Promise<boolean> {
    const updated = await db.$executeRaw`
      UPDATE inventory
      SET quantity_reserved = quantity_reserved + ${quantity}, updated_at = NOW()
      WHERE variant_id = ${variantId}
        AND quantity_on_hand - quantity_reserved >= ${quantity}
    `;
    return updated === 1;
  }

  /** Release a previously made reservation (cart abandonment, checkout failure). */
  async function releaseStock(variantId: string, quantity: number): Promise<void> {
    await db.$executeRaw`
      UPDATE inventory
      SET quantity_reserved = GREATEST(quantity_reserved - ${quantity}, 0), updated_at = NOW()
      WHERE variant_id = ${variantId}
    `;
  }

  /**
   * Fulfil a reservation: decrement both on-hand and reserved.
   * Returns false if there was no sufficient reservation to fulfil.
   */
  async function fulfilStock(variantId: string, quantity: number): Promise<boolean> {
    const updated = await db.$executeRaw`
      UPDATE inventory
      SET quantity_on_hand = quantity_on_hand - ${quantity},
          quantity_reserved = quantity_reserved - ${quantity},
          updated_at = NOW()
      WHERE variant_id = ${variantId}
        AND quantity_reserved >= ${quantity}
        AND quantity_on_hand >= ${quantity}
    `;
    return updated === 1;
  }

  /**
   * Reserve every line of a cart atomically. If any variant cannot satisfy the
   * requested quantity, the transaction rolls back and the list of failures is
   * returned — no partial reservations survive.
   */
  async function reserveCart(
    lines: { variantId: string; quantity: number }[],
  ): Promise<{ ok: true } | { ok: false; failures: string[] }> {
    const failures: string[] = [];
    try {
      await db.$transaction(async (tx) => {
        for (const line of lines) {
          const updated = await tx.$executeRaw`
            UPDATE inventory
            SET quantity_reserved = quantity_reserved + ${line.quantity}, updated_at = NOW()
            WHERE variant_id = ${line.variantId}
              AND quantity_on_hand - quantity_reserved >= ${line.quantity}
          `;
          if (updated !== 1) failures.push(line.variantId);
        }
        if (failures.length > 0) throw new Rollback();
      });
      return { ok: true };
    } catch (e) {
      if (e instanceof Rollback) return { ok: false, failures };
      throw e;
    }
  }

  return { reserveStock, releaseStock, fulfilStock, reserveCart };
}

class Rollback extends Error {}

export type InventoryService = ReturnType<typeof createInventoryService>;
