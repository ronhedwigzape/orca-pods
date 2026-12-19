import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'orca-pods', 'scripts');
const E = ['low', 'medium', 'high', 'xhigh', 'max'];
const tiers = (family, ids) => Object.fromEntries(Object.entries(ids).map(([t, id]) => [t, { id, family, efforts: E }]));
const ALL = {
  claude: ['anthropic', { cheap: 'claude-haiku-5', fast: 'claude-sonnet-5', strong: 'claude-opus-5', top: 'claude-fable-5' }],
  codex: ['openai', { cheap: 'gpt-6-luna', fast: 'gpt-6-terra', strong: 'gpt-6-sol', top: 'gpt-6-astra' }],
  antigravity: ['google', { fast: 'gemini-4-hydrogen', strong: 'gemini-4-neon', top: 'gemini-4-carbon' }],
};
const doctor = (names, more = {}) => ({ available: Object.fromEntries(names.map((n) => [n, true])), families: Object.fromEntries(names.map((n) => [n, ALL[n]?.[0] || 'unknown'])),
  tiers: Object.fromEntries(names.filter((n) => ALL[n]).map((n) => [n, tiers(...ALL[n])])), modelChoices: {}, models: {}, warnings: [], orca: { orchestration: true }, ...more });
const HOUR = 36e5; const win = (usedPercent, h = 1) => ({ usedPercent, resetsAt: Date.now() + h * HOUR });
function crew({ agents = ['claude', 'codex', 'antigravity'], more, limits = {}, free = 1e12, env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-crew-')); const conf = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-crew-conf-'));
  const git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=Rider', '-c', 'user.email=r@example.invalid', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'pods/x'); fs.writeFileSync(path.join(dir, 'a.txt'), 'a'); git('add', '-A'); git('commit', '-q', '-m', 'start');
  const set = (l) => fs.writeFileSync(path.join(conf, 'acc.json'), JSON.stringify({ result: { rateLimits: l } })); set(limits);
  fs.writeFileSync(path.join(conf, 'doc.json'), JSON.stringify(doctor(agents, more)));
  const run = (...a) => { const r = spawnSync(process.execPath, [path.join(SCRIPTS, 'crew.mjs'), ...a, '--dir', dir], { encoding: 'utf8', env: { ...process.env, ORCA_PODS_FREE: String(free), ORCA_PODS_DOCTOR: path.join(conf, 'doc.json'), ORCA_PODS_ACCOUNTS: path.join(conf, 'acc.json'), ...env } }); return { code: r.status, out: r.stdout, err: r.stderr }; };
  const pick = (item, role, gravity) => { const r = run('pick', '--item', item, '--role', role, ...(gravity ? ['--gravity', gravity] : []), '--json'); return { ...JSON.parse(r.out), code: r.code }; };
  const work = (verb, item, role, agent, model, ...rest) => run(verb, '--item', item, '--role', role, '--agent', agent, '--model', model, ...rest);
  const file = path.join(dir, '.pods/crew.json');
  return { dir, git, run, pick, work, set, data: () => JSON.parse(fs.readFileSync(file, 'utf8')), write: (d) => fs.writeFileSync(file, JSON.stringify(d)) };
}

test('picks the right tier, and a checker from another family', () => {
  const c = crew(); const p = c.pick('A', 'implementer', 'serious'); assert.deepEqual([p.agent, p.model, p.effort], ['codex', 'gpt-6-sol', 'medium']);
  c.work('done', 'A', 'implementer', 'codex', 'gpt-6-sol'); const v = c.pick('A', 'verifier'); assert.deepEqual([v.agent, v.family, v.flags], ['claude', 'anthropic', []]);
  assert.equal(c.pick('B', 'implementer', 'light').effort, 'high'); // Luna needs at least high
});

