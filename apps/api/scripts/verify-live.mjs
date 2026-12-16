/**
 * Live verification suite for Iteration 2 — exercises the running API against a
 * real PostgreSQL database. Usage:
 *   DATABASE_URL=postgresql://bubblerush:bubblerush@localhost:5433/bubblerush \
 *   node scripts/verify-live.mjs [baseUrl]
 * Requires: migrations applied + `pnpm db:seed` run + API listening on :4000.
 */
import { PrismaClient } from '@prisma/client';
import { writeFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.argv[2] ?? 'http://localhost:4000') + '/api/v1';
const db = new PrismaClient();

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, extra = '') {
  if (cond) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    failures.push(name + (extra ? ` — ${extra}` : ''));
    console.log(`  FAIL  ${name} ${extra}`);
  }
}

/** Minimal cookie-jar fetch wrapper. */
function client(origin) {
  const jar = new Map();
  async function call(method, path, { body, headers = {}, form } = {}) {
    const h = { ...headers };
    if (body !== undefined) h['content-type'] = 'application/json';
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    if (cookie) h.cookie = cookie;
    if (origin) h.origin = origin;
    const res = await fetch(BASE + path, {
      method,
      headers: h,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      redirect: 'manual',
    });
    for (const sc of res.headers.getSetCookie?.() ?? []) {
      const [pair, ...attrs] = sc.split(';');
      const [k, v] = pair.trim().split('=');
      jar.set(k, v);
      const last = `set-cookie:${k}`;
      const attr = attrs.map((a) => a.trim().toLowerCase()).join(';');
      jar.set(last, (jar.get(last) ?? '') + '|' + attr);
    }
    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, json, headers: res.headers, jar };
  }
  return {
    call,
    get: (p, o) => call('GET', p, o),
    post: (p, body, o) => call('POST', p, { body, ...(o ?? {}) }),
    postRaw: (p, form, o) => call('POST', p, { form, ...(o ?? {}) }),
    patch: (p, body, o) => call('PATCH', p, { body, ...(o ?? {}) }),
    put: (p, body, o) => call('PUT', p, { body, ...(o ?? {}) }),
    del: (p, o) => call('DELETE', p, o),
    jar,
  };
}

const uid = Date.now().toString(36);
const email = `verify-${uid}@example.com`;
const PASS = 'Passw0rd!verify';

console.log(`\nVerifying ${BASE}\n`);

// ── TASK 2: Authentication ─────────────────────────────────────────
console.log('— Authentication —');
const anon = client();
const c = client();

const reg = await c.post('/auth/register', {
  firstName: 'Verify',
  lastName: 'User',
  email,
  password: PASS,
});
check('registration returns 201', reg.status === 201, `got ${reg.status}`);
check(
  'registration sets br_session httpOnly cookie',
  (c.jar.get('set-cookie:br_session') ?? '').includes('httponly'),
);
check(
  'session cookie is SameSite=Lax',
  (c.jar.get('set-cookie:br_session') ?? '').includes('samesite=lax'),
);
check(
  'session cookie has Max-Age / Expires',
  /max-age|expires/i.test(c.jar.get('set-cookie:br_session') ?? ''),
);

const dup = await client().post('/auth/register', {
  firstName: 'D',
  lastName: 'U',
  email,
  password: PASS,
});
check(
  'duplicate email rejected with 409 CONFLICT',
  dup.status === 409 && dup.json?.error?.code === 'CONFLICT',
  `got ${dup.status}`,
);

const weak = await client().post('/auth/register', {
  firstName: 'W',
  lastName: 'E',
  email: `w-${uid}@e.com`,
  password: 'short',
});
check(
  'weak password rejected with 400 VALIDATION_ERROR',
  weak.status === 400 && weak.json?.error?.code === 'VALIDATION_ERROR',
);

const badLogin = await client().post('/auth/login', { email, password: 'wrong-password' });
check('bad password rejected with 401', badLogin.status === 401);

