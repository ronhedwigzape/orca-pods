import { format, toCents } from './money.js';

export function invoiceTotal(lines) {
  return format(lines.reduce((sum, line) => sum + toCents(line.price) * line.quantity, 0));
}
