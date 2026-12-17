import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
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
  const bad = run('nope'); assert.equal(bad.status, 1); assert.match(bad.stderr, /Unknown command: nope/); assert.doesNotMatch(bad.stderr, /\x1b/);
});
