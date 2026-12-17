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
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { activity, freeSpace, gb, keepReason, remove, samePath, sizeOf, worktrees } from './disk.mjs';
import { createUi } from '../kit/bin/ui.mjs';

const args = process.argv.slice(2); const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const ui = createUi(); const { c, tick } = ui; const home = os.homedir(); const short = (p) => (home.length > 1 && p.startsWith(home) ? `~${p.slice(home.length)}` : p);
const one = opt('--worktree'); const fancy = ui.fancy && !one; // one named worktree is an agent's request
if (fancy) { ui.logo(); ui.intro('orca-pods', args[0] === 'remove' ? 'space · remove' : 'space'); }
const fail = (m) => { if (fancy) { ui.error(m.trim()); ui.outro('Nothing was removed.', '', false); } else console.error(m); process.exit(1); };
const repo = path.resolve(opt('--dir') || '.'); const all = worktrees(repo); if (!all) fail(`${repo} isn't a git project. Run this in your project's folder, or add --dir <folder>.`);
const command = args[0] && !args[0].startsWith('--') ? args[0] : 'list'; if (!['list', 'remove'].includes(command)) fail('Use: space, or space remove.');
const running = activity(); const free = () => { const f = freeSpace(repo); return f === null ? 'unknown' : gb(f); };

function take(list) {
  let failed = 0;
  if (fancy) {
    const rows = list.map((w) => { const r = remove(repo, w, running); if (!r.ok) failed++; return { mark: r.ok ? tick : ui.warnMark, label: short(w.path), text: r.ok ? `branch ${w.branch} stays` : `kept: ${r.why}`, style: r.ok ? c.dim : String }; });
    ui.box(`Removed ${list.length - failed} worktree${list.length - failed === 1 ? '' : 's'}`, rows); ui.outro(failed ? 'Some were kept.' : 'Done!', `Free now: ${free()}`, !failed); process.exitCode = failed ? 1 : 0; return;
  }
  for (const w of list) { const r = remove(repo, w, running); if (r.ok) console.log(`Removed ${w.path} (branch ${w.branch} stays)`); else { failed++; console.error(`Kept ${w.path}: ${r.why}`); } }
  console.log(`Free now: ${free()}`); process.exitCode = failed ? 1 : 0;
}
if (command === 'remove' && one) {
  const w = all.find((x) => samePath(x.path, one)); if (!w) fail(`${one} isn't a worktree of this project.`);
  const why = keepReason(repo, w, all, running, { named: true }); if (why) fail(`Kept ${w.path}: ${why}.`);
  take([w]);
} else if (fancy) {
  const until = Date.now() + 60000; const done = []; let sum = 0;
  const measure = async () => {
    const rows = [];
    for (const w of all) {
      await new Promise((r) => setTimeout(r, 5)); // lets the spinner move
      const why = keepReason(repo, w, all, running); const s = fs.existsSync(w.path) ? sizeOf(w.path, until) : { bytes: 0 }; if (!why) { done.push(w); sum += s.bytes; }
      rows.push({ mark: why ? c.dim(ui.mark('○', 'o')) : tick, label: short(w.path), text: `${gb(s.bytes)}${s.partial ? '+' : ''}` }, { indent: 2, label: why ? 'keep:' : 'finished:', labelStyle: why ? c.dim : c.green, text: why || 'merged, and nothing runs in it', style: c.dim });
    }
    return rows;
  };
  const rows = await ui.spin('Measuring worktrees', measure(), `Measured ${all.length} worktree${all.length === 1 ? '' : 's'}`);
  const art = path.join(repo, '.pods', 'artifacts'); if (fs.existsSync(art)) rows.push(null, { label: 'Screenshots and logs:', labelStyle: c.dim, text: gb(sizeOf(art).bytes) });
  ui.box(`Worktrees ${c.dim(`· ${free()} free on this disk`)}`, rows);
  if (!done.length) ui.outro('Nothing to clean up.', 'No worktree is finished.');
  else if (command === 'list') ui.outro(`${done.length} finished, about ${gb(sum)}.`, `Remove them with: ${process.env.ORCA_PODS_CMD || 'orca-pods'} space remove`);
  else if (args.includes('--yes') || (process.stdin.isTTY && await ui.confirm(`Remove ${done.length} finished worktree${done.length === 1 ? '' : 's'}, about ${gb(sum)}? Their branches stay.`))) take(done);
  else if (process.stdin.isTTY) ui.outro('Nothing was removed.', '', false); else fail('Add --yes to remove the finished ones.');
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
      if (!process.stdin.isTTY || !process.stdout.isTTY) fail('\nNothing removed. Add --yes to remove the finished ones.');
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); yes = /^y(es)?$/i.test((await rl.question(`\nRemove these ${done.length} finished worktrees, about ${gb(sum)}? Their branches stay. [y/N] `)).trim()); rl.close();
    }
    if (yes) take(done); else console.log('Nothing removed.');
  }
}
