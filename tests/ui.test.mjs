import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createUi, widthOf, wrap } from '../skills/orca-pods/kit/bin/ui.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'cli.mjs');
function screen({ columns = 80, isTTY = true, env = { TERM: 'xterm-256color' }, platform = 'darwin' } = {}) {
  let text = ''; const input = Object.assign(new EventEmitter(), { setRawMode() {}, resume() {}, pause() {} });
  return { ui: createUi({ out: { isTTY, columns, write: (s) => { text += s; } }, input, env, platform }), input, text: () => text };
}

test('boxes stay straight and inside the window, whatever is in them', () => {
  for (const columns of [30, 60, 100, 200]) {
    const s = screen({ columns }); const long = `/Users/someone/${'deep/'.repeat(30)}`;
    s.ui.box('Agents', [{ mark: s.ui.tick, label: 'claude', text: 'one two three '.repeat(12) }, { indent: 2, label: 'file:', text: long }, { mark: s.ui.tick, label: long }, { label: long, text: '1 GB' }, null, { text: '漢字のパス ' .repeat(20) }]);
    const lines = s.text().trimEnd().split('\n').slice(1); const widths = new Set(lines.map(widthOf));
    assert.equal(widths.size, 1, `${columns}: ${[...widths]}`); assert.ok([...widths][0] <= columns, `${columns}: ${[...widths][0]}`);
  }
  assert.deepEqual(wrap('aa bb cc', 5), ['aa bb', 'cc']); assert.doesNotMatch(wrap('a\x1b[2Jb\x07', 20).join(''), /[\x07\x1b]/);
});

test('plain where nobody looks, no color on request, and simple characters on an old Windows console', () => {
  for (const o of [{ isTTY: false }, { env: { TERM: 'dumb' } }, { env: { TERM: 'xterm', CI: '1' } }]) assert.equal(screen(o).ui.fancy, false);
  const grey = screen({ env: { TERM: 'xterm', NO_COLOR: '1' } }); grey.ui.logo(); grey.ui.intro('x'); grey.ui.step('y'); assert.equal(grey.ui.fancy, true); assert.doesNotMatch(grey.text(), /\x1b/);
  const old = screen({ env: {}, platform: 'win32' }); old.ui.logo(); old.ui.intro('x'); old.ui.box('t', [{ mark: old.ui.tick, label: 'a' }]); old.ui.outro('Done!'); assert.match(old.text(), /^[\x00-\x7f]*$/);
  const now = screen({ env: { WT_SESSION: '1' }, platform: 'win32' }); now.ui.intro('x'); assert.match(now.text(), /┌/);
});

test('the question means No unless the person says Yes', async () => {
  const answer = async (...keys) => { const s = screen(); const p = s.ui.confirm('Remove?'); for (const k of keys) s.input.emit('keypress', k.length === 1 ? k : '', { name: k, ctrl: k === 'c' }); const r = await p; assert.match(s.text(), /\x1b\[\?25h/); assert.equal(s.input.listenerCount('keypress'), 0); return r; };
  assert.deepEqual([await answer('return'), await answer('escape'), await answer('c'), await answer('n'), await answer('left', 'right', 'return')], [false, false, false, false, false]);
  assert.deepEqual([await answer('y'), await answer('left', 'return')], [true, true]);
});

test('the spinner gives the result back, and shows the cursor again when the work fails', async () => {
  const s = screen(); assert.equal(await s.ui.spin('Working', Promise.resolve(7), (n) => `Got ${n}`), 7); assert.match(s.text(), /Got 7/);
  const bad = screen(); await assert.rejects(bad.ui.spin('Working', Promise.reject(new Error('no')))); assert.ok(bad.text().lastIndexOf('\x1b[?25h') > bad.text().lastIndexOf('\x1b[?25l'));
});

test('commands print plain text in a pipe', () => {
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8' });
  const help = run('--help'); assert.equal(help.status, 0); assert.match(help.stdout, /^Usage: orca-pods/); assert.doesNotMatch(help.stdout, /\x1b|│/);
  const bad = run('nope'); assert.equal(bad.status, 1); assert.match(bad.stderr, /"nope" isn't an orca-pods command/); assert.doesNotMatch(bad.stderr, /\x1b/);
});

test('a wrong command changes nothing and names the right one', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-cli-')); const bin = path.join(home, 'bin'); fs.mkdirSync(bin);
  // A stand-in for the installed setup, which would leave a trace if a mistake ever reached it.
  const kit = path.join(home, '.agents', 'skills', 'orca-pods', 'kit'); fs.mkdirSync(path.join(kit, 'bin'), { recursive: true });
  for (const f of ['../SKILL.md', 'bin/pods-doctor.mjs']) fs.writeFileSync(path.join(kit, f), '');
  const setup = path.join(home, 'setup.mjs');
  fs.writeFileSync(setup, `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(path.join(home, 'ran'))}, process.argv.slice(2).join(' '));`);
  const env = { ...process.env, HOME: home, USERPROFILE: home, ORCA_PODS_SETUP: setup }; delete env.Path; env.PATH = bin;
  const run = (...a) => { const r = spawnSync(process.execPath, [CLI, ...a, '--home', home], { encoding: 'utf8', env }); return { status: r.status, text: r.stdout + r.stderr }; };
  const wrong = (args, want) => { const r = run(...args); assert.equal(r.status, 1, args.join(' ')); assert.match(r.text, want); assert.equal(fs.existsSync(path.join(home, 'ran')), false, args.join(' ')); };

  wrong(['docter'], /ronhedwigzape\/orca-pods doctor/); // the short command isn't there, so it isn't suggested
  for (const f of ['orca-pods', 'orca-pods.cmd']) fs.writeFileSync(path.join(bin, f), '');
  wrong(['docter'], /^ {2}orca-pods doctor$/m); wrong(['--doctor'], /^ {2}orca-pods doctor$/m); wrong(['instal'], /^ {2}orca-pods setup$/m);
  wrong(['uninstall', '--dryrun'], /^ {2}orca-pods uninstall --dry-run$/m); wrong(['uninstall', 'dry-run'], /uninstall --dry-run/);
  wrong(['space', 'delete'], /^ {2}orca-pods space remove$/m); wrong(['reminders'], /reminders on\n {2}orca-pods reminders off/);
  wrong(['remove'], /space remove\n {2}orca-pods uninstall/); wrong(['--with', '--all'], /--with needs a value/); wrong(['xyz'], /Usage: orca-pods/);
  wrong(['build', 'me', 'a', 'page'], /start a chat with your agent/); wrong(['add', 'login'], /Usage: orca-pods/);
  const help = run('uninstall', '--help'); assert.equal(help.status, 0); assert.match(help.text, /^Usage/); assert.equal(fs.existsSync(path.join(home, 'ran')), false);
  assert.equal(run('update', '--dry-run', '--with', 'cursor').status, 0); assert.match(fs.readFileSync(path.join(home, 'ran'), 'utf8'), /^--dry-run --with cursor/);
});
