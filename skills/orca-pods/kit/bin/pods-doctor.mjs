#!/usr/bin/env node
// orca-pods doctor — which agent CLIs are available, which model family each runs,
// and whether orca-pods is installed for them.
// Usage: node pods-doctor.mjs [--json] [--home <dir>]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { AGENTS, SKILLS, MARK_START, orcaAgents, ORCA } from './agents.mjs';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const JSON_OUT = args.includes('--json');
const HOME = path.resolve(opt('--home') || os.homedir());
const IS_WIN = process.platform === 'win32';
const H = (rel) => path.join(HOME, ...rel.split('/'));
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };

function onPath(cmd) {
  const r = IS_WIN
    ? spawnSync('where', [cmd], { encoding: 'utf8' })
    : spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim().length > 0;
}
function run(cmd, cmdArgs, timeout = 8000) {
  const r = spawnSync(cmd, cmdArgs, { encoding: 'utf8', timeout, shell: IS_WIN });
  return { ok: r.status === 0, stdout: r.stdout || '', out: `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n')[0] || '' };
}
const hasSkills = (rel) => SKILLS.every((s) => fs.existsSync(path.join(H(rel), s, 'SKILL.md')));

// Model family from a model id or "provider/model" string.
export function familyOf(id = '') {
  const s = id.toLowerCase();
  if (/anthropic|claude|opus|sonnet|haiku|fable/.test(s)) return 'anthropic';
  if (/openai|gpt|codex|\bo\d/.test(s)) return 'openai';
  if (/google|gemini/.test(s)) return 'google';
  if (/xai|grok/.test(s)) return 'xai';
  if (/composer|cursor/.test(s)) return 'cursor';
  const other = s.match(/deepseek|qwen|glm|kimi|mistral|llama|minimax/);
  return other ? other[0] : 'unknown';
}

// Which tier a listed model suits. Known model lines first, then the provider's own description.
export function tierOf(id, desc = '') {
  const s = id.toLowerCase();
  if (/orchestrator/.test(s)) return null; // runs its own team
  // From each vendor's own model guidance, December 2026 (README §6).
  if (/fable|carbon|astra/.test(s)) return 'top';
  if (/opus|neon|\bsol\b/.test(s)) return 'strong';
  if (/sonnet|hydrogen|terra/.test(s)) return 'fast';
  if (/haiku|luna/.test(s)) return 'cheap';
  if (/affordable|easier|simpler|quick/i.test(desc)) return 'cheap';
  if (/balanced|everyday/i.test(desc)) return 'fast';
  if (/most capable|frontier|complex|toughest/i.test(desc)) return 'strong';
  return null;
}
const version = (id) => (id.match(/\d+/g) || []).slice(0, 2).map(Number);
const newer = (a, b) => { const x = version(a.id), y = version(b.id); return (y[0] || 0) - (x[0] || 0) || (y[1] || 0) - (x[1] || 0); };

function modelsOf(name) {
  const r = run(ORCA, ['agent', 'models', '--agent', name, '--json'], 60000);
  try {
    const j = JSON.parse(r.stdout);
    return j.ok ? j.result.models.map((m) => ({ id: m.id, description: m.description || m.label || '', efforts: (m.efforts || []).map((e) => e.value) })) : [];
  } catch { return []; }
}
// Pinned IDs win; otherwise the newest listed model of each tier, from the agent's own family.
function tiersOf(name, choices, pins = {}) {
  const home = { claude: 'anthropic', codex: 'openai', antigravity: 'google' }[name];
  const out = {};
  for (const tier of ['cheap', 'fast', 'strong', 'top']) {
    const listed = choices.filter((m) => tierOf(m.id, m.description) === tier && (!home || familyOf(m.id) === home)).sort(newer);
    const id = pins[tier] || listed[0]?.id;
    if (id) out[tier] = { id, family: familyOf(id) === 'unknown' && home ? home : familyOf(id), efforts: choices.find((m) => m.id === id)?.efforts || [], pinned: Boolean(pins[tier]), ...(/luna/i.test(id) ? { minEffort: 'high' } : {}) }; // OpenAI suggests High for Luna
  }
  return out;
}

function opencodeModel() {
  for (const rel of ['.config/opencode/opencode.json', '.config/opencode/opencode.jsonc', '.config/opencode/config.json']) {
    const txt = read(H(rel)).replace(/^\s*\/\/.*$/gm, '');
    if (!txt) continue;
    try { const j = JSON.parse(txt); if (j.model) return j.model; } catch { /* jsonc with trailing commas etc. */ }
    const m = txt.match(/"model"\s*:\s*"([^"]+)"/);
    if (m) return m[1];
  }
  return '';
}

const SETUP_HINT = `Run: node "${H('.agents/skills/orca-pods/kit/install.mjs')}"`;
const warnings = [];
const report = { platform: process.platform, node: process.version, home: HOME, available: {}, families: {}, tiers: {}, modelChoices: {}, agents: {}, orca: {}, warnings };
if (Number(process.versions.node.split('.')[0]) < 18) warnings.push(`Node ${process.version} is old; use Node 18+.`);

let models = {};
const modelsFile = H('.orca-pods/models.json');
try { models = JSON.parse(read(modelsFile)); report.models = models; } catch {
  warnings.push(fs.existsSync(modelsFile) ? `${modelsFile} isn't valid JSON. Fix it, then run the doctor again.` : `Setup hasn't run yet (no ${modelsFile}), so defaults apply. ${SETUP_HINT}`);
}

report.orca.cli = onPath(ORCA);
const inOrca = report.orca.cli ? orcaAgents() : null;
if (inOrca) report.otherAgents = inOrca.filter((id) => !AGENTS[id]);

for (const [name, a] of Object.entries(AGENTS)) {
  const onShell = onPath(a.bin);
  const installed = inOrca ? inOrca.includes(name) : onShell;
  if (a.legacy && !installed) continue;
  const skillsVia = [a.skills, ...a.readsSkills].find(hasSkills) || null;
  let rules;
  if (a.rulesMode === 'none') rules = 'n/a (task header carries protocol)';
  else if (read(H(a.rules)).includes(MARK_START)) rules = 'yes';
  else if (a.rulesMode === 'fallback' && !fs.existsSync(H(a.rules)) && read(H(a.fallbackRules)).includes(MARK_START)) rules = `yes (via ~/${a.fallbackRules})`;
  else rules = 'no';

  let family;
  if (name === 'claude') family = 'anthropic';
  else if (name === 'codex') family = 'openai';
  else if (name === 'gemini' || name === 'antigravity') family = 'google';
  else if (name === 'opencode') { const m = opencodeModel(); family = familyOf(m); report.agents.opencodeModel = m || '(not set in opencode.json)'; }
  else family = 'chosen per launch via models.json cursor tiers';

  report.agents[name] = { installed, version: !installed ? '' : onShell ? run(a.bin, ['--version']).out : 'installed (found by Orca)', skills: skillsVia ? `yes (~/${skillsVia})` : 'no', rules, family };
  report.available[name] = installed;
  if (installed) report.families[name] = family;
  if (installed && inOrca && ['claude', 'codex', 'antigravity', 'cursor'].includes(name)) {
    const choices = modelsOf(name);
    report.modelChoices[name] = choices;
    report.tiers[name] = tiersOf(name, choices, models[name]);
    if (!choices.length) warnings.push(`${name}: Orca returned no model list, so it only gets light and normal work unless you pin models in models.json.`);
    else if (!report.tiers[name].strong && !report.tiers[name].top) warnings.push(`${name}: no model rated strong is listed, so it won't get planning, checking or serious work. Pin one in models.json if you have it.`);
  }
  if (installed && !skillsVia) warnings.push(`${name}: orca-pods skills not found. Run in your normal terminal: npx skills add ronhedwigzape/orca-pods -g -y`);
  if (installed && rules === 'no') warnings.push(`${name}: rules block missing in ~/${a.rules}. ${SETUP_HINT}`);
}

