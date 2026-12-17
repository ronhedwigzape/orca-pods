import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'orca-pods', 'scripts', 'report.mjs');
const good = () => ({
  objective: 'Add CSV export', mode: 'standard', branch: 'pods/csv', summary: ['Export works'],
  verify: { status: 'pass', output: '12 tests passed' },
  pipeline: [{ step: 'Lighthouse ≥ 95', source: 'AGENTS.md:12', who: 'verifier', status: 'done', proof: 'mobile 97' }],
  items: [{ id: 'A1', title: 'Export button', gravity: 'normal', door: 'two-way', verdict: 'ACCEPT', rounds: 1,
    maker: { agent: 'codex', family: 'openai', model: 'm1', confirmed: true }, checker: { agent: 'claude', family: 'anthropic', model: 'm2', confirmed: false }, evidence: 'npm test: 12 passed', artifacts: [] }],
  sample: ['src/export.ts'], skills: [{ name: 'tdd', helped: true }], missingSkills: [], learning: [], risks: [],
});
function build(data, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-report-')); fs.mkdirSync(path.join(dir, '.pods'));
  for (const [p, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), c); }
  fs.writeFileSync(path.join(dir, '.pods/report.json'), typeof data === 'string' ? data : JSON.stringify(data));
  const r = spawnSync(process.execPath, [SCRIPT, '--dir', dir], { encoding: 'utf8' });
  const read = (f) => { try { return fs.readFileSync(path.join(dir, '.pods', f), 'utf8'); } catch { return null; } };
  return { code: r.status, err: r.stderr, out: r.stdout, md: read('REPORT.md'), html: read('report.html') };
}
const broken = (change) => { const d = good(); change(d); return build(d); };

test('writes both reports and says when the run is ready', () => {
  const r = build(good());
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Ready for you to merge/);
  assert.match(r.md, /A1.*Export button/); assert.match(r.html, /Export button/);
  assert.match(r.md, /m2, requested, not confirmed/);
});

test('refuses claims without proof', () => {
  for (const [change, message] of [
    [(d) => { delete d.pipeline[0].proof; }, /Lighthouse.*needs proof/],
    [(d) => { d.pipeline[0] = { step: 'Docs', status: 'not-applicable' }; }, /Docs.*needs a reason/],
    [(d) => { delete d.items[0].checker; }, /A1.*checker/],
    [(d) => { delete d.items[0].evidence; }, /A1.*evidence/],
    [(d) => { d.items[0].checker.family = 'openai'; }, /A1.*same family/],
    [(d) => { delete d.verify.output; }, /verify.*output/],
    [(d) => { d.items[0].artifacts = ['.pods/artifacts/none.png']; }, /none\.png/],
    [(d) => { d.items[0].verdict = 'FINE'; }, /A1.*verdict/],
    [(d) => { delete d.pipeline; }, /pipeline/],
  ]) {
    const r = broken(change);
    assert.equal(r.code, 1, String(message)); assert.match(r.err, message); assert.equal(r.html, null);
  }
});

test('an item can have several builders, and the checker must differ from all of them', () => {
  const two = (family) => (d) => { d.items[0].maker = [d.items[0].maker, { agent: 'antigravity', family, model: 'm3' }]; };
  const ok = broken(two('google')); assert.equal(ok.code, 0, ok.err); assert.match(ok.md, /codex \(openai.*then antigravity \(google/);
  assert.equal(broken(two('anthropic')).code, 1); assert.equal(broken(two('unknown')).code, 1);
});

test('older bugs reach the user in both reports, and do not block the run', () => {
  const r = broken((d) => { d.olderBugs = ['Stage icons never show, grid.js:400']; });
  assert.equal(r.code, 0, r.err); assert.match(r.out, /Ready for you to merge/);
  for (const page of [r.md, r.html]) assert.match(page, /Older bugs found, not fixed[\s\S]*grid\.js:400/);
});

test('the same family is fine when the run says so', () => {
  const r = broken((d) => { d.items[0].checker.family = 'openai'; d.singleFamily = true; });
  assert.equal(r.code, 0, r.err); assert.match(r.md, /one model family/i);
});

test('is not ready with an open step, an open gate or a failed check', () => {
  for (const [change, why] of [
    [(d) => { d.pipeline[0] = { step: 'Firefox', status: 'not-done', reason: 'no browser' }; }, /Firefox/],
    [(d) => { d.items[0].door = 'one-way'; }, /A1 needs your decision/],
    [(d) => { d.items[0].verdict = 'REVISE'; }, /A1 is REVISE/],
    [(d) => { d.verify.status = 'fail'; }, /checks failed/i],
  ]) { const r = broken(change); assert.equal(r.code, 0, r.err); assert.match(r.out, /Not ready/); assert.match(r.out, why); }
  assert.match(broken((d) => { d.items[0].door = 'one-way'; d.items[0].approved = true; }).out, /Ready for you/);
});

test('shows screenshots, and text can not inject markup', () => {
  const d = good(); d.items[0].artifacts = ['.pods/artifacts/A1/phone.png']; d.objective = '<script>alert(1)</script>';
  const r = build(d, { '.pods/artifacts/A1/phone.png': 'x' });
  assert.match(r.html, /data:image\/png;base64,/); assert.doesNotMatch(r.html, /<script>alert/); assert.doesNotMatch(r.html, /https?:\/\//);
});

test('files outside the project are refused', () => {
  const r = broken((d) => { d.items[0].artifacts = ['../../etc/passwd']; });
  assert.equal(r.code, 1); assert.match(r.err, /outside/);
});

test('broken or missing JSON gives a clear error', () => {
  const r = build('{ nope'); assert.equal(r.code, 1); assert.match(r.err, /valid JSON/);
});
