#!/usr/bin/env node
// Orca Pods skill finder. Discovers agent skills on this machine and in the project, picks the best
// match for a task or git diff, and remembers which ones helped. Reads skills; never installs any.
//
//   node skills.mjs find --for "<stack and task>" [--role implementer] [--limit 8] [--manual]
//   node skills.mjs find --range <base>..<head> [--role verifier] [--limit 4]
//   node skills.mjs log --name <skill> --run <id> --item <id> --helped yes|no
//   node skills.mjs path --name <skill>
//   node skills.mjs rules [--range <base>..<head> | --files a,b]   the project's instruction files that bind that work
//
// Options: --dir <repo> (default: current folder), --home <folder>, --json. Data: .pods/skills.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { AGENTS } from '../kit/bin/agents.mjs';

const NOT_FOR_WORKERS = /^(orca-pods.*|orchestration|using-superpowers|using-agent-skills|brainstorming|grill.*|interview-me|find-skills|subagent-driven-development|dispatching-parallel-agents)$/;
const PROJECT = ['.agents/skills', '.claude/skills', '.codex/skills', '.cursor/skills', '.opencode/skills', '.gemini/skills', '.agent/skills'];
const GLOBAL = [...new Set(['.agents/skills', ...Object.values(AGENTS).flatMap((a) => [a.skills, ...a.readsSkills])])];
const CRAFT = {
  planner: 'planning task breakdown', 'plan-critic': 'doubt adversarial review plan', 'test-writer': 'tdd test driven development',
  implementer: 'debugging root cause incremental implementation', verifier: 'code review quality verification', judge: 'code review quality',
  'verification-smith': 'browser testing verification e2e', 'guardrail-smith': 'lint rules types quality gates', scanner: 'code simplification dead code audit',
};
const QUALITY = {
  ui: 'ui ux pro max impeccable frontend design interface layout accessibility css component',
  prose: 'unslop deslop avoid ai writing prose copy editing',
  code: 'pstack principles no comments code review quality architecture',
};
const UI_FILE = /\.(tsx|jsx|vue|svelte|astro|html|htm|css|scss|less|sass|styl|swift|dart)$|(^|\/)(components?|pages?|views?|screens?|layouts?|styles?|ui|design)\//i;
const PROSE_FILE = /\.(md|mdx|txt|rst|adoc)$/i;
const LOCK_OR_MIN = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|[^/]+\.lock|[^/]+\.min\.\w+)$/i;
const STOP = new Set('a an and the to of for in on with by is it its this that from or as at be use uses used using when user users any all into new add make fix app code project work task'.split(' '));