if (report.available.opencode && report.families.opencode === 'unknown') {
  warnings.push('opencode: couldn\'t tell its model family from opencode.json; so it never counts as a cross-family checker. Set "model" in ~/.config/opencode/opencode.json(c).');
}
if (process.env.CLAUDE_CODE_EFFORT_LEVEL) {
  warnings.push(`CLAUDE_CODE_EFFORT_LEVEL=${process.env.CLAUDE_CODE_EFFORT_LEVEL} is set and overrides per-task effort. Remove it.`);
}

if (report.orca.cli) {
  const s = run(ORCA, ['status', '--json']);
  report.orca.status = s.ok ? 'ok' : `failed: ${s.out}`;
  if (!s.ok) warnings.push('`orca status --json` failed: open Orca and try again.');
  report.orca.orchestration = /^name: orchestration/m.test(run(ORCA, ['skills', 'get', 'orchestration'], 20000).stdout);
  if (!report.orca.orchestration) warnings.push('Orca\'s orchestration guide is not available: turn on Settings → AI Capabilities → Orchestration (Experimental on older builds), or update Orca.');
} else warnings.push('`orca` CLI not on PATH in this shell — run the doctor from a terminal inside Orca.');

// Update notice: ask the installed skill's own checker (once-a-day cache, silent offline).
{
  const rel = Object.values(AGENTS).flatMap((a) => [a.skills, ...a.readsSkills]).find((r) => fs.existsSync(path.join(H(r), 'orca-pods', 'scripts', 'check-update.mjs')));
  if (rel) {
    const r = spawnSync(process.execPath, [path.join(H(rel), 'orca-pods', 'scripts', 'check-update.mjs'), '--json'], { encoding: 'utf8', timeout: 10000 });
    try { report.update = JSON.parse(r.stdout); } catch { /* offline */ }
  }
  let state = {};
  try { state = JSON.parse(read(H('.orca-pods/state.json')) || '{}'); } catch { /* none */ }
  report.autoUpdate = state.autoUpdate || null;
  if (report.update?.update) warnings.push(`Orca Pods v${report.update.latest} is available (you have v${report.update.installed}). ${SETUP_HINT}`);
}