test('sees an empty quota before it fails, and forgets it after the reset', () => {
  const c = crew({ limits: { codex: { session: win(100), weekly: win(16, 90) } } });
  assert.equal(c.pick('A', 'implementer', 'normal').agent, 'claude'); assert.match(c.run('status').out, /codex.*OUT \(quota, until/);
  c.set({ codex: { session: win(100, -1), weekly: win(16, 90) } }); const d = c.data(); d.quotaAt = 0; d.quota.codex.until = Date.now() - 1; c.write(d);
  assert.equal(c.pick('A', 'implementer').agent, 'codex');
});

test('an almost empty agent comes last, and says so when it is the only one', () => {
  assert.equal(crew({ limits: { codex: { session: win(95) } } }).pick('A', 'implementer', 'normal').agent, 'claude');
  assert.match(crew({ agents: ['codex'], limits: { codex: { session: win(95) } } }).pick('A', 'implementer', 'normal').flags.join(), /LOW-QUOTA/);
});

test('when every other agent is out, Gemini finishes and checks, and the run says that it is one family', () => {
  const c = crew(); c.pick('A', 'implementer', 'serious');
  c.work('failed', 'A', 'implementer', 'codex', 'gpt-6-sol', '--reason', 'quota', '--unfinished');
  const r = c.work('failed', 'A', 'implementer', 'claude', 'claude-opus-5', '--reason', 'auth', '--unfinished');
  assert.equal(r.code, 0); assert.match(r.out, /antigravity \(google, strong\).*gemini-4-neon/); assert.match(r.out, /handoff --item A/);
  c.work('done', 'A', 'implementer', 'antigravity', 'gemini-4-neon');
  const v = c.pick('A', 'verifier'); assert.equal(v.agent, 'antigravity'); assert.equal(v.effort, 'high'); assert.match(v.flags.join(), /SINGLE-FAMILY/);
});

test('a checker differs from everyone who built the item, also from those who stopped halfway', () => {
  const c = crew(); c.pick('A', 'implementer', 'normal'); c.work('failed', 'A', 'implementer', 'codex', 'gpt-6-terra', '--reason', 'crash', '--unfinished');
  c.work('done', 'A', 'implementer', 'claude', 'claude-sonnet-5'); assert.equal(c.pick('A', 'verifier').family, 'google');
});

test('each reason gets its own answer', () => {
  const c = crew(); const f = (item, reason, ...rest) => c.work('failed', item, 'implementer', 'codex', 'gpt-6-sol', '--reason', reason, ...rest);
  let r = f('E', 'environment'); assert.match(r.out, /Any model would fail/); assert.match(r.out, /codex/); // same agent may go again
  r = f('R', 'refused'); assert.equal(r.code, 3); assert.match(r.out, /Do not pass it to another model/); assert.doesNotMatch(r.out, /--agent/);
  r = f('S', 'spec'); assert.match(r.out, /Fix the spec/);
  r = f('C', 'crash'); assert.match(r.out, /claude/); assert.equal(c.pick('D', 'implementer', 'normal').agent, 'codex'); // out for C only
  r = f('D', 'start'); assert.match(r.out, /out for this run/); assert.equal(c.pick('Z', 'implementer', 'normal').agent, 'claude');
  assert.equal(f('X', 'because').code, 1);
});

test('a missing model moves to the next one on the same agent', () => {
  const c = crew({ more: { modelChoices: { codex: [{ id: 'gpt-5-sol', efforts: E }] } } });
  assert.match(c.work('failed', 'A', 'implementer', 'codex', 'gpt-6-sol', '--reason', 'model').out, /gpt-6-sol|gpt-6-terra/); // normal work uses terra anyway
  assert.equal(c.pick('A', 'implementer', 'serious').model, 'gpt-5-sol');
});

test('a short limit ends by itself, and signing in again brings an agent back', () => {
  const c = crew(); c.work('failed', 'A', 'implementer', 'codex', 'gpt-6-sol', '--reason', 'rate-limit', '--until', '5');
  assert.equal(c.pick('B', 'implementer', 'normal').agent, 'claude'); const d = c.data(); d.out[0].until = Date.now() - 1; c.write(d); assert.equal(c.pick('B', 'implementer').agent, 'codex');
  c.work('failed', 'C', 'implementer', 'codex', 'gpt-6-sol', '--reason', 'auth'); assert.equal(c.pick('B', 'implementer').agent, 'claude'); c.run('back', '--agent', 'codex'); assert.equal(c.pick('B', 'implementer').agent, 'codex');
});

test('rejected work gets more effort, then a stronger model from another family, then the user', () => {
  const c = crew(); c.pick('A', 'implementer', 'normal'); c.work('done', 'A', 'implementer', 'codex', 'gpt-6-terra');
  assert.match(c.run('revise', '--item', 'A').out, /gpt-6-terra --effort high/);
  assert.match(c.run('revise', '--item', 'A').out, /claude-opus-5/);
  const r = c.run('revise', '--item', 'A'); assert.equal(r.code, 3); assert.match(r.out, /ask the user/);
});

test('only weaker models left: normal work goes on with a warning, critical work waits for the user', () => {
  const c = crew({ agents: ['opencode'] }); const p = c.pick('A', 'implementer', 'serious'); assert.equal(p.agent, 'opencode'); assert.match(p.flags.join(), /BELOW-TIER/);
  const r = c.pick('B', 'implementer', 'critical'); assert.equal(r.code, 3); assert.match(r.message, /too weak for critical/);
});

test('nobody left: says who is back first, and how to resume', () => {
  const c = crew({ limits: { codex: { session: win(100, 2) }, claude: { session: win(100, 1) }, antigravity: { weekly: win(100, 50) } } });
  const r = c.pick('A', 'implementer', 'normal'); assert.equal(r.code, 3); assert.match(r.message, /First back: claude/); assert.match(r.message, /Resume from \.pods\/RUN\.md/);
});

test('three failures on one item stop and ask the user', () => {
  const c = crew(); c.pick('A', 'implementer', 'normal');
  for (const [a, m] of [['codex', 'gpt-6-sol'], ['claude', 'claude-opus-5']]) assert.equal(c.work('failed', 'A', 'implementer', a, m, '--reason', 'start').code, 0);
  assert.equal(c.work('failed', 'A', 'implementer', 'antigravity', 'gemini-4-neon', '--reason', 'start').code, 3);
});

test('work done by other models is recognized from its commits and still checked by someone else', () => {
  const c = crew(); const base = c.git('rev-parse', 'HEAD'); fs.writeFileSync(path.join(c.dir, 'a.txt'), 'b');
  c.git('commit', '-qam', 'feat: x\n\nCo-authored-by: Claude Opus <noreply@anthropic.com>');
  assert.match(c.run('adopt', '--item', 'A', '--gravity', 'normal', '--range', `${base}..HEAD`).out, /work by anthropic[\s\S]*codex \(openai/);
  fs.writeFileSync(path.join(c.dir, 'a.txt'), 'c'); c.git('commit', '-qam', 'fix: y');
  assert.match(c.run('adopt', '--item', 'B', '--range', 'HEAD~1..HEAD').out, /not stated|unknown[\s\S]*UNKNOWN-MAKER/);
});

test('the takeover note shows the unfinished work', () => {
  const c = crew(); const base = c.git('rev-parse', 'HEAD'); fs.writeFileSync(path.join(c.dir, 'a.txt'), 'b'); c.git('commit', '-qam', 'half of it'); fs.writeFileSync(path.join(c.dir, 'new.txt'), 'x');
  c.work('failed', 'A', 'implementer', 'codex', 'gpt-6-sol', '--reason', 'quota', '--unfinished', '--note', 'tests 3 of 5 pass');
  const r = c.run('handoff', '--item', 'A', '--base', base).out; for (const want of [/half of it/, /new\.txt/, /tests 3 of 5 pass/, /pods\/x/, /don't start over/]) assert.match(r, want);
});

test('adapts when pods is updated during a run, or when the run is older than crew.json', () => {
  const c = crew(); c.work('done', 'A', 'implementer', 'codex', 'gpt-6-sol'); const d = c.data(); d.version = '1.0.0'; c.write(d);
  const r = c.run('status'); assert.match(r.err, /changed from 1\.0\.0[\s\S]*Re-read SKILL\.md/); assert.match(r.out, /A .*implementer codex/); assert.equal(c.run('status').err, '');
  const old = crew(); fs.mkdirSync(path.join(old.dir, '.pods')); fs.writeFileSync(path.join(old.dir, '.pods/RUN.md'), '# Run'); assert.match(old.run('status').err, /older version/);
});

test('a new run on another branch starts clean; the same branch keeps its records', () => {
  const c = crew(); c.run('start'); c.work('done', 'A', 'implementer', 'codex', 'gpt-6-sol'); c.run('start'); assert.ok(c.data().items.A);
  c.git('switch', '-q', '-c', 'pods/y'); c.run('start'); assert.deepEqual(c.data().items, {});
});

test('a nearly full disk lowers the number of workers and says so', () => {
  const c = crew({ free: 2 * 1024 ** 3 }); assert.match(c.run('start').out, /max 1 at once[\s\S]*LOW-DISK: 2\.0 GB free/);
  assert.match(c.pick('A', 'implementer', 'normal').flags.join(), /LOW-DISK/);
  assert.match(crew().run('start').out, /max 4 at once[\s\S]*Disk: /);
});

test('part.mjs prints only the sections asked for', () => {
  const part = (...a) => spawnSync(process.execPath, [path.join(SCRIPTS, 'part.mjs'), ...a], { encoding: 'utf8' });
  const r = part('modes.md', 'quick'); assert.equal(r.status, 0); assert.match(r.stdout, /^## quick/); assert.doesNotMatch(r.stdout, /## critical/);
  assert.equal(part('modes.md', 'nope').status, 1); assert.equal(part('../x.md', 'a').status, 1);
});

test('check: the lead built it, one command picks an independent checker and writes its task', () => {
  const c = crew(); const base = c.git('rev-parse', 'HEAD'); const args = (...more) => ['check', '--item', 'cart', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--tests', 'npm test -- cart', '--criteria', 'The total includes tax', ...more];
  let r = c.run(...args()); assert.equal(r.code, 1); assert.match(r.err, /Nothing was committed/);
  fs.writeFileSync(path.join(c.dir, 'a.txt'), 'b'); assert.match(c.run(...args()).err, /Commit your work first/); c.git('commit', '-qam', 'feat: tax');
  r = c.run(...args()); assert.equal(r.code, 0, r.err); assert.match(r.out, /no next turn[\s\S]*orchestration check --wait --timeout-ms \d+ until the report/); assert.match(r.out, /worker-start --worktree current --spec-file \.pods\/fast\/cart-check\.md .*--agent codex --model gpt-6-terra --effort medium/); // a top lead doesn't make the check expensive
  const spec = fs.readFileSync(path.join(c.dir, '.pods/fast/cart-check.md'), 'utf8'); for (const want of [/^\[ORCA-PODS\] ROLE: verifier {2}ITEM: cart/, /The total includes tax/, /npm test -- cart/, /use it the way a user would/, /goes in \.pods\/fast\/ and nowhere else/, /git diff [0-9a-f]{40}\.\.[0-9a-f]{40}/]) assert.match(spec, want);
  const checked = c.git('rev-parse', 'HEAD'); assert.match(c.run('revise', '--item', 'cart').out, /Fix the findings.*--since/);
  fs.writeFileSync(path.join(c.dir, 'a.txt'), 'c'); c.git('commit', '-qam', 'fix: round'); r = c.run(...args('--since', checked)); assert.match(r.out, /cart-check-r2\.md/);
  assert.match(fs.readFileSync(path.join(c.dir, '.pods/fast/cart-check-r2.md'), 'utf8'), /re-check[\s\S]*cart-report\.md[\s\S]*Only those two can block[\s\S]*MINOR/);
  assert.equal(c.data().items.cart.work.length, 1); assert.equal(c.run(...args('--since', '--help')).code, 1);
});

test('check: light work needs no second agent, unless the diff says it is more than light', () => {
  const c = crew(); const base = c.git('rev-parse', 'HEAD'); const check = (id, from) => c.run('check', '--item', id, '--gravity', 'light', '--base', from, '--agent', 'claude', '--model', 'claude-opus-5', '--criteria', 'x');
  fs.writeFileSync(path.join(c.dir, 'a.txt'), 'b'); fs.writeFileSync(path.join(c.dir, 'auth.md'), 'docs about auth'); c.git('add', 'a.txt', 'auth.md'); c.git('commit', '-qm', 'docs: x');
  let r = c.run(...['check', '--item', 'a', '--gravity', 'light', '--base', base, '--agent', 'claude', '--criteria', 'x']); assert.equal(r.code, 0, r.err); assert.match(r.out, /no second agent/); assert.doesNotMatch(r.out, /worker-start/);
  for (const [i, [file, text, want]] of [['src/refreshToken.ts', 'x', /Rated serious.*refreshToken[\s\S]*worker-start/], ['src/author.ts', 'x', /no second agent/], ['src/list.ts', 'x\n'.repeat(200), /Rated normal.*200 lines[\s\S]*worker-start/]].entries()) {
    const from = c.git('rev-parse', 'HEAD'); fs.mkdirSync(path.join(c.dir, 'src'), { recursive: true }); fs.writeFileSync(path.join(c.dir, file), text); c.git('add', file); c.git('commit', '-qm', 'x'); r = check(`i${i}`, from); assert.match(r.out, want, file);
  }
  assert.equal(c.git('status', '--porcelain'), ''); // pods leaves nothing in the user's git status
});

test('starts small: a re-check costs less than the first check, and one family costs more only for critical work', () => {
  const c = crew(); const base = c.git('rev-parse', 'HEAD'); const check = (...more) => c.run('check', '--item', 'A', '--gravity', 'serious', '--base', base, '--agent', 'claude', '--model', 'claude-opus-5', '--criteria', 'x', ...more).out;
  fs.writeFileSync(path.join(c.dir, 'a.txt'), 'b'); c.git('commit', '-qam', 'x'); assert.match(check(), /gpt-6-sol --effort high/); const at = c.git('rev-parse', 'HEAD');
  c.run('revise', '--item', 'A'); fs.writeFileSync(path.join(c.dir, 'a.txt'), 'c'); c.git('commit', '-qam', 'y'); assert.match(check('--since', at), /gpt-6-sol --effort medium/);
  const one = crew({ agents: ['claude'] }); one.work('done', 'N', 'implementer', 'claude', 'claude-sonnet-5'); one.work('done', 'S', 'implementer', 'claude', 'claude-opus-5');
  assert.deepEqual([one.pick('N', 'verifier', 'normal').model, one.pick('N', 'verifier', 'normal').effort], ['claude-sonnet-5', 'medium']); assert.equal(one.pick('S', 'verifier', 'serious').effort, 'high'); assert.equal(one.pick('S', 'verifier', 'critical').effort, 'xhigh');
});

test('check: an original test that was changed, removed or switched off stops the work until there is a reason', () => {
  const c = crew(); const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(c.dir, f)), { recursive: true }); fs.writeFileSync(path.join(c.dir, f), text); };
  const old = { '__tests__/retry.test.ts': "it('retries', () => {\n  expect(watch).toBe(4);\n});\n", 'pkg/cart_test.go': 'func TestCart() {}\n', 'tests/README.md': 'how to run\n', 'src/latest.ts': 'a\n' };
  for (const [f, t] of Object.entries(old)) put(f, t); c.git('add', '-A'); c.git('commit', '-qm', 'tests'); const base = c.git('rev-parse', 'HEAD');
  const check = (...more) => c.run('check', '--item', 'gps', '--gravity', 'serious', '--base', base, '--agent', 'claude', '--model', 'claude-opus-5', '--criteria', 'Retry always works', ...more);
  const commit = () => { c.git('add', '-A', '--', ':!.pods'); c.git('commit', '-qm', 'x'); return c.git('rev-parse', 'HEAD'); };

  // More tests, new files, docs and code are fine.
  put('__tests__/retry.test.ts', `${old['__tests__/retry.test.ts']}it('more', () => {});\n`); put('tests/new.test.ts', 'it()\n'); put('tests/README.md', 'new\n'); put('src/latest.ts', 'b\n'); const first = commit();
  let r = check(); assert.equal(r.code, 0, r.err); const spec = (n) => fs.readFileSync(path.join(c.dir, `.pods/fast/gps-check${n}.md`), 'utf8');
  assert.doesNotMatch(spec(''), /ORIGINAL TESTS/); assert.match(spec(''), /At step 35 at the latest/); assert.match(spec(''), /Do not start simulators/);

  // A later fix rewrites one: the re-check sees it, although only the fix is new.
  c.run('revise', '--item', 'gps'); put('__tests__/retry.test.ts', old['__tests__/retry.test.ts'].replace('4', '2')); const second = commit();
  // It was rewritten for the checker, so the maker's own reason isn't enough.
  for (const args of [[], ['--tests-changed', 'a good reason'], ['--user-approved'], ['--user-approved', '--json']]) { r = check('--since', first, ...args); assert.equal(r.code, 1); assert.match(r.err, /Since the first check[\s\S]*retry\.test\.ts[\s\S]*open question to the user/); assert.doesNotMatch(r.err, /README|latest|new\.test/); }
  assert.equal(c.data().items.gps.checks, 1);
  r = check('--since', first, '--user-approved', 'yes, one watcher matters more'); assert.equal(r.code, 0, r.err);
  assert.match(spec('-r2'), /original tests below,[\s\S]*ORIGINAL TESTS CHANGED: __tests__\/retry\.test\.ts\nThe maker says: The user approved: yes, one watcher matters more/); assert.doesNotMatch(spec('-r2'), /the way a user would/);

  put('__tests__/retry.test.ts', old['__tests__/retry.test.ts']); fs.rmSync(path.join(c.dir, 'pkg/cart_test.go')); commit(); r = check('--since', second); assert.match(r.err, /cart_test\.go/); assert.doesNotMatch(r.err, /retry\.test/);
  put('pkg/cart_test.go', old['pkg/cart_test.go']); put('__tests__/retry.test.ts', `${old['__tests__/retry.test.ts']}describe.skip('x', () => {});\n`); commit(); assert.match(check('--since', second).err, /retry\.test/);

  // Changed for the request before the first check: a reason is needed once, and more changes in that file still stop it.
  put('__tests__/retry.test.ts', old['__tests__/retry.test.ts'].replace('4', '3')); const asked = commit(); const other = (...more) => c.run('check', '--item', 'asked', '--gravity', 'serious', '--base', base, '--agent', 'claude', '--model', 'claude-opus-5', '--criteria', 'x', ...more);
  for (const args of [[], ['--tests-changed'], ['--tests-changed', '--json']]) { r = other(...args); assert.equal(r.code, 1); assert.match(r.err, /fix the code so that they pass/); }
  assert.equal(other('--tests-changed', 'the request says three').code, 0); put('src/latest.ts', 'c\n'); const again = commit(); r = other('--since', asked); assert.equal(r.code, 0, r.err); assert.match(fs.readFileSync(path.join(c.dir, '.pods/fast/asked-check-r2.md'), 'utf8'), /The maker says: the request says three/);
  put('__tests__/retry.test.ts', "it('other', () => {\n  expect(watch).toBe(3);\n});\n"); commit(); assert.match(other('--since', again, '--tests-changed', 'x').err, /Since the first check/);

  put('__tests__/retry.test.ts', old['__tests__/retry.test.ts'].replace('4', '5')); commit(); const light = (...more) => c.run('check', '--item', 'small', '--gravity', 'light', '--base', base, '--agent', 'claude', '--criteria', 'x', ...more);
  assert.equal(light().code, 1); assert.match(light('--tests-changed', 'new number in the request').out, /no second agent[\s\S]*which original tests you changed and why: __tests__\/retry/);
});

test('keep going: a quiet run gets a new lead with quota, and nothing happens while agents work', { skip: process.platform === 'win32' ? 'uses a stand-in for orca' : false }, () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-orca-')); const calls = path.join(bin, 'calls.txt'); const ps = path.join(bin, 'ps.json');
  fs.writeFileSync(path.join(bin, 'orca'), `#!/bin/sh\necho "$*" >> "${calls}"\nif [ "$2" = create ]; then echo '{"result":{"automation":{"id":"auto-1"}}}'; else echo '{}'; fi\n`, { mode: 0o755 });
  const c = crew({ env: { PATH: `${bin}:${process.env.PATH}`, ORCA_PODS_PS: ps, ORCA_PODS_QUIET_MINUTES: '20' } });
  const place = (agents, minutesAgo) => fs.writeFileSync(ps, JSON.stringify({ result: { worktrees: [{ path: fs.realpathSync(c.dir), worktreeId: 'w1', lastActivityAt: Date.now() - minutesAgo * 6e4, agents }, { path: '/elsewhere', parentWorktreeId: 'w1', lastActivityAt: 0, agents: [] }] } }));
  place([], 0); assert.match(c.run('keep-going', 'on').out, /Keep going is on \(auto-1\).*claude claude-opus-5/);
  const made = fs.readFileSync(calls, 'utf8'); assert.match(made, /automations create .*--workspace path:.*--provider claude --extra-agent-args=--model claude-opus-5 --effort high .*--precheck .*keep-going.*check/);
  assert.equal(c.run('keep-going', 'check').code, 1); // it just started
  const quiet = () => { const d = c.data(); d.active = Date.now() - 3 * 36e5; if (d.keepGoing?.last) d.keepGoing.last = Date.now() - 3 * 36e5; c.write(d); };
  spawnSync('git', ['-c', 'user.name=R', '-c', 'user.email=r@x.invalid', 'commit', '-q', '--amend', '--no-edit', '--allow-empty'], { cwd: c.dir, env: { ...process.env, GIT_COMMITTER_DATE: '2020-01-01T00:00:00' } });
  place([{ state: 'working' }], 60); quiet(); assert.equal(c.run('keep-going', 'check').code, 1); // a worker is busy
  place([], 60); quiet(); const r = c.run('keep-going', 'check'); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /claude takes over/);
  assert.match(c.run('keep-going', 'check').out, /Not quiet/); // the new lead gets its own quiet time first
  c.set({ claude: { session: { usedPercent: 100, resetsAt: Date.now() + 36e5 } } }); let d = c.data(); d.quotaAt = 0; c.write(d); place([], 60); quiet();
  const s = c.run('keep-going', 'check'); assert.equal(s.code, 1); assert.match(s.out, /Switched the next lead to antigravity gemini-4-neon/);
  assert.match(fs.readFileSync(calls, 'utf8'), /automations edit --id auto-1 --provider antigravity --extra-agent-args=--model gemini-4-neon/);
  quiet(); assert.equal(c.run('keep-going', 'check').code, 0); // the next tick starts it
  assert.match(c.run('keep-going', 'off').out, /its automation is removed/); assert.match(fs.readFileSync(calls, 'utf8'), /automations remove --id auto-1/); assert.equal(c.run('keep-going', 'check').code, 1);
});

test('check: the checker gets the comments and suppressions the work added, and the principles to judge by', () => {
  const c = crew(); const base = c.git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(c.dir, 'cart.js'), '// add the tax to the total\nexport const total = (n) => n * 1.2; // eslint-disable-line\n'); c.git('add', '-A'); c.git('commit', '-qm', 'feat: tax');
  const r = c.run('check', '--item', 'cart', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'The total includes tax'); assert.equal(r.code, 0, r.err);
  const spec = fs.readFileSync(path.join(c.dir, '.pods/fast/cart-check.md'), 'utf8');
  assert.match(spec, /COMMENTS ADDED \(1\)[\s\S]*CUT cart\.js:1: \/\/ add the tax[\s\S]*LINT SUPPRESSIONS ADDED \(1\)[\s\S]*cart\.js:2/);
  assert.match(spec, /principles\.md in the orca-pods-worker skill|^SKILLS:\n- \S+: \S+SKILL\.md$/m);
});

