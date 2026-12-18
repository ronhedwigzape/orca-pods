#!/usr/bin/env node
// Orca Pods diff signal check. Lists comments, lint suppressions, AI tells in prose, and UI files
// added in a range, and points the checker to the best installed skills for the project (pstack,
// ui-ux-pro-max, impeccable, unslop, etc.) to judge them.
//
//   node slop.mjs --range <base>..<head> [--dir <repo>] [--home <folder>] [--json]
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { skillsForDiff } from './skills.mjs';

const SLASH = /\.(c|cc|cpp|h|hpp|m|mm|cs|java|kt|kts|scala|go|rs|swift|dart|js|jsx|mjs|cjs|ts|tsx|mts|cts|vue|svelte|scss|less|css|php|groovy|gradle|zig|proto)$/i;
const HASH = /(\.(py|rb|sh|bash|zsh|fish|ps1|pl|r|ex|exs|yml|yaml|toml|tf|nix|cmake|mk|conf|ini|cfg|dockerfile)|(^|\/)(Dockerfile|Makefile|Gemfile|Rakefile|Podfile|\.env[^/]*))$/i;
const DASH = /\.(sql|lua|hs|elm|ada)$/i;
const TAG = /\.(html|htm|xml|svg|vue|svelte|md|mdx)$/i;
const PROSE = /\.(md|mdx|txt|rst|adoc)$/i;
const UI_FILE = /\.(tsx|jsx|vue|svelte|astro|html|htm|css|scss|less|sass|styl|swift|dart)$|(^|\/)(components?|pages?|views?|screens?|layouts?|styles?|ui|design)\//i;
const KEEP = /(copyright|license|spdx-|prettier-ignore|https?:\/\/\S*(issues?|pull|rfc|bugs?|tickets?)\b|^<!--\s*[\w-]+:\s*[\w.-]+\s*-->$)/i;
const SUPPRESS = /(eslint-disable|@ts-ignore|@ts-expect-error|@ts-nocheck|biome-ignore|oxlint-disable|noqa|type:\s*ignore|pylint:\s*disable|pyright:\s*ignore|rubocop:disable|#\[allow\(|@SuppressWarnings|swiftlint:disable|nolint|istanbul ignore|c8 ignore|NOSONAR)/i;
const TELLS = /\b(delve|delves|delving|seamless(ly)?|robust|leverag(e|es|ing)|utiliz(e|es|ing)|comprehensive|cutting-edge|game-?changer|elevate|empower(s|ing)?|unlock(s|ing)? the|streamline[sd]?|harness(es|ing)? the|tapestry|testament to|navigat(e|ing) the (complex|world)|it'?s worth noting|in today'?s|plays a (crucial|vital|pivotal) role|rest assured|look no further|boasts|nestled|vibrant|meticulous(ly)?|embark|realm of|whether you'?re|not only .{3,40} but also|in conclusion|to summarize|I hope this helps|feel free to|happy coding|ensures? that|crucial|pivotal|holistic|synergy)\b|[\u{1F680}\u2728\u{1F389}\u{1F4A1}\u{1F525}]/iu;

const git = (dir, ...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8', maxBuffer: 1e8 }); return r.status === 0 ? r.stdout : ''; };
function commentIn(file, line) {
  const t = line.trim(); if (!t) return null;
  if (TAG.test(file) && /<!--/.test(t)) return t;
  if (PROSE.test(file)) return null;
  const marks = SLASH.test(file) ? ['//', '/*', '*'] : HASH.test(file) ? ['#'] : DASH.test(file) ? ['--'] : [];
  if (!marks.length || t.startsWith('#!')) return null;
  for (const m of marks) {
    if (m === '*') { if (/^\*(\s|\/|$)/.test(t)) return t; continue; }
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
      if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
      if (line.startsWith(m, i) && (m !== '#' || !/[\w$]/.test(line[i - 1] || '')) && (m !== '//' || line[i - 1] !== ':')) return line.slice(i).trim();
    }
  }
  return null;
}

export function scan(dir, range) {
  const out = { comments: [], suppressions: [], prose: [], ui: [] };
  const uiSeen = new Set();
  let file = null; let n = 0;
  for (const line of git(dir, '-c', 'core.quotePath=false', 'diff', '--unified=0', '--no-color', '--no-ext-diff', range, '--', '.', ':(exclude).pods').split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line.slice(4).replace(/^b\//, '');
      if (file && file !== '/dev/null' && UI_FILE.test(file) && !uiSeen.has(file)) { uiSeen.add(file); out.ui.push(file); }
      continue;
    }
    const at = line.match(/^@@ -\S+ \+(\d+)/); if (at) { n = Number(at[1]); continue; }
    if (!file || file === '/dev/null' || !line.startsWith('+')) continue;
    const text = line.slice(1); const where = `${file}:${n}`; n++;
    if (/(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|[^/]+\.lock|[^/]+\.min\.\w+)$/.test(file)) continue;
    const c = commentIn(file, text);
    if (SUPPRESS.test(text)) out.suppressions.push({ where, text: text.trim() });
    else if (c && !KEEP.test(c)) out.comments.push({ where, text: c, kind: /^\/\*\*|^\*\s*@/.test(c) ? 'REVIEW' : 'CUT' });
    const prose = PROSE.test(file) ? text : c;
    if (prose && TELLS.test(prose)) out.prose.push({ where, text: prose.trim().slice(0, 160), tell: prose.match(TELLS)[0] });
  }
  for (const m of git(dir, 'log', '--format=%h %B%x00', range).split('\0').map((x) => x.trim()).filter(Boolean)) {
    const hit = m.match(TELLS); if (hit) out.prose.push({ where: `commit ${m.split(' ')[0]}`, text: m.split('\n')[0].slice(0, 160), tell: hit[0] });
  }
  return out;
}

export function forChecker(dir, range, skills, { from } = {}) {
  const s = scan(dir, range); const lines = [];
  if (from) {
    const newSinceStart = scan(dir, `${from}..${range.split('..')[1]}`); const key = (x) => `${x.where.split(':')[0]}\n${x.text}`;
    for (const kind of ['comments', 'suppressions', 'prose']) { const keep = new Set(newSinceStart[kind].map(key)); s[kind] = s[kind].filter((x) => x.where.startsWith('commit ') || keep.has(key(x))); }
  }
  const list = Array.isArray(skills) ? skills : skills ? [{ name: 'unslop', path: skills, category: 'prose' }] : [];
  const skillFor = (cat) => list.find((x) => x.category === cat);
  const codeSkill = skillFor('code'); const proseSkill = skillFor('prose'); const uiSkill = skillFor('ui');
  const cap = (items, f) => [...items.slice(0, 25).map(f), ...(items.length > 25 ? [`- and ${items.length - 25} more: node slop.mjs --range ${range}`] : [])];
  if (s.comments.length) lines.push(`COMMENTS ADDED (${s.comments.length}). Agents read comments instead of the code, so each one must earn its place${codeSkill ? ` (follow ${codeSkill.path})` : ''}. CUT: it goes, unless it records a constraint of something outside this code (a dependency, platform, vendor or protocol). A comment that explains our own code means the code should say it: a better name, type or function. REVIEW: a doc comment, kept only on a public API. A finding here is REVISE.`, ...cap(s.comments, (x) => `- ${x.kind} ${x.where}: ${x.text.slice(0, 120)}`));
  if (s.suppressions.length) lines.push(`LINT SUPPRESSIONS ADDED (${s.suppressions.length}). Each one hides what a rule found. If the rule catches real bugs, fix the code and remove the suppression; keep it only for a style-only or faulty rule, with the reason in your report.`, ...cap(s.suppressions, (x) => `- ${x.where}: ${x.text.slice(0, 120)}`));
  if (s.prose.length) lines.push(`AI TELLS IN NEW PROSE (${s.prose.length}): docs, comments and commit messages. Rewrite each in plain words${proseSkill ? `, following ${proseSkill.path}` : ''}. User-facing text in the UI gets the same reading, by you.`, ...cap(s.prose, (x) => `- ${x.where} ("${x.tell}"): ${x.text}`));
  if (s.ui.length && uiSkill) lines.push(`UI FILES CHANGED (${s.ui.length}): judge layout, hierarchy, states and accessibility using ${uiSkill.path}.`, ...cap(s.ui, (f) => `- ${f}`));
  return lines;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const range = opt('--range'); if (!range) { console.error('Use: node slop.mjs --range <base>..<head> [--dir <repo>] [--home <folder>] [--json]'); process.exit(1); }
  const dir = path.resolve(opt('--dir') || '.');
  const home = opt('--home');
  if (args.includes('--json')) console.log(JSON.stringify(scan(dir, range), null, 1));
  else {
    const matched = skillsForDiff(dir, range, { ...(home ? { home } : {}), role: 'verifier' });
    const l = forChecker(dir, range, matched.skills);
    console.log(l.length ? l.join('\n') : 'Nothing to judge: no new comments, suppressions or AI tells.');
  }
}
