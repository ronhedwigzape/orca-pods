// Shared agent definitions for install.mjs and pods-doctor.mjs.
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
// core:        installed when the CLI or its config folder is detected (or --all)
//              extras are installed only when their CLI is on PATH or named in --with
export const AGENTS = {
  claude: {
    bin: 'claude', core: true, dir: '.claude',
    skills: '.claude/skills', readsSkills: [],
    rules: '.claude/CLAUDE.md', rulesMode: 'always',
  },
  codex: {
    bin: 'codex', core: true, dir: '.codex',
    skills: '.codex/skills', readsSkills: [],
    rules: '.codex/AGENTS.md', rulesMode: 'always',
  },
  gemini: {
    bin: 'gemini', core: true, dir: '.gemini',
    skills: '.gemini/skills', readsSkills: [],
    rules: '.gemini/GEMINI.md', rulesMode: 'always',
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
};

export const SKILLS = ['orca-pods', 'orca-pods-worker'];
export const MARK_START = '<!-- orca-pods:start -->';
export const MARK_END = '<!-- orca-pods:end -->';