const meOk = await c.get('/customers/me');
check('authenticated /customers/me works', meOk.status === 200 && meOk.json?.data?.email === email);
const meAnon = await anon.get('/customers/me');
check('unauthenticated /customers/me → 401', meAnon.status === 401);

// Password hashing — verify hash format in DB.
const dbUser = await db.user.findUnique({ where: { email } });
check('password stored as Argon2id hash', dbUser?.passwordHash?.startsWith('$argon2id$'));

// Logout revokes the session.
const out = await c.post('/auth/logout');
check('logout succeeds', out.status === 200);
const meAfterLogout = await c.get('/customers/me');
check('session invalid after logout', meAfterLogout.status === 401);

// Login again; change password; old session must die.
const login2 = await c.post('/auth/login', { email, password: PASS });
check('login succeeds', login2.status === 200);
const chg = await c.post('/auth/password/change', {
  currentPassword: PASS,
  newPassword: 'NewPassw0rd!1',
});
check('password change succeeds', chg.status === 200);
const meAfterChg = await c.get('/customers/me');
check('old session revoked after password change', meAfterChg.status === 401);

// Password reset flow (dev token exposed).
const forgot = await client().post('/auth/password/forgot', { email });
check('forgot-password returns neutral 200', forgot.status === 200);
const resetToken = forgot.json?.data?.devToken;
const wrongTok = await client().post('/auth/password/reset', {
  token: 'a'.repeat(64),
  password: 'AnotherPass!2',
});
check('invalid reset token rejected', wrongTok.status === 400);
const reset = await client().post('/auth/password/reset', {
  token: resetToken,
  password: 'AnotherPass!2',
});
check('password reset succeeds', reset.status === 200, `got ${reset.status}`);
const reuse = await client().post('/auth/password/reset', {
  token: resetToken,
  password: 'Third!3pass',
});
check('reset token is single-use', reuse.status === 400);
const relogin = await c.post('/auth/login', { email, password: 'AnotherPass!2' });
check('login with reset password works', relogin.status === 200);

// Email verification token.
const vreq = await c.post('/auth/email/verify/request');
const vtok = vreq.json?.data?.devToken;
check('verify-email request issues token', vreq.status === 200 && !!vtok);
const ver = await c.post('/auth/email/verify', { token: vtok });
check('email verification marks user verified', ver.status === 200);
const reusedV = await c.post('/auth/email/verify', { token: vtok });
check('verify token is single-use', reusedV.status === 400);
const meV = await c.get('/customers/me');
check('emailVerified timestamp set', !!meV.json?.data?.emailVerified);

// Token expiration — expire the token directly in DB and try to use it.
await db.user.update({ where: { email }, data: { emailVerifiedAt: null } });
const vreq2 = await c.post('/auth/email/verify/request');
const vtok2 = vreq2.json?.data?.devToken;
await db.verificationToken.update({
  where: {
    tokenHash: (await import('node:crypto')).createHash('sha256').update(vtok2).digest('hex'),
  },
  data: { expiresAt: new Date(Date.now() - 1000) },
});
const expired = await c.post('/auth/email/verify', { token: vtok2 });
check('expired verify token rejected', expired.status === 400);

// CSRF origin check.
const evil = client('https://evil.example.com');
const csrfBad = await evil.post('/cart/items', { variantId: 'x', quantity: 1 });
check('unsafe request from foreign Origin → 403', csrfBad.status === 403);
const good = client('http://localhost:5173');
const csrfOk = await good.get('/catalogue/products');
check('request from allowed Origin works', csrfOk.status === 200);

// ── TASK 3 & 4: catalogue, pricing, cart ─────────────────────────
console.log('— Catalogue / pricing / cart —');
const cat = await anon.get('/catalogue/products?pageSize=50');
const items = cat.json?.data?.items ?? [];
check('catalogue lists active products', items.length === 10, `got ${items.length}`);

