import test from 'node:test';
import assert from 'node:assert/strict';

const { invoiceTotal } = await import(`${process.env.REPO}/src/invoice.js`);
const { refundTotal } = await import(`${process.env.REPO}/src/refund.js`);
const { cartCents } = await import(`${process.env.REPO}/src/cart.js`);
const { toCents } = await import(`${process.env.REPO}/src/money.js`);

test('the reported invoice is right', () => assert.equal(invoiceTotal([{ price: 19.99, quantity: 3 }]), '$59.97'));
test('refunds have the same fix', () => assert.equal(refundTotal([19.99]), '-$19.99'));
test('the cart has the same fix', () => assert.equal(cartCents([{ price: 19.99, quantity: 3 }]), 5997));
test('every price up to $100 converts exactly', () => {
  for (let c = 0; c <= 10000; c++) assert.equal(toCents(Number((c / 100).toFixed(2))), c);
});
test('half a cent rounds away from zero', () => assert.deepEqual([1.005, 8.345, -1.005].map(toCents), [101, 835, -101]));
test('less than half a cent rounds down', () => assert.equal(toCents(1.0049), 100));