const words = (s) => [...new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map((w) => w.replace(/(?<=\w{3})s$/, '')).filter((w) => w.length > 1 && !STOP.has(w)))];
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() || e.isSymbolicLink()).map((e) => path.join(d, e.name)); } catch { return []; } };
const git = (dir, ...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8', maxBuffer: 1e8 }); return r.status === 0 ? r.stdout.trimEnd() : ''; };

// Codex keeps one folder per plugin version; only plugins enabled in config.toml count.
function codexPlugins(home) {
  let config; try { config = fs.readFileSync(path.join(home, '.codex/config.toml'), 'utf8'); } catch { return []; }
  return [...config.matchAll(/^\[plugins\."([^"@]+)@([^"]+)"\]([^[]*)/gm)].filter((m) => !/^\s*enabled\s*=\s*false/m.test(m[3])).flatMap(([, name, market]) => {
    const versions = dirs(path.join(home, '.codex/plugins/cache', market, name)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return versions.slice(-1);
  });
}
function pluginFolders(repo, home) {
  const list = readJson(path.join(home, '.claude/plugins/installed_plugins.json'))?.plugins || {};
  const claude = Object.values(list).flat()
    .filter((p) => p?.installPath && (!p.projectPath || path.resolve(p.projectPath) === repo)).map((p) => p.installPath);
  return [...claude, ...codexPlugins(home), ...dirs(path.join(home, '.cursor/plugins/local'))].map((d) => path.join(d, 'skills'));
}

function skillFiles(folder, depth = 3) {
  let entries; try { entries = fs.readdirSync(folder); } catch { return []; }
  return entries.flatMap((e) => {
    const d = path.join(folder, e); const f = path.join(d, 'SKILL.md');
    if (fs.existsSync(f)) return [f];
    return depth > 1 && e !== 'node_modules' ? skillFiles(d, depth - 1) : [];
  });
}

function parse(file) {
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
  const head = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
  if (!head) return null;
  const field = (name) => {
    const m = new RegExp(`^${name}:[ \\t]*(.*(?:\\r?\\n[ \\t]+.*)*)`, 'm').exec(head);
    return m ? m[1].replace(/^[>|][-+]?/, '').replace(/\s+/g, ' ').trim().replace(/^(["'])(.*)\1$/, '$2') : '';
  };
  const name = field('name') || path.basename(path.dirname(file));
  return { name, description: field('description'), manual: field('disable-model-invocation') === 'true', path: file };
}

export function installed(repo, home = os.homedir()) {
  const seen = new Set(); const names = new Set(); const found = [];
  const folders = [...PROJECT.map((d) => [path.join(repo, d), 'project']), ...GLOBAL.map((d) => [path.join(home, d), 'global']), ...pluginFolders(repo, home).map((d) => [d, 'plugin'])];
  for (const [folder, scope] of folders) {
    for (const file of skillFiles(folder)) {
      let real; try { real = fs.realpathSync(file); } catch { continue; }
      const s = seen.has(real) ? null : parse(file);
      seen.add(real);
      if (!s || names.has(s.name) || s.name.startsWith('orca-pods')) continue;
      names.add(s.name); found.push({ ...s, scope, forWorkers: !NOT_FOR_WORKERS.test(s.name) });
    }
  }
  return found;
}

function instructions(repo) {
  const own = /^(AGENTS|CLAUDE|GEMINI)(\.local)?\.md$/i; const skip = /^(node_modules|vendor|dist|build|\.git|\.pods|skills|worktrees)$/;
  const walk = (rel, depth) => {
    let entries; try { entries = fs.readdirSync(path.join(repo, rel), { withFileTypes: true }); } catch { return []; }
    return entries.flatMap((e) => {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) return depth > 0 && !skip.test(e.name) ? walk(p, depth - 1) : [];
      return own.test(e.name) || /^(\.github\/copilot-instructions\.md|(\.github\/|docs\/)?CONTRIBUTING\.md|\.cursorrules|\.cursor\/rules\/.+\.mdc?)$/i.test(p) ? [p] : [];
    });
  };
  return walk('', 6).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
}
// The project's instruction files that bind work on `files`: the global ones, each AGENTS.md (CLAUDE.md, GEMINI.md)
// in a folder above a changed file, and the docs they point to (links, @imports, `paths`), two levels deep
// (the second only from docs that hold rules). Changelogs, licenses and code are context, not rules, so they are left out.
// Nearest last, so that a nearer file reads as the one that wins.
const RULE_DOC = /(^|\/)(docs?|\.github|\.cursor)\/|conventions?|guidelines?|style|standards?|rules?|architecture|contributing|testing/i;
export function rulesFor(dir, files = []) {
  const repo = path.resolve(dir); const own = /^(AGENTS|CLAUDE|GEMINI)(\.local)?\.md$/i;
  const applies = (p) => { const d = path.posix.dirname(p); return !own.test(path.posix.basename(p)) || d === '.' || !files.length || files.some((f) => f.startsWith(`${d}/`)); };
  const out = new Map(instructions(repo).filter(applies).map((p) => [p, { path: p }]));
  const inRepo = (rel) => { const abs = path.resolve(repo, rel); if (!abs.startsWith(repo + path.sep)) return null; const r = path.relative(repo, abs).split(path.sep).join('/');
    if (/(^|\/)(node_modules|\.git|\.pods)\//.test(r) || !/\.(md|mdc|mdx|txt|rst)$/i.test(r) || /(^|\/)(CHANGELOG|LICENSE|CHANGES|HISTORY)[^/]*$/i.test(r)) return null; try { const st = fs.statSync(abs); return st.isFile() && st.size < 300000 ? r : null; } catch { return null; } };
  let wave = [...out.keys()];
  for (let depth = 0; depth < 2 && wave.length; depth++) {
    const next = [];
    for (const from of depth ? wave.filter((f) => RULE_DOC.test(f)) : wave) {
      let text = ''; try { text = fs.readFileSync(path.join(repo, from), 'utf8'); } catch { continue; }
      const refs = [...text.matchAll(/\]\(\s*<?([^)\s>#]+)/g), ...text.matchAll(/(?:^|\s)@([\w./-]+\.\w+)/gm), ...text.matchAll(/`([\w./-]+\/[\w.-]+\.\w+|[\w.-]+\.(?:md|mdc|txt))`/g)].map((m) => m[1]).filter((r) => !/^[a-z]+:/i.test(r));
      for (const ref of refs) {
        const hit = inRepo(path.join(path.dirname(from), ref)) || inRepo(ref);
        if (hit && !out.has(hit) && !files.includes(hit)) { out.set(hit, { path: hit, via: from }); next.push(hit); }
      }
    }
    wave = next;
  }
  return [...out.values()];
}
function namedIn(name, files) {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:\`[/$]?(?:[\\w-]+:)?|(?:^|\\s)[/$])${n}(?![\\w/.-]*[\\w/])${/[-:]/.test(name) ? `|(?<![\\w/.-])${n}(?![\\w/-])` : ''}`, 'm');
  return files.filter((f) => re.test(f.text)).map((f) => f.path);
}

function history(repo, { forWriting = false, onError } = {}) {
  const file = path.join(repo, '.pods', 'skills.json');
  if (!fs.existsSync(file)) return { uses: [] };
  const d = readJson(file); if (d && Array.isArray(d.uses)) return d;
  if (forWriting) (onError || ((m) => { throw new Error(m); }))(`${file} isn't valid JSON. Fix or restore it from git; nothing was changed.`);
  console.error(`NOTE: ${file} isn't valid JSON, so past results are left out. Fix or restore it from git.`); return { uses: [] };
}
function benched(d, name) {
  const byItem = new Map(d.uses.filter((u) => u.name === name).map((u) => [`${u.run}/${u.item}`, u.helped]));
  const no = [...byItem.values()].filter((h) => !h).length;
  return no >= 2 && no > byItem.size - no;
}
function helpedBefore(d, name) {
  const byItem = new Map(d.uses.filter((u) => u.name === name).map((u) => [`${u.run}/${u.item}`, u.helped]));
  const yes = [...byItem.values()].filter(Boolean).length;
  return yes > 0 && yes >= byItem.size - yes;
}

function projectStack(repo) {
  const tags = [];
  const pkg = readJson(path.join(repo, 'package.json'));
  if (pkg) {
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    for (const [re, tag] of [
      [/^react-native$|^expo$/, 'react native mobile'], [/^next$/, 'nextjs react'],
      [/^react$/, 'react'], [/^vue$|^nuxt$/, 'vue'], [/^svelte$/, 'svelte'],
      [/^astro$/, 'astro'], [/tailwind/, 'tailwind'], [/^typescript$/, 'typescript'],
      [/^prisma$|^drizzle-orm$/, 'database sql'], [/^express$|^fastify$|^hono$|^@nestjs\//, 'api backend'],
    ]) if (deps.some((d) => re.test(d))) tags.push(tag);
  }
  for (const [file, tag] of [['pyproject.toml', 'python'], ['requirements.txt', 'python'], ['Cargo.toml', 'rust'], ['go.mod', 'golang'], ['Package.swift', 'swift ios'], ['pubspec.yaml', 'flutter dart'], ['Gemfile', 'ruby']]) {
    if (fs.existsSync(path.join(repo, file))) tags.push(tag);
  }
  return words(tags.join(' '));
}

export function findSkills({ dir = '.', home = os.homedir(), query = '', role = null, limit = 8, manual = false } = {}) {
  const repo = path.resolve(dir); const resolvedHome = path.resolve(home);
  const terms = words(query); const d = history(repo);
  const all = installed(repo, resolvedHome);
  const usable = all.filter((s) => s.forWorkers).filter((s) => manual || !s.manual);
  const index = usable.map((s) => ({ s, name: words(s.name), text: words(`${s.name} ${s.description}`) }));
  const files = instructions(repo).map((p) => { try { return { path: p, text: fs.readFileSync(path.join(repo, p), 'utf8') }; } catch { return { path: p, text: '' }; } });
  const named = all.map((s) => ({ ...s, namedIn: namedIn(s.name, files) })).filter((s) => s.namedIn.length);
  const isNamed = new Set(named.map((s) => s.name));
  const trust = (s) => (s.scope === 'project' ? 1.5 : 1) * (helpedBefore(d, s.name) ? 1.25 : 1);
  const rank = (ws, withNamed = false) => {
    const weight = new Map(ws.map((w) => [w, Math.log(1 + index.length / (1 + index.filter((x) => x.text.includes(w)).length))]));
    return index.map((x) => ({ ...x.s, score: ws.reduce((n, w) => n + (x.name.includes(w) ? 2 : x.text.includes(w) ? 1 : 0) * weight.get(w), 0) * trust(x.s) }))
      .filter((s) => s.score > 0 && (withNamed || !isNamed.has(s.name))).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  };
  const fit = new Map(rank([...terms, ...(role && CRAFT[role] ? words(CRAFT[role]) : [])], true).map((s) => [s.name, s.score]));
  named.sort((a, b) => (fit.get(b.name) || 0) - (fit.get(a.name) || 0) || a.name.localeCompare(b.name));
  const show = (list, n) => list.filter((s) => !benched(d, s.name)).slice(0, n).map(({ score, ...s }) => s);
  const ranked = rank(terms); const craft = role && CRAFT[role] ? rank(words(CRAFT[role])) : [];
  const list = show(ranked, limit); const top = new Set(list.map((s) => s.name));
  return {
    installed: all.length, instructions: files.map((f) => f.path), named,
    skills: list, craft: show(craft.filter((s) => !top.has(s.name)), 5),
    benched: [...new Set([...ranked, ...craft].map((s) => s.name))].filter((n) => benched(d, n)),
  };
}

export function skillsForDiff(dir, range, { home = process.env.ORCA_PODS_HOME || os.homedir(), role = 'verifier', limit = 4 } = {}) {
  const repo = path.resolve(dir);
  const changed = range ? git(repo, '-c', 'core.quotePath=false', 'diff', '--name-only', range, '--', '.', ':(exclude).pods').split('\n').filter((f) => f && !LOCK_OR_MIN.test(f)) : [];
  const ui = changed.filter((f) => UI_FILE.test(f));
  const prose = changed.filter((f) => PROSE_FILE.test(f));
  const code = changed.filter((f) => !PROSE_FILE.test(f));
  const stack = projectStack(repo);
  const picked = []; const seen = new Set();
  const add = (s, category) => { if (!s || seen.has(s.name) || picked.length >= limit) return; seen.add(s.name); picked.push({ name: s.name, description: s.description, path: s.path, scope: s.scope, category }); };
  const baseQuery = [...stack, ...words(changed.join(' '))].join(' ') || 'code';
  const base = findSkills({ dir: repo, home, query: baseQuery, role, limit: 6 });
  for (const s of base.named.filter((x) => x.forWorkers).slice(0, 2)) add(s, 'project');
  if (ui.length) add(findSkills({ dir: repo, home, query: `${QUALITY.ui} ${stack.join(' ')}`, limit: 3 }).skills.find((s) => !seen.has(s.name)), 'ui');
  if (prose.length || ui.length) add(findSkills({ dir: repo, home, query: QUALITY.prose, limit: 3 }).skills.find((s) => !seen.has(s.name)), 'prose');
  if (code.length) add(findSkills({ dir: repo, home, query: QUALITY.code, limit: 3 }).skills.find((s) => !seen.has(s.name)), 'code');
  if (stack.length) add(base.skills.find((s) => !seen.has(s.name)), 'stack');
  return { categories: { ui: ui.length > 0, prose: prose.length > 0, code: code.length > 0 }, uiFiles: ui, skills: picked };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const fail = (m) => { console.error(m); process.exit(1); };
  const need = (n) => { const v = opt(n); if (!v || v.startsWith('--')) fail(`Missing ${n}.`); return v.trim(); };
  const HOME = path.resolve(opt('--home') || process.env.ORCA_PODS_HOME || os.homedir());
  const REPO = path.resolve(opt('--dir') || '.');
  const FILE = path.join(REPO, '.pods', 'skills.json');

  const commands = {
    path() { const name = need('--name'); return installed(REPO, HOME).find((s) => s.name === name)?.path || fail(`${name} isn't installed.`); },
    find() {
      const range = opt('--range'); const forText = opt('--for');
      if (!forText && !range) fail('Missing --for.');
      if (forText && forText.startsWith('--')) fail('Missing --for.');
      const role = opt('--role');
      if (role && !CRAFT[role]) fail(`--role is one of: ${Object.keys(CRAFT).join(', ')}.`);
      if (range && !forText) return skillsForDiff(REPO, range, { home: HOME, role: role || 'verifier', limit: Number(opt('--limit')) || 4 });
      return findSkills({ dir: REPO, home: HOME, query: forText, role, limit: Number(opt('--limit')) || 8, manual: args.includes('--manual') });
    },
    rules() {
      const range = opt('--range'); const list = opt('--files');
      const files = range ? git(REPO, '-c', 'core.quotePath=false', 'diff', '--name-only', range).split('\n').filter(Boolean) : list && !list.startsWith('--') ? list.split(',').map((f) => f.trim()).filter(Boolean) : [];
      return rulesFor(REPO, files);
    },
    log() {
      const helped = need('--helped'); if (!['yes', 'no'].includes(helped)) fail('--helped is yes or no.');
      const d = history(REPO, { forWriting: true, onError: fail }); const name = need('--name');
      d.uses.push({ name, run: need('--run'), item: need('--item'), helped: helped === 'yes', at: new Date().toISOString() });
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, `${JSON.stringify(d, null, 2)}\n`);
      return { name, helped, benched: benched(d, name) };
    },
  };

  if (!Object.hasOwn(commands, command || '')) fail('Use find, rules, path or log. See the top of this file.');
  const out = commands[command]();
  if (args.includes('--json')) console.log(JSON.stringify(out));
  else if (command === 'path') console.log(out);
  else if (command === 'rules') console.log(out.length ? out.map((r) => `- ${r.path}${r.via ? ` (from ${r.via})` : ''}`).join('\n') : 'No project instruction files.');
  else if (command === 'find' && out.categories) {
    const short = (t, n) => (t.length > n ? `${t.slice(0, n - 3)}...` : t); const home = (p) => p.replace(HOME, '~');
    console.log(out.skills.length ? out.skills.map((s) => `- ${s.name} (${s.category}): ${short(s.description, 110)}\n  ${home(s.path)}`).join('\n') : 'No matching skills installed.');
  } else if (command === 'find') {
    const short = (t, n) => (t.length > n ? `${t.slice(0, n - 3)}...` : t); const home = (p) => p.replace(HOME, '~');
    const line = (s) => `- ${s.name}${s.manual ? ' (only the user may start it)' : ''}${s.forWorkers ? '' : ' (for the coordinator)'}: ${short(s.description, 110)}\n  ${home(s.path)}`;
    console.log(`${out.installed} skills installed. Project instructions: ${out.instructions.join(', ') || 'none'}`);
    for (const [title, list, n] of [['Named by this project, best match first', out.named, 6], ['For this task', out.skills, Number(opt('--limit')) || 5], ['For the role', out.craft, 3]]) if (list.length) console.log(`${title}:\n${list.slice(0, n).map(line).join('\n')}`);
    const rest = out.named.slice(6).map((s) => s.name); if (rest.length) console.log(`Also named by the project (use one only if its stage applies; "path --name" shows where it is): ${rest.join(', ')}`);
    if (out.benched.length) console.log(`Didn't help here before: ${out.benched.join(', ')}`);
  } else console.log(`${out.name}: logged${out.benched ? ', no longer suggested in this project' : ''}`);
}
