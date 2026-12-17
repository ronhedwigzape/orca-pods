import { format, toCents } from './money.js';

export function refundTotal(amounts) {
  return format(-amounts.reduce((sum, amount) => sum + toCents(amount), 0));
}