const fams = new Set(Object.values(report.families).filter((f) => !f.startsWith('chosen') && f !== 'unknown'));
for (const t of Object.values(report.tiers)) for (const m of Object.values(t)) if (m.family !== 'unknown') fams.add(m.family);
const count = Object.values(report.available).filter(Boolean).length;
report.mode = count === 0 ? 'none' : fams.size >= 2 ? 'multi-family' : 'single-family';

if (JSON_OUT) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`orca-pods doctor — ${report.platform}, Node ${report.node}`);
  for (const [n, c] of Object.entries(report.agents)) {
    if (typeof c !== 'object') continue;
    console.log(`  ${c.installed ? '✔' : '✘'} ${n.padEnd(11)} ${(c.installed ? c.version : 'not installed').padEnd(26)} family:${c.installed ? c.family : '-'}  skills:${c.skills}  rules:${c.rules}`);
  }
  console.log(`  orca CLI: ${report.orca.cli ? 'found' : 'not found'}${report.orca.status ? `  status: ${report.orca.status}` : ''}`);
  console.log(`  orchestration skill: ${report.orca.orchestration ? 'available' : 'not available'}`);
  console.log(`  mode: ${report.mode}`);
  if (report.update?.installed) console.log(`  version: ${report.update.installed}${report.update.update ? `  →  v${report.update.latest} available` : report.update.latest ? '  (up to date)' : ''}   auto-update: ${report.autoUpdate ? `on (${report.autoUpdate.schedule})` : 'off'}`);
  if (Object.keys(report.tiers).length) console.log('\nModels pods will use:');
  for (const [n, t] of Object.entries(report.tiers)) console.log(`  ${n.padEnd(11)} ${['cheap', 'fast', 'strong', 'top'].map((k) => `${k}: ${t[k]?.id || '-'}${t[k]?.pinned ? ' (pinned)' : ''}`).join('   ')}`);
  if (warnings.length) { console.log('\nWarnings:'); warnings.forEach((w) => console.log(`  - ${w}`)); }
}
process.exit(count === 0 ? 2 : 0);
