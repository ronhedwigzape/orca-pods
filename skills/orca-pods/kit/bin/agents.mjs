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

// Which tier a listed model suits. Known model lines first, then the provider's own description.
export function tierOf(id, desc = '') {
  const s = id.toLowerCase();
  if (/orchestrator/.test(s)) return null; // runs its own team
  // From each vendor's own model guidance, December 2026 (README, Model and effort).
  if (/fable|carbon|astra/.test(s)) return 'top';
  if (/opus|neon|\bsol\b/.test(s)) return 'strong';
  if (/sonnet|hydrogen|terra/.test(s)) return 'fast';
  if (/haiku|luna/.test(s)) return 'cheap';
  if (/affordable|easier|simpler|quick/i.test(desc)) return 'cheap';
  if (/balanced|everyday/i.test(desc)) return 'fast';
  if (/most capable|frontier|complex|toughest/i.test(desc)) return 'strong';
  return null;
}
