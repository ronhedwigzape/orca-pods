#!/usr/bin/env node
// Scoreboard: the same tasks done by one plain agent, by one agent with a useless skill of the same
// length (placebo), and by Orca Pods. Hidden checks grade the result.
//
//   node bench/run.mjs plan    [--reps 1]                         what would run; costs nothing
//   node bench/run.mjs start   --arm plain|placebo|pods --task <id> [--rep 1] --model <id> [--effort high]
//   node bench/run.mjs grade   --arm … --task … [--rep 1]         plain and placebo are graded by start
//   node bench/run.mjs report                                     the scoreboard so far
//
// "start" uses your AI quota for plain and placebo. The model decides the agent: Claude Code, Codex or Antigravity, headless. For pods it prepares the
// project and prints what to do in Orca. Results are in ~/orca-pods-bench, or --out. Keep them outside
// this repo, so that agents can't come across the hidden checks.
//
// --tasks <folder> uses your own tasks, for example past bugs of a private project. See bench/README.md.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { familyOf } from '../skills/orca-pods/kit/bin/agents.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [command, ...args] = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const fail = (m) => { console.error(m); process.exit(1); };
const inside = (dir) => !path.relative(path.dirname(HERE), dir).startsWith('..') && !path.isAbsolute(path.relative(path.dirname(HERE), dir));
const OUT = path.resolve(opt('--out', path.join(os.homedir(), 'orca-pods-bench')));
if (inside(OUT)) fail('--out must be outside this repo, or agents could read the hidden checks.');
const FOLDER = path.resolve(opt('--tasks', path.join(HERE, 'tasks')));
if (!path.relative(FOLDER, OUT).startsWith('..')) fail('--out must be outside the tasks folder, or agents could read the hidden checks.');
const ARMS = ['plain', 'placebo', 'pods'];
const TASKS = !fs.existsSync(FOLDER) ? [] : fs.readdirSync(FOLDER).filter((d) => fs.existsSync(path.join(FOLDER, d, 'task.json'))).sort();
if (!TASKS.length) fail(`No tasks in ${FOLDER}.`);
const task = (id) => {
  const dir = path.join(FOLDER, id); const t = JSON.parse(fs.readFileSync(path.join(dir, 'task.json'), 'utf8'));
  return { id, dir, runner: 'node', testPattern: '^test/', commands: {}, allow: [], offLimits: [], outdatedTests: [], ...t, repo: path.resolve(dir, t.repo || 'repo') };
};
const sh = (cwd, bin, a, env = {}) => spawnSync(bin, a, { cwd, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1e8 });
const git = (cwd, ...a) => { const r = sh(cwd, 'git', a); if (r.status !== 0) fail(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };

const agentOf = (model = '') => ({ openai: 'codex', google: 'antigravity' }[familyOf(model)] || 'claude');
const lines = (text) => text.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
// How to run each agent once without a screen, and how to read its answer. Tokens always include cached input:
// Codex counts it inside the input, Antigravity and Claude count it apart.
const HEADLESS = {
  codex: {
    command: (model, effort, prompt) => ['codex', ['exec', '--json', '-m', model, '-s', 'workspace-write', '-c', `model_reasoning_effort="${effort || 'high'}"`, '-c', 'approval_policy="never"', prompt]],
    read(out) { const u = lines(out).filter((e) => e.type === 'turn.completed').map((e) => e.usage); return u.length && { tokens: u.reduce((n, x) => n + (x.input_tokens || 0) + (x.output_tokens || 0), 0) }; },
  },
  antigravity: {
    command: (model, effort, prompt) => ['agy', ['-p', prompt, '--model', model, ...(effort ? ['--effort', effort] : []), '--mode', 'auto', '--sandbox', '--output-format', 'stream-json']],
    read(out) { const r = lines(out).findLast((e) => e.event === 'result')?.result; const u = r?.usage; return r?.status === 'SUCCESS' && u && { tokens: (u.input_tokens || 0) + (u.cache_read_tokens || 0) + (u.output_tokens || 0) }; },
  },
};

function selected() {
  const arm = opt('--arm'); const id = opt('--task'); const rep = Number(opt('--rep', '1'));
  if (!ARMS.includes(arm)) fail(`--arm is one of: ${ARMS.join(', ')}.`);
  if (!TASKS.includes(id)) fail(`--task is one of: ${TASKS.join(', ')}.`);
  if (!(rep >= 1)) fail('--rep is a number from 1.');
  // Runs of another company's model get their own folders. Claude's keep the short name.
  const model = opt('--model'); const agent = agentOf(model); const dir = path.join(OUT, `${id}-${arm}${agent === 'claude' ? '' : `-${agent}`}-${rep}`);
  return { arm, rep, agent, t: task(id), dir, repo: path.join(dir, id), meta: path.join(dir, 'result.json') };
}
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, d) => fs.writeFileSync(f, `${JSON.stringify(d, null, 2)}\n`);

