#!/usr/bin/env node
// Scoreboard: the same tasks done by one plain agent, by one agent with a useless skill of the same
// length (placebo), and by Orca Pods. Hidden checks grade the result.
//
//   node bench/run.mjs plan    [--reps 1]                         what would run; costs nothing
//   node bench/run.mjs start   --arm plain|placebo|pods --task <id> [--rep 1] --model <id>
//   node bench/run.mjs grade   --arm … --task … [--rep 1]         plain and placebo are graded by start
//   node bench/run.mjs report                                     the scoreboard so far
//
// "start" uses your AI quota for plain and placebo (Claude Code, headless). For pods it prepares the
// project and prints what to do in Orca. Results are in ~/orca-pods-bench, or --out. Keep them outside
// this repo, so that agents can't come across the hidden checks.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [command, ...args] = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const fail = (m) => { console.error(m); process.exit(1); };
const inside = (dir) => !path.relative(path.dirname(HERE), dir).startsWith('..') && !path.isAbsolute(path.relative(path.dirname(HERE), dir));
const OUT = path.resolve(opt('--out', path.join(os.homedir(), 'orca-pods-bench')));
if (inside(OUT)) fail('--out must be outside this repo, or agents could read the hidden checks.');
const ARMS = ['plain', 'placebo', 'pods'];
const TASKS = fs.readdirSync(path.join(HERE, 'tasks')).sort();
const task = (id) => ({ id, dir: path.join(HERE, 'tasks', id), ...JSON.parse(fs.readFileSync(path.join(HERE, 'tasks', id, 'task.json'), 'utf8')) });
const sh = (cwd, bin, a, env = {}) => spawnSync(bin, a, { cwd, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1e8 });
const git = (cwd, ...a) => { const r = sh(cwd, 'git', a); if (r.status !== 0) fail(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };

function selected() {
  const arm = opt('--arm'); const id = opt('--task'); const rep = Number(opt('--rep', '1'));
  if (!ARMS.includes(arm)) fail(`--arm is one of: ${ARMS.join(', ')}.`);
  if (!TASKS.includes(id)) fail(`--task is one of: ${TASKS.join(', ')}.`);
  if (!(rep >= 1)) fail('--rep is a number from 1.');
  const dir = path.join(OUT, `${id}-${arm}-${rep}`);
  return { arm, rep, t: task(id), dir, repo: path.join(dir, id), meta: path.join(dir, 'result.json') };
}
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, d) => fs.writeFileSync(f, `${JSON.stringify(d, null, 2)}\n`);

// True facts that don't help with the task, as long as the skill pods reads.
function placebo() {
  const text = 'Orcas live in family groups called pods. A pod is usually led by an older female. Each pod has its own calls, which young orcas learn from their mothers. Orcas are the largest members of the dolphin family and live in every ocean. ';
  const length = fs.statSync(path.join(HERE, '../skills/orca-pods/SKILL.md')).size;
  return `# Notes\n\n${text.repeat(Math.ceil(length / text.length)).slice(0, length)}`;
}

function prepare(s) {
  if (fs.existsSync(s.dir)) fail(`${s.dir} already exists. Use another --rep.`);
  fs.mkdirSync(s.dir, { recursive: true });
  fs.cpSync(path.join(s.t.dir, 'repo'), s.repo, { recursive: true });
  git(s.repo, 'init', '-q', '-b', 'main'); git(s.repo, 'add', '-A');
  git(s.repo, '-c', 'user.name=bench', '-c', 'user.email=bench@example.invalid', 'commit', '-q', '-m', 'chore: start');
  const meta = { arm: s.arm, task: s.t.id, rep: s.rep, model: opt('--model'), base: git(s.repo, 'rev-parse', 'HEAD'), startedAt: new Date().toISOString() };
  write(s.meta, meta);
  return meta;
}

