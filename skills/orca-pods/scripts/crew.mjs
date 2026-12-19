#!/usr/bin/env node
// Orca Pods crew. Knows which agents and models are available, who is out and until when, and who
// built what. Picks the best one for a role, also after a failure. Only the coordinator runs it.
//
//   node crew.mjs start                                    once per run, on its branch: who is available
//   node crew.mjs check  --item A1 --gravity normal --base <sha> --agent claude --model <id>
//                        --tests "npm test -- cart" --criteria "…" [--since <sha>] [--project "<rules>"]
//                        [--scope "src/cart, lib/*.ts"] [--tests-changed "<why>"] [--user-approved "<what the user said>"]
//                        you built it yourself: picks the checker and writes its task, ready to start
//   node crew.mjs pick   --item A1 --role implementer --gravity serious
//   node crew.mjs done   --item A1 --role implementer --agent codex --model <id>
//   node crew.mjs revise --item A1                         the checker said REVISE or REJECT
//   node crew.mjs failed --item A1 --role implementer --agent codex --model <id> --reason quota
//                        [--until <ISO time or minutes>] [--note "<what happened>"] [--unfinished]
//   node crew.mjs claim  --item A1 --role implementer [--worktree <path>] [--base <sha>] [--spec <path>]
//                        hand a failed/unfinished item to the best agent with available tokens
//   node crew.mjs merge  [--into <branch>] [--branch <pods/...>] [--keep-branch] [--full-tests "<cmd>"]
//                        when all items are verified and the whole test suite passes, merge pods/<slug> into
//                        the repo's default/production branch and delete the merged pods/<slug> branch
//   node crew.mjs adopt  --item A1 [--range A..B | --by <agent or model>]   work that pods didn't do
//   node crew.mjs handoff --item A1 [--worktree <path>] [--base <sha>]      the next worker's TAKEOVER
//   node crew.mjs status                                   where the run stands; also to resume it
//   node crew.mjs back   --agent codex                     it works again (signed in, quota added)
//   node crew.mjs keep-going on|off                        an Orca automation that starts a new lead when this
//                        run goes quiet (lead out of quota, Orca restarted); off at the end of the run
//   node crew.mjs keep-going check                         the automation's precheck, every 2 minutes: tells about stuck
//                        workers, and exit 0 = take over now
//   node crew.mjs watch                                    the same look for stuck workers, once
//
// Reasons: quota, rate-limit, auth, model, start, crash, stuck, context, environment, spec, refused.
// Options: --dir <repo> (default: current folder), --json, --fresh (with start: don't reuse the last look). Data: .pods/crew.json.
// Exit codes: 0 fine, 1 wrong use, 3 nobody can do it now: follow the printed line.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { freeSpace, gb, GB, RESERVE, room } from './disk.mjs';
import { ORCA, runTool, familyOf, tierOf, lineOf, newerFirst } from '../kit/bin/agents.mjs';
import { forChecker } from './slop.mjs';
import { skillsForDiff, rulesFor } from './skills.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [command, ...args] = process.argv.slice(2);
const has = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const fail = (m, code = 1) => { console.error(m); process.exit(code); };
const need = (n) => { const v = opt(n); if (!v || v.startsWith('--')) fail(`Missing ${n}.`); return v; };
const REPO = path.resolve(opt('--dir') || '.'); const PODS = path.join(REPO, '.pods'); const FILE = path.join(PODS, 'crew.json');
const JSON_OUT = has('--json'); const MIN = 6e4; const NOW = Date.now();

const TIERS = ['cheap', 'fast', 'strong', 'top']; const EFFORTS = ['low', 'medium', 'high', 'xhigh'];
const GRAVITY = ['light', 'normal', 'serious', 'critical'];
const ORDER = {
  explore: ['antigravity', 'codex', 'claude', 'opencode', 'cursor', 'gemini'], plan: ['claude', 'codex', 'antigravity', 'cursor', 'opencode', 'gemini'],
  critic: ['codex', 'antigravity', 'cursor', 'opencode', 'claude', 'gemini'], tests: ['claude', 'antigravity', 'cursor', 'opencode', 'codex', 'gemini'],
  build: ['codex', 'claude', 'antigravity', 'cursor', 'opencode', 'gemini'],
  // Leads that finished the benchmarks first; Codex didn't finish as lead, so it comes last.
  lead: ['claude', 'antigravity', 'cursor', 'opencode', 'codex', 'gemini'],
};
const same = (v) => [v, v, v, v];
// Order, then tier/effort for light, normal, serious and critical work. Start with the least that can do the
// job well; a rejected result raises the effort, then the tier. Only evidence buys more.
const ROLES = {
  explorer: ['explore', ['cheap/low', 'cheap/low', 'fast/low', 'fast/medium']], scanner: ['explore', ['cheap/low', 'cheap/low', 'fast/low', 'fast/medium']],
  planner: ['plan', ['fast/medium', 'strong/medium', 'strong/medium', 'strong/high']], 'plan-critic': ['critic', ['fast/low', 'fast/medium', 'strong/medium', 'strong/high']],
  'test-writer': ['tests', ['fast/low', 'fast/medium', 'fast/medium', 'strong/high']], implementer: ['build', ['cheap/low', 'fast/medium', 'strong/medium', 'strong/high']],
  verifier: ['plan', ['fast/low', 'fast/medium', 'strong/high', 'strong/high']], judge: ['plan', ['fast/low', 'fast/medium', 'strong/medium', 'strong/high']],
  'verification-smith': ['plan', same('strong/medium')], 'guardrail-smith': ['build', same('strong/medium')],
  lead: ['lead', same('strong/high')], // a takeover runs unattended: top models can stop at a usage-credits prompt
};
// Paths where a small diff can still do real harm.
const SENSITIVE = /(^|[/_.-])(auth|authn|authz|oauth|authentication|authorization|login|signin|session|password|passwd|secret|credential|token|permission|role|payment|billing|checkout|invoice|migration|crypto)s?([/_.-]|$)|^\.github\/workflows\/|(^|\/)(dockerfile|\.env)/i;
// What the diff itself says about the rating: the reason it isn't light, or null.
function notLight(range) {
  const files = git(REPO, '-c', 'core.quotePath=false', 'diff', '--numstat', '--no-renames', ...range).split('\n').filter(Boolean).map((l) => l.split('\t'))
    .map(([a, b, ...f]) => ({ path: f.join('\t'), lines: (Number(a) || 0) + (Number(b) || 0) })).filter((f) => !f.path.startsWith('.pods/'));
  const risky = files.filter((f) => !/\.(md|mdx|txt|rst)$/i.test(f.path)).find((f) => SENSITIVE.test(f.path.replace(/([a-z])([A-Z])/g, '$1_$2')));
  if (risky) return { gravity: 'serious', why: `it changes ${risky.path}` };
  const code = files.filter((f) => !/\.(md|mdx|txt|rst)$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|[^/]+\.lock)$/i.test(f.path)); const lines = code.reduce((n, f) => n + f.lines, 0);
  return code.length > 5 || lines > 120 ? { gravity: 'normal', why: `it changes ${lines} lines in ${code.length} files` } : null;
}
const MAKERS = ['implementer', 'verification-smith', 'guardrail-smith', 'outside'];
// Whose work a role must be independent of
const CHECKS = { verifier: MAKERS, judge: MAKERS, 'plan-critic': ['planner'] };

const version = () => /orca-pods-version:\s*([\d.]+)/.exec(fs.readFileSync(path.join(HERE, '..', 'SKILL.md'), 'utf8'))?.[1] || 'unknown';
const clock = (t) => new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const gitRun = (cwd, ...a) => { const r = spawnSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 1e8 }); return { ok: r.status === 0, out: (r.stdout || '').trimEnd(), err: (r.stderr || '').trim() }; };
const gitRaw = (cwd, ...a) => { const r = gitRun(cwd, ...a); return r.ok ? r.out : ''; };
const git = (cwd, ...a) => gitRaw(cwd, ...a).trim();
function save(d) {
  fs.mkdirSync(PODS, { recursive: true });
  // Local notes, so they never show up in the user's commits. Files that git already tracks stay tracked.
  const ignore = path.join(PODS, '.gitignore'); if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '.gitignore\ncrew.json\ncrew.json.tmp\n');
  const tmp = `${FILE}.tmp`; fs.writeFileSync(tmp, `${JSON.stringify(d, null, 1)}\n`); fs.renameSync(tmp, FILE); }

