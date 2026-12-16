// Shared agent definitions for install.mjs and pods-doctor.mjs.
// Paths are relative to the user's home folder (same layout on macOS and Windows).
//
// skills:      the agent's own global skills folder
// readsSkills: other global skill folders this agent also loads (used to avoid duplicates)
// rules:       global rules file, or null if the agent has none
// rulesMode:   'always'   → write our block into the rules file
//              'fallback' → write only if the file exists; otherwise the agent already
//                           reads fallbackRules (don't create a file that would hide it)
//              'none'     → no global rules file (Cursor CLI); the task spec header carries the protocol
// core:        installed when the CLI or its config folder is detected (or --all)
//              extras and legacy agents are installed only when their CLI is on PATH or named in --with
// family:      model family when it is fixed by the agent (otherwise worked out by the doctor)
export const AGENTS = {
  claude: {
    bin: 'claude', core: true, dir: '.claude', family: 'anthropic',
    skills: '.claude/skills', readsSkills: [],
    rules: '.claude/CLAUDE.md', rulesMode: 'always',
  },
  codex: {
    bin: 'codex', core: true, dir: '.codex', family: 'openai',
    skills: '.codex/skills', readsSkills: [],
    rules: '.codex/AGENTS.md', rulesMode: 'always',
  },
  // Antigravity CLI (agy) replaced Gemini CLI in 2026. Global skills in ~/.gemini/config/skills
  // are shared with the Antigravity App; the CLI also reads ~/.gemini/antigravity-cli/skills and
  // ~/.gemini/skills. Global rules: ~/.gemini/AGENTS.md and ~/.gemini/GEMINI.md (both read).
  antigravity: {
    bin: 'agy', core: true, dir: '.gemini', family: 'google',
    skills: '.gemini/config/skills', readsSkills: ['.gemini/antigravity-cli/skills', '.gemini/skills'],
    rules: '.gemini/AGENTS.md', rulesMode: 'always', alsoReadsRules: ['.gemini/GEMINI.md'],
  },
  opencode: {
    bin: 'opencode', core: false, dir: '.config/opencode',
    skills: '.config/opencode/skills', readsSkills: ['.claude/skills', '.agents/skills'],
    rules: '.config/opencode/AGENTS.md', rulesMode: 'fallback', fallbackRules: '.claude/CLAUDE.md',
  },
  cursor: {
    bin: 'cursor-agent', core: false, dir: '.cursor',
    skills: '.cursor/skills', readsSkills: ['.claude/skills', '.codex/skills'],
    rules: null, rulesMode: 'none',
  },
  // Legacy: Gemini CLI still runs for paid Gemini API / Enterprise keys. Only with --with gemini.
  gemini: {
    bin: 'gemini', core: false, legacy: true, dir: '.gemini', family: 'google',
    skills: '.gemini/skills', readsSkills: [],
    rules: '.gemini/GEMINI.md', rulesMode: 'always',
  },
};

export const SKILLS = ['orca-pods', 'orca-pods-worker'];
export const MARK_START = '<!-- orca-pods:start -->';
export const MARK_END = '<!-- orca-pods:end -->';