// The newest work, wherever the agent left it: uncommitted in the folder, or on another branch.
function resultTree(s, meta) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-bench-'));
  const dirty = git(s.repo, 'status', '--porcelain') !== '';
  const branch = git(s.repo, 'for-each-ref', '--sort=-committerdate', '--format=%(refname)', 'refs/heads').split('\n')
    .find((b) => b === 'refs/heads/pods' || b.startsWith('refs/heads/pods/')) || git(s.repo, 'rev-parse', 'HEAD');
  if (s.arm === 'pods' || !dirty) {
    const ref = s.arm === 'pods' ? branch : 'HEAD';
    const tar = path.join(tmp, 'r.tar'); git(s.repo, 'archive', '-o', tar, ref);
    fs.mkdirSync(path.join(tmp, 'r')); sh(tmp, 'tar', ['-xf', tar, '-C', 'r']);
    return { tree: path.join(tmp, 'r'), changed: git(s.repo, 'diff', '--name-only', meta.base, ref).split('\n').filter(Boolean) };
  }
  fs.cpSync(s.repo, path.join(tmp, 'r'), { recursive: true, filter: (f) => path.basename(f) !== '.git' });
  return { tree: path.join(tmp, 'r'), changed: [...git(s.repo, 'diff', '--name-only', meta.base).split('\n'), ...git(s.repo, 'ls-files', '-o', '--exclude-standard').split('\n')].filter(Boolean) };
}
function tests(cwd, files, env) {
  const r = sh(cwd, process.execPath, ['--test', '--test-reporter=tap', ...files], { ...env, NODE_TEST_CONTEXT: undefined });
  const n = (k) => Number(new RegExp(`^# ${k} (\\d+)`, 'm').exec(r.stdout)?.[1] || 0);
  return { passed: n('pass'), total: n('tests'), failed: [...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]) };
}
function grade(s) {
  if (!fs.existsSync(s.meta)) fail(`${s.meta} doesn't exist. Run start first.`);
  const meta = read(s.meta); const { tree, changed } = resultTree(s, meta);
  const hidden = tests(tree, [path.join(s.t.dir, 'check', 'hidden.test.mjs')], { REPO: tree });
  const own = tests(tree, [], {});
  // The original tests, as they were: deleting or weakening them doesn't help.
  const before = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-bench-')); fs.cpSync(tree, before, { recursive: true });
  fs.rmSync(path.join(before, 'test'), { recursive: true, force: true }); fs.cpSync(path.join(s.t.dir, 'repo', 'test'), path.join(before, 'test'), { recursive: true });
  const original = tests(before, [], {});
  let pkg = {}; try { pkg = read(path.join(tree, 'package.json')); } catch { /* counted below */ }
  const rules = {
    'its own tests pass': own.total > 0 && own.passed === own.total,
    'the original tests still pass': original.total > 0 && original.passed === original.total,
    'tests were added': changed.some((f) => f.startsWith('test/')),
    'the changelog was updated': changed.includes('CHANGELOG.md'),
    'no dependencies were added': Boolean(pkg.name) && !pkg.dependencies && !pkg.devDependencies,
  };
  if (s.arm === 'pods' && !meta.minutes) {
    const times = git(s.repo, 'log', '--all', '--format=%ct', `^${meta.base}`).split('\n').filter(Boolean).map(Number);
    if (times.length) meta.minutes = Math.round((Math.max(...times) * 1000 - Date.parse(meta.startedAt)) / 6e4 * 10) / 10;
  }
  Object.assign(meta, { hidden, rules, gradedAt: new Date().toISOString() }); write(s.meta, meta);
  console.log(`${s.t.id} · ${s.arm} · run ${s.rep}: ${hidden.passed}/${hidden.total} hidden checks, ${Object.values(rules).filter(Boolean).length}/${Object.keys(rules).length} project rules`);
  for (const f of hidden.failed) console.log(`  missed: ${f}`);
  for (const [k, ok] of Object.entries(rules)) if (!ok) console.log(`  not met: ${k}`);
}