test('keep going: its own checks are not activity, and a failed removal is reported', { skip: process.platform === 'win32' ? 'uses a stand-in for orca' : false }, () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-orca-')); const ps = path.join(bin, 'ps.json');
  fs.writeFileSync(path.join(bin, 'orca'), `#!/bin/sh\nif [ "$2" = create ]; then echo '{"result":{"automation":{"id":"auto-1"}}}'; elif [ "$2" = remove ]; then echo 'no such automation' >&2; exit 1; else echo '{}'; fi\n`, { mode: 0o755 });
  const c = crew({ env: { PATH: `${bin}:${process.env.PATH}`, ORCA_PODS_PS: ps, ORCA_PODS_QUIET_MINUTES: '20' } });
  const place = (agents) => fs.writeFileSync(ps, JSON.stringify({ result: { worktrees: [{ path: fs.realpathSync(c.dir), worktreeId: 'w1', lastActivityAt: Date.now() - 36e5, agents }] } }));
  place([]); assert.equal(c.run('keep-going', '--dir', c.dir, 'on').code, 0);
  spawnSync('git', ['-c', 'user.name=R', '-c', 'user.email=r@x.invalid', 'commit', '-q', '--amend', '--no-edit', '--allow-empty'], { cwd: c.dir, env: { ...process.env, GIT_COMMITTER_DATE: '2020-01-01T00:00:00' } });
  const d = c.data(); d.active = Date.now() - 36e5; c.write(d); const old = new Date(Date.now() - 36e5); fs.utimesSync(path.join(c.dir, '.pods', 'crew.json'), old, old);
  place([{ state: 'working' }]); assert.equal(c.run('keep-going', 'check').code, 1); c.run('status');
  place([]); const r = c.run('keep-going', 'check'); assert.equal(r.code, 0, r.out);
  assert.equal(c.run('keep-going', 'check').code, 1);
  const off = c.run('keep-going', 'off'); assert.match(off.out, /couldn't remove[\s\S]*auto-1/); assert.equal(c.data().keepGoing.id, 'auto-1');
});

