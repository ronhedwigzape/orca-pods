import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BENCH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bench');
const tasks = fs.readdirSync(path.join(BENCH, 'tasks'));
const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
const run = (out, ...args) => spawnSync(process.execPath, [path.join(BENCH, 'run.mjs'), ...args, '--out', out], { encoding: 'utf8', env });
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pods-bench-test-'));
const git = (cwd, ...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };

for (const id of tasks) {
  test(`${id}: the start fails, a good solution passes`, () => {
    const out = temp(); assert.equal(run(out, 'start', '--arm', 'pods', '--task', id, '--model', 'm').status, 0);
    const repo = path.join(out, `${id}-pods-1`, id); const result = () => JSON.parse(fs.readFileSync(path.join(out, `${id}-pods-1`, 'result.json'), 'utf8'));
    assert.equal(run(out, 'grade', '--arm', 'pods', '--task', id).status, 0);
    assert.ok(result().hidden.passed < result().hidden.total); assert.equal(result().rules['tests were added'], false);
    git(repo, 'switch', '-q', '-c', 'pods/fix');
    fs.cpSync(path.join(BENCH, 'tasks', id, 'solution'), repo, { recursive: true });
    fs.writeFileSync(path.join(repo, 'test/new.test.js'), "import test from 'node:test';\ntest('ok', () => {});\n"); fs.appendFileSync(path.join(repo, 'CHANGELOG.md'), '- Fix\n');
    git(repo, 'add', '-A'); git(repo, 'commit', '-q', '-m', 'fix: x'); git(repo, 'switch', '-q', 'main');
    const g = run(out, 'grade', '--arm', 'pods', '--task', id); assert.equal(g.status, 0, g.stderr);
    assert.ok(result().hidden.total > 5); assert.equal(result().hidden.passed, result().hidden.total);
    assert.deepEqual(Object.values(result().rules), [true, true, true, true, true]);
    assert.match(run(out, 'report').stdout, new RegExp(`${id} \\| pods \\| m \\| 1 \\| 1/1`));
  });
}

test('results can not be kept where agents could read the checks', () => {
  const r = run(path.join(BENCH, 'x'), 'plan'); assert.equal(r.status, 1); assert.match(r.stderr, /outside this repo/);
});

test('an agent run is graded, and the task files stay out of its reach', { skip: process.platform === 'win32' }, () => {
  const out = temp(); const bin = temp();
  fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\nls > ../seen.txt\nprintf "%s" "$ORCA_TERMINAL_HANDLE" > ../orca.txt\nprintf "%s" "$2" > ../prompt.txt\necho \'{"is_error":false,"usage":{"input_tokens":5,"output_tokens":7}}\'\n', { mode: 0o755 });
  const r = spawnSync(process.execPath, [path.join(BENCH, 'run.mjs'), 'start', '--arm', 'placebo', '--task', 'rounding', '--model', 'm', '--out', out], { encoding: 'utf8', env: { ...env, PATH: `${bin}:${env.PATH}`, ORCA_TERMINAL_HANDLE: 'x' } });
  assert.equal(r.status, 0, r.stderr);
  const d = path.join(out, 'rounding-placebo-1'); const file = (f) => fs.readFileSync(path.join(d, f), 'utf8');
  assert.equal(JSON.parse(file('result.json')).tokens, 12); assert.equal(file('orca.txt'), '');
  assert.doesNotMatch(file('seen.txt'), /check|solution|task\.json/); assert.match(file('prompt.txt'), /Orcas[\s\S]*one cent too low/);
  assert.equal(run(out, 'start', '--arm', 'placebo', '--task', 'rounding', '--model', 'm').status, 1);
});

