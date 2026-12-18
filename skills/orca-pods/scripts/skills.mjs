#!/usr/bin/env node
// Orca Pods skill finder. Lists the agent skills installed on this machine and in the project that
// match a task, and remembers which ones helped. It only reads skills; it never installs any.
//
//   node skills.mjs find --for "<stack and task in a few words>" [--role implementer] [--limit 8] [--manual]
//   node skills.mjs log --name <skill> --run <id> --item <id> --helped yes|no
//
// Options: --dir <repo> (default: current folder), --home <folder>, --json.
// --role also lists skills for that role's craft, such as TDD for a test-writer.
// --manual also lists skills that only the user may start (disable-model-invocation).
// Skills named in the project's instruction files (AGENTS.md, CLAUDE.md, …) are listed first.
// Prints a short list; --json has everything. "path --name <skill>" prints where one skill is.
// Data: .pods/skills.json.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AGENTS } from '../kit/bin/agents.mjs';

const [command, ...args] = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const fail = (m) => { console.error(m); process.exit(1); };
const need = (n) => { const v = opt(n); if (!v || v.startsWith('--')) fail(`Missing ${n}.`); return v.trim(); };

const HOME = path.resolve(opt('--home') || os.homedir());
const REPO = path.resolve(opt('--dir') || '.');
const FILE = path.join(REPO, '.pods', 'skills.json');

// Workers run unattended and pods owns the workflow, so these never go to a worker.
const NOT_FOR_WORKERS = /^(orca-pods.*|orchestration|using-superpowers|using-agent-skills|brainstorming|grill.*|interview-me|find-skills|subagent-driven-development|dispatching-parallel-agents)$/;
const PROJECT = ['.agents/skills', '.claude/skills', '.codex/skills', '.cursor/skills', '.opencode/skills', '.gemini/skills', '.agent/skills'];
const GLOBAL = [...new Set(['.agents/skills', ...Object.values(AGENTS).flatMap((a) => [a.skills, ...a.readsSkills])])];
const CRAFT = {
  planner: 'planning task breakdown', 'plan-critic': 'doubt adversarial review plan', 'test-writer': 'tdd test driven development',
  implementer: 'debugging root cause incremental implementation', verifier: 'code review quality verification', judge: 'code review quality',
  'verification-smith': 'browser testing verification e2e', 'guardrail-smith': 'lint rules types quality gates', scanner: 'code simplification dead code audit',
};
const STOP = new Set('a an and the to of for in on with by is it its this that from or as at be use uses used using when user users any all into new add make fix app code project work task'.split(' '));

const words = (s) => [...new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map((w) => w.replace(/(?<=\w{3})s$/, '')).filter((w) => w.length > 1 && !STOP.has(w)))];
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