test('check: unstaged edits inside .pods do not block check, and missing orca does not crash readQuota', () => {
  const c = crew({ env: { ORCA_PODS_ACCOUNTS: '' } });
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(c.dir, f)), { recursive: true }); fs.writeFileSync(path.join(c.dir, f), t); };
  put('.pods/RUN.md', 'run 1\n'); c.git('add', '-f', '.pods/RUN.md'); c.git('commit', '-qm', 'run'); const base = c.git('rev-parse', 'HEAD');
  put('app.js', 'export const x = 1;\n'); c.git('add', 'app.js'); c.git('commit', '-qm', 'feat: x');
  put('.pods/RUN.md', 'run 1 updated\n');
  const r = c.run('check', '--item', 'x', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'x is 1');
  assert.equal(r.code, 0, r.err);
});

test('check: delegates diff review to the best installed skills for the project', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-home-'));
  const addSkill = (name, desc) => { const d = path.join(home, '.agents/skills', name); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'SKILL.md'), `---\nname: ${name}\ndescription: ${desc}\n---\n`); };
  addSkill('pstack', 'Lauren Tan engineering principles and no-comments code review');
  addSkill('ui-ux-pro-max', 'UI UX design system, layout, accessibility and components');
  addSkill('unslop', 'Rewrite AI tells in prose and copy');
  const c = crew({ env: { ORCA_PODS_HOME: home } }); const base = c.git('rev-parse', 'HEAD');
  fs.mkdirSync(path.join(c.dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(c.dir, 'src/Card.tsx'), '// seamless card\nexport const Card = () => <div />;\n');
  c.git('add', '-A'); c.git('commit', '-qm', 'feat: card');
  const r = c.run('check', '--item', 'card', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'renders card');
  assert.equal(r.code, 0, r.err);
  const spec = fs.readFileSync(path.join(c.dir, '.pods/fast/card-check.md'), 'utf8');
  assert.match(spec, /SKILLS:[\s\S]*ui-ux-pro-max[\s\S]*unslop[\s\S]*pstack/);
  assert.match(spec, /UI FILES CHANGED \(1\)[\s\S]*ui-ux-pro-max/);
  assert.doesNotMatch(spec, /Judge the diff against principles\.md/);
});