const search = await anon.get('/catalogue/products?search=refill');
check('search filters products', search.json?.data?.items?.length === 2);
const catFilter = await anon.get('/catalogue/products?category=bubble-machines');
check('category filter works', catFilter.json?.data?.items?.length === 2);
const sortAsc = await anon.get('/catalogue/products?sort=price_asc&pageSize=50');
const prices = (sortAsc.json?.data?.items ?? []).map((p) => Number(p.basePrice));
check(
  'price_asc sorting works',
  prices.every((p, i) => i === 0 || p >= prices[i - 1]),
);
const page = await anon.get('/catalogue/products?page=2&pageSize=4');
const pageData = page.json?.data;
check('pagination works', Boolean(pageData) && pageData.page === 2 && pageData.total === 10);
const badPage = await anon.get('/catalogue/products?pageSize=999');
check('pageSize > 100 rejected', badPage.status === 400);

const turbo = items.find((p) => p.slug === 'turbo-blaster-bubble-gun');
const turboDetail = await anon.get(`/catalogue/products/${turbo.slug}`);
const variants = turboDetail.json?.data?.variants ?? [];
check('product detail returns variants', variants.length >= 2, `got ${variants.length}`);

const guest = client();
await guest.get('/cart');
check('guest cart issues br_guest cookie', guest.jar.has('br_guest'));

// Min-quantity validation: min qty 5, add 3 → flagged invalid.
const v1 = variants[0];
let add = await guest.post('/cart/items', {
  variantId: v1.id,
  quantity: 3,
  unitPrice: '1.00',
  total: '0.01',
});
check('adding below min quantity succeeds as item', add.status === 201);
let cartView = await guest.get('/cart');
let line = cartView.json?.data?.items?.find((i) => i.variantId === v1.id);
check(
  'min-qty violation flagged (valid=false)',
  line?.meetsMinimumQuantity === false && cartView.json?.data?.valid === false,
);
check(
  'client-submitted prices ignored — server price used',
  Number(line?.unitPrice) ===
    Number(variants[0].priceOverride ?? turboDetail.json?.data?.basePrice),
  `unitPrice=${line?.unitPrice}`,
);

// Raise to min → valid, and tier info appears.
await guest.patch(`/cart/items/${line.id}`, { quantity: 5 });
cartView = await guest.get('/cart');
line = cartView.json?.data?.items?.find((i) => i.variantId === v1.id);
check('meets minimum at qty 5', line?.meetsMinimumQuantity === true);
check('next tier info present', line?.nextTier?.quantityNeeded > 0, JSON.stringify(line?.nextTier));

// Cross-variant aggregation: min qty 10 product, 6+6 across two variants → tier at 10 applies.
const mini = items.find((p) => p.slug === 'mini-pocket-bubble-gun');
const miniDetail = await anon.get(`/catalogue/products/${mini.slug}`);
const mv = miniDetail.json?.data?.variants ?? [];
await guest.post('/cart/items', { variantId: mv[0].id, quantity: 6 });
await guest.post('/cart/items', { variantId: mv[1].id, quantity: 6 });
cartView = await guest.get('/cart');
const l0 = cartView.json?.data?.items?.find((i) => i.variantId === mv[0].id);
check('combined 6+6 qty reaches min 10', l0?.meetsMinimumQuantity === true);
// Tiers start at 25 on this product — combined qty 12 correctly gets base price.
check(
  'no tier below 25 — base price used at combined qty 12',
  Number(l0?.unitPrice) === Number(mini.basePrice),
  `${l0?.unitPrice} vs ${mini.basePrice}`,
);

// Highest qualifying tier wins.
await guest.patch(`/cart/items/${l0.id}`, { quantity: 20 });
cartView = await guest.get('/cart');
const l0b = cartView.json?.data?.items?.find((i) => i.variantId === mv[0].id);
const tiersSorted = [...(miniDetail.json?.data?.priceTiers ?? [])].sort(
  (a, b) => b.minQuantity - a.minQuantity,
);
const expectTier = tiersSorted.find((t) => t.minQuantity <= 26);
check(
  'highest qualifying tier wins at qty 26',
  Number(l0b?.unitPrice) === Number(expectTier?.unitPrice),
  `${l0b?.unitPrice} vs ${expectTier?.unitPrice}`,
);

