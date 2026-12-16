import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { addressSchema, updateProfileSchema, type AddressInput } from '@bubblerush/shared';
import { HttpError } from '../../lib/http-error.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { publicUser, type AuthService } from '../auth/auth.service.js';

export function createCustomersRouter(db: PrismaClient, auth: AuthService): Router {
  const router = Router();
  router.use(requireAuth());

  router.get('/me', (_req, res) => {
    res.json({ data: publicUser(res.locals.user!) });
  });

  router.patch('/me', validate({ body: updateProfileSchema }), async (req, res) => {
    const user = await auth.updateProfile(
      res.locals.user!.id,
      res.locals.validated!.body as Parameters<typeof auth.updateProfile>[1],
    );
    res.json({ data: publicUser(user) });
  });

  router.get('/me/addresses', async (_req, res) => {
    const addresses = await db.address.findMany({
      where: { userId: res.locals.user!.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    res.json({ data: addresses });
  });

  router.post('/me/addresses', validate({ body: addressSchema }), async (req, res) => {
    const input = res.locals.validated!.body as AddressInput;
    const userId = res.locals.user!.id;
    const address = await db.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      const count = await tx.address.count({ where: { userId } });
      return tx.address.create({
        data: { ...input, userId, isDefault: input.isDefault ?? count === 0 },
      });
    });
    res.status(201).json({ data: address });
  });

  router.patch(
    '/me/addresses/:id',
    validate({ body: addressSchema.partial() }),
    async (req, res) => {
      const userId = res.locals.user!.id;
      const existing = await db.address.findFirst({ where: { id: req.params.id!, userId } });
      if (!existing) throw HttpError.notFound('Address not found');
      const input = res.locals.validated!.body as Partial<AddressInput>;
      const address = await db.$transaction(async (tx) => {
        if (input.isDefault === true) {
          await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
        }
        return tx.address.update({ where: { id: existing.id }, data: input });
      });
      res.json({ data: address });
    },
  );

  router.delete('/me/addresses/:id', async (req, res) => {
    const existing = await db.address.findFirst({
      where: { id: req.params.id!, userId: res.locals.user!.id },
    });
    if (!existing) throw HttpError.notFound('Address not found');
    await db.address.delete({ where: { id: existing.id } });
    res.json({ data: { success: true } });
  });

  return router;
}
