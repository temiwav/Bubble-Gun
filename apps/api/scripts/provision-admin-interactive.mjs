/**
 * Interactive first-admin provisioning for production.
 *
 * Prompts for the admin email + password with masked input, checks for
 * conflicts, provisions via Argon2id (same as provision-admin.mjs), then
 * verifies the account by logging in against the live API.
 *
 * Credentials are held in memory only — never written to disk, logs, or Vercel.
 *
 * Usage:
 *   cd apps/api
 *   node scripts/provision-admin-interactive.mjs
 *   node scripts/provision-admin-interactive.mjs --api https://api.bubblegun.shop
 */
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import readline from 'node:readline';
import { stdin as input, stdout as output } from 'node:process';

const API_BASE =
  process.argv.find((a, i) => process.argv[i - 1] === '--api') ??
  'https://api.bubblegun.shop';
const API = `${API_BASE.replace(/\/$/, '')}/api/v1`;

function ask(prompt, { mask = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input, output, terminal: true });
    if (mask) {
      rl._writeToOutput = (s) => rl.output.write(rl.stdoutMuted ? '*' : s);
      rl.stdoutMuted = true;
    }
    rl.question(prompt, (answer) => {
      rl.close();
      if (mask) output.write('\n');
      resolve(answer);
    });
  });
}

const email = (await ask('Admin email: ')).trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('Invalid email address.');
  process.exit(1);
}
const password = await ask('Admin password (min 10 chars, hidden): ', { mask: true });
const confirm = await ask('Confirm password: ', { mask: true });
if (password.length < 10) {
  console.error('Password must be at least 10 characters.');
  process.exit(1);
}
if (password !== confirm) {
  console.error('Passwords do not match.');
  process.exit(1);
}

const db = new PrismaClient();

const existing = await db.user.findUnique({ where: { email } });
if (existing && existing.role === 'CUSTOMER') {
  console.error(
    `\nCONFLICT: ${email} is an existing CUSTOMER account. Provisioning would` +
      ` promote it — aborted for safety. Use a different admin email or approve` +
      ` promotion explicitly.`,
  );
  await db.$disconnect();
  process.exit(1);
}

if (existing) {
  const matches = await argon2
    .verify(existing.passwordHash ?? '', password, { type: argon2.argon2id })
    .catch(() => false);
  if (existing.role === 'ADMIN' && matches) {
    console.log(`\n${email} is already an ADMIN and the password verifies — nothing to do.`);
  } else {
    await db.user.update({
      where: { id: existing.id },
      data: {
        role: 'ADMIN',
        isActive: true,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
      },
    });
    console.log(`\n${email} promoted to ADMIN (password updated).`);
  }
} else {
  await db.user.create({
    data: {
      email,
      passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      firstName: 'Store',
      lastName: 'Admin',
      role: 'ADMIN',
      isActive: true,
      emailVerifiedAt: new Date(),
      wishlist: { create: {} },
    },
  });
  console.log(`\nAdmin provisioned: ${email}`);
}
await db.$disconnect();

// ── Live login verification against the production API ──────────────
console.log(`\nVerifying login at ${API} …`);
const login = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
const setCookie = login.headers.get('set-cookie') ?? '';
const cookie = setCookie.split(';')[0];
const loginBody = await login.json().catch(() => ({}));

if (!login.ok) {
  console.error(`Login failed (${login.status}): ${loginBody?.error?.message ?? 'unknown'}`);
  process.exit(1);
}
const me = loginBody?.data;
console.log(
  `Login OK — role=${me?.role} | cookie ${/HttpOnly/.test(setCookie) ? 'HttpOnly ' : ''}` +
    `${/Secure/.test(setCookie) ? 'Secure ' : ''}${/SameSite=[A-Za-z]+/.test(setCookie) ? setCookie.match(/SameSite=[A-Za-z]+/)[0] : ''}`,
);

const admin = await fetch(`${API}/admin/orders`, { headers: { cookie } });
console.log(`Admin route /admin/orders → ${admin.status} ${admin.ok ? '(access granted)' : '(DENIED)'}`);

await fetch(`${API}/auth/logout`, { method: 'POST', headers: { cookie } });
console.log('\nDone. Sign in at https://bubblegun.shop/login → dashboard at /admin');
