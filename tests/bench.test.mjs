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
    assert.match(run(out, 'report').stdout, new RegExp(`${id} \\| pods \\| 1 \\| 1/1`));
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