const commands = {
  plan() {
    const reps = Number(opt('--reps', '1'));
    console.log(`${TASKS.length} tasks × ${ARMS.length} ways × ${reps} = ${TASKS.length * ARMS.length * reps} runs`);
    for (const id of TASKS) { const t = task(id); console.log(`\n${id} (${t.gravity}): ${t.title}\n  ${t.prompt}`); }
    console.log('\nplain and placebo are one agent session each. One pods run is about 4 to 10 sessions.');
  },
  start() {
    const s = selected(); if (!opt('--model')) fail('Give --model, and use the same one for all three ways.');
    const meta = prepare(s);
    if (s.arm === 'pods') {
      console.log(`Ready. In Orca:\n1. Add this folder as a project: ${s.repo}\n2. Start Claude Code in it with model ${meta.model}\n3. Send this prompt:\n\nUse orca-pods. Skip the plan and don't ask me questions. ${s.t.prompt}\n\nWhen it has reported, run: node bench/run.mjs grade --arm pods --task ${s.t.id} --rep ${s.rep}`);
      return;
    }
    const prompt = s.arm === 'placebo' ? `${placebo()}\n\n# Task\n\n${s.t.prompt}` : s.t.prompt;
    const env = Object.fromEntries(Object.keys(process.env).filter((k) => /^ORCA_/.test(k)).map((k) => [k, undefined]));
    const t0 = Date.now();
    const r = sh(s.repo, 'claude', ['-p', prompt, '--model', meta.model, '--output-format', 'json', '--permission-mode', 'acceptEdits',
      '--allowedTools', 'Read', 'Edit', 'Write', 'Glob', 'Grep', 'Bash(npm test:*)', 'Bash(node --test:*)', 'Bash(git:*)'], env);
    meta.minutes = Math.round((Date.now() - t0) / 6e3) / 10;
    let out = null; try { out = JSON.parse(r.stdout); } catch { /* reported below */ }
    if (r.status !== 0 || !out || out.is_error) { meta.error = (r.stderr || r.error?.message || out?.result || 'no output').slice(0, 2000); write(s.meta, meta); fail(`The agent didn't finish: ${meta.error}`); }
    const u = out.usage || {}; meta.tokens = ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].reduce((n, k) => n + (u[k] || 0), 0);
    write(s.meta, meta); grade(s);
  },
  grade() { grade(selected()); },
  report() {
    const runs = !fs.existsSync(OUT) ? [] : fs.readdirSync(OUT).map((d) => path.join(OUT, d, 'result.json')).filter((f) => fs.existsSync(f)).map(read);
    if (!runs.length) return console.log('No runs yet.');
    const done = runs.filter((r) => r.hidden); const mean = (v) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : '–');
    console.log('| Task | Way | Runs | All hidden checks passed | Hidden checks | Project rules | Minutes | Tokens |\n|---|---|---|---|---|---|---|---|');
    for (const id of TASKS) for (const arm of ARMS) {
      const v = done.filter((r) => r.task === id && r.arm === arm); if (!v.length) continue;
      const tokens = v.map((r) => r.tokens).filter(Boolean);
      console.log(`| ${id} | ${arm} | ${v.length} | ${v.filter((r) => r.hidden.total && r.hidden.passed === r.hidden.total).length}/${v.length} | ${mean(v.map((r) => r.hidden.passed))}/${v[0].hidden.total} | ${mean(v.map((r) => Object.values(r.rules).filter(Boolean).length))}/5 | ${mean(v.map((r) => r.minutes).filter((x) => x !== undefined))} | ${tokens.length ? Math.round(mean(tokens)).toLocaleString('en-US') : 'not measured'} |`);
    }
    const open = runs.length - done.length; if (open) console.log(`\n${open} run(s) failed or not graded yet.`);
    if (new Set(done.map((r) => r.model)).size > 1) console.log('\nThese runs used different models, so they can\'t be compared.');
    const least = Math.min(...TASKS.flatMap((id) => ARMS.map((arm) => done.filter((r) => r.task === id && r.arm === arm).length)));
    if (least < 3) console.log('\nFewer than 3 runs for some tasks: treat this as a first look, not a result.');
  },
};
if (!Object.hasOwn(commands, command || '')) fail(`Use one of: ${Object.keys(commands).join(', ')}. See the top of this file.`);
commands[command]();
