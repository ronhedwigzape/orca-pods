import fs from 'node:fs';
import path from 'node:path';
// Shared agent definitions for setup (setup/install.mjs, outside the skills) and pods-doctor.mjs.
// Paths are relative to the user's home folder (same layout on macOS and Windows).
//
// skills:      the agent's own global skills folder
// readsSkills: other global skill folders this agent also loads (used to avoid duplicates)
// rules:       global rules file, or null if the agent has none
// rulesMode:   'always'   → write our block into the rules file
//              'fallback' → OpenCode: write only if its own file exists; otherwise it
//                           already reads ~/.claude/CLAUDE.md (don't create a file that
//                           would hide your CLAUDE.md from OpenCode)
//              'none'     → no global rules file (Cursor CLI); the task spec header carries the protocol
// core:        included by --all. Every agent is set up when Orca lists it as installed, its CLI
//              is on PATH, it is named in --with, or an earlier install included it
import { spawnSync } from 'node:child_process';

export const AGENTS = {
  claude: {
    bin: 'claude', core: true, dir: '.claude',
    skills: '.claude/skills', readsSkills: [],
    rules: '.claude/CLAUDE.md', rulesMode: 'always',
  },
  codex: {
    bin: 'codex', core: true, dir: '.codex',
    skills: '.codex/skills', readsSkills: ['.agents/skills'],
    rules: '.codex/AGENTS.md', rulesMode: 'always',
  },
  // Gemini through Antigravity CLI (agy), the successor to Gemini CLI. ~/.gemini/config/skills is
  // shared with the desktop app; the CLI also reads the folders in readsSkills, and both GEMINI.md
  // and AGENTS.md in ~/.gemini.
  antigravity: {
    bin: 'agy', core: true, dir: '.gemini',
    skills: '.gemini/config/skills', readsSkills: ['.agents/skills'],
    rules: '.gemini/AGENTS.md', rulesMode: 'always',
  },
  opencode: {
    bin: 'opencode', core: false, dir: '.config/opencode',
    skills: '.config/opencode/skills', readsSkills: ['.claude/skills', '.agents/skills'],
    rules: '.config/opencode/AGENTS.md', rulesMode: 'fallback', fallbackRules: '.claude/CLAUDE.md',
  },
  cursor: {
    bin: 'cursor-agent', core: false, dir: '.cursor',
    skills: '.cursor/skills', readsSkills: ['.agents/skills', '.claude/skills', '.codex/skills'],
    rules: null, rulesMode: 'none',
  },
  // Legacy: only with --with gemini (paid Gemini API or Enterprise keys).
  gemini: {
    bin: 'gemini', core: false, legacy: true, dir: '.gemini',
    skills: '.gemini/skills', readsSkills: [],
    rules: '.gemini/GEMINI.md', rulesMode: 'always',
  },
};

// Runs a command-line tool. On Windows these are often .cmd files, which need a shell: the arguments are
// quoted there, because Node only joins them.
const quote = (a) => (/^[\w@%+=:,./\\-]+$/.test(a) ? a : `"${a.replace(/"/g, '""')}"`);
export const runTool = (bin, args, options = {}) => (process.platform === 'win32'
  ? spawnSync([bin, ...args].map(quote).join(' '), { ...options, shell: true }) : spawnSync(bin, args, options));

// The Orca command: `orca-ide` on Linux, where bare `orca` can be the GNOME screen reader.
export const ORCA = process.platform === 'linux' ? 'orca-ide' : 'orca';

// Agent IDs Orca reports as installed, or null if Orca can't be asked.
export function orcaAgents() {
  const r = runTool(ORCA, ['agent', 'installed', '--json'], { encoding: 'utf8', timeout: 20000 });
  try { const j = JSON.parse(r.stdout); return j.ok ? j.result.agents.map((a) => a.id) : null; } catch { return null; }
}

export const SKILLS = ['orca-pods', 'orca-pods-worker'];
export const MARK_START = '<!-- orca-pods:start -->';
export const MARK_END = '<!-- orca-pods:end -->';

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