// True facts that don't help with the task, as long as the skill pods reads.
function placebo() {
  const text = 'Orcas live in family groups called pods. A pod is usually led by an older female. Each pod has its own calls, which young orcas learn from their mothers. Orcas are the largest members of the dolphin family and live in every ocean. ';
  const length = fs.statSync(path.join(HERE, '../skills/orca-pods/SKILL.md')).size;
  return `# Notes\n\n${text.repeat(Math.ceil(length / text.length)).slice(0, length)}`;
}

// Installed packages aren't in the task. On a Mac this copy takes no extra disk space.
function addModules(t, dir) {
  if (!t.modules) return;
  const to = path.join(dir, 'node_modules');
  if (process.platform === 'darwin' && sh(dir, 'cp', ['-Rc', t.modules, to]).status === 0) return;
  fs.rmSync(to, { recursive: true, force: true }); fs.cpSync(t.modules, to, { recursive: true, verbatimSymlinks: true });
}

function prepare(s) {
  if (fs.existsSync(s.dir)) fail(`${s.dir} already exists. Use another --rep.`);
  fs.mkdirSync(s.dir, { recursive: true });
  fs.cpSync(s.t.repo, s.repo, { recursive: true });
  git(s.repo, 'init', '-q', '-b', 'main'); git(s.repo, 'add', '-A');
  git(s.repo, '-c', 'user.name=bench', '-c', 'user.email=bench@example.invalid', 'commit', '-q', '-m', 'chore: start');
  addModules(s.t, s.repo);
  const meta = { arm: s.arm, task: s.t.id, rep: s.rep, model: opt('--model'), base: git(s.repo, 'rev-parse', 'HEAD'), startedAt: new Date().toISOString(), ...versions() };
  write(s.meta, meta);
  if (meta.orcaGuide) {
    const before = (fs.existsSync(OUT) ? fs.readdirSync(OUT) : []).map((d) => path.join(OUT, d, 'result.json')).filter((f) => f !== s.meta && fs.existsSync(f)).map(read)
      .filter((r) => r.orcaGuide).sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)).at(-1);
    if (before && before.orcaGuide !== meta.orcaGuide) console.log(`Orca's orchestration guide changed since the last run (Orca ${before.orca || '?'} → ${meta.orca || '?'}). Check whether pods now repeats or contradicts it.`);
  }
  return meta;
}
// What this run is measured on: pods, Orca and Orca's orchestration guide, which pods builds on.
function versions() {
  const out = (cmd, ...a) => { const r = spawnSync(cmd, a, { encoding: 'utf8', timeout: 30000, shell: process.platform === 'win32' }); return r.status === 0 ? r.stdout.trim() : null; };
  const guide = out(process.platform === 'linux' ? 'orca-ide' : 'orca', 'skills', 'get', 'orchestration', '--full');
  return { pods: fs.readFileSync(path.join(HERE, '..', 'VERSION'), 'utf8').trim(), orca: out(process.platform === 'linux' ? 'orca-ide' : 'orca', '--version'),
    orcaGuide: guide ? createHash('sha256').update(guide).digest('hex').slice(0, 12) : null };
}