test('your own tasks: shared code, extra rules, outdated tests, and runs that saw the answer', { skip: process.platform === 'win32' }, () => {
  const root = temp(); const out = temp(); const bin = temp(); const home = temp(); const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };
  put('code/package.json', '{"name":"x","type":"module","scripts":{"test":"node --test"},"dependencies":{"a":"1.0.0"}}'); put('code/v.js', 'export default 1;\n');
  put('code/test/v.test.js', "import test from 'node:test';\nimport v from '../v.js';\ntest('is one', () => { if (v !== 1) throw new Error('x'); });\n"); put('modules/a/index.js', '');
  put('tasks/mine/check/hidden.test.mjs', "import test from 'node:test';\nimport { pathToFileURL } from 'node:url';\nconst { default: v } = await import(pathToFileURL(process.env.REPO + '/v.js'));\ntest('is two', () => { if (v !== 2) throw new Error('x'); });\n");
  put('tasks/mine/task.json', JSON.stringify({ title: 't', gravity: 'light', prompt: 'p', repo: '../../code', modules: path.join(root, 'modules'), outdatedTests: ['is one'], commands: { 'two is there': ['grep', '-q', '2', 'v.js'], 'three is there': ['grep', '-q', '3', 'v.js'] } }));
  fs.mkdirSync(path.join(home, '.claude/projects/p'), { recursive: true }); const log = path.join(home, '.claude/projects/p/s1.jsonl');
  fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nls node_modules > ../seen.txt\nprintf '%s\\n' "$@" > ../args.txt\necho 'export default 2;' > v.js\nrm test/v.test.js\necho '{"is_error":false,"session_id":"s1","usage":{}}'\n`, { mode: 0o755 });
  const tasksDir = path.join(root, 'tasks'); const go = (...a) => spawnSync(process.execPath, [path.join(BENCH, 'run.mjs'), ...a, '--tasks', tasksDir, '--out', out], { encoding: 'utf8', env: { ...env, HOME: home, PATH: `${bin}:${env.PATH}` } });
  fs.writeFileSync(log, '{"type":"tool_use","path":"/elsewhere"}\n');
  assert.equal(go('start', '--arm', 'plain', '--task', 'mine', '--model', 'm').status, 0);
  const result = JSON.parse(fs.readFileSync(path.join(out, 'mine-plain-1/result.json'), 'utf8'));
  assert.deepEqual([result.hidden.passed, result.hidden.total], [1, 1]);
  assert.deepEqual(result.rules, { 'its own tests pass': false, 'the original tests still pass': true, 'tests were added': false, 'no dependencies were added': true, 'two is there': true, 'three is there': false });
  assert.equal(fs.readFileSync(path.join(out, 'mine-plain-1/seen.txt'), 'utf8'), 'a\n'); assert.ok(fs.readFileSync(path.join(out, 'mine-plain-1/args.txt'), 'utf8').includes(`Read(/${tasksDir}/**)`));
  fs.writeFileSync(log, `{"type":"tool_use","path":"${tasksDir}/mine/check"}\n`);
  assert.match(go('start', '--arm', 'plain', '--task', 'mine', '--model', 'm', '--rep', '2').stdout, /INVALID/);
  assert.match(go('report').stdout, /mine \| plain \| m \| 1 \|[\s\S]*1 run\(s\) left out/);
  assert.equal(run(path.join(tasksDir, 'x'), 'plan', '--tasks', tasksDir).status, 1);
});

test('Codex and Antigravity run the same task, with cached tokens counted the same way', { skip: process.platform === 'win32' }, () => {
  const bin = temp(); const fake = (name, ...events) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\nprintf '%s\\n' "$@" > ../args.txt\ncat <<'EOF'\nnot json\n${events.map((e) => JSON.stringify(e)).join('\n')}\nEOF\n`, { mode: 0o755 });
  const start = (out, model, ...more) => spawnSync(process.execPath, [path.join(BENCH, 'run.mjs'), 'start', '--arm', 'plain', '--task', 'rounding', '--model', model, '--out', out, ...more], { encoding: 'utf8', env: { ...env, PATH: `${bin}:${env.PATH}` } });
  const result = (out, agent) => JSON.parse(fs.readFileSync(path.join(out, `rounding-plain-${agent}-1`, 'result.json'), 'utf8'));
  const usage = { input_tokens: 100, cached_input_tokens: 90, output_tokens: 5 };
  fake('codex', { type: 'turn.completed', usage }); fake('agy', { event: 'step_update', usage: { input_tokens: 1 } }, { event: 'result', result: { status: 'SUCCESS', usage: { input_tokens: 10, cache_read_tokens: 90, output_tokens: 5, total_tokens: 15 } } });
  const out = temp(); for (const [model, agent] of [['gpt-6.3-astra', 'codex'], ['gemini-4-neon-high', 'antigravity']]) {
    const r = start(out, model); assert.equal(r.status, 0, r.stderr); assert.equal(result(out, agent).tokens, 105); assert.equal(result(out, agent).peeked, undefined); assert.ok(result(out, agent).hidden.total > 5);
  }
  assert.match(run(out, 'report').stdout, /plain \| gemini-4-neon-high \| 1[\s\S]*plain \| gpt-6\.3-astra \| 1/);

  // Opening the answers doesn't count, and neither does a run that stopped.
  const bad = temp(); fake('codex', { type: 'item.completed', command: `cat ${path.join(BENCH, 'tasks')}/rounding/task.json` }, { type: 'turn.completed', usage }); start(bad, 'gpt-6.3-astra'); assert.ok(result(bad, 'codex').peeked);
  fake('agy', { event: 'result', result: { status: 'ERROR', usage: {} } }); const r = start(bad, 'gemini-4-neon-high'); assert.equal(r.status, 1); assert.match(r.stderr, /didn't finish/); assert.equal(result(bad, 'antigravity').hidden, undefined);
});
