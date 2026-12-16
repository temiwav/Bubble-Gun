/**
 * Seed script: admin user, categories, products with variants, wholesale price
 * tiers, inventory and clearly-labelled placeholder product images (SVG).
 *
 * Placeholder images are generated into UPLOAD_DIR so no external assets or
 * credentials are required. Replace with authentic product photographs via the
 * admin image upload endpoint when available.
 *
 * Run: pnpm --filter @bubblerush/api db:seed
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR ?? 'uploads');
const PUBLIC_URL = process.env.UPLOAD_PUBLIC_URL ?? '/uploads';

function placeholderSvg(title: string, colorA: string, colorB: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${colorA}"/>
      <stop offset="1" stop-color="${colorB}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="600" fill="url(#g)"/>
  <circle cx="150" cy="120" r="60" fill="rgba(255,255,255,0.18)"/>
  <circle cx="650" cy="480" r="80" fill="rgba(255,255,255,0.14)"/>
  <circle cx="620" cy="140" r="35" fill="rgba(255,255,255,0.2)"/>
  <circle cx="230" cy="430" r="45" fill="rgba(255,255,255,0.12)"/>
  <text x="400" y="280" font-family="Arial, sans-serif" font-size="44" font-weight="bold" fill="#ffffff" text-anchor="middle">${title}</text>
  <text x="400" y="340" font-family="Arial, sans-serif" font-size="24" fill="rgba(255,255,255,0.85)" text-anchor="middle">Placeholder product image</text>
</svg>`;
}

async function writePlaceholder(slug: string, title: string, colorA: string, colorB: string) {
  const key = `seed/${slug}.svg`;
  const path = join(UPLOAD_DIR, key);
  await mkdir(join(path, '..'), { recursive: true });
  await writeFile(path, placeholderSvg(title, colorA, colorB));
  return { storageKey: key, url: `${PUBLIC_URL}/${key}` };
}

type ProductSpec = {
  name: string;
  category: string;
  colors: [string, string];
  basePrice: string;
  compareAtPrice: string | null;
  minOrderQuantity: number;
  isFeatured: boolean;
  description: string;
  tiers: { minQuantity: number; unitPrice: string; label?: string }[];
  stock: number;
  extraVariants?: { skuSuffix: string; name: string; stock: number; priceOverride?: string }[];
};

const PRODUCTS: ProductSpec[] = [
  {
    name: 'Turbo Blaster Bubble Gun',
    category: 'Bubble Guns',
    colors: ['#1a5cf5', '#03b6d3'],
    extraVariants: [
      { skuSuffix: 'BLUE', name: 'Electric Blue', stock: 130 },
      { skuSuffix: 'PINK', name: 'Neon Pink', stock: 110 },
    ],
    basePrice: '3500.00',
    compareAtPrice: '4500.00',
    minOrderQuantity: 5,
    isFeatured: true,
    description:
      'Motorised bubble gun blasting hundreds of bubbles per minute. Battery operated, leak-proof reservoir, LED light-up nozzle. Ages 3+.',
    tiers: [
      { minQuantity: 10, unitPrice: '3200.00', label: 'Buy 10+' },
      { minQuantity: 50, unitPrice: '2900.00', label: 'Buy 50+' },
    ],
    stock: 240,
  },
  {
    name: 'Gatling Bubble Blaster',
    category: 'Bubble Guns',
    colors: ['#7c33f5', '#ff4fd8'],
    basePrice: '5200.00',
    compareAtPrice: null,
    minOrderQuantity: 5,
    isFeatured: true,
    description:
      'Rotating 8-wand bubble blaster with rechargeable battery. High output, party favourite.',
    tiers: [{ minQuantity: 20, unitPrice: '4800.00', label: 'Buy 20+' }],
    stock: 120,
  },
  {
    name: 'Mini Pocket Bubble Gun',
    category: 'Bubble Guns',
    colors: ['#03b6d3', '#b6ff3b'],
    extraVariants: [
      { skuSuffix: 'AQUA', name: 'Aqua', stock: 260 },
      { skuSuffix: 'LIME', name: 'Lime', stock: 240 },
    ],
    basePrice: '1800.00',
    compareAtPrice: '2200.00',
    minOrderQuantity: 10,
    isFeatured: false,
    description: 'Pocket-size bubble gun, ideal party-bag filler. Includes 60ml solution.',
    tiers: [
      { minQuantity: 25, unitPrice: '1600.00' },
      { minQuantity: 100, unitPrice: '1400.00' },
    ],
    stock: 500,
  },
  {
    name: 'Storm Bubble Machine Pro',
    category: 'Bubble Machines',
    colors: ['#1a5cf5', '#7c33f5'],
    basePrice: '28000.00',
    compareAtPrice: '34000.00',
    minOrderQuantity: 2,
    isFeatured: true,
    description:
      'Professional bubble machine for events and venues. 500ml tank, remote control, 3-speed fan. Produces thousands of bubbles per minute.',
    tiers: [
      { minQuantity: 5, unitPrice: '26500.00' },
      { minQuantity: 10, unitPrice: '25000.00' },
    ],
    stock: 45,
  },
  {
    name: 'Party Pod Bubble Machine',
    category: 'Bubble Machines',
    colors: ['#ff4fd8', '#7c33f5'],
    basePrice: '15500.00',
    compareAtPrice: null,
    minOrderQuantity: 3,
    isFeatured: false,
    description: 'Compact plug-in bubble machine for birthdays and small venues.',
    tiers: [{ minQuantity: 10, unitPrice: '14200.00' }],
    stock: 80,
  },
  {
    name: 'Bubble Solution Refill 1L',
    category: 'Accessories',
    colors: ['#03b6d3', '#1a5cf5'],
    basePrice: '2500.00',
    compareAtPrice: null,
    minOrderQuantity: 5,
    isFeatured: false,
    description:
      'Premium non-toxic bubble solution. Extra-strong film for bigger, longer-lasting bubbles.',
    tiers: [
      { minQuantity: 20, unitPrice: '2200.00' },
      { minQuantity: 50, unitPrice: '2000.00' },
    ],
    stock: 800,
  },
  {
    name: 'Bubble Solution Refill 5L',
    category: 'Accessories',
    colors: ['#0691b1', '#03b6d3'],
    basePrice: '9800.00',
    compareAtPrice: '11500.00',
    minOrderQuantity: 2,
    isFeatured: false,
    description: 'Bulk 5-litre refill for machines and high-volume events.',
    tiers: [{ minQuantity: 10, unitPrice: '9000.00' }],
    stock: 150,
  },
  {
    name: 'Birthday Party Pack (20 pcs)',
    category: 'Party Packs',
    colors: ['#ffe14f', '#ff4fd8'],
    basePrice: '32000.00',
    compareAtPrice: '38000.00',
    minOrderQuantity: 1,
    isFeatured: true,
    description:
      'Everything for a bubble-themed party: 10 mini bubble guns, 4 bottles of solution, 6 bubble wands.',
    tiers: [
      { minQuantity: 5, unitPrice: '29500.00' },
      { minQuantity: 15, unitPrice: '27500.00' },
    ],
    stock: 60,
  },
  {
    name: 'School Fun Day Pack (50 pcs)',
    category: 'Party Packs',
    colors: ['#b6ff3b', '#03b6d3'],
    basePrice: '68000.00',
    compareAtPrice: null,
    minOrderQuantity: 1,
    isFeatured: false,
    description: 'Bulk pack for schools and events: 30 mini guns, 15 wands, 5 litres of solution.',
    tiers: [{ minQuantity: 5, unitPrice: '64000.00' }],
    stock: 30,
  },
  {
    name: 'Bubble Wand Set (6 pcs)',
    category: 'Accessories',
    colors: ['#a685ff', '#1fd3ed'],
    basePrice: '1200.00',
    compareAtPrice: null,
    minOrderQuantity: 10,
    isFeatured: false,
    description: 'Assorted giant bubble wands — make bubbles up to 1 metre wide.',
    tiers: [{ minQuantity: 50, unitPrice: '950.00' }],
    stock: 400,
  },
];

async function main() {
  console.log('Seeding BubbleRush…');

  const admin = await prisma.user.upsert({
    where: { email: 'admin@bubblerush.test' },
    update: { role: 'ADMIN' },
    create: {
      email: 'admin@bubblerush.test',
      passwordHash: await argon2.hash('Admin123!', { type: argon2.argon2id }),
      firstName: 'Store',
      lastName: 'Admin',
      role: 'ADMIN',
      emailVerifiedAt: new Date(),
      wishlist: { create: {} },
    },
  });
  console.log(`Admin user: ${admin.email} (password: Admin123!)`);

  const categoryIds = new Map<string, string>();
  for (const [i, name] of [
    'Bubble Guns',
    'Bubble Machines',
    'Party Packs',
    'Accessories',
  ].entries()) {
    const slug = name.toLowerCase().replace(/\s+/g, '-');
    const category = await prisma.category.upsert({
      where: { slug },
      update: {},
      create: { name, slug, sortOrder: i },
    });
    categoryIds.set(name, category.id);
  }

  for (const spec of PRODUCTS) {
    const slug = spec.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const image = await writePlaceholder(slug, spec.name, spec.colors[0], spec.colors[1]);

    const product = await prisma.product.upsert({
      where: { slug },
      update: {
        basePrice: spec.basePrice,
        compareAtPrice: spec.compareAtPrice,
        minOrderQuantity: spec.minOrderQuantity,
        isFeatured: spec.isFeatured,
        status: 'ACTIVE',
        description: spec.description,
        categoryId: categoryIds.get(spec.category),
      },
      create: {
        name: spec.name,
        slug,
        description: spec.description,
        basePrice: spec.basePrice,
        compareAtPrice: spec.compareAtPrice,
        minOrderQuantity: spec.minOrderQuantity,
        isFeatured: spec.isFeatured,
        status: 'ACTIVE',
        categoryId: categoryIds.get(spec.category),
        variants: {
          create: [
            {
              sku: `${slug.toUpperCase().replace(/-/g, '')}-STD`,
              name: 'Standard',
              isDefault: true,
              inventory: { create: { quantityOnHand: spec.stock } },
            },
            ...(spec.extraVariants ?? []).map((v) => ({
              sku: `${slug.toUpperCase().replace(/-/g, '')}-${v.skuSuffix}`,
              name: v.name,
              isDefault: false,
              priceOverride: v.priceOverride,
              inventory: { create: { quantityOnHand: v.stock } },
            })),
          ],
        },
        images: {
          create: {
            storageKey: image.storageKey,
            url: image.url,
            altText: `${spec.name} — placeholder image`,
            sortOrder: 0,
          },
        },
      },
    });

    for (const v of spec.extraVariants ?? []) {
      const sku = `${slug.toUpperCase().replace(/-/g, '')}-${v.skuSuffix}`;
      await prisma.productVariant.upsert({
        where: { sku },
        update: {},
        create: {
          productId: product.id,
          sku,
          name: v.name,
          isDefault: false,
          priceOverride: v.priceOverride,
          inventory: { create: { quantityOnHand: v.stock } },
        },
      });
    }

    for (const tier of spec.tiers) {
      await prisma.wholesalePriceTier.upsert({
        where: { productId_minQuantity: { productId: product.id, minQuantity: tier.minQuantity } },
        create: { productId: product.id, ...tier },
        update: { unitPrice: tier.unitPrice, label: tier.label },
      });
    }
    console.log(`Product: ${spec.name}`);
  }

  console.log('Seed complete.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
