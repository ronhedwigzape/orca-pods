// Disk space and worktrees, for space.mjs and crew.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ORCA, runTool } from '../kit/bin/agents.mjs';

export const GB = 1024 ** 3; const WIN = process.platform === 'win32'; const IDLE = 30 * 6e4;
export const gb = (n) => (n >= GB / 10 ? `${(n / GB).toFixed(1)} GB` : `${Math.ceil(n / 1024 ** 2)} MB`);
const git = (cwd, ...a) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 1e8 }); return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() }; };
const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
const key = (p) => (WIN ? real(p).toLowerCase() : real(p));
export const samePath = (a, b) => key(a) === key(b);

export function freeSpace(dir) {
  if (process.env.ORCA_PODS_FREE) return Number(process.env.ORCA_PODS_FREE);
  try { const s = fs.statfsSync(dir); return s.bavail * s.bsize; } catch { return null; }
}
// Size of a folder without .git and without following links. Stops at the deadline: then it's "at least".
export function sizeOf(dir, deadline = Date.now() + 15000) {
  let bytes = 0; const todo = [dir];
  while (todo.length) {
    if (Date.now() > deadline) return { bytes, partial: true };
    const d = todo.pop(); let entries; try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (e.name === '.git') continue; const p = path.join(d, e.name);
      if (e.isDirectory()) todo.push(p); else if (e.isFile()) { try { bytes += fs.lstatSync(p).size; } catch { /* just removed */ } }
    }
  }
  return { bytes, partial: false };
}
export function worktrees(repo) {
  const r = git(repo, 'worktree', 'list', '--porcelain'); if (!r.ok) return null;
  return r.out.split(/\r?\n\r?\n/).filter(Boolean).map((block, i) => {
    const get = (k) => new RegExp(`^${k}(?: (.*))?$`, 'm').exec(block);
    return { path: path.resolve(get('worktree')[1].trim()), head: get('HEAD')?.[1]?.trim(), branch: get('branch')?.[1]?.trim().replace('refs/heads/', '') || null, locked: !!get('locked'), main: i === 0 };
  });
}
// What runs in each worktree, from Orca. Null when Orca can't be asked.
export function activity() {
  try {
    const text = process.env.ORCA_PODS_PS ? fs.readFileSync(process.env.ORCA_PODS_PS, 'utf8')
      : runTool(ORCA, ['worktree', 'ps', '--json'], { encoding: 'utf8', timeout: 20000, maxBuffer: 1e8 }).stdout;
    return JSON.parse(text).result.worktrees;
  } catch { return null; }
}
// Why a worktree must stay, or null when it is finished: nothing runs in it and all its work is merged.
// `named` means that the coordinator asks for exactly this one, so it needn't have been idle for a while.
export function keepReason(repo, w, all, running, { named = false } = {}) {
  if (w.main) return 'the project itself';
  if (samePath(w.path, repo) || samePath(w.path, process.cwd())) return 'in use: this one';
  if (w.locked) return 'locked';
  if (!fs.existsSync(w.path)) return 'its folder is gone; "git worktree prune" forgets it';
  if (!w.branch || w.branch.startsWith('pods/')) return w.branch ? 'a run\'s own branch' : 'not on a branch';
  if (!running) return 'can\'t ask Orca whether an agent still uses it';
  const o = running.find((x) => samePath(x.path, w.path));
  if (o) {
    const agents = o.agents || []; const last = Math.max(o.lastOutputAt || 0, o.lastActivityAt || 0);
    if (agents.some((a) => a.state !== 'done')) return 'an agent works in it';
    if (o.liveTerminalCount && !agents.length) return 'a terminal is open in it';
    if (o.unverifiableTerminalCount) return 'Orca can\'t tell whether it is in use';
    if (!named && Date.now() - last < IDLE) return 'used in the last 30 minutes';
  }
  const status = git(w.path, 'status', '--porcelain'); if (!status.ok) return 'git can\'t read it';
  if (status.out) return 'has uncommitted changes';
  const runs = git(repo, 'for-each-ref', '--format=%(refname)', 'refs/heads/pods').out.split('\n').filter(Boolean);
  const targets = [...runs, all.find((x) => x.main)?.head, git(repo, 'rev-parse', 'HEAD').out].filter(Boolean);
  if (!targets.some((t) => git(repo, 'merge-base', '--is-ancestor', w.head, t).ok)) return 'has work that isn\'t merged';
  return null;
}
// Never forced: git and Orca refuse if anything would be lost. The branch stays.
export function remove(repo, w, running) {
  const known = !process.env.ORCA_PODS_PS && running?.some((x) => samePath(x.path, w.path));
  const r = known ? runTool(ORCA, ['worktree', 'rm', '--worktree', `path:${w.path}`, '--json'], { cwd: repo, encoding: 'utf8', timeout: 180000 })
    : spawnSync('git', ['worktree', 'remove', w.path], { cwd: repo, encoding: 'utf8', timeout: 180000 });
  return fs.existsSync(w.path) ? { ok: false, why: (r.stderr || r.stdout || 'no answer').trim().split('\n')[0].slice(0, 300) } : { ok: true };
}
// How many more worktrees fit, leaving room for the rest of the computer.
export const RESERVE = 5 * GB;
export function room(repo, needed) {
  const free = freeSpace(repo); let need = needed;
  if (!need) {
    const others = (worktrees(repo) || []).filter((w) => !w.main && !samePath(w.path, repo) && fs.existsSync(w.path)).slice(0, 4);
    const until = Date.now() + 12000; need = Math.max(sizeOf(repo, until).bytes, ...others.map((w) => sizeOf(w.path, until).bytes));
  }
  return { free, need, fits: free === null ? Infinity : Math.max(0, Math.floor((free - RESERVE) / Math.max(need, 1))) };
}