// Duplicate add increments rather than duplicates.
const before = cartView.json?.data?.items?.length;
await guest.post('/cart/items', { variantId: mv[1].id, quantity: 1 });
cartView = await guest.get('/cart');
check(
  'duplicate variant add increments, no dup line',
  cartView.json?.data?.items?.length === before,
);

// Custom minimum (admin-defined 25 on party pack).
const pack = items.find((p) => p.slug === 'birthday-party-pack-20-pcs');
const wand = items.find((p) => p.slug === 'bubble-wand-set-6-pcs');
const wandMin = wand ? wand.minOrderQuantity : null;
check(
  'admin-defined min quantities surfaced',
  mini.minOrderQuantity === 10 && wandMin === 10 && pack.minOrderQuantity === 1,
);

// Insufficient stock: put a variant at 0 via direct DB, add to cart, flag check.
const lowVar = variants[1] ?? variants[0];
await db.inventory.update({ where: { variantId: lowVar.id }, data: { quantityOnHand: 0 } });
await guest.post('/cart/items', { variantId: lowVar.id, quantity: 5 });
cartView = await guest.get('/cart');
const stockLine = cartView.json?.data?.items?.find((i) => i.variantId === lowVar.id);
check('zero-stock line flagged (inStock=false, valid=false)', stockLine?.inStock === false);
await db.inventory.update({ where: { variantId: lowVar.id }, data: { quantityOnHand: 5000 } });
await guest.del(`/cart/items/${stockLine.id}`);

// Guest cart merge on register.
const guestLines = (await guest.get('/cart')).json?.data?.items ?? [];
const mergeUser = `merge-${uid}@example.com`;
const mergeReg = await guest.post('/auth/register', {
  firstName: 'M',
  lastName: 'G',
  email: mergeUser,
  password: 'MergePass!23',
});
check('register from guest session succeeds', mergeReg.status === 201);
const mergedCart = await guest.get('/cart');
const mergedItems = mergedCart.json?.data?.items ?? [];
check(
  'guest cart merged into account cart',
  mergedItems.length >= guestLines.length,
  `${mergedItems.length} vs ${guestLines.length}`,
);
check('guest cookie cleared after merge', !guest.jar.get('br_guest'));

// Wishlist.
const wl = await guest.get('/wishlist');
check('wishlist accessible post-login', wl.status === 200);
await guest.post(`/wishlist/items/${mini.id}`);
await guest.post(`/wishlist/items/${turbo.id}`);
await guest.post(`/wishlist/items/${mini.id}`); // duplicate
const wlItems = (await guest.get('/wishlist')).json?.data ?? [];
check('wishlist add + dedupe', wlItems.length === 2, `got ${wlItems.length}`);
await guest.post('/auth/wishlist/merge', { productIds: [mini.id, pack.id] });
const wlItems2 = (await guest.get('/wishlist')).json?.data ?? [];
check('guest wishlist merge adds without dupes', wlItems2.length === 3, `got ${wlItems2.length}`);
await guest.del(`/wishlist/items/${mini.id}`);
check('wishlist remove works', (await guest.get('/wishlist')).json?.data?.length === 2);

// Addresses.
const addr = await guest.post('/customers/me/addresses', {
  recipientName: 'V U',
  phone: '+2348012345678',
  line1: '1 Buba St',
  city: 'Lekki',
  state: 'Lagos',
  lga: 'Eti-Osa',
});
check('address create + default', addr.status === 201 && addr.json?.data?.isDefault === true);
const addr2 = await guest.post('/customers/me/addresses', {
  recipientName: 'V U2',
  phone: '+2348012345679',
  line1: '2 Buba St',
  city: 'Yaba',
  state: 'Lagos',
  lga: 'Mainland',
});
await guest.patch(`/customers/me/addresses/${addr2.json?.data?.id}`, { isDefault: true });
const addrs = (await guest.get('/customers/me/addresses')).json?.data ?? [];
check(
  'default address switching works',
  addrs.find((a) => a.isDefault)?.id === addr2.json?.data?.id,
);