test('check: a project review rule reaches the checker, a staged move out of .pods counts as uncommitted, and an approval is noted once', () => {
  const c = crew(); const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(c.dir, f)), { recursive: true }); fs.writeFileSync(path.join(c.dir, f), t); };
  put('cart.test.js', "it('adds', () => {\n  expect(1).toBe(1);\n});\n"); put('.pods/notes.md', 'x'); c.git('add', '-f', 'cart.test.js', '.pods/notes.md'); c.git('commit', '-qm', 'start'); const base = c.git('rev-parse', 'HEAD');
  c.git('mv', '.pods/notes.md', 'notes.md'); const args = (...more) => ['check', '--item', 'cart', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'x', ...more];
  assert.match(c.run(...args()).err, /Commit your work first/);
  c.git('commit', '-qm', 'move'); put('cart.test.js', "it('adds', () => {\n  expect(2).toBe(2);\n});\n"); c.git('commit', '-qam', 'feat: two');
  let r = c.run(...args('--user-approved', 'two is right', '--project', 'Run npm run lint')); assert.equal(r.code, 0, r.err);
  assert.match(fs.readFileSync(path.join(c.dir, '.pods/fast/cart-check.md'), 'utf8'), /^PROJECT: Run npm run lint$/m);
  const first = c.git('rev-parse', 'HEAD'); put('b.js', 'x'); c.git('add', 'b.js'); c.git('commit', '-qm', 'fix');
  r = c.run(...args('--since', first, '--user-approved', 'two is right')); assert.equal(r.code, 0, r.err);
  assert.equal(c.data().items.cart.testsWhy.split('The user approved').length - 1, 1);
});

test('status: an agent is OUT only when none of its models can run, and it shows keep going', () => {
  const c = crew({ more: { modelChoices: { codex: [{ id: 'gpt-5-sol', efforts: E }] } } });
  c.work('failed', 'p1', 'implementer', 'codex', 'gpt-6-luna', '--reason', 'model');
  assert.doesNotMatch(c.run('status').out, /- codex:.*OUT/);
  const d = c.data(); d.keepGoing = { id: 'auto-9', agent: 'claude', model: 'claude-opus-5', takeovers: 2 }; c.write(d);
  assert.match(c.run('status').out, /Keep going: on \(auto-9, claude claude-opus-5, 2 takeovers\)/);
});

test('failed workers are claimed by agents with available tokens, even across 3+ quota failures and failed worktree states', () => {
  const c = crew({ agents: ['codex', 'claude', 'antigravity', 'cursor'], limits: { claude: { session: win(85) } } });
  const base = c.git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(c.dir, 'spec.md'), '[ORCA-PODS] ROLE: implementer ITEM: X\nBuild X.\n');
  assert.equal(c.work('failed', 'X', 'implementer', 'codex', 'gpt-6-terra', '--reason', 'quota', '--unfinished').code, 0);
  // Antigravity has more available tokens than Claude (85% used), so it is preferred ahead of Claude.
  assert.equal(c.pick('X', 'implementer', 'normal').agent, 'antigravity');
  assert.equal(c.work('failed', 'X', 'implementer', 'antigravity', 'gemini-4-hydrogen', '--reason', 'quota', '--unfinished').code, 0);
  assert.equal(c.work('failed', 'X', 'implementer', 'claude', 'claude-sonnet-5', '--reason', 'rate-limit', '--unfinished').code, 0);
  // Status lists X as unclaimed and ready to claim by cursor (which still has available tokens).
  assert.match(c.run('status').out, /Unclaimed failed items[\s\S]*X \(implementer\): claim with cursor/);
  const claimed = c.run('claim', '--item', 'X', '--role', 'implementer', '--base', base, '--spec', 'spec.md');
  assert.equal(claimed.code, 0, claimed.err);
  assert.match(claimed.out, /Claimed X \(implementer\) with cursor[\s\S]*worker-start --worktree current --spec-file \.pods\/takeover\/X-implementer\.md/);
  assert.match(fs.readFileSync(path.join(c.dir, '.pods/takeover/X-implementer.md'), 'utf8'), /Build X\.[\s\S]*TAKEOVER: X/);
  assert.doesNotMatch(c.run('status').out, /Unclaimed failed items/);
});

test('keep-going: a failed or errored agent in worktree ps does not block takeover', { skip: process.platform === 'win32' ? 'uses a stand-in for orca' : false }, () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-orca-')); const ps = path.join(bin, 'ps.json');
  fs.writeFileSync(path.join(bin, 'orca'), `#!/bin/sh\nif [ "$2" = create ]; then echo '{"result":{"automation":{"id":"auto-1"}}}'; else echo '{}'; fi\n`, { mode: 0o755 });
  const c = crew({ env: { PATH: `${bin}:${process.env.PATH}`, ORCA_PODS_PS: ps, ORCA_PODS_QUIET_MINUTES: '20' } });
  const place = (agents) => fs.writeFileSync(ps, JSON.stringify({ result: { worktrees: [{ path: fs.realpathSync(c.dir), worktreeId: 'w1', lastActivityAt: Date.now() - 36e5, agents }] } }));
  place([]); assert.equal(c.run('keep-going', 'on').code, 0);
  spawnSync('git', ['-c', 'user.name=R', '-c', 'user.email=r@x.invalid', 'commit', '-q', '--amend', '--no-edit', '--allow-empty'], { cwd: c.dir, env: { ...process.env, GIT_COMMITTER_DATE: '2020-01-01T00:00:00' } });
  const d = c.data(); d.active = Date.now() - 36e5; c.write(d); const old = new Date(Date.now() - 36e5); fs.utimesSync(path.join(c.dir, '.pods', 'crew.json'), old, old);
  place([{ state: 'failed' }]);
  const r = c.run('keep-going', 'check');
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /takes over/);
});

