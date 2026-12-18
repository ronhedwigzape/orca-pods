import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const run = async (csv, contacts = new Map()) => {
  const { importContacts } = await import(pathToFileURL(path.join(process.env.REPO, 'src/import.js')).href);
  const r = importContacts(csv, contacts);
  return { added: r.added, skipped: r.skipped, lines: r.errors.map((e) => e.line), messages: r.errors.map((e) => e.message), contacts };
};

test('imports simple rows', async () => {
  const r = await run('name,email\nAna,ana@example.com\nBen,ben@example.com\n');
  assert.deepEqual([r.added, r.skipped, r.lines], [2, 0, []]);
  assert.deepEqual(r.contacts.get('ana@example.com'), { name: 'Ana', email: 'ana@example.com' });
});
test('columns can be in any order, with extra ones', async () => {
  const r = await run('phone,email,name\n123,ana@example.com,Ana');
  assert.equal(r.contacts.get('ana@example.com').name, 'Ana');
});
test('reads quotes, commas and escaped quotes', async () => {
  const r = await run('name,email\n"Cruz, Ana ""Annie""",ana@example.com\n');
  assert.equal(r.contacts.get('ana@example.com').name, 'Cruz, Ana "Annie"');
});
test('handles Windows line endings and the mark Excel puts first', async () => {
  const r = await run('\uFEFFname,email\r\nAna,ana@example.com\r\n');
  assert.deepEqual([r.added, r.lines], [1, []]);
});
test('header names ignore case and spaces', async () => assert.equal((await run('Name, Email \nAna,ana@example.com')).added, 1));
test('a bad row is reported and the others go in', async () => {
  const r = await run('name,email\nAna,nope\nBen,ben@example.com\n');
  assert.deepEqual([r.added, r.lines], [1, [2]]);
  assert.ok(r.messages[0]);
});
test('line numbers stay right after a line break inside quotes', async () => {
  const r = await run('name,email\n"Ana\nCruz",ana@example.com\nBen,nope\n');
  assert.deepEqual([r.added, r.lines], [1, [4]]);
});
test('a row with too few cells is an error, not a crash', async () => {
  const r = await run('name,email\nAna\nBen,ben@example.com');
  assert.deepEqual([r.added, r.lines], [1, [2]]);
});
test('duplicates are skipped and existing contacts stay the same', async () => {
  const contacts = new Map([['ana@example.com', { name: 'Ana Cruz', email: 'ana@example.com' }]]);
  const r = await run('name,email\nX,ANA@example.com\nBen,ben@example.com\nBen,Ben@example.com\n', contacts);
  assert.deepEqual([r.added, r.skipped, r.lines], [1, 2, []]);
  assert.equal(contacts.get('ana@example.com').name, 'Ana Cruz');
});
test('blank lines are ignored', async () => assert.deepEqual((await run('name,email\n\nAna,ana@example.com\n\n')).lines, []));