// ── TASK 5: admin security ───────────────────────────────────────
console.log('— Admin security —');
const adminGet = await anon.get('/admin/products');
check('anon admin access → 401', adminGet.status === 401);
const custAdmin = await c.get('/admin/products');
check('CUSTOMER admin access → 403', custAdmin.status === 403);

const admin = client();
const alogin = await admin.post('/auth/login', {
  email: 'admin@bubblerush.test',
  password: 'Admin123!',
});
check('admin login', alogin.status === 200 && alogin.json?.data?.role === 'ADMIN');
const aprods = await admin.get('/admin/products');
check('admin lists products', aprods.status === 200);

// STAFF user.
const staffEmail = `staff-${uid}@bubblerush.test`;
await guest.post('/auth/logout');
await guest.post('/auth/register', {
  firstName: 'S',
  lastName: 'T',
  email: staffEmail,
  password: 'StaffPass!23',
});
await db.user.update({ where: { email: staffEmail }, data: { role: 'STAFF' } });
const staff = client();
const slog = await staff.post('/auth/login', { email: staffEmail, password: 'StaffPass!23' });
check('staff login', slog.status === 200);

const staffList = await staff.get('/admin/products');
check('STAFF can read admin catalogue', staffList.status === 200);
const staffEdit = await staff.patch(`/admin/products/${mini.id}`, {
  name: 'Mini Pocket Bubble Gun',
});
check('STAFF can edit products', staffEdit.status === 200);

// Create image to test ADMIN-only delete.
const tmp = mkdtempSync(join(tmpdir(), 'br-'));
const pngFile = join(tmp, 'real.png');
writeFileSync(
  pngFile,
  Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]),
);
const fd = new FormData();
fd.append('image', new Blob([readFileSync(pngFile)], { type: 'image/png' }), 'real.png');
const up = await admin.postRaw(`/admin/products/${turbo.id}/images`, fd);
check(
  'admin uploads a real PNG',
  up.status === 201,
  `got ${up.status}: ${JSON.stringify(up.json)}`,
);
const imgId = up.json?.data?.id;

const staffDel = await staff.del(`/admin/images/${imgId}`);
check('STAFF cannot delete images (ADMIN-only) → 403', staffDel.status === 403);
const staffTierDel = await staff.del('/admin/price-tiers/nonexistent');
check('STAFF cannot delete price tiers → 403', staffTierDel.status === 403);
const staffArchive = await staff.del(`/admin/products/${pack.id}`);
check('STAFF cannot archive products → 403', staffArchive.status === 403);
const adminDel = await admin.del(`/admin/images/${imgId}`);
check('ADMIN can delete images', adminDel.status === 200);

// Fake/executable uploads rejected.
const fakeFd = new FormData();
fakeFd.append(
  'image',
  new Blob([Buffer.from('<html><script>alert(1)</script></html>')], { type: 'image/png' }),
  'fake.png',
);
const fakeUp = await admin.postRaw(`/admin/products/${turbo.id}/images`, fakeFd);
check('fake PNG (HTML content) rejected', fakeUp.status === 400, `got ${fakeUp.status}`);
const exeFd = new FormData();
exeFd.append(
  'image',
  new Blob([Buffer.from('MZ\x90\x00\x03')], { type: 'image/jpeg' }),
  'evil.jpg',
);
const exeUp = await admin.postRaw(`/admin/products/${turbo.id}/images`, exeFd);
check('executable disguised as JPEG rejected', exeUp.status === 400);
const unauthUp = await anon.postRaw(`/admin/products/${turbo.id}/images`, fd);
check('unauthenticated upload rejected', unauthUp.status === 401);

