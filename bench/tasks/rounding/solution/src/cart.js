import { toCents } from './money.js';

export function cartCents(items) {
  return items.reduce((sum, item) => sum + toCents(item.price) * item.quantity, 0);
}
