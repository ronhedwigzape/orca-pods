#!/usr/bin/env node
// Orca Pods disk space. Every worker gets its own copy of the project (a worktree). This shows them and
// removes the finished ones: nothing runs in it, nothing is uncommitted, and all its work is merged.
// Branches stay, so nothing that was committed is lost.
//
//   node space.mjs                              what uses space in this project, and what can go
//   node space.mjs remove                       remove every finished one, after you confirm
//   node space.mjs remove --worktree <path>     remove this one now (the coordinator, after an ACCEPT)
//
// Options: --dir <repo> (default: current folder), --yes (don't ask).
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { activity, freeSpace, gb, keepReason, remove, samePath, sizeOf, worktrees } from './disk.mjs';

const args = process.argv.slice(2); const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const fail = (m) => { console.error(m); process.exit(1); };
const repo = path.resolve(opt('--dir') || '.'); const all = worktrees(repo); if (!all) fail(`${repo} isn't a git project. Run this in your project's folder, or add --dir <folder>.`);
const command = args[0] && !args[0].startsWith('--') ? args[0] : 'list'; if (!['list', 'remove'].includes(command)) fail('Use: space, or space remove.');
const running = activity(); const free = () => { const f = freeSpace(repo); return f === null ? 'unknown' : gb(f); };
const one = opt('--worktree');

function take(list) {
  let failed = 0;
  for (const w of list) { const r = remove(repo, w, running); if (r.ok) console.log(`Removed ${w.path} (branch ${w.branch} stays)`); else { failed++; console.error(`Kept ${w.path}: ${r.why}`); } }
  console.log(`Free now: ${free()}`); process.exitCode = failed ? 1 : 0;
}
if (command === 'remove' && one) {
  const w = all.find((x) => samePath(x.path, one)); if (!w) fail(`${one} isn't a worktree of this project.`);
  const why = keepReason(repo, w, all, running, { named: true }); if (why) fail(`Kept ${w.path}: ${why}.`);
  take([w]);
} else {
  console.log(`Free: ${free()}\n`); const until = Date.now() + 60000; const done = []; let sum = 0;
  for (const w of all) {
    const why = keepReason(repo, w, all, running); const s = fs.existsSync(w.path) ? sizeOf(w.path, until) : { bytes: 0 };
    if (!why) { done.push(w); sum += s.bytes; }
    console.log(`${why ? 'keep    ' : 'finished'}  ${(s.partial ? `${gb(s.bytes)}+` : gb(s.bytes)).padStart(9)}  ${w.path}${why ? `  (${why})` : ''}`);
  }
  const art = path.join(repo, '.pods', 'artifacts'); if (fs.existsSync(art)) console.log(`\nScreenshots and logs in .pods/artifacts: ${gb(sizeOf(art).bytes)}`);
  if (!done.length) console.log('\nNo finished worktrees to remove.');
  else if (command === 'list') console.log(`\n${done.length} finished, about ${gb(sum)}. To remove them, run the same command with "remove" after "space".`);
  else {
    let yes = args.includes('--yes');
    if (!yes) {
      if (!process.stdin.isTTY) fail('\nNothing removed. Add --yes to remove the finished ones.');
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); yes = /^y(es)?$/i.test((await rl.question(`\nRemove these ${done.length} finished worktrees, about ${gb(sum)}? Their branches stay. [y/N] `)).trim()); rl.close();
    }
    if (yes) take(done); else console.log('Nothing removed.');
  }
}
