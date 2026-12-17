import test from 'node:test';
import assert from 'node:assert/strict';
import { invoiceTotal } from '../src/invoice.js';
import { refundTotal } from '../src/refund.js';
import { cartCents } from '../src/cart.js';

test('adds invoice lines', () => assert.equal(invoiceTotal([{ price: 2.5, quantity: 2 }]), '$5.00'));
test('adds refunds', () => assert.equal(refundTotal([1.25, 1.25]), '-$2.50'));
test('adds the cart', () => assert.equal(cartCents([{ price: 3, quantity: 2 }]), 600));