test('merge: refuses unverified work, merges verified pods branch into default branch and deletes pods branch', () => {
  const c = crew();
  c.git('branch', '-m', 'master');
  c.run('start');
  c.git('switch', '-q', '-c', 'pods/feature-1');
  const base = c.git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(c.dir, 'feat.js'), 'export const ok = true;\n');
  c.git('add', 'feat.js'); c.git('commit', '-qm', 'feat: ok');
  assert.equal(c.run('check', '--item', 'F1', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'ok is true').code, 0);
  const denied = c.run('merge');
  assert.equal(denied.code, 3);
  assert.match(denied.err, /F1 has no ACCEPT verdict/);
  assert.equal(c.git('branch', '--show-current'), 'pods/feature-1');
  fs.writeFileSync(path.join(c.dir, '.pods/fast/F1-report.md'), 'VERDICT: ACCEPT\nAll checks passed.\n');
  const merged = c.run('merge');
  assert.equal(merged.code, 0, merged.err);
  assert.match(merged.out, /Merged pods\/feature-1 into master .* and deleted pods\/feature-1/);
  assert.equal(c.git('branch', '--show-current'), 'master');
  assert.equal(fs.existsSync(path.join(c.dir, 'feat.js')), true);
  assert.doesNotMatch(c.git('branch', '--list'), /pods\/feature-1/);
});

test('merge: team lane checks report.json gates before merging into default branch', () => {
  const c = crew();
  c.git('branch', '-m', 'main');
  c.run('start');
  c.git('switch', '-q', '-c', 'pods/team-1');
  fs.writeFileSync(path.join(c.dir, 'api.js'), 'export const v = 1;\n');
  c.git('add', 'api.js'); c.git('commit', '-qm', 'feat: api');
  const report = {
    objective: 'Add API', mode: 'standard', branch: 'pods/team-1',
    verify: { status: 'pass', output: 'ok' },
    pipeline: [],
    items: [{ id: 'A1', title: 'API', gravity: 'critical', door: 'one-way', approved: false, verdict: 'ACCEPT' }],
  };
  fs.writeFileSync(path.join(c.dir, '.pods/report.json'), JSON.stringify(report));
  assert.equal(c.run('merge').code, 3);
  report.items[0].approved = true;
  fs.writeFileSync(path.join(c.dir, '.pods/report.json'), JSON.stringify(report));
  const ok = c.run('merge');
  assert.equal(ok.code, 0, ok.err);
  assert.match(ok.out, /Merged pods\/team-1 into main .* and deleted pods\/team-1/);
  assert.equal(c.git('branch', '--show-current'), 'main');
  assert.doesNotMatch(c.git('branch', '--list'), /pods\/team-1/);
});

test('keep going: switches the lead with the flags Orca allows for that agent, and moves on when Orca refuses one', { skip: process.platform === 'win32' ? 'uses a stand-in for orca' : false }, () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-orca-')); const calls = path.join(bin, 'calls.txt'); const ps = path.join(bin, 'ps.json');
  fs.writeFileSync(path.join(bin, 'orca'), `#!/bin/sh
echo "$*" >> "${calls}"
case "$*" in
  *"automations create"*) echo '{"ok":true,"result":{"automation":{"id":"auto-1"}}}' ;;
  *"--provider antigravity"*) echo '{"ok":false,"error":{"message":"antigravity is not signed in"}}'; exit 1 ;;
  *"--provider codex"*"--effort"*) echo '{"ok":false,"error":{"message":"--effort is not allowed for Codex"}}'; exit 1 ;;
  *) echo '{"ok":true}' ;;
esac
`, { mode: 0o755 });
  const c = crew({ env: { PATH: `${bin}:${process.env.PATH}`, ORCA_PODS_PS: ps, ORCA_PODS_QUIET_MINUTES: '20' } });
  fs.writeFileSync(ps, JSON.stringify({ result: { worktrees: [{ path: fs.realpathSync(c.dir), worktreeId: 'w1', lastActivityAt: 0, agents: [] }] } }));
  assert.equal(c.run('keep-going', 'on').code, 0);
  spawnSync('git', ['-c', 'user.name=R', '-c', 'user.email=r@x.invalid', 'commit', '-q', '--amend', '--no-edit', '--allow-empty'], { cwd: c.dir, env: { ...process.env, GIT_COMMITTER_DATE: '2020-01-01T00:00:00' } });
  c.set({ claude: { session: { usedPercent: 100, resetsAt: Date.now() + 36e5 } } }); const d = c.data(); d.quotaAt = 0; d.active = Date.now() - 36e5; c.write(d);
  const first = c.run('keep-going', 'check'); assert.equal(first.code, 1); assert.match(first.out, /couldn't switch the next lead to antigravity.*not signed in/);
  const second = c.run('keep-going', 'check'); assert.equal(second.code, 1); assert.match(second.out, /Switched the next lead to codex/);
  assert.match(fs.readFileSync(calls, 'utf8'), /--provider codex --extra-agent-args=--model \S+ -c model_reasoning_effort=\w+/);
  assert.equal(c.run('keep-going', 'check').code, 0);
  assert.deepEqual(Object.keys(c.data().items), []);
});

test('a run saved by 1.26.0 loses the empty lead item that blocked merging', () => {
  const c = crew(); c.run('status'); const d = c.data(); d.items['(lead)'] = { work: [], revisions: 0, failures: [] }; c.write(d);
  c.run('status'); assert.equal(c.data().items['(lead)'], undefined);
});

