#!/usr/bin/env node
// orca-pods doctor — which agent CLIs are available, which model family each runs,
// and whether orca-pods is installed for them.
// Usage: node pods-doctor.mjs [--json] [--home <dir>]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { AGENTS, SKILLS, MARK_START } from './agents.mjs';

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
  return { ok: r.status === 0, out: `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n')[0] || '' };
}
const hasSkills = (rel) => SKILLS.every((s) => fs.existsSync(path.join(H(rel), s, 'SKILL.md')));

// Model family from a model id or "provider/model" string.
export function familyOf(id = '') {
  const s = id.toLowerCase();
  if (/anthropic|claude|opus|sonnet|haiku/.test(s)) return 'anthropic';
  if (/openai|gpt|codex|\bo\d/.test(s)) return 'openai';
  if (/google|gemini/.test(s)) return 'google';
  if (/xai|grok/.test(s)) return 'xai';
  if (/composer|cursor/.test(s)) return 'cursor';
  return s ? 'other' : 'unknown';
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

const warnings = [];
const report = { platform: process.platform, node: process.version, home: HOME, available: {}, families: {}, agents: {}, orca: {}, warnings };
if (Number(process.versions.node.split('.')[0]) < 18) warnings.push(`Node ${process.version} is old; use Node 18+.`);

let models = {};
const modelsFile = H('.orca-pods/models.json');
try { models = JSON.parse(read(modelsFile)); report.models = models; } catch {
  warnings.push(`${modelsFile} missing or invalid — run the installer.`);
}

for (const [name, a] of Object.entries(AGENTS)) {
  const installed = onPath(a.bin);
  if (a.legacy && !installed) continue; // only show legacy Gemini CLI when it's actually there
  const skillsVia = [a.skills, ...a.readsSkills].find(hasSkills) || null;
  let rules;
  if (a.rulesMode === 'none') rules = 'n/a (task header carries protocol)';
  else if (read(H(a.rules)).includes(MARK_START)) rules = 'yes';
  else if ((a.alsoReadsRules || []).some((rel) => read(H(rel)).includes(MARK_START))) rules = `yes (via ~/${a.alsoReadsRules.find((rel) => read(H(rel)).includes(MARK_START))})`;
  else if (a.rulesMode === 'fallback' && !fs.existsSync(H(a.rules)) && read(H(a.fallbackRules)).includes(MARK_START)) rules = `yes (via ~/${a.fallbackRules})`;
  else rules = 'no';

  let family;
  if (name === 'antigravity') {
    const ids = models.antigravity ? [models.antigravity.strong, models.antigravity.fast, models.antigravity.cheap].filter(Boolean) : [];
    const fams = [...new Set(ids.map(familyOf))];
    family = fams.length > 1 ? `per launch (${fams.join('/')})` : fams[0] || a.family;
  } else if (a.family) family = a.family;
  else if (name === 'opencode') { const m = opencodeModel(); family = familyOf(m); report.agents.opencodeModel = m || '(not set in opencode.json)'; }
  else family = 'chosen per launch via models.json cursor tiers';

  report.agents[name] = { legacy: !!a.legacy, installed, version: installed ? run(a.bin, ['--version']).out : '', skills: skillsVia ? `yes (~/${skillsVia})` : 'no', rules, family };
  report.available[name] = installed;
  if (installed) report.families[name] = family;
  if (installed && !skillsVia) warnings.push(`${name}: orca-pods skills not found — run the installer (add --with ${name} for extras).`);
  if (installed && rules === 'no') warnings.push(`${name}: rules block missing in ~/${a.rules} — run the installer.`);
}

if (report.available.opencode && ['unknown', 'other'].includes(report.families.opencode)) {
  warnings.push('opencode: couldn\'t tell its model family from opencode.json; the coordinator will treat it as a separate family. Set "model" in ~/.config/opencode/opencode.json.');
}
if (report.available.cursor && !(models.cursor && (models.cursor.strong || models.cursor.fast))) {
  warnings.push('cursor: no model IDs in models.json "cursor" tiers, so Cursor workers use their default model and the coordinator can\'t pick their family. Fill them in to use Cursor for cross-family checks.');
}
if (report.available.codex && !(models.codex && models.codex.fast)) {
  warnings.push('codex: model IDs blank in models.json, so Codex uses ~/.codex/config.toml effort (no per-task effort).');
}
if (process.env.CLAUDE_CODE_EFFORT_LEVEL) {
  warnings.push(`CLAUDE_CODE_EFFORT_LEVEL=${process.env.CLAUDE_CODE_EFFORT_LEVEL} is set and overrides per-task effort. Remove it.`);
}

const ORCA = ['orca', 'orca-ide'].find(onPath);
report.orca.cli = ORCA || false;
const ENABLE_HINT = 'Enable Orchestration in Orca Settings → AI Capabilities (older builds: Settings → Experimental).';
if (ORCA) {
  const s = run(ORCA, ['status', '--json']);
  report.orca.status = s.ok ? 'ok' : `failed: ${s.out}`;
  if (!s.ok) warnings.push(`\`${ORCA} status --json\` failed: open Orca. ${ENABLE_HINT}`);
  const g = spawnSync(ORCA, ['skills', 'get', 'orchestration'], { encoding: 'utf8', timeout: 8000, shell: IS_WIN });
  const ok = g.status === 0 && (g.stdout || '').trim().length > 50;
  report.orca.orchestrationSkill = ok ? 'available' : 'missing';
  if (!ok) warnings.push(`Orca's built-in orchestration skill isn't available (\`${ORCA} skills get orchestration\` failed). ${ENABLE_HINT} Pods relies on it for the mechanics.`);
} else warnings.push('`orca` CLI not on PATH in this shell — run the doctor from a terminal inside Orca.');

const fams = new Set(Object.values(report.families).filter((f) => !f.startsWith('chosen') && !f.startsWith('per launch')));
if (Object.values(report.families).some((f) => f.startsWith('per launch'))) fams.add('multi');
if (report.available.gemini) warnings.push('Gemini CLI is legacy (consumer access ended June 2026). Prefer Antigravity CLI (agy); keep gemini only if you use a paid Gemini API or Enterprise key.');
if (report.available.cursor) fams.add('cursor-any');
const count = Object.values(report.available).filter(Boolean).length;
report.mode = count === 0 ? 'none' : fams.size >= 2 ? 'multi-family' : 'single-family';

if (JSON_OUT) console.log(JSON.stringify(report, null, 2));
else {
  console.log(`orca-pods doctor — ${report.platform}, Node ${report.node}`);
  for (const [n, c] of Object.entries(report.agents)) {
    if (typeof c !== 'object') continue;
    console.log(`  ${c.installed ? '✔' : '✘'} ${(n + (c.legacy ? '*' : '')).padEnd(11)} ${(c.installed ? c.version : 'not installed').padEnd(26)} family:${c.installed ? c.family : '-'}  skills:${c.skills}  rules:${c.rules}`);
  }
  console.log(`  orca CLI: ${report.orca.cli || 'not found'}${report.orca.status ? `  status: ${report.orca.status}` : ''}${report.orca.orchestrationSkill ? `  orchestration skill: ${report.orca.orchestrationSkill}` : ''}`);
  console.log(`  mode: ${report.mode}`);
  if (warnings.length) { console.log('\nWarnings:'); warnings.forEach((w) => console.log(`  - ${w}`)); }
}
process.exit(count === 0 ? 2 : 0);
