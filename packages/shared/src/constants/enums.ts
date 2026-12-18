// Mirrors the Prisma enums in apps/api/prisma/schema.prisma so the web app can
// use them without depending on the Prisma client. Keep both in sync.

export const USER_ROLES = ['CUSTOMER', 'STAFF', 'MANAGER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CUSTOMER_TYPES = ['INDIVIDUAL', 'WHOLESALE'] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export const PAYMENT_OPTIONS = ['FULL_ONLINE', 'PAY_ON_DELIVERY'] as const;
export type PaymentOption = (typeof PAYMENT_OPTIONS)[number];
