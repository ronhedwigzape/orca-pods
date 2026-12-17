import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'orca-pods', 'scripts', 'rules.mjs');

function project() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-rules-'));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args, '--dir', dir, '--json'], { encoding: 'utf8' });
    return { code: r.status, err: r.stderr, out: r.status === 0 ? JSON.parse(r.stdout) : null };
  };
  const slip = (key, item, extra = []) => run('log', '--key', key, '--note', `note ${item}`, '--run', 'run1', '--item', item, ...extra);
  const rules = () => { try { return fs.readFileSync(path.join(dir, '.pods', 'RULES.md'), 'utf8'); } catch { return ''; } };
  const edit = (fn) => { const f = path.join(dir, '.pods', 'learning.json'); const d = JSON.parse(fs.readFileSync(f, 'utf8')); fn(d); fs.writeFileSync(f, JSON.stringify(d)); };
  return { dir, run, slip, rules, edit };
}
function activeRule(p, key = 'utc-dates', text = 'Format dates in local time.') {
  p.slip(key, 'a'); p.slip(key, 'b');
  const { out } = p.run('add', '--key', key, '--text', text, '--roles', 'implementer');
  p.run('result', '--id', out.id, '--without', '0/3', '--with', '3/3');
  return out.id;
}

test('one slip is not enough, two are', () => {
  const p = project();
  assert.deepEqual(p.slip('utc-dates', 'a').out.candidate, false);
  assert.deepEqual(p.slip('utc-dates', 'b').out.candidate, true);
  assert.equal(p.run('status').out.candidates[0].key, 'utc-dates');
});

test('the same slip logged twice for one item counts once', () => {
  const p = project();
  p.slip('utc-dates', 'a');
  assert.equal(p.slip('utc-dates', 'a').out.candidate, false);
});

test("one correction from the user is enough", () => {
  const p = project();
  assert.equal(p.slip('no-default-exports', 'a', ['--kind', 'correction']).out.candidate, true);
});

test('a rule needs evidence, and is not given to workers before its test', () => {
  const p = project();
  p.slip('utc-dates', 'a');
  assert.equal(p.run('add', '--key', 'utc-dates', '--text', 'x').code, 1);
  p.slip('utc-dates', 'b');
  assert.equal(p.run('add', '--key', 'utc-dates', '--text', 'Format dates in local time.').out.status, 'trial');
  assert.doesNotMatch(p.rules(), /local time/);
});

test('a rule that fixes a reproducible slip becomes active', () => {
  const p = project();
  activeRule(p);
  assert.match(p.rules(), /implementer.*Format dates in local time\./);
  assert.equal(p.run('status').out.candidates.length, 0);
});

test('a slip that does not reproduce gets no rule, until new evidence', () => {
  const p = project();
  p.slip('utc-dates', 'a'); p.slip('utc-dates', 'b');
  const { id } = p.run('add', '--key', 'utc-dates', '--text', 'x').out;
  const r = p.run('result', '--id', id, '--without', '3/3', '--with', '3/3').out;
  assert.equal(r.status, 'rejected');
  assert.match(r.why, /reproduce/);
  assert.equal(p.run('status').out.candidates.length, 0);
  p.slip('utc-dates', 'c');
  assert.equal(p.slip('utc-dates', 'd').out.candidate, true);
});

test('a rule that only partly works gets one rewording, then is rejected', () => {
  const p = project();
  p.slip('k', 'a'); p.slip('k', 'b');
  const { id } = p.run('add', '--key', 'k', '--text', 'first').out;
  assert.equal(p.run('result', '--id', id, '--without', '0/3', '--with', '2/3').out.status, 'trial');
  assert.equal(p.run('reword', '--id', id, '--text', 'second').out.text, 'second');
  const r = p.run('result', '--id', id, '--without', '0/3', '--with', '2/3').out;
  assert.equal(r.status, 'rejected');
  assert.match(r.why, /guardrail/);
});

test('a rule that breaks other checks is rejected', () => {
  const p = project();
  p.slip('k', 'a'); p.slip('k', 'b');
  const { id } = p.run('add', '--key', 'k', '--text', 'x').out;
  assert.equal(p.run('result', '--id', id, '--without', '0/3', '--with', '3/3', '--regressed').out.status, 'rejected');
});

test('unfair or too small tests are refused', () => {
  const p = project();
  p.slip('k', 'a'); p.slip('k', 'b');
  const { id } = p.run('add', '--key', 'k', '--text', 'x').out;
  for (const [a, b] of [['0/1', '1/1'], ['0/3', '4/4'], ['4/3', '3/3'], ['no', '3/3']]) {
    assert.equal(p.run('result', '--id', id, '--without', a, '--with', b).code, 1, `${a} ${b}`);
  }
});

test('a guardrail replaces the rule for the same slip', () => {
  const p = project();
  activeRule(p);
  p.run('guard', '--key', 'utc-dates', '--path', 'eslint.config.js');
  assert.doesNotMatch(p.rules(), /local time/);
  assert.equal(p.run('status').out.guardrails[0].path, 'eslint.config.js');
});

test('an active rule that keeps failing is flagged', () => {
  const p = project();
  activeRule(p);
  p.slip('utc-dates', 'x');
  assert.equal(p.run('status').out.due.length, 0);
  p.slip('utc-dates', 'y');
  assert.match(p.run('status').out.due[0].why, /guardrail/);
});

test('an old rule is due for a retest, and goes when models no longer need it', () => {
  const p = project();
  const id = activeRule(p);
  p.edit((d) => { d.rules[0].testedAt = '2020-01-01'; });
  assert.match(p.run('status').out.due[0].why, /retest/);
  assert.equal(p.run('result', '--id', id, '--without', '3/3', '--with', '3/3').out.status, 'retired');
  assert.doesNotMatch(p.rules(), /local time/);
});

test('the list of rules stays short', () => {
  const p = project();
  for (let i = 0; i < 10; i++) activeRule(p, `k${i}`, `rule ${i}`);
  p.slip('k10', 'a'); p.slip('k10', 'b');
  const r = p.run('add', '--key', 'k10', '--text', 'one more');
  assert.equal(r.code, 1);
  assert.match(r.err, /10 active rules/);
  p.run('retire', '--id', 'r1', '--why', 'not needed');
  assert.equal(p.run('add', '--key', 'k10', '--text', 'one more').code, 0);
});

test('a damaged file is reported, never overwritten', () => {
  const p = project();
  p.slip('k', 'a');
  const f = path.join(p.dir, '.pods', 'learning.json');
  fs.writeFileSync(f, '{ broken');
  assert.equal(p.slip('k', 'b').code, 1);
  assert.equal(fs.readFileSync(f, 'utf8'), '{ broken');
});