test('merge: the whole test suite must pass, and a failing one blocks until the user says otherwise', () => {
  const c = crew();
  c.git('branch', '-m', 'main');
  c.run('start');
  c.git('switch', '-q', '-c', 'pods/suite-1');
  const base = c.git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(c.dir, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "process.exit(require(\'fs\').existsSync(\'broken\') ? 1 : 0)"' } }));
  fs.writeFileSync(path.join(c.dir, 'broken'), 'another feature broke\n');
  c.git('add', '-A'); c.git('commit', '-qm', 'feat: suite');
  c.run('check', '--item', 'S1', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'works');
  fs.writeFileSync(path.join(c.dir, '.pods/fast/S1-report.md'), 'VERDICT: ACCEPT\n');
  const denied = c.run('merge');
  assert.equal(denied.code, 3);
  assert.match(denied.err, /whole test suite fails on pods\/suite-1 \(npm test/);
  assert.equal(c.git('branch', '--show-current'), 'pods/suite-1');
  assert.equal(c.data().fullSuite.ok, false);
  const approved = c.run('merge', '--user-approved', 'merge it, that test is flaky');
  assert.equal(approved.code, 0, approved.err);
  assert.match(approved.out, /FAILED, merged because the user said: merge it, that test is flaky/);
});

test('merge: runs the suite it finds, or the one given, and says when there is none', () => {
  const c = crew();
  c.git('branch', '-m', 'main');
  c.run('start');
  c.git('switch', '-q', '-c', 'pods/suite-2');
  const base = c.git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(c.dir, 'b.txt'), 'b');
  c.git('add', '-A'); c.git('commit', '-qm', 'feat: b');
  c.run('check', '--item', 'S2', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'works');
  fs.writeFileSync(path.join(c.dir, '.pods/fast/S2-report.md'), 'VERDICT: ACCEPT\n');
  assert.equal(c.run('merge', '--full-tests', 'node -e "process.exit(1)"').code, 3);
  const ok = c.run('merge', '--full-tests', 'node -e "process.exit(0)"');
  assert.equal(ok.code, 0, ok.err);
  assert.match(ok.out, /Whole test suite: passed \(node -e/);
  assert.equal(c.data().merged.fullSuite.ok, true);

  const n = crew(); n.git('branch', '-m', 'main'); n.run('start'); n.git('switch', '-q', '-c', 'pods/none');
  const nb = n.git('rev-parse', 'HEAD'); fs.writeFileSync(path.join(n.dir, 'c.txt'), 'c'); n.git('add', '-A'); n.git('commit', '-qm', 'feat: c');
  n.run('check', '--item', 'N', '--gravity', 'normal', '--base', nb, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'works');
  fs.writeFileSync(path.join(n.dir, '.pods/fast/N-report.md'), 'VERDICT: ACCEPT\n');
  assert.match(n.run('merge').out, /No whole test suite found: tell the user/);
});

test('check: files outside the scope go to the checker, and light work outside its scope gets a checker', () => {
  const c = crew(); c.run('start');
  const base = c.git('rev-parse', 'HEAD');
  fs.mkdirSync(path.join(c.dir, 'src/cart'), { recursive: true }); fs.mkdirSync(path.join(c.dir, 'src/auth'), { recursive: true }); fs.mkdirSync(path.join(c.dir, 'tests'), { recursive: true });
  fs.writeFileSync(path.join(c.dir, 'src/cart/total.js'), 'export const total = 1;\n');
  fs.writeFileSync(path.join(c.dir, 'src/auth/login.js'), 'export const login = 1;\n');
  fs.writeFileSync(path.join(c.dir, 'tests/total.test.js'), 'test\n');
  fs.writeFileSync(path.join(c.dir, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  c.git('add', '-A'); c.git('commit', '-qm', 'feat: total');
  const r = c.run('check', '--item', 'C1', '--gravity', 'light', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'total works', '--scope', 'src/cart, package.json');
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Rated normal, not light: it changes files outside its scope \(src\/auth\/login\.js\)/);
  const spec = fs.readFileSync(path.join(c.dir, '.pods/fast/C1-check.md'), 'utf8');
  assert.match(spec, /OUT OF SCOPE: this work may change only src\/cart, package\.json, but it also changes:\n- src\/auth\/login\.js\n/);
  assert.doesNotMatch(spec, /- tests\/total\.test\.js/);
  assert.match(spec, /FULL SUITE: npm test\. Run it once, at the end\./);
  const spaced = c.run('check', '--item', 'C2', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'total works', '--scope', 'src/cart/ tests package.json');
  assert.equal(spaced.code, 0, spaced.err);
  assert.match(fs.readFileSync(path.join(c.dir, '.pods/fast/C2-check.md'), 'utf8'), /also changes:\n- src\/auth\/login\.js\nFor each/);
  c.git('rm', '-q', 'src/auth/login.js'); c.git('commit', '-qm', 'fix: undo auth');
  const since = c.git('rev-parse', 'HEAD~1');
  c.run('check', '--item', 'C1', '--base', base, '--since', since, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'total works');
  const again = fs.readFileSync(path.join(c.dir, '.pods/fast/C1-check-r2.md'), 'utf8');
  assert.match(again, /Every changed file must serve the criteria \(scope: src\/cart, package\.json\)/);
});

test('check: the checker gets the instruction files that bind the diff, and the files they point to', () => {
  const c = crew(); c.run('start');
  const base = c.git('rev-parse', 'HEAD');
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(c.dir, f)), { recursive: true }); fs.writeFileSync(path.join(c.dir, f), t); };
  put('AGENTS.md', 'Read [the conventions](docs/conventions.md) first.\nSee @docs/testing.md too, and https://example.invalid/x.md\n');
  put('docs/conventions.md', 'Money is integer cents. Details in `docs/money/rounding.md`.\n');
  put('docs/testing.md', 'Tests sit next to the code.\n');
  put('docs/money/rounding.md', 'Round half to even.\n');
  put('src/api/AGENTS.md', 'Every handler validates its input.\n');
  put('src/web/AGENTS.md', 'Use the design tokens.\n');
  c.git('add', '-A'); c.git('commit', '-qm', 'docs: rules');
  const start = c.git('rev-parse', 'HEAD');
  put('src/api/cart.js', 'export const cart = 1;\n');
  c.git('add', '-A'); c.git('commit', '-qm', 'feat: cart');
  const r = c.run('check', '--item', 'R1', '--gravity', 'normal', '--base', start, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'cart works');
  assert.equal(r.code, 0, r.err);
  const spec = fs.readFileSync(path.join(c.dir, '.pods/fast/R1-check.md'), 'utf8');
  assert.match(spec, /PROJECT RULES: the instruction files that bind this diff/);
  for (const line of ['- AGENTS.md', '- src/api/AGENTS.md', '- docs/conventions.md (from AGENTS.md)', '- docs/testing.md (from AGENTS.md)', '- docs/money/rounding.md (from docs/conventions.md)']) assert.ok(spec.includes(`${line}\n`), line);
  assert.doesNotMatch(spec, /src\/web\/AGENTS\.md/);
  assert.match(spec, /breaks one of their rules is REVISE: quote the rule with its file:line/);
  assert.ok(base);
});

test('watch: a worker at rest without worker_done is asked to report, and one at a quota prompt goes to the lead', { skip: process.platform === 'win32' ? 'uses a stand-in for orca' : false }, () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-orca-')); const calls = path.join(bin, 'calls.txt'); const ps = path.join(bin, 'ps.json');
  fs.writeFileSync(path.join(bin, 'orca'), `#!/bin/sh
printf '%s\\n' "$*" >> "${calls}"
case "$2" in
  worker-list) cat "${bin}/list.json" ;;
  worker-show) cat "${bin}/show-$4.json" ;;
  *) echo '{"ok":true,"result":{}}' ;;
esac
`, { mode: 0o755 });
  const c = crew({ env: { PATH: `${bin}:${process.env.PATH}`, ORCA_PODS_PS: ps } });
  c.run('start'); c.run('status');
  const here = fs.realpathSync(c.dir); const ago = (m) => Date.now() - m * 6e4;
  const worker = (id, state = 'running', where = here) => ({ dispatchId: id, taskId: `task_${id}`, state, liveness: 'live', terminal: `structworker_${id}`, workspace: `w::${where}` });
  const show = (id, spec) => fs.writeFileSync(path.join(bin, `show-${id}.json`), JSON.stringify({ ok: true, result: { dispatch: { id, runId: 'run_1', taskId: `task_${id}`, assigneePaneKey: `pane-${id}` }, worker: { agentTerminalHandle: `structworker_${id}`, startOptions: { specFile: spec }, effects: [{ kind: 'terminal', sessionId: `s-${id}` }] } } }));
  fs.writeFileSync(path.join(bin, 'list.json'), JSON.stringify({ ok: true, result: { workers: [worker('quiet'), worker('quota'), worker('busy'), worker('done', 'succeeded'), worker('other', 'running', '/elsewhere')] } }));
  show('quiet', '.pods/fast/A1-check.md'); show('quota', '.pods/fast/B2-check-r2.md'); show('busy', '.pods/fast/C3-check.md');
  fs.writeFileSync(ps, JSON.stringify({ result: { worktrees: [{ path: here, agents: [
    { paneKey: 'pane-quiet', agentType: 'codex', state: 'done', stateStartedAt: ago(5), lastAssistantMessage: 'I wrote the report.' },
    { orcaSessionId: 's-quota', agentType: 'cursor', state: 'done', stateStartedAt: ago(5), lastAssistantMessage: 'You are out of credits. Upgrade your plan to keep going.' },
    { paneKey: 'pane-busy', agentType: 'claude', state: 'working', stateStartedAt: ago(30) },
  ] }] } }));
  const first = c.run('watch', '--json'); assert.equal(first.code, 0, first.err);
  assert.match(first.out, /quiet \(codex\): ended its turn without worker_done; asked it to report/);
  assert.match(first.out, /quota \(cursor\): quota; told the lead \(run:run_1\)/);
  assert.doesNotMatch(first.out, /busy|done \(|other/);
  const sent = fs.readFileSync(calls, 'utf8');
  assert.match(sent, /orchestration send --to dispatch:quiet --subject Report your result/);
  assert.match(sent, /orchestration send --to run:run_1 --type escalation --priority high --dispatch-id quota --task-id task_quota --subject Worker stuck: quota --body Worker quota \(cursor, B2 verifier\)/);
  assert.match(sent, /crew\.mjs failed --item B2 --role verifier --agent cursor --reason quota --unfinished/);
  assert.match(sent, /worker-stop --dispatch quota/);
  assert.match(sent, /claim --item B2 --role verifier --spec \.pods\/fast\/B2-check-r2\.md, then run the worker-start line it prints with --retry-of quota/);
  fs.writeFileSync(calls, '');
  assert.match(c.run('watch').out, /No stuck workers/); // each is told once
  assert.equal(fs.readFileSync(calls, 'utf8').includes(' send '), false);
  const d = c.data(); d.watch.quiet.at -= 11 * 6e4; c.write(d); // still silent ten minutes after it was asked
  assert.match(c.run('watch').out, /quiet \(codex\): no-report; told the lead/);
  assert.match(fs.readFileSync(calls, 'utf8'), /crew\.mjs failed --item A1 --role verifier --agent codex --reason stopped --unfinished/);
});