const dirs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() || e.isSymbolicLink()).map((e) => path.join(d, e.name)); } catch { return []; } };
// Codex keeps one folder per plugin version; only plugins enabled in config.toml count.
function codexPlugins() {
  let config; try { config = fs.readFileSync(path.join(HOME, '.codex/config.toml'), 'utf8'); } catch { return []; }
  return [...config.matchAll(/^\[plugins\."([^"@]+)@([^"]+)"\]([^[]*)/gm)].filter((m) => !/^\s*enabled\s*=\s*false/m.test(m[3])).flatMap(([, name, market]) => {
    const versions = dirs(path.join(HOME, '.codex/plugins/cache', market, name)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return versions.slice(-1);
  });
}
function pluginFolders() {
  const list = readJson(path.join(HOME, '.claude/plugins/installed_plugins.json'))?.plugins || {};
  const claude = Object.values(list).flat()
    .filter((p) => p?.installPath && (!p.projectPath || path.resolve(p.projectPath) === REPO)).map((p) => p.installPath);
  return [...claude, ...codexPlugins(), ...dirs(path.join(HOME, '.cursor/plugins/local'))].map((d) => path.join(d, 'skills'));
}

// A skill folder holds SKILL.md; some packs group skills one or two folders deeper.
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

function installed() {
  const seen = new Set(); const names = new Set(); const found = [];
  const folders = [...PROJECT.map((d) => [path.join(REPO, d), 'project']), ...GLOBAL.map((d) => [path.join(HOME, d), 'global']), ...pluginFolders().map((d) => [d, 'plugin'])];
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

// The project's instruction files, nested ones included. Paths are relative to the repo.
function instructions() {
  const own = /^(AGENTS|CLAUDE|GEMINI)(\.local)?\.md$/i; const skip = /^(node_modules|vendor|dist|build|\.git|\.pods|skills|worktrees)$/;
  const walk = (rel, depth) => {
    let entries; try { entries = fs.readdirSync(path.join(REPO, rel), { withFileTypes: true }); } catch { return []; }
    return entries.flatMap((e) => {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) return depth > 0 && !skip.test(e.name) ? walk(p, depth - 1) : [];
      return own.test(e.name) || /^(\.github\/copilot-instructions\.md|(\.github\/|docs\/)?CONTRIBUTING\.md|\.cursorrules|\.cursor\/rules\/.+\.mdc?)$/i.test(p) ? [p] : [];
    });
  };
  return walk('', 4).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
}
// Plain words such as "share" are also skill names, so those count only as `share` or /share.
function namedIn(name, files) {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:\`[/$]?(?:[\\w-]+:)?|(?:^|\\s)[/$])${n}(?![\\w/.-]*[\\w/])${/[-:]/.test(name) ? `|(?<![\\w/.-])${n}(?![\\w/-])` : ''}`, 'm');
  return files.filter((f) => re.test(f.text)).map((f) => f.path);
}

function history({ forWriting = false } = {}) {
  if (!fs.existsSync(FILE)) return { uses: [] };
  const d = readJson(FILE); if (d && Array.isArray(d.uses)) return d;
  if (forWriting) fail(`${FILE} isn't valid JSON. Fix or restore it from git; nothing was changed.`);
  console.error(`NOTE: ${FILE} isn't valid JSON, so past results are left out. Fix or restore it from git.`); return { uses: [] };
}
// Benched: it didn't help in two items or more, and failed more often than it helped.
function benched(d, name) {
  const byItem = new Map(d.uses.filter((u) => u.name === name).map((u) => [`${u.run}/${u.item}`, u.helped]));
  const no = [...byItem.values()].filter((h) => !h).length;
  return no >= 2 && no > byItem.size - no;
}

const commands = {
  path() { const name = need('--name'); return installed().find((s) => s.name === name)?.path || fail(`${name} isn't installed.`); },
  find() {
    const query = words(need('--for')); const role = opt('--role'); const d = history();
    if (role && !CRAFT[role]) fail(`--role is one of: ${Object.keys(CRAFT).join(', ')}.`);
    const all = installed();
    const usable = all.filter((s) => s.forWorkers).filter((s) => args.includes('--manual') || !s.manual);
    const index = usable.map((s) => ({ s, name: words(s.name), text: words(`${s.name} ${s.description}`) }));
    // Rare words say more about a match than common ones, and the name more than the description.
    const files = instructions().map((p) => { try { return { path: p, text: fs.readFileSync(path.join(REPO, p), 'utf8') }; } catch { return { path: p, text: '' }; } });
    const named = all.map((s) => ({ ...s, namedIn: namedIn(s.name, files) })).filter((s) => s.namedIn.length);
    const isNamed = new Set(named.map((s) => s.name));
    const helped = new Set(d.uses.filter((u) => u.helped).map((u) => u.name));
    const trust = (s) => (s.scope === 'project' ? 1.5 : 1) * (helped.has(s.name) ? 1.25 : 1);
    const rank = (terms, withNamed = false) => {
      const weight = new Map(terms.map((w) => [w, Math.log(1 + index.length / (1 + index.filter((x) => x.text.includes(w)).length))]));
      return index.map((x) => ({ ...x.s, score: terms.reduce((n, w) => n + (x.name.includes(w) ? 2 : x.text.includes(w) ? 1 : 0) * weight.get(w), 0) * trust(x.s) }))
        .filter((s) => s.score > 0 && (withNamed || !isNamed.has(s.name))).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    };
    const fit = new Map(rank.call(null, [...query, ...(role ? words(CRAFT[role]) : [])], true).map((s) => [s.name, s.score]));
    named.sort((a, b) => (fit.get(b.name) || 0) - (fit.get(a.name) || 0));
    const show = (list, limit) => list.filter((s) => !benched(d, s.name)).slice(0, limit).map(({ score, ...s }) => s);
    const ranked = rank(query); const craft = role ? rank(words(CRAFT[role])) : [];
    const list = show(ranked, Number(opt('--limit')) || 8); const top = new Set(list.map((s) => s.name));
    return {
      installed: all.length, instructions: files.map((f) => f.path), named,
      skills: list, craft: show(craft.filter((s) => !top.has(s.name)), 5),
      benched: [...new Set([...ranked, ...craft].map((s) => s.name))].filter((n) => benched(d, n)),
    };
  },
  log() {
    const helped = need('--helped'); if (!['yes', 'no'].includes(helped)) fail('--helped is yes or no.');
    const d = history({ forWriting: true }); const name = need('--name');
    d.uses.push({ name, run: need('--run'), item: need('--item'), helped: helped === 'yes', at: new Date().toISOString() });
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, `${JSON.stringify(d, null, 2)}\n`);
    return { name, helped, benched: benched(d, name) };
  },
};

if (!Object.hasOwn(commands, command || '')) fail('Use find, path or log. See the top of this file.');
const out = commands[command]();
if (args.includes('--json')) console.log(JSON.stringify(out));
else if (command === 'path') console.log(out);
else if (command === 'find') {
  // Everything printed here stays in the coordinator's context for the whole run, so keep it short.
  const short = (t, n) => (t.length > n ? `${t.slice(0, n - 3)}...` : t); const home = (p) => p.replace(HOME, '~');
  const line = (s) => `- ${s.name}${s.manual ? ' (only the user may start it)' : ''}${s.forWorkers ? '' : ' (for the coordinator)'}: ${short(s.description, 110)}\n  ${home(s.path)}`;
  console.log(`${out.installed} skills installed. Project instructions: ${out.instructions.join(', ') || 'none'}`);
  for (const [title, list, n] of [['Named by this project, best match first', out.named, 6], ['For this task', out.skills, Number(opt('--limit')) || 5], ['For the role', out.craft, 3]]) if (list.length) console.log(`${title}:\n${list.slice(0, n).map(line).join('\n')}`);
  const rest = out.named.slice(6).map((s) => s.name); if (rest.length) console.log(`Also named by the project (use one only if its stage applies; "path --name" shows where it is): ${rest.join(', ')}`);
  if (out.benched.length) console.log(`Didn't help here before: ${out.benched.join(', ')}`);
} else console.log(`${out.name}: logged${out.benched ? ', no longer suggested in this project' : ''}`);
