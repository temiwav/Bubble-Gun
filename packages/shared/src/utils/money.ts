import { CURRENCY } from '../constants/store.js';

const formatter = new Intl.NumberFormat(CURRENCY.locale, {
  style: 'currency',
  currency: CURRENCY.code,
  minimumFractionDigits: CURRENCY.decimals,
  maximumFractionDigits: CURRENCY.decimals,
});

/** Formats a decimal-string or numeric amount as Naira for display only. */
export function formatNaira(amount: string | number): string {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(value)) {
    throw new TypeError(`Invalid amount: ${String(amount)}`);
  }
  return formatter.format(value);
}
