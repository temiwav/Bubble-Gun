import type { Prisma, PrismaClient } from '@prisma/client';
import type { Request } from 'express';

/** Append-only record of an admin/staff mutation. */
export async function auditLog(
  db: PrismaClient,
  req: Request,
  entry: {
    action: string;
    entityType: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await db.adminActivityLog.create({
    data: {
      actorId: req.res?.locals.user?.id,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      metadata: entry.metadata as Prisma.InputJsonValue | undefined,
      ipAddress: req.ip,
      userAgent:
        typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
    },
  });
}