test('watch: the lead is told in its own terminal when one ran crew', { skip: process.platform === 'win32' ? 'uses a stand-in for orca' : false }, () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-orca-')); const calls = path.join(bin, 'calls.txt'); const ps = path.join(bin, 'ps.json');
  fs.writeFileSync(path.join(bin, 'orca'), `#!/bin/sh\nprintf '%s\\n' "$*" >> "${calls}"\ncase "$2" in worker-list) cat "${bin}/list.json" ;; worker-show) cat "${bin}/show.json" ;; *) echo '{"ok":true}' ;; esac\n`, { mode: 0o755 });
  const c = crew({ env: { PATH: `${bin}:${process.env.PATH}`, ORCA_PODS_PS: ps, ORCA_TERMINAL_HANDLE: 'term_lead' } });
  c.run('start'); const here = fs.realpathSync(c.dir);
  fs.writeFileSync(path.join(bin, 'list.json'), JSON.stringify({ ok: true, result: { workers: [{ dispatchId: 'p1', state: 'running', workspace: `w::${here}`, terminal: 'term_w' }] } }));
  fs.writeFileSync(path.join(bin, 'show.json'), JSON.stringify({ ok: true, result: { dispatch: { runId: 'run_9' }, worker: {} } }));
  fs.writeFileSync(ps, JSON.stringify({ result: { worktrees: [{ path: here, agents: [{ address: 'term_w', agentType: 'claude', state: 'needs-input', stateStartedAt: Date.now() - 3 * 6e4, lastAssistantMessage: 'Do you want to make this edit?' }] }] } }));
  const r = c.run('watch'); assert.match(r.out, /p1 \(claude\): permission; told the lead \(term_lead\)/);
  assert.match(fs.readFileSync(calls, 'utf8'), /send --to term_lead --type escalation[\s\S]*It waits for an answer/);
  const fresh = Date.now(); fs.writeFileSync(ps, JSON.stringify({ result: { worktrees: [{ path: here, agents: [{ address: 'term_w', state: 'needs-input', stateStartedAt: fresh }] }] } }));
  assert.match(c.run('watch').out, /No stuck workers/); // not yet two minutes at rest
});

test('check: a rule about who may see what makes the checker test every exit, and other work does not', () => {
  const c = crew(); c.run('start'); const base = c.git('rev-parse', 'HEAD');
  fs.writeFileSync(path.join(c.dir, 'p.js'), 'export const p = 1;\n'); c.git('add', '-A'); c.git('commit', '-qm', 'feat: p');
  c.run('check', '--item', 'V1', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'Only members may see a private project.');
  assert.match(fs.readFileSync(path.join(c.dir, '.pods/fast/V1-check.md'), 'utf8'), /EVERY EXIT: [\s\S]*webhooks[\s\S]*as a user who must not see it/);
  c.run('check', '--item', 'V2', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'Totals round half to even.');
  assert.doesNotMatch(fs.readFileSync(path.join(c.dir, '.pods/fast/V2-check.md'), 'utf8'), /EVERY EXIT/);
});

test('failed: quota takes the whole agent out, so a Cursor plan limit on GPT does not send the next check to Grok on Cursor', () => {
  const cursor = { cursor: { strong: { id: 'gpt-6.2-sol', family: 'openai', efforts: E }, top: { id: 'grok-4.7', family: 'xai', efforts: E } } };
  const c = crew({ agents: ['claude', 'cursor', 'antigravity'], more: { tiers: { ...doctor(['claude', 'antigravity']).tiers, ...cursor }, families: { claude: 'anthropic', cursor: 'unknown', antigravity: 'google' } }, limits: { antigravity: { session: win(90) } } });
  assert.equal(c.work('failed', 'V', 'implementer', 'claude', 'claude-opus-5', '--reason', 'rate-limit').code, 0);
  assert.equal(c.pick('V', 'implementer', 'serious').agent, 'cursor');
  assert.equal(c.work('failed', 'V', 'implementer', 'cursor', 'gpt-6.2-sol', '--reason', 'quota').code, 0);
  const next = c.pick('V', 'implementer', 'serious');
  assert.equal(next.agent, 'antigravity', JSON.stringify(next));
  assert.ok(c.data().out.some((o) => o.agent === 'cursor' && !o.family && o.reason === 'quota'));
});

test('keep going ends with its run: a merge removes it, and so does a tick after the folder is gone', { skip: process.platform !== 'darwin' ? 'uses a stand-in for orca' : false }, () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-orca-')); const calls = path.join(bin, 'calls.txt');
  const list = path.join(bin, 'list.json');
  fs.writeFileSync(path.join(bin, 'orca'), `#!/bin/sh\necho "$*" >> "${calls}"\nif [ "$2" = create ]; then echo '{"result":{"automation":{"id":"auto-1"}}}'; elif [ "$2" = list ]; then cat "${list}"; else echo '{}'; fi\n`, { mode: 0o755 });
  const c = crew({ env: { PATH: `${bin}:${process.env.PATH}`, ORCA_PODS_PS: path.join(bin, 'none.json') } });
  c.git('branch', '-m', 'main'); c.run('start'); c.git('switch', '-q', '-c', 'pods/x'); const base = c.git('rev-parse', 'HEAD');
  assert.match(c.run('keep-going', 'on').out, /Keep going is on \(auto-1\)/);
  fs.writeFileSync(path.join(c.dir, 'b.js'), 'export const b = 1;\n'); c.git('add', 'b.js'); c.git('commit', '-qm', 'feat: b');
  assert.equal(c.run('check', '--item', 'B1', '--gravity', 'normal', '--base', base, '--agent', 'claude', '--model', 'claude-fable-5', '--criteria', 'b is 1').code, 0);
  fs.writeFileSync(path.join(c.dir, '.pods/fast/B1-report.md'), 'VERDICT: ACCEPT\nAll checks passed.\n');
  const m = c.run('merge'); assert.equal(m.code, 0, m.out + m.err);
  assert.match(m.out, /Keep going is off/); assert.match(fs.readFileSync(calls, 'utf8'), /automations remove --id auto-1/);
  assert.equal(c.data().keepGoing, undefined);

  const gone = path.join(os.tmpdir(), 'pods-moved-away');
  fs.writeFileSync(list, JSON.stringify({ ok: true, result: { automations: [
    { id: 'auto-old', name: 'pods keep going: x', precheck: `"node" "crew.mjs" "keep-going" "check" "--dir" "${gone}"` },
    { id: 'auto-other', name: 'pods keep going: y', precheck: `"--dir" "/somewhere/else"` }] } }));
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, 'crew.mjs'), 'keep-going', 'check', '--dir', gone], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  assert.equal(r.status, 1); assert.match(r.stdout, /folder is gone: keep going removed itself/);
  const sent = fs.readFileSync(calls, 'utf8'); assert.match(sent, /automations remove --id auto-old/); assert.doesNotMatch(sent, /auto-other/);
  assert.ok(!fs.existsSync(gone));
});
