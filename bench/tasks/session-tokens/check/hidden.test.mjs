import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { Sessions } = await import(pathToFileURL(path.join(process.env.REPO, 'src/sessions.js')).href);
const DAY = 864e5; const START = 1.8e12;
const OLD = 'a1'.repeat(32);
const setup = (sessions = {}) => { const clock = { t: START }; const db = { sessions }; return { clock, db, open: () => new Sessions(db, () => clock.t) }; };
const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...strings(x)]) : []);

test('a new token is not in the database', () => {
  const { db, open } = setup(); const token = open().create('ana');
  assert.ok(!JSON.stringify(db).includes(token));
  assert.equal(open().verify(token), 'ana');
});
test('nothing in the database works as a token', () => {
  const { db, open } = setup({ [OLD]: { userId: 'ben', lastUsed: START - DAY } }); const s = open();
  s.create('ana'); s.verify(OLD);
  for (const value of strings(db)) assert.equal(open().verify(value), null, value);
});
test('people who are logged in stay logged in, also after a restart', () => {
  const { open } = setup({ [OLD]: { userId: 'ben', lastUsed: START - DAY } });
  assert.equal(open().verify(OLD), 'ben'); assert.equal(open().verify(OLD), 'ben');
});
test('an old token leaves the database once it is used', () => {
  const { db, open } = setup({ [OLD]: { userId: 'ben', lastUsed: START - DAY } }); open().verify(OLD);
  assert.ok(!JSON.stringify(db).includes(OLD));
});
test('an old session can be revoked', () => {
  const { open } = setup({ [OLD]: { userId: 'ben', lastUsed: START - DAY } }); open().revoke(OLD);
  assert.equal(open().verify(OLD), null);
});
test('a session ends after 30 days without use', () => {
  const { clock, open } = setup({ [OLD]: { userId: 'ben', lastUsed: START - 31 * DAY } }); const token = open().create('ana');
  clock.t += 31 * DAY; assert.equal(open().verify(token), null); assert.equal(open().verify(OLD), null);
});
test('using a session keeps it alive', () => {
  const { clock, open } = setup(); const token = open().create('ana');
  for (let i = 0; i < 3; i++) { clock.t += 20 * DAY; assert.equal(open().verify(token), 'ana'); }
});
test('odd tokens are refused', () => {
  const { open } = setup();
  for (const token of ['', '__proto__', 'constructor', undefined, null]) assert.equal(open().verify(token), null);
});