// Percent used per agent, from Orca. Never keeps or prints account details.
function readQuota() {
  let j; try {
    j = process.env.ORCA_PODS_ACCOUNTS ? JSON.parse(fs.readFileSync(process.env.ORCA_PODS_ACCOUNTS, 'utf8'))
      : JSON.parse(runTool(ORCA, ['account', 'list', '--json'], { encoding: 'utf8', timeout: 20000 }).stdout);
  } catch { return {}; }
  const limits = (j?.result || j)?.rateLimits || {}; const out = {};
  for (const [agent, key] of Object.entries({ claude: 'claude', codex: 'codex', antigravity: 'antigravity', cursor: 'cursor', opencode: 'opencodeGo', gemini: 'gemini' })) {
    const open = ['session', 'weekly', 'monthly'].map((w) => limits[key]?.[w]).filter((w) => w && (Number.isFinite(w.usedPercent) || w.remaining === 0 || w.exhausted) && !(w.resetsAt <= NOW));
    if (!open.length) continue;
    const pct = (w) => (w.remaining === 0 || w.exhausted ? 100 : w.usedPercent);
    const full = open.filter((w) => Math.round(pct(w)) >= 100);
    out[agent] = { used: Math.round(Math.max(...open.map(pct))), until: full.length ? Math.max(...full.map((w) => w.resetsAt || NOW + 60 * MIN)) : null };
  }
  return out;
}
function look(d) {
  // Agents and models hardly change, so one look serves every project for 12 hours.
  const home = path.join(os.homedir(), '.orca-pods'); const cache = path.join(home, 'doctor-cache.json');
  const stamp = () => { try { return fs.statSync(path.join(home, 'models.json')).mtimeMs; } catch { return 0; } };
  const kept = () => { if (process.env.ORCA_PODS_DOCTOR || has('--fresh') || command === 'back') return null; try { const c = JSON.parse(fs.readFileSync(cache, 'utf8')); return c.version === version() && c.stamp === stamp() && NOW - c.at < 12 * 60 * MIN && c.report.orca?.orchestration ? c.report : null; } catch { return null; } };
  let r; try {
    r = process.env.ORCA_PODS_DOCTOR ? JSON.parse(fs.readFileSync(process.env.ORCA_PODS_DOCTOR, 'utf8'))
      : kept() || JSON.parse(spawnSync(process.execPath, [path.join(HERE, '../kit/bin/pods-doctor.mjs'), '--json'], { encoding: 'utf8', timeout: 180000, maxBuffer: 1e8 }).stdout);
  } catch { fail('The doctor gave no answer. Run kit/bin/pods-doctor.mjs to see why.'); }
  if (!process.env.ORCA_PODS_DOCTOR && fs.existsSync(home) && !kept()) try { fs.writeFileSync(cache, JSON.stringify({ version: version(), stamp: stamp(), at: NOW, report: r })); } catch { /* read-only is fine */ }
  d.agents = {};
  for (const [name, ok] of Object.entries(r.available)) {
    if (!ok) continue;
    const options = []; const add = (id, tier, m = {}) => { if (id && tier && !options.some((o) => o.id === id)) options.push({ id, tier, family: m.family || familyOf(id), efforts: m.efforts || [], ...(m.minEffort || /luna/i.test(id) ? { minEffort: 'high' } : {}) }); };
    for (const tier of TIERS) { const m = r.tiers?.[name]?.[tier]; if (m) add(m.id, tier, m); }
    const primary = options.length; const perLine = {};
    // Older models and other families on the same agent stand in when the first choice is out.
    for (const m of [...(r.modelChoices?.[name] || [])].sort(newerFirst)) {
      const tier = m.tier ?? tierOf(m.id, m.description); const line = `${tier}/${familyOf(m.id)}`;
      if (!tier || !(/\d/.test(m.id) || m.replaces || lineOf(m.id)) || familyOf(m.id) === 'unknown' || (perLine[line] = (perLine[line] || 0) + 1) > 2) continue;
      add(m.id, tier, { efforts: m.efforts });
    }
    const alt = r.models?.[name]?.altFamily; if (alt) add(alt, tierOf(alt) || 'strong', {});
    const family = /^chosen/.test(r.families[name] || '') ? 'unknown' : r.families[name];
    d.agents[name] = { family, primary, options };
  }
  d.limits = { parallel: r.models?.maxParallelWorkers || 4, revise: r.models?.reviseLimit ?? 2 };
  d.orca = r.orca?.orchestration !== false; d.warnings = (r.warnings || []).map((w) => w.replaceAll(os.homedir(), '~')); d.lookedAt = NOW; d.quota = readQuota();
  // Measuring a big project takes seconds, so only when space could matter, and once a week.
  const measured = d.disk?.need && NOW - d.disk.at < 7 * 24 * 60 * MIN ? d.disk.need : undefined; const free = freeSpace(REPO);
  d.disk = free > 100 * GB ? { free, need: 0, fits: 99, at: 0 } : { at: measured ? d.disk.at : NOW, ...room(REPO, measured) }; d.limits.parallel = Math.max(1, Math.min(d.limits.parallel, d.disk.fits));
}
let news = '';
function load({ fresh = false, freshQuota = false } = {}) {
  let d = { agents: {}, quota: {}, out: [], items: {} }; const existed = fs.existsSync(FILE);
  if (existed) { try { d = { ...d, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { fail(`${FILE} isn't valid JSON. Restore it from git, or delete it and run start.`); } }
  const v = version();
  if (existed && d.version && d.version !== v) news = `Orca Pods changed from ${d.version} to ${v} during this run. Re-read SKILL.md now, then continue from RUN.md; finished work stays valid.`;
  if (!existed && fs.existsSync(path.join(PODS, 'RUN.md')) && command !== 'start') news = 'This run began without crew.json, on an older version. Enter earlier work from RUN.md with "done", then continue.';
  if (fresh || !existed || (d.version && d.version !== v) || NOW - (d.lookedAt || 0) > 12 * 60 * MIN) look(d);
  else if (freshQuota || NOW - (d.quotaAt || 0) > 5 * MIN) d.quota = readQuota();
  if (d.items['(lead)'] && !d.items['(lead)'].work?.length) delete d.items['(lead)'];
  d.quotaAt = NOW; d.version = v; d.out = d.out.filter((o) => !o.until || o.until > NOW);
  return d;
}
const item = (d, id) => (d.items[id] ||= { work: [], revisions: 0, failures: [] });

// Why an agent's model can't be used now, or null
function outReason(d, id, agent, o) {
  const family = o?.family || d.agents[agent].family;
  const hit = d.out.find((x) => x.agent === agent && (!x.model || x.model === o?.id) && (!x.family || x.family === family) && (!x.item || x.item === id));
  if (hit) return hit;
  const q = d.quota[agent]; const shared = agent !== 'antigravity' || family === 'google'; // Antigravity counts other families apart
  return q?.until > NOW && shared ? { reason: 'quota', until: q.until } : null;
}
// Too little space for another copy of the project?
const lowDisk = (d) => { const free = freeSpace(REPO); return d.disk && free !== null && free - RESERVE < d.disk.need ? `LOW-DISK: ${gb(free)} free, and a new worktree needs about ${gb(d.disk.need)}. Remove finished ones (space.mjs), or run one worker at a time in an existing worktree` : null; };
function pick(d, id, role, gravity, recheck = false) {
  const [order, levels] = ROLES[role]; const it = d.items[id] || { work: [], revisions: 0 }; let [tier, effort] = levels[GRAVITY.indexOf(gravity)].split('/');
  let min = TIERS.indexOf(tier); let eff = EFFORTS.indexOf(effort); const flags = [];
  const against = CHECKS[role] ? it.work.filter((w) => CHECKS[role].includes(w.role)) : [];
  if (MAKERS.includes(role)) { if (it.revisions >= 1) eff++; if (it.revisions >= 2) min = Math.min(3, min + 1); }
  if (recheck) eff = Math.max(0, eff - 1); // only the fixes are left to look at
  for (const w of against) if (w.tier && !w.lead) min = Math.max(min, TIERS.indexOf(w.tier)); // never weaker than the maker
  const makers = new Set(against.map((w) => w.family)); const unsure = against.some((w) => w.family === 'unknown');
  const last = against.at(-1);
  const testers = new Set(role === 'implementer' ? it.work.filter((w) => w.role === 'test-writer').map((w) => w.family) : []);
  const stuckWith = new Set(role === 'implementer' && it.revisions >= 2 ? it.work.filter((w) => w.role === 'implementer').map((w) => w.family) : []);
  const all = [];
  ORDER[order].forEach((agent, rank) => {
    const a = d.agents[agent]; if (!a) return;
    const options = a.options.length ? a.options : [{ id: null, tier: 'fast', family: a.family, efforts: [], assumed: true }];
    options.forEach((o, n) => {
      if (outReason(d, id, agent, o)) return;
      const level = TIERS.indexOf(o.tier); const independent = !against.length || (o.family !== 'unknown' && !makers.has(o.family) && !unsure);
      const used = d.quota[agent]?.used || 0;
      const quotaRank = used >= 90 ? 2 : used >= 80 ? 1 : 0;
      all.push({ agent, o, level, independent, key: [independent ? 0 : 1, !independent && last && last.family === o.family && last.agent === agent ? 1 : 0, stuckWith.has(o.family) ? 1 : 0,
        quotaRank, testers.has(o.family) ? 1 : 0, level - min >= 2 ? 1 : 0, rank, o.family === options[0].family ? 0 : 1, level, n] });
    });
  });
  const best = (list) => list.sort((x, y) => { const i = x.key.findIndex((v, k) => v !== y.key[k]); return i < 0 ? 0 : x.key[i] - y.key[i]; })[0];
  let c = best(all.filter((x) => x.level >= min && !(x.o.assumed && GRAVITY.indexOf(gravity) > 1)));
  if (!c) {
    if (!all.length || gravity === 'critical') return { nobody: true, weaker: all.length > 0 };
    const top = Math.max(...all.map((x) => x.level)); c = best(all.filter((x) => x.level === top));
    eff++; flags.push(`BELOW-TIER: ${TIERS[min]} isn't available; work in smaller steps and check harder`);
  }
  if (c.o.tier === 'top' && TIERS[min] !== 'top') eff = Math.min(eff, 1); else if (c.o.tier === 'top' && !CHECKS[role] && role !== 'lead') eff = Math.min(eff, 1 + Math.max(0, it.revisions - 2));
  if (!c.independent) { flags.push(unsure ? 'UNKNOWN-MAKER: independence can\'t be shown; fresh session, attach executed output' : 'SINGLE-FAMILY: fresh session, attach executed output'); if (gravity === 'critical') eff++; }
  if (c.o.minEffort) eff = Math.max(eff, EFFORTS.indexOf(c.o.minEffort));
  eff = Math.min(eff, EFFORTS.length - 1); while (eff > 0 && c.o.efforts.length && !c.o.efforts.includes(EFFORTS[eff])) eff--;
  if (d.quota[c.agent]?.used >= 90) flags.push(`LOW-QUOTA: ${d.quota[c.agent].used}% used; give it small steps that commit often`);
  const low = lowDisk(d); if (low) flags.push(low);
  return { agent: c.agent, model: c.o.id, family: c.o.family, tier: c.o.tier, effort: c.o.efforts.length && c.agent !== 'opencode' ? EFFORTS[eff] : null, depth: EFFORTS[eff], flags };
}
const launch = (p) => `${p.agent} (${p.family}, ${p.tier}): --agent ${p.agent}${p.model ? ` --model ${p.model}` : ''}${p.effort ? ` --effort ${p.effort}` : ''}${p.model && p.effort ? '' : `  [state EFFORT: ${p.depth} in the spec]`}`;
function nobody(d, p) {
  const times = [...Object.entries(d.quota).filter(([a, q]) => d.agents[a] && q.until > NOW).map(([a, q]) => [a, q.until]), ...d.out.filter((o) => o.until && !o.item).map((o) => [o.agent, o.until])].sort((a, b) => a[1] - b[1]);
  return `NOBODY can do this now${p.weaker ? ', except models too weak for critical work' : ''}. Commit what is done, update RUN.md, and tell the user.${times.length ? ` First back: ${times[0][0]}, ${clock(times[0][1])}.` : ''} They can sign in, add quota, or wait, then type "Use orca-pods. Resume from .pods/RUN.md".${d.keepGoing?.id ? ' Keep going is on, so the run goes on by itself once an agent has quota again.' : ''}`;
}
function printPick(d, id, role, gravity) {
  const p = pick(d, id, role, gravity);
  if (p.nobody) { if (JSON_OUT) say({ nobody: true, message: nobody(d, p) }); else say(nobody(d, p)); return 3; }
  if (JSON_OUT) say(p); else say([launch(p), ...p.flags.map((f) => `  ${f}`)].join('\n')); return 0;
}
const lines = []; const say = (x) => lines.push(typeof x === 'string' ? x : JSON.stringify(x));
const end = (d, code = 0) => { if (!LOOK_ONLY.has(command)) { d.active = NOW; const t = process.env.ORCA_TERMINAL_HANDLE; if (t) d.leadTerminal = t; } save(d); if (news) console.error(`NOTE: ${news}`); console.log(lines.join('\n')); process.exit(code); };
const role = () => { const r = need('--role'); if (!ROLES[r]) fail(`--role is one of: ${Object.keys(ROLES).join(', ')}.`); return r; };
const gravity = (it) => { const g = opt('--gravity') || it.gravity || 'normal'; if (!GRAVITY.includes(g)) fail(`--gravity is one of: ${GRAVITY.join(', ')}.`); it.gravity = g; return g; };
const maker = (d) => {
  const agent = need('--agent'); const model = opt('--model') || null; const known = d.agents[agent]?.options.find((o) => o.id === model);
  const family = known?.family || (model && familyOf(model) !== 'unknown' ? familyOf(model) : d.agents[agent]?.family || familyOf(agent));
  return { agent, model, family, tier: known?.tier || (model ? tierOf(model) : null) };
};
// Keep going: a run counts as quiet when nothing in it moved for this long and no agent of it is working.
const QUIET = Number(process.env.ORCA_PODS_QUIET_MINUTES) || 20;
const TAKEOVER = 'Use orca-pods. Keep going: the lead or a worker in this pods run stopped (out of quota, failed, or Orca restarted), and you take over as lead. With a .pods/RUN.md, run `orca orchestration run-use --id <the Orca run ID in it>` first, then follow team.md "Resuming a run". Run `crew.mjs status`, claim every unclaimed failed/unfinished item with an agent that has available tokens via `crew.mjs claim`, and continue the run. Without RUN.md it was a fast-lane run: `crew.mjs status`, `git log` and .pods/fast show where it stands. Never ask the user what RUN.md already answers; questions only the user can answer go in the report.';

const LOOK_ONLY = new Set(['status', 'keep-going', 'watch']);
// The extra flags Orca's automations accept for each agent (Orca 1.4.312); others get none.
const LEAD_FLAGS = {
  claude: (p) => [...(p.model ? ['--model', p.model] : []), ...(p.effort ? ['--effort', p.effort] : [])],
  antigravity: (p) => [...(p.model ? ['--model', p.model] : []), ...(p.effort ? ['--effort', p.effort] : [])],
  codex: (p) => [...(p.model ? ['--model', p.model] : []), ...(p.effort ? ['-c', `model_reasoning_effort=${p.effort}`] : [])],
  cursor: (p) => (p.model ? ['--model', p.model] : []),
};
const WORKING_STATES = new Set(['working', 'running', 'active', 'busy', 'starting', 'in_progress']);
// Orca escalates a worker that exits or is lost, and pods leaves that to Orca. It says nothing about a worker
// whose process lives on at rest: at a quota, sign-in or permission prompt, or after a turn that ended without
// worker_done. This finds those from Orca's own records, and tells the worker or the lead at once.
const SETTLED = new Set(['succeeded', 'failed', 'stopped', 'cancelled', 'canceled', 'completed', 'abandoned', 'released']);
const STUCK = [
  ['quota', /usage limit|hit your (?:usage |session |weekly )?limit|out of (?:credits|quota)|quota (?:exceeded|reached)|usage credits|upgrade your plan|insufficient (?:credit|balance)/i],
  ['rate-limit', /rate.?limit|too many requests|\b429\b|overloaded|\b529\b/i],
  ['auth', /(?:log|sign) ?in again|please (?:log|sign) ?in|not (?:logged|signed) in|authentication (?:failed|required)|unauthori[sz]ed|\b401\b|invalid api key|run \/login/i],
  ['context', /context window|prompt is too long|maximum context length|context length exceeded/i],
  ['permission', /do you want to|allow (?:this|once|always)|\(y\/n\)|press enter to|trust (?:this|the) folder|waiting for (?:your )?(?:approval|permission)/i],
];
const STUCK_AFTER = (Number(process.env.ORCA_PODS_STUCK_MINUTES) || 2) * MIN;
const ROLE_OF = { check: 'verifier', implementer: 'implementer', verifier: 'verifier', 'test-writer': 'test-writer', planner: 'planner', 'plan-critic': 'plan-critic', explorer: 'explorer', judge: 'judge', scanner: 'scanner' };
function orcaJson(...a) {
  try { const r = runTool(ORCA, [...a, '--json'], { encoding: 'utf8', timeout: 30000 }); const j = JSON.parse(r.stdout); return j.ok === false ? null : j.result ?? j; } catch { return null; }
}
// Keep going ends with its run: after a merge, or when the project folder is gone (moved or deleted).
function dropKeepGoing(d) {
  if (!d.keepGoing?.id) return false;
  const r = runTool(ORCA, ['automations', 'remove', '--id', d.keepGoing.id, '--json'], { encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) return false; delete d.keepGoing; return true;
}
function dropOrphanKeepGoing() {
  const list = orcaJson('automations', 'list'); const all = list?.automations || (Array.isArray(list) ? list : []);
  const mine = all.filter((a) => /pods keep going/.test(a.name || '') && JSON.stringify(a).includes(REPO));
  for (const a of mine) runTool(ORCA, ['automations', 'remove', '--id', a.id, '--json'], { encoding: 'utf8', timeout: 60000 });
  return mine.length;
}
function orcaAgents() {
  try { const raw = process.env.ORCA_PODS_PS ? fs.readFileSync(process.env.ORCA_PODS_PS, 'utf8') : runTool(ORCA, ['worktree', 'ps', '--json'], { encoding: 'utf8', timeout: 30000 }).stdout;
    return (JSON.parse(raw).result?.worktrees || []).flatMap((w) => w.agents || []); } catch { return null; }
}
function watchWorkers(d) {
  const list = orcaJson('orchestration', 'worker-list', '--environment', 'local', '--limit', '100')?.workers; if (!Array.isArray(list)) return [];
  const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
  const trees = new Set([REPO, ...gitRaw(REPO, 'worktree', 'list', '--porcelain').split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9))].map(real));
  const mine = list.filter((w) => !SETTLED.has(String(w.state).toLowerCase()) && trees.has(real(String(w.workspace || '').split('::').pop())));
  if (!mine.length) return [];
  const agents = orcaAgents(); if (!agents) return [];
  const told = []; d.watch ||= {};
  for (const w of mine) {
    const shown = orcaJson('orchestration', 'worker-show', '--dispatch', w.dispatchId, '--full') || {}; const disp = shown.dispatch || {}; const wk = shown.worker || {};
    const sessions = (wk.effects || []).map((e) => e.sessionId).filter(Boolean);
    const a = agents.find((x) => (disp.assigneePaneKey && x.paneKey === disp.assigneePaneKey) || (x.orcaSessionId && sessions.includes(x.orcaSessionId)) || (x.address && [w.terminal, wk.agentTerminalHandle].includes(x.address)));
    if (!a) continue;
    const state = String(a.state || '').toLowerCase();
    if (WORKING_STATES.has(state)) { delete d.watch[w.dispatchId]; continue; }
    if (NOW - (a.stateStartedAt || a.updatedAt || NOW) < STUCK_AFTER) continue;
    const words = `${a.lastAssistantMessage || ''}\n${a.toolInput || ''}`;
    const reason = (STUCK.find(([, rx]) => rx.test(words)) || [state.includes('input') ? 'permission' : 'no-report'])[0];
    const seen = d.watch[w.dispatchId];
    const spec = JSON.stringify(wk.startOptions || {}).match(/\.pods\/[\w./-]+?\.md/)?.[0] || '';
    const m = path.basename(spec).match(/^(.+?)-(check|implementer|verifier|test-writer|planner|plan-critic|explorer|judge|scanner)(?:-[ab])?(?:-r\d+)?\.md$/);
    const id = m?.[1] || '<item>'; const r = m ? ROLE_OF[m[2]] : '<role>'; const who = a.agentType || 'the agent';
    const last = (a.lastAssistantMessage || '').replace(/\s+/g, ' ').trim().slice(-240);
    if (reason === 'no-report' && !seen) {
      const sent = orcaJson('orchestration', 'send', '--to', `dispatch:${w.dispatchId}`, '--subject', 'Report your result', '--body', 'Your turn ended, but Orca has no worker_done from you. If the task is done, write your report and send worker_done. If you cannot go on, send worker_done --outcome failed with the reason.');
      d.watch[w.dispatchId] = { reason, at: NOW, nudged: Boolean(sent) }; told.push(`${w.dispatchId} (${who}): ended its turn without worker_done; ${sent ? 'asked it to report' : 'Orca refused the message'}.`); continue;
    }
    if (seen?.reason === reason && (seen.lead || NOW - seen.at < 10 * MIN)) continue; // told, or asked to report less than 10 minutes ago
    const steps = reason === 'permission'
      ? [`It waits for an answer. Answer it: orca orchestration send --to dispatch:${w.dispatchId} --subject 'Answer' --body '<answer>'. Or replace it as below.`]
      : [];
    const why = reason === 'no-report' ? 'stopped' : reason === 'permission' ? 'stuck' : reason;
    steps.push(`node scripts/crew.mjs failed --item ${id} --role ${r} --agent ${who}${a.model ? ` --model ${a.model}` : ''} --reason ${why} --unfinished`,
      `orca orchestration worker-stop --dispatch ${w.dispatchId}`,
      `node scripts/crew.mjs claim --item ${id} --role ${r}${spec ? ` --spec ${spec}` : ''}, then run the worker-start line it prints with --retry-of ${w.dispatchId}`);
    const body = [`Worker ${w.dispatchId} (${who}${m ? `, ${id} ${r}` : ''}) is ${state || 'at rest'} without worker_done: ${reason}.`, last && `Its last words: "${last}"`,
      'Orca escalates only workers that exit, so pods found this one. Act now:', ...steps.map((x, i) => `${i + 1}. ${x}`)].filter(Boolean).join('\n');
    const to = d.leadTerminal || (disp.runId ? `run:${disp.runId}` : null);
    const sent = to && orcaJson('orchestration', 'send', '--to', to, '--type', 'escalation', '--priority', 'high', '--dispatch-id', w.dispatchId, ...(disp.taskId ? ['--task-id', disp.taskId] : []), '--subject', `Worker stuck: ${reason}`, '--body', body);
    d.watch[w.dispatchId] = { reason, at: NOW, lead: Boolean(sent) };
    told.push(`${w.dispatchId} (${who}): ${reason}; ${sent ? `told the lead (${to})` : 'could not reach the lead'}.`);
  }
  return told;
}
function quietFor(d) {
  let last = 0; const add = (t) => { if (Number.isFinite(t) && t > last) last = t; };
  add(d.active); add(d.keepGoing?.last);
  for (const f of ['RUN.md', 'PLAN.md']) { try { add(fs.statSync(path.join(PODS, f)).mtimeMs); } catch { /* not there */ } }
  add(Number(git(REPO, 'log', '-1', '--all', '--format=%ct')) * 1000);
  let ws = []; try {
    const raw = process.env.ORCA_PODS_PS ? fs.readFileSync(process.env.ORCA_PODS_PS, 'utf8') : runTool(ORCA, ['worktree', 'ps', '--json'], { encoding: 'utf8', timeout: 30000 }).stdout;
    ws = JSON.parse(raw).result?.worktrees || [];
  } catch { return 0; } // Orca isn't answering: don't start anyone
  const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
  const home = ws.find((w) => real(w.path) === real(REPO)); const mine = ws.filter((w) => w === home || (home && w.parentWorktreeId === home.worktreeId));
  for (const w of mine) { add(w.lastActivityAt); if ((w.agents || []).some((a) => WORKING_STATES.has(String(a.state || '').toLowerCase()))) return 0; }
  return last ? (NOW - last) / MIN : 0;
}
function summary(d) {
  const out = [`Agents (max ${d.limits.parallel} at once, ${d.limits.revise} revise rounds):`];
  for (const [name, a] of Object.entries(d.agents)) {
    const all = a.options.length ? a.options : [{ family: a.family }]; const o = all.every((x) => outReason(d, null, name, x)) ? outReason(d, null, name, all[0]) : null; const q = d.quota[name];
    out.push(`- ${name}: ${a.options.slice(0, a.primary).map((m) => `${m.tier} ${m.id}`).join(', ') || `${a.family}, its own model, light and normal work`}${o ? `  OUT (${o.reason}${o.until ? `, until ${clock(o.until)}` : ''})` : q ? `  ${q.used}% used` : ''}`);
  }
  const fams = new Set(Object.entries(d.agents).flatMap(([n, a]) => (a.options.length ? a.options : [{ family: a.family }]).filter((o) => !outReason(d, null, n, o)).map((o) => o.family)).filter((f) => f !== 'unknown'));
  out.push(`Families that can check each other now: ${[...fams].join(', ') || 'none'}${fams.size < 2 ? ' (SINGLE-FAMILY)' : ''}`);
  if (d.disk && Number.isFinite(d.disk.free)) out.push(lowDisk(d) || `Disk: ${gb(freeSpace(REPO))} free${d.disk.need ? `; a new worktree needs about ${gb(d.disk.need)}` : ''}.`);
  if (!d.orca) out.push('Orca orchestration is off: Settings → AI Capabilities → Orchestration.');
  return [...out, ...d.warnings.map((w) => `! ${w}`)].join('\n');
}

// Tests that existed before this work and were changed or removed since `base`. New tests and added lines are
// fine, unless the added line switches a test off.
const TEST_FILE = /(^|\/)(__tests__|__snapshots__|tests?|specs?|e2e|cypress)\/|[._-](test|spec)s?\.\w+$|(^|\/)test_[^/]+\.py$|(Test|Tests|Spec)\.(java|kt|cs|swift|php|scala)$/;
const SWITCHED_OFF = /^\+.*(\.(skip|only|todo)\b|^\+\s*(xit|xdescribe|xtest|fit|fdescribe)\(|@(Disabled|Ignore)\b|mark\.(skip|xfail)|\bt\.Skip)/m;
function changedTests(base, head) {
  const files = git(REPO, 'diff', '--numstat', '-z', '--no-renames', '--diff-filter=MD', base, head).split('\0').map((l) => l.split('\t')).filter((x) => x.length === 3 && TEST_FILE.test(x[2]) && !/\.mdx?$/i.test(x[2])).map((x) => x[2]);
  // One entry for each original line that is gone, or that switches a test off.
  return files.flatMap((file) => {
    const text = git(REPO, 'diff', '-U0', base, head, '--', file); const body = text.slice(Math.max(0, text.indexOf('\n@@'))).split('\n');
    const gone = body.filter((l) => (l.startsWith('-') && l.slice(1).trim()) || SWITCHED_OFF.test(l)); return (gone.length || !/^Binary files/m.test(text) ? gone : ['-binary']).map((line) => ({ file, line }));
  });
}
const filesOf = (list) => [...new Set(list.map((x) => x.file))];

// What to do about each reason. `out` says what stops being offered, and for how long.
const LATER = (m) => () => NOW + m * MIN;
const REASONS = {
  // Quota belongs to the account, not the model: a Cursor plan limit stops Grok as surely as GPT.
  quota: { out: () => ({}), until: LATER(60), do: 'Out of quota: the whole agent is out until it resets, whichever model it runs. Another agent continues.' },
  'rate-limit': { out: (w) => ({ family: w.family }), until: LATER(10), do: 'Busy for now. Another agent continues.' },
  auth: { out: () => ({}), do: 'Not signed in. Tell the user once; another agent continues. When it is fixed: back --agent.' },
  model: { out: (w) => (w.model ? { model: w.model } : {}), do: 'That model is not available. Use the next one.' },
  start: { out: (w, id) => ({ item: id }), do: 'It did not start. Another agent takes the item.' },
  crash: { out: (w, id) => ({ item: id }), do: 'It stopped. Once Orca shows that it has exited, another agent continues.' },
  stuck: { out: (w, id) => ({ item: id }), do: 'No progress. Look with worker-show and worker-read, then stop it. Start the next one only when Orca confirms the stop.' },
  context: { do: 'It ran out of room. Split what is left into smaller items, then give a fresh worker the first part.', again: true },
  environment: { do: 'Any model would fail here. Fix the cause first (package, permission, network, service), then retry.', again: true },
  spec: { do: 'The task was unclear or impossible. Fix the spec or ask the user, then retry.', again: true },
  refused: { do: 'It declined the task. Do not pass it to another model to get around that. Read the reason, then correct a misleading spec or ask the user.', stop: true },
};

function handoffLines(id, it, wt, base) {
  const out = [`TAKEOVER: ${id} was started by someone else. Continue it; don't start over.`];
  for (const w of it.work) out.push(`- ${w.role}: ${w.agent}${w.model ? ` ${w.model}` : ''}${w.unfinished ? ', unfinished' : ''}`);
  for (const f of it.failures.slice(-3)) out.push(`- stopped: ${f.agent}, ${f.reason}${f.note ? `: ${f.note}` : ''}`);
  const commits = base ? git(wt, 'log', '--oneline', '-10', `${base}..HEAD`) : '';
  const dirty = gitRaw(wt, '-c', 'core.quotePath=false', 'status', '--short').split('\n').filter((l) => l && !l.includes('.pods/crew.json'));
  out.push(`- where: ${wt}, branch ${git(wt, 'branch', '--show-current') || 'unknown'}`);
  if (commits) out.push(`- commits so far:\n${commits.split('\n').map((l) => `  ${l}`).join('\n')}`);
  if (dirty.length) out.push(`- not committed yet:\n${dirty.slice(0, 20).map((l) => `  ${l}`).join('\n')}${dirty.length > 20 ? `\n  and ${dirty.length - 20} more` : ''}`);
  if (!commits && !dirty.length) out.push('- nothing was saved; start from the spec.');
  out.push('First read that diff and run the checks. Keep what is right, fix what is wrong, then finish the rest.');
  return out;
}

// The command that runs the whole project's tests: --full-tests, a `FULL:` line in .pods/VERIFY.md, or the project's own files.
function fullSuite() {
  const given = (opt('--full-tests') || '').trim(); if (given && !given.startsWith('--')) return given;
  const read = (f) => { try { return fs.readFileSync(path.join(REPO, f), 'utf8'); } catch { return ''; } };
  const line = read('.pods/VERIFY.md').match(/^FULL:\s*`?([^`\n]+?)`?\s*$/m); if (line) return line[1];
  const is = (f) => fs.existsSync(path.join(REPO, f));
  let pkg = {}; try { pkg = JSON.parse(read('package.json') || '{}'); } catch {}
  const script = pkg.scripts?.test; if (script && !/no test specified/.test(script)) return is('pnpm-lock.yaml') ? 'pnpm test' : is('yarn.lock') ? 'yarn test' : is('bun.lockb') || is('bun.lock') ? 'bun run test' : 'npm test';
  if (is('Cargo.toml')) return 'cargo test';
  if (is('go.mod')) return 'go test ./...';
  if (/^test:/m.test(read('Makefile'))) return 'make test';
  if (is('pytest.ini') || /\[tool\.pytest/.test(read('pyproject.toml')) || (is('pyproject.toml') || is('setup.py')) && (is('tests') || is('test'))) return 'python -m pytest';
  if (is('composer.json') && JSON.parse(read('composer.json') || '{}').scripts?.test) return 'composer test';
  return '';
}
function runSuite(cmd) {
  const r = spawnSync(cmd, { cwd: REPO, shell: true, encoding: 'utf8', maxBuffer: 1e8, timeout: 45 * MIN, env: { ...process.env, CI: '1' } });
  const out = `${r.stdout || ''}${r.stderr || ''}`.trimEnd().split('\n');
  return { ok: r.status === 0, tail: out.slice(-30).join('\n'), why: r.error ? r.error.message : r.signal ? `stopped by ${r.signal}` : `exit code ${r.status}` };
}
// Files this work changed outside the paths it was given (`src/cart, lib/*.ts`). New test files never count.
function outOfScope(range, scope) {
  const parts = scope.split(/[\s,]+/).map((s) => s.replace(/^\.\//, '').replace(/\/+$/, '')).filter(Boolean); if (!parts.length) return [];
  const rx = parts.map((p) => new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\0').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\0/g, '.*')}(/|$)`));
  const lines = git(REPO, '-c', 'core.quotePath=false', 'diff', '--name-status', '--no-renames', range).split('\n').filter(Boolean).map((l) => l.split('\t'));
  return lines.filter(([s, f]) => f && !f.startsWith('.pods/') && !(s === 'A' && TEST_FILE.test(f)) && !rx.some((r) => r.test(f))).map(([s, f]) => `${f}${s === 'D' ? ' (deleted)' : ''}`);
}

function branchExists(name) { return Boolean(name && gitRun(REPO, 'show-ref', '--verify', '--quiet', `refs/heads/${name}`).ok); }
function defaultBranch(d) {
  const given = opt('--into');
  if (given) { if (!branchExists(given)) fail(`Target branch "${given}" does not exist locally.`); return given; }
  const remoteHead = git(REPO, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD');
  if (remoteHead) {
    const name = remoteHead.replace(/^origin\//, '');
    if (branchExists(name)) return name;
  }
  if (d.baseBranch && !d.baseBranch.startsWith('pods/') && branchExists(d.baseBranch)) return d.baseBranch;
  for (const name of ['main', 'master', 'production', 'trunk']) if (branchExists(name)) return name;
  fail('Could not detect the default/production branch. Pass --into <branch>.');
}
function fastItemAccepted(id, it) {
  if (it.selfChecked) return true;
  if (it.work.some((w) => w.role === 'verifier')) return true;
  const fastDir = path.join(PODS, 'fast');
  if (!fs.existsSync(fastDir)) return false;
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`^${esc}-report(?:-r(\\d+))?\\.md$`);
  const reports = fs.readdirSync(fastDir).map((f) => { const m = rx.exec(f); return m ? { file: f, round: Number(m[1] || 1) } : null; }).filter(Boolean).sort((a, b) => b.round - a.round);
  if (!reports.length) return false;
  return /^\s*VERDICT:\s*ACCEPT\b/mi.test(fs.readFileSync(path.join(fastDir, reports[0].file), 'utf8'));
}

const commands = {
  start() {
    const d = load({ fresh: true }); const branch = git(REPO, 'branch', '--show-current');
    if (branch && !branch.startsWith('pods/')) d.baseBranch = branch;
    if (d.branch !== undefined && d.branch !== branch) { d.items = {}; d.out = []; news = ''; } d.branch = branch;
    if (JSON_OUT) say(d); else say(summary(d)); end(d);
  },
  pick() { const d = load(); const id = need('--item'); const r = role(); end(d, printPick(d, id, r, gravity(item(d, id)))); },
  done() { const d = load(); const it = item(d, need('--item')); const w = maker(d); it.work.push({ role: role(), ...w, at: NOW }); delete it.unfinished; delete it.claimed; delete it.failedRole; say(`Recorded: ${w.agent}, ${w.family}.`); end(d); },
  check() {
    const d = load(); const id = need('--item'); if (!/^[\w.-]+$/.test(id)) fail('--item is a short name: letters, digits, dots and dashes.');
    const it = item(d, id); let g = gravity(it); const base = need('--base'); const since = opt('--since'); const criteria = need('--criteria'); const tests = opt('--tests') || 'none in this project; run the changed part yourself instead'; const project = opt('--project');
    for (const c of [base, since].filter(Boolean)) if (c.startsWith('-') || !git(REPO, 'rev-parse', '--verify', `${c}^{commit}`)) fail(`${c} isn't a commit here.`);
    const pathsOf = (statusLine) => statusLine.slice(3).split(' -> ').map((f) => f.replace(/^"/, ''));
    if (gitRaw(REPO, '-c', 'core.quotePath=false', 'status', '--porcelain').split('\n').some((l) => l && pathsOf(l).some((f) => !f.startsWith('.pods/')))) fail('Commit your work first: the checker looks at commits.');
    const head = git(REPO, 'rev-parse', 'HEAD'); if (head === git(REPO, 'rev-parse', `${since || base}^{commit}`)) fail(`Nothing was committed after ${since || base}.`);
    // Measured from the start of the work, also in a re-check: a fix can break a promise that held before it.
    const gone = changedTests(base, head); const rewritten = filesOf(gone); const given = (n) => { const v = (opt(n) || '').trim(); return v.startsWith('--') ? '' : v; }; const approved = given('--user-approved');
    const key = (x) => `${x.file}\n${x.line}`; const known = new Set(it.oldTests || []); const late = it.checks ? filesOf(gone.filter((x) => !known.has(key(x)))) : [];
    const listed = (files) => `${files.map((f) => `- ${f}`).join('\n')}\nThey say what already worked. See what you changed: git diff ${base} -- <file>\n`;
    // After the first check, a rewritten test serves the checker's finding, not the request. The maker's reason isn't enough then.
    if (late.length && !approved) fail(`Since the first check, this work changes or removes more of the tests that were there before it:\n${listed(late)}Put them back. A finding doesn't make an original test wrong. Find a fix that keeps both. If there is none, undo that fix, keep what worked, and finish with the finding as an open question to the user. Only if the user then says yes to changing the test, run this again with --user-approved "<what the user said>".`);
    const said = given('--tests-changed') || it.testsWhy || ''; const note = approved && `The user approved: ${approved}`;
    const why = [said, note && !said.includes(note) && note].filter(Boolean).join(' ');
    if (rewritten.length && !why) fail(`This work changes or removes tests that were there before it:\n${listed(rewritten)}Put them back, and fix the code so that they pass. Only if the user's request makes one wrong, run this again with --tests-changed "<test: the words of the request that make it wrong>", and tell the user at the end.`);
    it.oldTests = gone.map(key); it.testsWhy = why || undefined;
    const scope = given('--scope'); if (scope) it.scope = scope; const stray = it.scope ? outOfScope(`${base}..${head}`, it.scope) : [];
    const full = fullSuite();
    const touched = git(REPO, '-c', 'core.quotePath=false', 'diff', '--name-only', `${base}..${head}`).split('\n').filter((f) => f && !f.startsWith('.pods/'));
    const rules = rulesFor(REPO, touched); const ruleList = rules.map((r) => `- ${r.path}${r.via ? ` (from ${r.via})` : ''}`).join('\n');
    if (g === 'light') {
      const more = stray.length ? { gravity: 'normal', why: `it changes files outside its scope (${stray.slice(0, 3).join(', ')})` } : notLight([`${base}..${head}`]);
      if (!more) { it.selfChecked = true; say(`${id}: light, so no second agent. Finish if the project's checks pass, the diff keeps every rule in the project's instruction files${rules.length ? `:\n${ruleList}\n` : ' '}and you used the change yourself; otherwise fix that first. Tell the user: "checked by tests, not by a second agent"${rewritten.length ? `, and which original tests you changed and why: ${rewritten.join(', ')}` : ''}.`); end(d); }
      g = it.gravity = more.gravity; say(`Rated ${g}, not light: ${more.why}.`);
    }
    const w = maker(d); if (!it.work.some((x) => x.role === 'implementer' && x.agent === w.agent && x.model === w.model)) it.work.push({ role: 'implementer', ...w, lead: true, at: NOW });
    it.lead = true; const p = pick(d, id, 'verifier', g, Boolean(since)); if (p.nobody) { say(nobody(d, p)); end(d, 3); }
    it.checks = (it.checks || 0) + 1; const round = it.checks > 1 ? `-r${it.checks}` : ''; const spec = `.pods/fast/${id}-check${round}.md`; const report = `.pods/fast/${id}-report${round}.md`;
    const steps = since ? 12 : g === 'normal' ? 15 : 25; const last = Math.round(steps * 1.4);
    const depth = { normal: 'Read the diff, run the tests, then try the two or three ways it is most likely to break, beyond the criteria.',
      serious: 'Spend most of your effort trying to break it: odd input, wrong order, repeats, two at once, failures halfway, who may see or do what, and the code that calls it.' }; depth.critical = depth.serious;
    const diffRange = `${since || base}..${head}`;
    // Access rules fail at the one exit nobody tried: make the checker try every one.
    const access = /\b(private|visib\w*|hidden|hide|see|sees|seen|access|permission\w*|allowed|forbidden|who may|only (?:the )?\w+ (?:may|can)|leak\w*|tenant|role|owner|member)\b/i.test(criteria);
    const matched = skillsForDiff(REPO, diffRange, { role: 'verifier' });
    const slopLines = forChecker(REPO, diffRange, matched.skills, { from: since ? base : undefined });
    const hasCodeSkill = matched.skills.some((s) => s.category === 'code' || s.category === 'project');
    const text = [`[ORCA-PODS] ROLE: verifier  ITEM: ${id}  GRAVITY: ${g}  EFFORT: ${p.depth}  DOOR: ${g === 'critical' ? 'one-way' : 'two-way'}`,
      'Use the orca-pods-worker skill. One task, in scope, this session only. Change no product code: you may add tests and your report.', `REPORT: ${report}`, `TESTS: ${tests}`, ...(project && !project.startsWith('--') ? [`PROJECT: ${project}`] : []), ...(matched.skills.length ? ['SKILLS:', ...matched.skills.map((s) => `- ${s.name}: ${s.path}`)] : []), '',
      'Criteria, which are the source of truth:', criteria, '',
      ...(rules.length ? ['PROJECT RULES: the instruction files that bind this diff. They count as much as the criteria. Read each one before you judge; a nearer file wins over one higher up:', ruleList,
        'A change that breaks one of their rules is REVISE: quote the rule with its file:line. Where a rule and the criteria disagree, say so under UNPROVEN, as a question for the user.', ''] : []),
      ...(slopLines.length ? [...slopLines, ''] : []),
      ...(access && !since ? ['EVERY EXIT: the criteria say who may see or do what. Before your verdict, list every place in this code where that data leaves or shows: reads, lists, search, counts and stats, exports, feeds and digests, notifications, emails, webhooks and other outgoing calls, sync, caches, links and mentions, logs and errors. Find them in the code (search for words such as webhook, emit, send, notify, export, sync, digest, feed, cache, search, count), not only in the diff. Test each one as a user who must not see it, as one who must, and for the public case as before. Put the list in your report, each with its result. A leak is REVISE; an exit you did not test goes under UNPROVEN.', ''] : []),
      ...(hasCodeSkill ? [] : ['Judge the diff against principles.md in the orca-pods-worker skill too: a clear breach is REVISE.', '']),
      since ? `This is a re-check. Look at: git diff ${since}..${head}. Are the findings in the previous report (.pods/fast/${id}-report${it.checks > 2 ? `-r${it.checks - 1}` : ''}.md) really fixed, and did the fixes break anything that worked? Only those two${rewritten.length ? ', and the original tests below,' : ''} can block now. Anything else you notice goes under MINOR.` : `Look at: git diff ${base}..${head}`,
      '', stray.length ? `OUT OF SCOPE: this work may change only ${it.scope}, but it also changes:\n${stray.map((f) => `- ${f}`).join('\n')}\nFor each, ask whether the criteria need it. A change to another feature that they don't need is REVISE: undo it.` : `Every changed file must serve the criteria${it.scope ? ` (scope: ${it.scope})` : ''}. A change to another feature that they don't need is REVISE: undo it.`,
      full ? `FULL SUITE: ${full}. Run it once, at the end. A test that fails here and passes at ${base.slice(0, 12)} means this work broke something else: REVISE.` : 'FULL SUITE: none found. Run the checks for the code that calls what changed.',
      ...(rewritten.length ? ['', `ORIGINAL TESTS CHANGED: ${rewritten.join(', ')}`, `The maker says: ${why}`, `Judge this first, and don't take the maker's word for it. Compare: git diff ${base}..${head} -- <file>. What the old test proved must still work for the user, unless the criteria clearly ask for the opposite. A test that was only moved, or that checks the same thing in a new way, is fine. Anything else is REVISE, also when the new behavior fixes another finding.`, 'Do not ask for a fix that would break what an original test proves. If a finding cannot be fixed without that, put it under UNPROVEN as a question for the user.', ''] : []),
      since ? '' : depth[g], since ? '' : 'If behavior changed and one command gets you there (a page, request or CLI, or what .pods/VERIFY.md says), also use it the way a user would.',
      'Do not start simulators, emulators, devices or app builds, unless .pods/VERIFY.md gives the command. Trying the app there is not your job, whatever the project says about releases: write it down as not run.', 'Start with the diff. Open other files only to settle a question, and do several reads or commands in one step. Stop when the criteria and these attempts are settled.',
      `Plan for about ${steps} steps. At step ${last} at the latest, stop and write the report: what isn't settled goes under UNPROVEN. Waiting counts as a step, so give a slow command a long timeout and wait once, instead of looking again every second. Open a skill only if the project requires it for a review.`,
      'Commit only tests that pass. Everything else you write (report, logs, evidence, tests that show a problem) goes in .pods/fast/ and nowhere else, uncommitted.',
      ...p.flags.filter((f) => /FAMILY|MAKER|BELOW/.test(f)).map((f) => `Note: ${f}`), '',
      'VERDICT: ACCEPT | REVISE | REJECT, then each finding with file:line, how to reproduce it and the output you got. What you only suspect goes under UNPROVEN.',
      'REVISE only for what breaks a criterion or harms a user in a situation that can really happen. Faults that need a library or the system itself to misbehave in a rare way go under MINOR, and do not block.', ''].join('\n');
    const fast = path.join(PODS, 'fast'); fs.mkdirSync(fast, { recursive: true }); fs.writeFileSync(path.join(fast, '.gitignore'), '*\n'); fs.writeFileSync(path.join(REPO, spec), text);
    say([`Checker: ${p.agent} (${p.family}, ${p.tier})`, `${ORCA} orchestration worker-start --worktree current --spec-file ${spec} --task-title "Check ${id}" --agent ${p.agent}${p.model ? ` --model ${p.model}` : ''}${p.effort ? ` --effort ${p.effort}` : ''}`, ...p.flags.filter((f) => !f.startsWith('LOW-DISK')).map((f) => `  ${f}`), `Its report: ${report}`,
      `Then wait for the verdict and read it before you finish. Orca wakes you when you end your turn. Started as one command, with no next turn (codex exec, agy -p, claude -p)? Don't end it: run ${ORCA} orchestration check --wait --timeout-ms 1800000 until the report is there.`].join('\n'));
    end(d);
  },
  revise() {
    const d = load(); const id = need('--item'); const it = item(d, id); it.revisions++;
    if (it.revisions > d.limits.revise) { say(`${id}: ${it.revisions} rounds, over the limit of ${d.limits.revise}. Stop and ask the user, with the findings.`); end(d, 3); }
    if (it.lead) { say(`${id}: round ${it.revisions}. Fix the findings at their cause, commit, then run check again with --since ${git(REPO, 'rev-parse', '--short', 'HEAD')}.`); end(d); }
    say(`${id}: round ${it.revisions}. Next implementer:`); end(d, printPick(d, id, 'implementer', gravity(it)));
  },
  failed() {
    const d = load({ freshQuota: true }); const id = need('--item'); const it = item(d, id); const r = role(); const w = maker(d); const why = need('--reason'); const rule = REASONS[why];
    if (!rule) fail(`--reason is one of: ${Object.keys(REASONS).join(', ')}. Work that a checker rejected is "revise".`);
    it.failures.push({ role: r, ...w, reason: why, note: opt('--note') || '', at: NOW });
    delete it.claimed; if (!rule.stop) it.failedRole = r;
    if (has('--unfinished')) { it.work.push({ role: r, ...w, at: NOW, unfinished: true }); it.unfinished = true; }
    if (rule.out) {
      const u = opt('--until'); const given = u && (/^\d+$/.test(u) ? NOW + u * MIN : Date.parse(u)); if (u && !given) fail('--until is an ISO time or a number of minutes.');
      const known = ['quota'].includes(why) ? d.quota[w.agent]?.until : null;
      d.out.push({ agent: w.agent, ...rule.out(w, id), reason: why, until: given || known || rule.until?.() || null });
      const broke = new Set(Object.entries(d.items).filter(([, x]) => x.failures.some((f) => f.agent === w.agent && ['start', 'crash', 'stuck'].includes(f.reason))).map(([k]) => k));
      if (rule.out(w, id).item && broke.size >= 2) { d.out.push({ agent: w.agent, reason: `${why} on ${broke.size} items`, until: null }); say(`${w.agent} failed on ${broke.size} items, so it is out for this run.`); }
    }
    say(rule.do);
    const starts = it.failures.filter((f) => ['start', 'crash', 'stuck', 'model'].includes(f.reason)).length;
    if (starts >= 3) { say(`${id} has failed ${starts} times. Orca stops retries after three failed starts: ask the user before you go on.`); end(d, 3); }
    if (rule.stop) end(d, 3);
    const g = gravity(it); if (rule.again) say('Then:'); else say('Next:');
    const code = printPick(d, id, r, g); if (it.unfinished && !code) say(`Unfinished work exists: run "claim --item ${id} --role ${r}" or put "handoff --item ${id}" in its spec.`); end(d, code);
  },
  claim() {
    const d = load({ freshQuota: true }); const id = need('--item'); const it = item(d, id); const r = opt('--role') || it.failedRole || need('--role');
    if (!ROLES[r]) fail(`--role is one of: ${Object.keys(ROLES).join(', ')}.`);
    const p = pick(d, id, r, gravity(it));
    if (p.nobody) { if (JSON_OUT) say({ nobody: true, message: nobody(d, p) }); else say(nobody(d, p)); end(d, 3); }
    const wt = path.resolve(opt('--worktree') || REPO); const base = opt('--base'); const spec = opt('--spec');
    const takeover = handoffLines(id, it, wt, base);
    let outSpec = null;
    if (spec) {
      const src = path.resolve(REPO, spec); if (!fs.existsSync(src)) fail(`Spec not found: ${spec}`);
      const dir = path.join(PODS, 'takeover'); fs.mkdirSync(dir, { recursive: true });
      outSpec = path.join('.pods', 'takeover', `${id}-${r}.md`);
      fs.writeFileSync(path.join(REPO, outSpec), `${fs.readFileSync(src, 'utf8').trimEnd()}\n\n${takeover.join('\n')}\n`);
    }
    it.claimed = { role: r, agent: p.agent, model: p.model, at: NOW }; delete it.failedRole;
    if (JSON_OUT) { say({ ...p, item: id, role: r, worktree: wt, spec: outSpec, takeover: takeover.join('\n') }); end(d); }
    say(`Claimed ${id} (${r}) with ${launch(p)}`);
    for (const f of p.flags) say(`  ${f}`);
    if (outSpec) say(`${ORCA} orchestration worker-start --worktree ${wt === REPO ? 'current' : wt} --spec-file ${outSpec} --task-title "Takeover ${id}" --agent ${p.agent}${p.model ? ` --model ${p.model}` : ''}${p.effort ? ` --effort ${p.effort}` : ''}`);
    else say(takeover.join('\n'));
    end(d);
  },
  merge() {
    const d = load(); const branch = opt('--branch') || git(REPO, 'branch', '--show-current');
    if (!branch || !branch.startsWith('pods/')) fail('Not on a pods/* branch. Switch to the pods/<slug> branch (or pass --branch pods/<slug>) before merging.');
    if (!branchExists(branch)) fail(`Branch "${branch}" does not exist locally.`);
    const target = defaultBranch(d);
    if (target === branch) fail('Target branch cannot be the pods branch itself.');
    const pathsOf = (statusLine) => statusLine.slice(3).split(' -> ').map((f) => f.replace(/^"/, ''));
    const dirty = gitRaw(REPO, '-c', 'core.quotePath=false', 'status', '--porcelain').split('\n').filter((l) => l && pathsOf(l).some((f) => !f.startsWith('.pods/')));
    if (dirty.length) fail(`Commit or clean all changes before merging into ${target}.`);
    const blockers = [];
    const reportPath = path.join(PODS, 'report.json');
    if (fs.existsSync(reportPath)) {
      let r; try { r = JSON.parse(fs.readFileSync(reportPath, 'utf8')); } catch (e) { fail(`.pods/report.json isn't valid JSON: ${e.message}`); }
      if (r.verify?.status !== 'pass' || !r.verify?.output) blockers.push('Final checks did not pass');
      if (!Array.isArray(r.items) || !r.items.length) blockers.push('No verified items in .pods/report.json');
      for (const t of r.items || []) {
        if (t.verdict !== 'ACCEPT') blockers.push(`${t.id} verdict is ${t.verdict || 'missing'}`);
        if (t.door === 'one-way' && t.approved !== true) blockers.push(`${t.id} is an unapproved one-way door`);
      }
      for (const p of r.pipeline || []) if (p.status === 'not-done') blockers.push(`Mandatory pipeline step not done: ${p.step}`);
    } else {
      const entries = Object.entries(d.items || {});
      if (!entries.length) blockers.push('No verified items recorded for this run. Run crew.mjs check first.');
      for (const [id, it] of entries) {
        if (it.unfinished || (it.failedRole && !it.claimed)) blockers.push(`${id} has unfinished or unclaimed failed work`);
        else if (!fastItemAccepted(id, it)) blockers.push(`${id} has no ACCEPT verdict yet`);
      }
    }
    const full = fullSuite(); const allowed = (opt('--user-approved') || '').trim();
    if (full && !blockers.length) {
      const head = git(REPO, 'rev-parse', '--short', 'HEAD'); const r = runSuite(full);
      d.fullSuite = { cmd: full, head, ok: r.ok, at: NOW };
      if (!r.ok && !allowed) blockers.push(`The whole test suite fails on ${branch} (${full}, ${r.why}). Fix what broke, without touching the tests that were there before. Only if the user says to merge anyway, run this again with --user-approved "<what the user said>". Last lines:\n${r.tail}`);
      else if (!r.ok) d.fullSuite.approved = allowed;
    } else if (!full) d.fullSuite = { cmd: null, at: NOW };
    if (blockers.length) { save(d); fail(`Refusing to merge ${branch} into ${target} until all checks and verdicts pass:\n${blockers.map((b) => `- ${b}`).join('\n')}`, 3); }
    const sw = gitRun(REPO, 'checkout', target);
    if (!sw.ok) fail(`Could not switch to ${target}: ${sw.err}`);
    const mg = gitRun(REPO, 'merge', '--no-ff', branch, '-m', `Merge ${branch} into ${target}`);
    if (!mg.ok) {
      gitRun(REPO, 'merge', '--abort'); gitRun(REPO, 'checkout', branch);
      fail(`Merge conflict merging ${branch} into ${target}. Aborted and returned to ${branch}; resolve conflicts or ask the user.`, 3);
    }
    const sha = git(REPO, 'rev-parse', '--short', 'HEAD');
    const del = has('--keep-branch') ? { ok: false } : gitRun(REPO, 'branch', '-d', branch);
    d.branch = target; d.merged = { from: branch, into: target, sha, deleted: del.ok, fullSuite: d.fullSuite, at: NOW };
    const stopped = dropKeepGoing(d); if (stopped) d.merged.keepGoingOff = true;
    if (JSON_OUT) say(d.merged);
    else say(`Merged ${branch} into ${target} (${sha})${del.ok ? ` and deleted ${branch}` : ''}. ${full ? `Whole test suite: ${d.fullSuite.ok ? 'passed' : `FAILED, merged because the user said: ${allowed}`} (${full}).` : 'No whole test suite found: tell the user nothing ran the rest of the project.'}${stopped ? ' Keep going is off.' : ''} (Not pushed to remote.)`);
    end(d, 0);
  },
  adopt() {
    const d = load(); const id = need('--item'); const it = item(d, id); const found = new Map();
    const by = opt('--by'); const range = opt('--range');
    if (by) found.set(d.agents[by]?.family || familyOf(by), by);
    else if (range) {
      const log = git(REPO, 'log', '--format=%an <%ae>%x1f%(trailers:key=Co-authored-by,valueonly)%x1f%s%x1e', range); if (!log) fail(`No commits in ${range}.`);
      for (const c of log.split('\x1e').map((x) => x.trim()).filter(Boolean)) {
        const text = c.split('\x1f').slice(0, 2).join(' '); const f = /copilot/i.test(text) ? 'unknown' : /jules|antigravity/i.test(text) ? 'google' : familyOf(text); found.set(f, f === 'unknown' ? 'not stated' : f);
      }
    } else found.set('unknown', 'not stated');
    for (const [family, agent] of found) it.work.push({ role: 'outside', agent, model: null, family, tier: null, at: NOW });
    say(`${id}: existing work by ${[...found.keys()].join(', ')}. Treat it as a claim, not as done: check it like any other item.`); say('Next:'); end(d, printPick(d, id, 'verifier', gravity(it)));
  },
  handoff() {
    const d = load(); const id = need('--item'); const it = item(d, id); const wt = path.resolve(opt('--worktree') || REPO); const base = opt('--base');
    for (const line of handoffLines(id, it, wt, base)) say(line); end(d);
  },
  status() {
    const d = load({ freshQuota: true }); if (JSON_OUT) { say(d); end(d); } say(summary(d)); say('Items:');
    const unclaimed = [];
    for (const [id, it] of Object.entries(d.items)) {
      say(`- ${id} (${it.gravity || 'not rated'}): ${it.work.map((w) => `${w.role} ${w.agent}${w.unfinished ? ' (unfinished)' : ''}`).join(', ') || 'nothing done yet'}${it.revisions ? `; ${it.revisions} revise rounds` : ''}${it.failures.length ? `; failed: ${it.failures.map((f) => `${f.agent} ${f.reason}`).join(', ')}` : ''}${it.claimed ? `; claimed by ${it.claimed.agent}` : ''}`);
      if (it.failedRole && !it.claimed) unclaimed.push([id, it]);
    }
    if (!Object.keys(d.items).length) say('- none yet');
    if (unclaimed.length) {
      say('Unclaimed failed items (ready to claim by an agent with available tokens):');
      for (const [id, it] of unclaimed) {
        const p = pick(d, id, it.failedRole, it.gravity || 'normal');
        say(`- ${id} (${it.failedRole}): ${p.nobody ? nobody(d, p) : `claim with ${launch(p)} -> crew.mjs claim --item ${id} --role ${it.failedRole}`}`);
      }
    }
    const kg = d.keepGoing; if (kg?.id) say(`Keep going: on (${kg.id}, ${kg.agent}${kg.model ? ` ${kg.model}` : ''}, ${kg.takeovers || 0} takeovers)`); end(d);
  },
  'keep-going'() {
    if (args.includes('check') && !fs.existsSync(FILE)) { const n = dropOrphanKeepGoing(); console.log(n ? `The run's folder is gone: keep going removed itself.` : 'The run\'s folder is gone.'); process.exit(1); }
    const d = load({ freshQuota: true }); const kg = d.keepGoing; const sub = args.find((a) => ['on', 'off', 'check'].includes(a));
    const orca = (...a) => {
      const r = runTool(ORCA, a, { encoding: 'utf8', timeout: 60000 }); let j = {}; try { j = JSON.parse(r.stdout); } catch { /* plain text */ }
      return { ok: r.status === 0 && j.ok !== false, j, text: j.error?.message || `${r.stdout || ''}${r.stderr || ''}`.trim() };
    };
    const argsFor = (p) => { const extra = (LEAD_FLAGS[p.agent] || (() => []))(p); return ['--provider', p.agent, ...(extra.length ? [`--extra-agent-args=${extra.join(' ')}`] : [])]; };
    if (sub === 'off') {
      if (kg?.id) { const r = orca('automations', 'remove', '--id', kg.id, '--json'); if (!r.ok) { say(`Orca couldn't remove the keep-going automation ${kg.id}${r.text ? ` (${r.text.split('\n')[0]})` : ''}. Remove it in Orca's automations, then run this again.`); end(d, 1); } }
      delete d.keepGoing; say(kg?.id ? 'Keep going is off: its automation is removed.' : 'Keep going was off.'); end(d);
    }
    const lead = pick(d, '(lead)', 'lead', 'serious');
    if (sub === 'on') {
      if (kg?.id) { say(`Keep going is already on (${kg.id}).`); end(d); }
      if (lead.nobody) { say('Keep going is off: no agent can lead now.'); end(d); }
      const precheck = [process.execPath, fileURLToPath(import.meta.url), 'keep-going', 'check', '--dir', REPO].map((x) => JSON.stringify(x)).join(' ');
      const r = orca('automations', 'create', '--name', `pods keep going: ${path.basename(REPO)}`, '--trigger', '*/2 * * * *', '--workspace', `path:${REPO}`,
        ...argsFor(lead), '--precheck', precheck, '--precheck-timeout', '300', '--fresh-session', '--prompt', TAKEOVER, '--json');
      const id = r.j?.result?.automation?.id || r.j?.result?.id || r.j?.id;
      if (!r.ok || !id) { say(`Keep going is off: Orca couldn't create the automation${r.text ? ` (${r.text.split('\n')[0]})` : ''}. Say so in the report.`); end(d); }
      d.keepGoing = { id, agent: lead.agent, model: lead.model, effort: lead.effort, takeovers: 0, at: NOW };
      say(`Keep going is on (${id}): if this run goes quiet for ${QUIET} minutes, Orca starts ${lead.agent}${lead.model ? ` ${lead.model}` : ''} as the new lead. Turn it off at the end: crew.mjs keep-going off.`); end(d);
    }
    if (sub !== 'check') fail('Use: keep-going on, off or check.');
    // The precheck. Exit 0 starts the takeover; anything else waits for the next tick. Stuck workers first.
    for (const t of watchWorkers(d)) say(`Stuck worker ${t}`);
    const quiet = quietFor(d);
    if (kg?.id && d.merged) { say(dropKeepGoing(d) ? 'The run is merged: keep going removed itself.' : 'The run is merged.'); end(d, 1); }
    if (!kg?.id || quiet < QUIET) { say(kg?.id ? `Not quiet: last activity ${Math.round(quiet)} min ago.` : 'Keep going is off.'); end(d, 1); }
    if (kg.takeovers >= 5) { say('Five takeovers already: waiting for the user.'); end(d, 1); }
    if (lead.nobody) { say(nobody(d, lead)); end(d, 1); }
    if (lead.agent !== kg.agent || lead.model !== kg.model) {
      // The lead it would start is out: switch the automation now, and start on the next tick.
      const r = orca('automations', 'edit', '--id', kg.id, ...argsFor(lead), '--json');
      if (!r.ok) {
        d.out.push({ agent: lead.agent, reason: 'keep going: Orca refused it as lead', until: NOW + 60 * MIN });
        say(`Orca couldn't switch the next lead to ${lead.agent}${r.text ? ` (${r.text.split('\n')[0]})` : ''}; the next tick tries another agent.`); end(d, 1);
      }
      Object.assign(kg, { agent: lead.agent, model: lead.model, effort: lead.effort }); say(`Switched the next lead to ${lead.agent}${lead.model ? ` ${lead.model}` : ''}.`); end(d, 1);
    }
    kg.takeovers++; kg.last = NOW; say(`Quiet for ${Math.round(quiet)} min: ${lead.agent} takes over.`); end(d, 0);
  },
  watch() { const d = load(); const t = watchWorkers(d); say(t.length ? t.map((x) => `Stuck worker ${x}`).join('\n') : 'No stuck workers.'); end(d); },
  back() { const d = load({ fresh: true }); const a = need('--agent'); d.out = d.out.filter((o) => o.agent !== a); delete d.quota[a]?.until; say(`${a} is back.`); end(d); },
};
if (!Object.hasOwn(commands, command || '')) fail(`Use one of: ${Object.keys(commands).join(', ')}. See the top of this file.`);
commands[command]();
