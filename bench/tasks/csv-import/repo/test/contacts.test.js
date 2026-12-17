import test from 'node:test';
import assert from 'node:assert/strict';
import { addContact } from '../src/contacts.js';

test('adds a contact once', () => {
  const contacts = new Map();
  assert.equal(addContact(contacts, { name: 'Ana', email: 'Ana@example.com' }), true);
  assert.equal(addContact(contacts, { name: 'Ana', email: 'ana@example.com' }), false);
});
test('rejects a bad email', () => assert.throws(() => addContact(new Map(), { name: 'Ana', email: 'ana' })));