// Model lines per tier, newest first within a family: hints from each vendor's own guidance, December 2026.
// A model not named here still gets a tier: from what the vendor says about it, from its name, or from the
// model it replaced (adapt below). So a new model needs no change here.
export const LINES = { top: ['fable', 'carbon', 'astra'], strong: ['opus', 'neon', 'sol', 'grok'], fast: ['sonnet', 'helium', 'hydrogen', 'terra', 'composer'], cheap: ['haiku', 'luna'] };
// The vendors whose model lines pods follows; other families are used only when a description rates them.
const MAIN = new Set(['anthropic', 'openai', 'google', 'xai', 'cursor']);
const word = (s, w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(s);
export const lineOf = (id = '') => { const s = id.toLowerCase(); for (const t of Object.keys(LINES)) { const w = LINES[t].find((x) => word(s, x)); if (w) return { tier: t, rank: LINES[t].indexOf(w) }; } return null; };

// Which tier a listed model suits. Known model lines first, then the provider's own description, then its name.
export function tierOf(id, desc = '') {
  const s = id.toLowerCase();
  if (/orchestrator/.test(s)) return null; // runs its own team
  const line = lineOf(s); if (line) return line.tier;
  if (/affordable|easier|simpler|quick/i.test(desc)) return 'cheap';
  if (/balanced|everyday/i.test(desc)) return 'fast';
  if (/most capable|frontier|complex|toughest|hardest/i.test(desc)) return 'strong';
  if (!MAIN.has(familyOf(s))) return null;
  if (/(^|[^a-z])(nano|mini|lite|tiny|small)([^a-z]|$)/.test(s)) return 'cheap';
  if (/(^|[^a-z])(flash|turbo)([^a-z]|$)/.test(s)) return 'fast';
  if (/(^|[^a-z])(pro|ultra|large)([^a-z]|$)/.test(s)) return 'strong';
  return null;
}

// Gives each listed model its tier, and remembers what each agent listed. A model pods can't rate takes the
// tier of a model of the same family that has left the list since (Gemini Helium after Hydrogen, say), and
// ranks above older ones. Returns the models it still can't rate, to be named in a warning.
export function adapt(agent, choices, file) {
  let seen = {}; try { seen = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first look */ }
  const before = seen[agent] || {}; const now = Date.now(); const listed = new Set(choices.map((m) => m.id)); const unknown = [];
  for (const m of choices) {
    m.tier = tierOf(m.id, m.description); m.family = familyOf(m.id);
    if (m.tier || m.family === 'unknown' || /^[a-z]+$/.test(m.id)) continue;
    const gone = Object.entries(before).filter(([id, x]) => !listed.has(id) && x.family === m.family && x.tier).sort((a, b) => b[1].at - a[1].at);
    // Warn only about a model as new as the family's newest rated one: older unrated ones are left behind anyway.
    const top = Math.max(0, ...choices.filter((x) => x.tier && x.family === m.family).map((x) => ver(x.id)[0] || 0));
    if (gone.length) { m.tier = gone[0][1].tier; m.replaces = gone[0][0]; } else if (!before[m.id] && MAIN.has(m.family) && !/orchestrator/.test(m.id) && (ver(m.id)[0] || Infinity) >= top) unknown.push(m.id);
  }
  const keep = Object.fromEntries(Object.entries(before).filter(([id, x]) => !listed.has(id) && now - x.at < 60 * 86400000 && !choices.some((m) => m.replaces === id)));
  for (const m of choices) keep[m.id] = { tier: m.tier || null, family: m.family, at: now };
  seen[agent] = keep; try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(seen, null, 1)}\n`); } catch { /* read-only is fine */ }
  return unknown;
}
// Newest first: a model that replaced another, then the newer line of a family, then the higher version.
const ver = (id) => (id.match(/\d+/g) || []).slice(0, 2).map(Number);
export function newerFirst(a, b) {
  if (Boolean(b.replaces) !== Boolean(a.replaces)) return b.replaces ? 1 : -1;
  const la = lineOf(a.id); const lb = lineOf(b.id);
  if (la && lb && la.tier === lb.tier && la.rank !== lb.rank && familyOf(a.id) === familyOf(b.id)) return la.rank - lb.rank;
  const x = ver(a.id); const y = ver(b.id); return (y[0] || 0) - (x[0] || 0) || (y[1] || 0) - (x[1] || 0);
}