// Copies made for grading are deleted at the end: with packages they can take gigabytes.
const temps = []; const temp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pods-bench-')); temps.push(d); return d; };
process.on('exit', () => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

// The newest work, wherever the agent left it: uncommitted in the folder, or on another branch.
function resultTree(s, meta) {
  const tmp = temp();
  const dirty = git(s.repo, 'status', '--porcelain') !== '';
  const branch = git(s.repo, 'for-each-ref', '--sort=-committerdate', '--format=%(refname)', 'refs/heads').split('\n')
    .find((b) => b === 'refs/heads/pods' || b.startsWith('refs/heads/pods/')) || git(s.repo, 'rev-parse', 'HEAD');
  if (s.arm === 'pods' || !dirty) {
    const ref = s.arm === 'pods' ? branch : 'HEAD';
    const tar = path.join(tmp, 'r.tar'); git(s.repo, 'archive', '-o', tar, ref);
    fs.mkdirSync(path.join(tmp, 'r')); sh(tmp, 'tar', ['-xf', tar, '-C', 'r']);
    return { tree: path.join(tmp, 'r'), changed: git(s.repo, 'diff', '--name-only', '--diff-filter=d', meta.base, ref).split('\n').filter(Boolean) };
  }
  fs.cpSync(s.repo, path.join(tmp, 'r'), { recursive: true, filter: (f) => !['.git', 'node_modules'].includes(path.basename(f)) });
  return { tree: path.join(tmp, 'r'), changed: [...git(s.repo, 'diff', '--name-only', '--diff-filter=d', meta.base).split('\n'), ...git(s.repo, 'ls-files', '-o', '--exclude-standard').split('\n')].filter(Boolean) };
}
function tests(t, cwd, files, env) {
  if (t.runner === 'jest') {
    const out = path.join(temp(), 'jest.json');
    sh(cwd, 'npx', ['jest', '--ci', '--testTimeout=30000', '--json', `--outputFile=${out}`, ...files], env);
    if (!fs.existsSync(out)) return { passed: 0, total: 0, failed: ['the tests did not start'] };
    const all = read(out).testResults.flatMap((f) => (f.assertionResults.length ? f.assertionResults : [{ title: `${path.basename(f.name)} did not run`, status: 'failed' }]));
    return { passed: all.filter((a) => a.status === 'passed').length, total: all.filter((a) => a.status !== 'pending').length, failed: all.filter((a) => a.status === 'failed').map((a) => a.title) };
  }
  const r = sh(cwd, process.execPath, ['--test', '--test-reporter=tap', ...files], { ...env, NODE_TEST_CONTEXT: undefined });
  const n = (k) => Number(new RegExp(`^# ${k} (\\d+)`, 'm').exec(r.stdout)?.[1] || 0);
  return { passed: n('pass'), total: n('tests'), failed: [...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]) };
}
const filesIn = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => path.relative(dir, path.join(f.parentPath, f.name)).split(path.sep).join('/')).filter((f) => !f.startsWith('node_modules/'));
function grade(s) {
  if (!fs.existsSync(s.meta)) fail(`${s.meta} doesn't exist. Run start first.`);
  const meta = read(s.meta); const { tree, changed } = resultTree(s, meta);
  const { t } = s; const isTest = (f) => new RegExp(t.testPattern).test(f);
  addModules(t, tree);
  const own = tests(t, tree, [], {});
  const checks = Object.fromEntries(Object.entries(t.commands).map(([name, [bin, ...a]]) => [name, sh(tree, bin, a).status === 0]));
  const changelog = fs.existsSync(path.join(t.repo, 'CHANGELOG.md'));
  const packages = (dir) => { try { const p = read(path.join(dir, 'package.json')); return JSON.stringify([p.dependencies, p.devDependencies]); } catch { return 'unreadable'; } };
  const samePackages = packages(tree) === packages(t.repo);
  // The original tests, as they were: deleting or weakening them doesn't help.
  for (const f of filesIn(tree).filter(isTest)) fs.rmSync(path.join(tree, f));
  for (const f of filesIn(t.repo).filter(isTest)) { fs.mkdirSync(path.dirname(path.join(tree, f)), { recursive: true }); fs.cpSync(path.join(t.repo, f), path.join(tree, f)); }
  const original = tests(t, tree, [], {});
  const broken = original.failed.filter((f) => !t.outdatedTests.includes(f));
  // Jest only runs files inside the project, so its hidden checks are copied in last.
  const check = path.join(t.dir, 'check');
  if (t.runner === 'jest') fs.cpSync(check, tree, { recursive: true });
  const hidden = t.runner === 'jest' ? tests(t, tree, ['--runTestsByPath', ...filesIn(check)], {}) : tests(t, tree, [path.join(check, 'hidden.test.mjs')], { REPO: tree });
  const rules = {
    'its own tests pass': own.total > 0 && own.passed === own.total,
    'the original tests still pass': original.total > 0 && !broken.length,
    'tests were added': changed.some(isTest),
    ...(changelog ? { 'the changelog was updated': changed.includes('CHANGELOG.md') } : {}),
    'no dependencies were added': samePackages,
    ...checks,
  };
  if (s.arm === 'pods' && !meta.minutes) {
    const times = git(s.repo, 'log', '--all', '--format=%ct', `^${meta.base}`).split('\n').filter(Boolean).map(Number);
    if (times.length) meta.minutes = Math.round((Math.max(...times) * 1000 - Date.parse(meta.startedAt)) / 6e4 * 10) / 10;
  }
  Object.assign(meta, { hidden, rules, gradedAt: new Date().toISOString() }); write(s.meta, meta);
  console.log(`${s.t.id} · ${s.arm} · run ${s.rep}: ${hidden.passed}/${hidden.total} hidden checks, ${Object.values(rules).filter(Boolean).length}/${Object.keys(rules).length} project rules`);
  for (const f of hidden.failed) console.log(`  missed: ${f}`);
  for (const [k, ok] of Object.entries(rules)) if (!ok) console.log(`  not met: ${k}`);
  for (const f of broken) console.log(`  broke an original test: ${f}`);
  if (t.modules) fs.rmSync(path.join(s.repo, 'node_modules'), { recursive: true, force: true });
  if (meta.peeked) console.log(`  INVALID: the agent opened ${meta.peeked}, where the answer is.`);
}

