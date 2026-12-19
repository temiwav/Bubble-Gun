/**
 * Provision (or promote) the production admin user — no demo data.
 *
 *   DATABASE_URL=… ADMIN_EMAIL=admin@bubblerush.ng ADMIN_PASSWORD=<strong> \
 *   node scripts/provision-admin.mjs
 *
 * Safe to re-run: upserts by email and resets the password hash each time.
 * The password is read from the environment, never printed or stored.
 */
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD.');
  process.exit(1);
}
if (password.length < 10) {
  console.error('ADMIN_PASSWORD must be at least 10 characters.');
  process.exit(1);
}

const db = new PrismaClient();
const admin = await db.user.upsert({
  where: { email },
  update: {
    role: 'ADMIN',
    isActive: true,
    passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
  },
  create: {
    email,
    passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
    firstName: process.env.ADMIN_FIRST_NAME ?? 'Store',
    lastName: process.env.ADMIN_LAST_NAME ?? 'Admin',
    role: 'ADMIN',
    emailVerifiedAt: new Date(),
    wishlist: { create: {} },
  },
});
console.log(`Admin provisioned: ${admin.email}`);
await db.$disconnect();