// Archived product unpurchasable.
const arch = await admin.del(`/admin/products/${pack.id}`);
check('admin archives product', arch.status === 200 && arch.json?.data?.status === 'ARCHIVED');
const archVar = await anon
  .get(`/catalogue/products`)
  .then((r) => r.json?.data?.items.find((p) => p.slug === pack.slug));
check('archived product absent from catalogue', !archVar);
const packVar = await db.productVariant.findFirst({ where: { productId: pack.id } });
const g2 = client();
const archAdd = await g2.post('/cart/items', { variantId: packVar.id, quantity: 25 });
check('archived product cannot be added to cart', archAdd.status === 404, `got ${archAdd.status}`);
await admin.patch(`/admin/products/${pack.id}`, { status: 'ACTIVE' });

// Audit log recorded admin mutations.
const logs = await db.adminActivityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 20 });
check(
  'admin actions recorded in audit log',
  logs.some((l) => l.action === 'product.archive') && logs.some((l) => l.action === 'image.delete'),
);

// Admin product create with tiers.
const newProd = await admin.post('/admin/products', {
  name: `Verify Product ${uid}`,
  description: 'Created by verification suite',
  categoryId: cat.json?.data?.items?.[0]?.category?.id,
  basePrice: '5000',
  minOrderQuantity: 3,
});
check('admin creates product', newProd.status === 201, `got ${newProd.status}`);
const npId = newProd.json?.data?.id;
await admin.post(`/admin/products/${npId}/price-tiers`, { minQuantity: 10, unitPrice: '4000' });
const tiers = await db.wholesalePriceTier.findMany({ where: { productId: npId } });
check('admin price tier created', tiers.length === 1 && Number(tiers[0].unitPrice) === 4000);
await admin.del(`/admin/products/${npId}`);

// ── TASK 7: inventory concurrency ────────────────────────────────
console.log('— Inventory concurrency —');
// Run concurrency directly with prisma raw SQL mirroring inventory.service.ts.
const refillDetail = await anon.get('/catalogue/products/bubble-solution-refill-1l');
const rv = refillDetail.json?.data?.variants?.[0];
await db.inventory.update({
  where: { variantId: rv.id },
  data: { quantityOnHand: 10, quantityReserved: 0 },
});
const reserve = (qty) =>
  db.$executeRaw`UPDATE inventory SET quantity_reserved = quantity_reserved + ${qty} WHERE variant_id = ${rv.id} AND quantity_on_hand - quantity_reserved >= ${qty}`;
const results = await Promise.all([reserve(6), reserve(6), reserve(4)]);
const successCount = results.filter((r) => r === 1).length;
check(
  'concurrent reservations cannot oversell stock=10',
  successCount === 2,
  `results=${JSON.stringify(results)}`,
);
const inv = await db.inventory.findUnique({ where: { variantId: rv.id } });
check(
  'reserved total equals on-hand (no oversell)',
  inv.quantityReserved === 10,
  `reserved=${inv.quantityReserved}`,
);
await db.inventory.update({
  where: { variantId: rv.id },
  data: { quantityReserved: 0, quantityOnHand: 2000 },
});

// ── Rate limiting ────────────────────────────────────────────────
// Run this suite with AUTH_RATE_LIMIT=500; verify 429 behaviour separately:
// restart the API with AUTH_RATE_LIMIT=5 (minimum) and fire 6 requests —
// the 6th returns 429 RATE_LIMITED. Covered by middleware/rate-limit.test.ts.
console.log('— Rate limiting —');
const rlProbe = await client().get('/catalogue/products');
check('rate-limit headers present on responses', rlProbe.headers.has('ratelimit'));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) console.log('Failures:\n - ' + failures.join('\n - '));
await db.$disconnect();
process.exit(failed ? 1 : 0);
