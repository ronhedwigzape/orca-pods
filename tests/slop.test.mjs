import './tmp.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { scan, forChecker } from '../skills/orca-pods/scripts/slop.mjs';

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-slop-'));
  const git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=R', '-c', 'user.email=r@x.invalid', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(dir, 'old.js'), '// an old comment stays out of it\nexport const a = 1;\n'); git('add', '-A'); git('commit', '-qm', 'start');
  return { dir, git, base: git('rev-parse', 'HEAD') };
}
const put = (dir, f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };

test('lists the comments, suppressions and AI tells a change adds, and keeps the ones that earn their place', () => {
  const r = repo();
  put(r.dir, 'src/cart.ts', [
    '// SPDX-License-Identifier: MIT',
    '// Loop over the items and add up the prices.',
    'const url = "https://example.com//path"; // keeps the total in cents',
    "const s = 'a // not a comment';",
    '/** Total in cents. Public API. */',
    '// @ts-ignore',
    'export const total = 1;',
    '// See https://github.com/x/y/issues/12: the payment API rounds half down.',
    '/* old code: const t = 2; */',
  ].join('\n'));
  put(r.dir, 'tool.py', '#!/usr/bin/env python3\nx = 1  # noqa: E501\nname = f"#{x}"\n# retry three times, as before\n');
  put(r.dir, 'docs/guide.md', 'This seamless guide will delve into carts.\nPlain words here.\n<!-- tool-version: 1.2.3 -->\n<!-- TODO: explain refunds -->\n');
  put(r.dir, '.pods/fast/x-report.md', '// not part of the change\n');
  r.git('add', '-A'); r.git('commit', '-qm', 'feat: leverage a robust cart 🚀');
  const s = scan(r.dir, `${r.base}..HEAD`);
  const cut = s.comments.filter((c) => c.kind === 'CUT').map((c) => c.where);
  assert.deepEqual(cut, ['docs/guide.md:4', 'src/cart.ts:2', 'src/cart.ts:3', 'src/cart.ts:9', 'tool.py:4']);
  assert.deepEqual(s.comments.filter((c) => c.kind === 'REVIEW').map((c) => c.where), ['src/cart.ts:5']);
  assert.deepEqual(s.suppressions.map((x) => x.where), ['src/cart.ts:6', 'tool.py:2']);
  assert.deepEqual(s.prose.map((x) => x.tell.toLowerCase()), ['seamless', 'leverage']);
  const lines = forChecker(r.dir, `${r.base}..HEAD`, '/skills/unslop/SKILL.md').join('\n');
  assert.match(lines, /COMMENTS ADDED \(6\)[\s\S]*CUT src\/cart\.ts:2[\s\S]*LINT SUPPRESSIONS ADDED \(2\)[\s\S]*AI TELLS IN NEW PROSE \(2\)[\s\S]*following \/skills\/unslop\/SKILL\.md/);
  assert.doesNotMatch(lines, /old\.js|x-report/);
});

test('says nothing when a change adds no comments, suppressions or AI tells', () => {
  const r = repo(); put(r.dir, 'a.js', 'export const b = 2;\n'); r.git('add', '-A'); r.git('commit', '-qm', 'feat: add b');
  assert.deepEqual(forChecker(r.dir, `${r.base}..HEAD`), []);
});

test('routes comments, prose and UI files to the matched installed skills', () => {
  const r = repo();
  put(r.dir, 'src/Button.tsx', '// click handler\nexport const Button = () => <button>Seamless</button>;\n');
  put(r.dir, 'docs/ui.md', 'This robust button elevates the layout.\n');
  r.git('add', '-A'); r.git('commit', '-qm', 'feat: button');
  const lines = forChecker(r.dir, `${r.base}..HEAD`, [
    { name: 'pstack', path: '/skills/pstack/SKILL.md', category: 'code' },
    { name: 'unslop', path: '/skills/unslop/SKILL.md', category: 'prose' },
    { name: 'impeccable', path: '/skills/impeccable/SKILL.md', category: 'ui' },
  ]).join('\n');
  assert.match(lines, /COMMENTS ADDED \(1\)[\s\S]*follow \/skills\/pstack\/SKILL\.md/);
  assert.match(lines, /AI TELLS IN NEW PROSE \(1\)[\s\S]*following \/skills\/unslop\/SKILL\.md/);
  assert.match(lines, /UI FILES CHANGED \(1\)[\s\S]*using \/skills\/impeccable\/SKILL\.md[\s\S]*src\/Button\.tsx/);
});

test('a re-check does not list a comment the work only put back as it was', () => {
  const r = repo(); const original = '// an old comment stays out of it\nexport const a = 1;\n';
  put(r.dir, 'old.js', 'export const a = 1;\n'); r.git('commit', '-qam', 'drop it'); const checked = r.git('rev-parse', 'HEAD');
  put(r.dir, 'old.js', original); put(r.dir, 'new.js', '// a new one\nexport const b = 2;\n'); r.git('add', '-A'); r.git('commit', '-qm', 'put it back');
  assert.equal(scan(r.dir, `${checked}..HEAD`).comments.length, 2);
  assert.deepEqual(forChecker(r.dir, `${checked}..HEAD`, null, { from: r.base }).join('\n').match(/CUT [^:]+:\d+/g), ['CUT new.js:1']);
});
