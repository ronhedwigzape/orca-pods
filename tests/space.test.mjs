import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs');
const OLD = Date.now() - 2 * 36e5;
function project(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pods-space-'))); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, 'app'); fs.mkdirSync(repo); const ps = path.join(root, 'ps.json');
  const git = (cwd, ...a) => { const r = spawnSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.invalid', ...a], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git(repo, 'init', '-q', '-b', 'main'); fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules\n'); git(repo, 'add', '-A'); git(repo, 'commit', '-qm', 'start'); git(repo, 'switch', '-q', '-c', 'pods/run');
  const orca = []; const save = () => fs.writeFileSync(ps, JSON.stringify({ result: { worktrees: orca } })); save();
  const worker = (name, { merge = true, state = 'done', at = OLD, agents } = {}) => {
    const dir = path.join(root, `w t ${name}`); git(repo, 'worktree', 'add', '-q', '-b', name, dir); // a space in the path on purpose
    fs.writeFileSync(path.join(dir, `${name}.txt`), name); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', name); fs.mkdirSync(path.join(dir, 'node_modules')); fs.writeFileSync(path.join(dir, 'node_modules/big'), 'x'.repeat(2e6));
    if (merge) git(repo, 'merge', '-q', '--no-ff', '--no-edit', name);
    orca.push({ path: dir, agents: agents || [{ state }], liveTerminalCount: 1, lastOutputAt: at, lastActivityAt: at }); save(); return dir;
  };
  const run = (...a) => { const r = spawnSync(process.execPath, [CLI, 'space', ...a, '--dir', repo, '--home', path.join(root, 'home')], { encoding: 'utf8', cwd: root, env: { ...process.env, HOME: path.join(root, 'home'), USERPROFILE: path.join(root, 'home'), ORCA_PODS_PS: ps } }); return { code: r.status, out: r.stdout + r.stderr }; };
  return { repo, root, ps, git, worker, run };
}

test('removes only finished worktrees, and keeps their branches', (t) => {
  const p = project(t); const gone = p.worker('done'); const keep = [p.worker('open', { merge: false }), p.worker('busy', { state: 'working' }), p.worker('fresh', { at: Date.now() }), p.worker('shell', { agents: [] })];
  const dirty = p.worker('dirty'); fs.writeFileSync(path.join(dirty, 'new.txt'), 'x'); keep.push(dirty);
  const list = p.run(); assert.equal(list.code, 0, list.out); assert.match(list.out, /1 finished/); for (const why of [/isn't merged/, /an agent works/, /last 30 minutes/, /terminal is open/, /uncommitted/]) assert.match(list.out, why);
  assert.ok(fs.existsSync(gone)); // listing changes nothing
  const ask = p.run('remove'); assert.equal(ask.code, 1); assert.match(ask.out, /Nothing removed/); assert.ok(fs.existsSync(gone));
  const r = p.run('remove', '--yes'); assert.equal(r.code, 0, r.out); assert.ok(!fs.existsSync(gone)); for (const d of keep) assert.ok(fs.existsSync(d), d);
  assert.ok(fs.existsSync(p.repo)); assert.match(p.git(p.repo, 'branch'), /done/);
});

test('the coordinator can remove a worktree right after the merge, but never unsafe ones', (t) => {
  const p = project(t); const a = p.worker('a', { at: Date.now() }); const b = p.worker('b', { merge: false }); const c = p.worker('c', { state: 'working' });
  assert.equal(p.run('remove', '--worktree', a).code, 0); assert.ok(!fs.existsSync(a));
  for (const d of [b, c, p.repo, p.root]) { assert.equal(p.run('remove', '--worktree', d).code, 1); assert.ok(fs.existsSync(d)); }
});

test('removes nothing when Orca cannot say what is in use', (t) => {
  const p = project(t); const a = p.worker('a'); fs.writeFileSync(p.ps, 'no'); const r = p.run('remove', '--yes'); assert.match(r.out, /can't ask Orca/); assert.ok(fs.existsSync(a));
});