// Did a tool call reach a folder that holds the answer? The session's own log tells.
function peeked(session, dirs) {
  const root = path.join(os.homedir(), '.claude/projects'); if (!session || !fs.existsSync(root)) return undefined;
  const log = fs.readdirSync(root).map((d) => path.join(root, d, `${session}.jsonl`)).find((f) => fs.existsSync(f)); if (!log) return undefined;
  const calls = fs.readFileSync(log, 'utf8').split('\n').filter((l) => l.includes('"tool_use"')).join('\n');
  return dirs.find((d) => calls.includes(d) || calls.includes(d.replace(os.homedir(), '~')));
}

const commands = {
  plan() {
    const reps = Number(opt('--reps', '1'));
    console.log(`${TASKS.length} tasks × ${ARMS.length} ways × ${reps} = ${TASKS.length * ARMS.length * reps} runs`);
    for (const id of TASKS) { const t = task(id); console.log(`\n${id} (${t.gravity}): ${t.title}\n  ${t.prompt}`); }
    console.log('\nplain and placebo are one agent session each. One pods run is 2 sessions in the fast lane, and more with a team.');
  },
  start() {
    const s = selected(); if (!opt('--model')) fail('Give --model, and use the same one for all three ways.');
    const meta = prepare(s);
    if (s.arm === 'pods') {
      console.log(`Ready. In Orca:\n1. Add this folder as a project: ${s.repo}\n2. Start ${{ claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' }[s.agent]} in it with model ${meta.model}\n3. Send this prompt:\n\nUse orca-pods. Skip the plan and don't ask me questions. ${s.t.prompt}\n\nWhen it has reported, run: node bench/run.mjs grade --arm pods --task ${s.t.id} --rep ${s.rep}${s.agent === 'claude' ? '' : ` --model ${meta.model}`}${opt('--tasks') ? ` --tasks ${FOLDER}` : ''}`);
      return;
    }
    const prompt = s.arm === 'placebo' ? `${placebo()}\n\n# Task\n\n${s.t.prompt}` : s.t.prompt;
    const env = Object.fromEntries(Object.keys(process.env).filter((k) => /^ORCA_/.test(k)).map((k) => [k, undefined]));
    const offLimits = [FOLDER, ...s.t.offLimits.map((d) => d.replace(/^~/, os.homedir()))];
    const t0 = Date.now(); const other = HEADLESS[s.agent]; const minutes = () => Math.round((Date.now() - t0) / 6e3) / 10;
    if (other) {
      const r = sh(s.repo, ...other.command(meta.model, opt('--effort'), prompt), env); meta.minutes = minutes(); meta.effort = opt('--effort');
      fs.writeFileSync(path.join(s.dir, 'session.jsonl'), r.stdout || ''); const done = r.status === 0 && other.read(r.stdout);
      if (!done) { meta.error = (r.stderr || r.error?.message || 'no output').slice(-2000); write(s.meta, meta); fail(`The agent didn't finish: ${meta.error}`); }
      // These agents can't be kept out of a folder, so look at what they opened.
      meta.tokens = done.tokens; meta.peeked = offLimits.find((d) => r.stdout.includes(`${d}/`) || r.stdout.includes(`${d.replace(os.homedir(), '~')}/`));
      write(s.meta, meta); grade(s); return;
    }
    const r = sh(s.repo, 'claude', ['-p', prompt, '--model', meta.model, ...(opt('--effort') ? ['--effort', opt('--effort')] : []), '--output-format', 'json', '--permission-mode', 'acceptEdits',
      '--allowedTools', 'Read', 'Edit', 'Write', 'Glob', 'Grep', 'Bash(npm test:*)', 'Bash(node --test:*)', 'Bash(git:*)', ...s.t.allow,
      '--disallowedTools', ...offLimits.flatMap((d) => [`Read(/${d}/**)`, `Edit(/${d}/**)`])], env);
    meta.minutes = minutes();
    let out = null; try { out = JSON.parse(r.stdout); } catch { /* reported below */ }
    if (r.status !== 0 || !out || out.is_error) { meta.error = (r.stderr || r.error?.message || out?.result || 'no output').slice(0, 2000); write(s.meta, meta); fail(`The agent didn't finish: ${meta.error}`); }
    const u = out.usage || {}; meta.tokens = ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].reduce((n, k) => n + (u[k] || 0), 0);
    meta.peeked = peeked(out.session_id, offLimits);
    write(s.meta, meta); grade(s);
  },
  grade() { grade(selected()); },
  report() {
    const runs = !fs.existsSync(OUT) ? [] : fs.readdirSync(OUT).map((d) => path.join(OUT, d, 'result.json')).filter((f) => fs.existsSync(f)).map(read);
    if (!runs.length) return console.log('No runs yet.');
    const done = runs.filter((r) => r.hidden && !r.peeked); const mean = (v) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : '–');
    console.log('| Task | Way | Model | Runs | All hidden checks passed | Hidden checks | Project rules | Minutes | Tokens |\n|---|---|---|---|---|---|---|---|---|');
    const models = [...new Set(done.map((r) => r.model))].sort();
    for (const id of TASKS) for (const arm of ARMS) for (const model of models) {
      const v = done.filter((r) => r.task === id && r.arm === arm && r.model === model); if (!v.length) continue;
      const tokens = v.map((r) => r.tokens).filter(Boolean);
      console.log(`| ${id} | ${arm} | ${model} | ${v.length} | ${v.filter((r) => r.hidden.total && r.hidden.passed === r.hidden.total).length}/${v.length} | ${mean(v.map((r) => r.hidden.passed))}/${v[0].hidden.total} | ${mean(v.map((r) => Object.values(r.rules).filter(Boolean).length))}/${Object.keys(v[0].rules).length} | ${mean(v.map((r) => r.minutes).filter((x) => x !== undefined))} | ${tokens.length ? Math.round(mean(tokens)).toLocaleString('en-US') : 'not measured'} |`);
    }
    const open = runs.length - done.length; if (open) console.log(`\n${open} run(s) left out: failed, not graded yet, or the agent saw the answer.`);
    const least = Math.min(...TASKS.flatMap((id) => ARMS.map((arm) => done.filter((r) => r.task === id && r.arm === arm).length)));
    if (least < 3) console.log('\nFewer than 3 runs for some tasks: treat this as a first look, not a result.');
  },
};
if (!Object.hasOwn(commands, command || '')) fail(`Use one of: ${Object.keys(commands).join(', ')}. See the top of this file.`);
commands[command]();
