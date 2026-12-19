# Install, update and set up

[← Back to the README](../README.md)

## Supported agents

| Agent | CLI | Role in the kit | Model family |
|---|---|---|---|
| Claude Code | `claude` | core | Anthropic |
| Codex CLI | `codex` | core | OpenAI |
| Antigravity CLI | `agy` | core (successor to Gemini CLI) | Google, or the family of the model ID you configure |
| OpenCode | `opencode` | extra, installed when detected | from `"model"` in `opencode.json` |
| Cursor CLI | `cursor-agent` | extra, installed when detected | the family of the model ID passed at launch |
| Gemini CLI | `gemini` | legacy, only with `--with gemini` | Google |

The skills are standard `SKILL.md` folders, so any agent that reads
[Agent Skills](https://skills.sh) can load them. See
[Working with other agents and skills](usage.md#working-with-other-agents-and-skills).

## Requirements

- [Orca](https://github.com/stablyai/orca) with **Orchestration** enabled
  (Settings → AI Capabilities; older builds: Settings → Experimental)
- At least one supported agent CLI, signed in
- **Node.js 22.20+** (the skills CLI's minimum)
- macOS, Windows or Linux

## Installation

The [Quick start](../README.md#quick-start) has the commands. What they do, and what to know:

- **`npx skills add ronhedwigzape/orca-pods -g -y`** installs the `orca-pods` and `orca-pods-worker` skills with
  the [skills CLI](https://skills.sh): globally (`-g`), for every AI agent it finds on your computer (`-y`, no
  questions). Inside an agent session it installs only for that agent, so use your normal terminal. If it finds
  no agents, it installs for every agent it knows, so install your agent CLIs first. To choose agents yourself,
  drop `-y`. On **Windows**, add `--copy` if you get a symlink permission error.
- **`npm install -g --allow-git=root ronhedwigzape/orca-pods`** adds the `orca-pods` command, which holds setup.
  `orca-pods --version` should then print a version number; if it says "not recognized" or "command not found",
  open a new terminal. `--allow-git=root` is there because npm 12 blocks packages that come straight from GitHub;
  it allows only this one, for this one command. An older npm may warn that it doesn't know the option, which is
  harmless.
- **`orca-pods`** sets up the global worker rules (dependable auto-start, and workers skip interactive skills),
  Codex effort defaults and helper agents, and `models.json`. `orca-pods --dry-run` shows what it would change
  first. Skip it and pods still works, but starts automatically only from the skill's description.
- **Rather not install the command?** Type `npx -y --allow-git=root ronhedwigzape/orca-pods` wherever it says
  `orca-pods`, or use `bunx ronhedwigzape/orca-pods` or `pnpm dlx ronhedwigzape/orca-pods`.

### Commands

| Command | What it does |
|---|---|
| `orca-pods` | Set up, or update if there's a newer version |
| `orca-pods doctor` | Check your agents, models and setup |
| `orca-pods space` | Show the disk space pods uses in the current project |
| `orca-pods space remove` | Remove finished worktrees, after you confirm |
| `orca-pods reminders on` / `off` | Turn a weekly notice about new versions on or off |
| `orca-pods uninstall` | Undo setup and remove the skills, after you confirm |
| `orca-pods --help` | Show every command |

For plain text, pipe the output; `NO_COLOR=1` turns off only the colors.

### Typed the wrong command?

A mistyped `orca-pods` command changes nothing. It names the command you probably meant, and for harmless ones
it offers to run it for you:

```text
$ orca-pods docter
"docter" isn't an orca-pods command. Did you mean "doctor"? Run it now?
```

Some mistakes never reach `orca-pods`, so it can't help with those. Find yours here:

| You typed | What happened | Type this instead |
|---|---|---|
| `orca-pods`, and got "command not found" or "not recognized" | The short command isn't installed yet | `npm install -g --allow-git=root ronhedwigzape/orca-pods`, then open a new terminal |
| `npx orca-pods`, and got `404 Not Found` | Orca Pods isn't on npm yet, so npm can't find it by that name | `npx -y --allow-git=root ronhedwigzape/orca-pods` |
| `npm install orca-pods`, and got `404 Not Found` | Same reason | `npm install -g --allow-git=root ronhedwigzape/orca-pods` |
| `orca pods`, with a space | That is Orca's own command, which has no `pods` | `orca-pods`, with a hyphen |
| `orca-pods build me a login page` | The terminal command doesn't build things | Open your project in Orca, start a chat with your agent, and type it there |
| `orca-pods`, and it says the skills aren't installed | The first install command was skipped | Answer Yes, or run `npx skills add ronhedwigzape/orca-pods -g -y` |

It worked before and now it's "not found"? If you use nvm or fnm, each Node.js version has its own commands, so run
the `npm install` line again after you switch.

### Setup options

Add these to `orca-pods`:

| Option | Effect |
|---|---|
| `--dry-run` | Show what would change; change nothing |
| `--no-update` | Don't check for or install a newer version of the skills |
| `--all` | Include Claude, Codex and Antigravity even if their CLI isn't installed yet |
| `--with opencode,cursor` | Include extras even if their CLI isn't on `PATH` yet (they're auto-detected when they are) |
| `--with gemini` | Also set up legacy Gemini CLI. Google ended consumer access in June 2026; it still works with paid Gemini API or Enterprise keys |
| `--force` | Replace Codex agent files you already have |
| `--full-access` | Codex runs with no sandbox and asks for nothing (`sandbox_mode = "danger-full-access"`, `approval_policy = "never"`), for runs nobody watches. Uninstall takes it back out |

### After installing

1. **Remove `CLAUDE_CODE_EFFORT_LEVEL`** if you ever set it (macOS: `~/.zshrc`;
   Windows: System → Environment Variables). It overrides per-task effort, and the doctor warns you about it.
2. **Antigravity:** run `agy` once (it offers to migrate an old Gemini CLI config), then
   `/skills` to check that `orca-pods` is listed.
3. **Models (optional):** run `orca-pods doctor` and look at "Models pods will use". To pin a different
   one, see [Configuration](usage.md#configuration).
4. **OpenCode:** make sure `"model"` is set in `~/.config/opencode/opencode.json`.
5. Restart Orca and any open agent sessions.

## Set up Orca

Once per machine:

1. **Settings → AI Capabilities → Orchestration:** turn it on. If the Agents pane offers to
   **Update** global skills, do it so Orca's own skills are current.
2. **Settings → Agents → Installed agents:** enable the agents you have.
3. **Settings → Agents → Agent permissions:** **Auto** is recommended. With **Manual**, the
   coordinator approves or denies each worker's in-scope permission prompts. For runs you leave alone
   overnight, **Yolo** gives agents full access to the project and your computer, so none of them stops at a
   prompt nobody answers. Choose it only for projects and machines you'd trust an agent with unwatched: it can
   run any command, without asking. Add `orca-pods --full-access` so Codex works the same way.
4. **Settings → Repository** (per repo, optional): add your install command (for example
   `npm ci`) under *Auto-run commands on worktree create*, so new worker worktrees can run tests immediately.
5. In a terminal **inside Orca**, check everything:

   ```bash
   orca status --json
   orca-pods doctor
   ```

   You want `orca status` to succeed, `orchestration skill: available`, and at least one ✔ agent.
   The doctor works before setup too; it then warns that setup hasn't run.

## Updating and uninstalling

The commands are in the [Quick start](../README.md#quick-start). You don't have to look for updates: at the start of a
run, at most once a day, the coordinator compares your version with GitHub and tells you at the end if there's
a newer one. It never updates anything itself, and stays silent when you're offline. To turn the check off, set
`ORCA_PODS_NO_UPDATE_CHECK=1`.

**Weekly reminder (opt-in):** `orca-pods reminders on` shows a desktop notice on Mondays at 10:17 when there's a
newer version; `orca-pods reminders off` stops it. It never installs anything. It uses launchd on macOS, Task
Scheduler on Windows and cron on Linux, and logs to `~/.orca-pods/autoupdate.log`.

**Uninstall** asks first; `--yes` skips the question and `--keep-skills` undoes setup only. It removes the rules
blocks, Codex agents, the weekly reminder, `~/.orca-pods`, the settings keys setup added, and both skills.
Backups stay next to the files that changed.

## What installation changes

| Location | Change |
|---|---|
| `~/.agents/skills/`, linked into `~/.claude/skills/` and `~/.gemini/config/skills/` | `orca-pods/` and `orca-pods-worker/`, managed by the skills CLI. Setup only removes duplicate copies left by earlier versions |
| `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/AGENTS.md` | appends a short rules block between `<!-- orca-pods:start/end -->` markers; your own text is kept |
| `~/.config/opencode/AGENTS.md` | gets the block **only if the file already exists** (otherwise OpenCode reads `~/.claude/CLAUDE.md`) |
| Cursor CLI | nothing (it has no global rules file); the `[ORCA-PODS]` header in each task spec carries the protocol |
| `~/.codex/config.toml` | adds, only if missing: `model_reasoning_effort = "medium"`, `plan_mode_reasoning_effort = "high"`, `[agents] default_subagent_reasoning_effort = "medium"` (tagged `# orca-pods`) |
| `~/.codex/agents/` | adds `explorer_fast.toml` and `reviewer_deep.toml` (kept if present, unless `--force`) |
| `~/.orca-pods/` | `models.json` (re-installs only **add** keys), `bin/pods-doctor.mjs`, `bin/agents.mjs`, `bin/ui.mjs`, `state.json` |
| Old Gemini CLI copies | when upgrading from v1.3 or earlier, removes the pods skills and rules from `~/.gemini/skills` and `~/.gemini/GEMINI.md`, except where another agent shares them |

Every modified file is backed up first as `<file>.bak-orca-pods-<timestamp>`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `npx skills add` says `SKILLS_AUDIT_FLAGGED` | That audit predates the current code. [security.md](security.md) shows each finding and what changed |
| `orca status --json` fails | Open Orca, enable Settings → AI Capabilities → Orchestration (older: Experimental), and run it from a terminal inside Orca |
| Doctor says `orchestration skill: not available` | Same setting, then **Update** global skills in Orca's Agents settings and restart your sessions |
| Pods didn't start when it should have | Say "use pods". If it happens often, check that the doctor shows the rules as found for that agent |
| Pods started for something small | Say "no pods" |
| A flag is rejected | Tell the coordinator to re-read `orca skills get orchestration --full`, and update Orca's skills if the guide looks old |
| Codex can't commit | Expected in Codex's sandbox; the coordinator commits worker changes with `git -C <worktree>` |
| Effort seems ignored in Claude | `CLAUDE_CODE_EFFORT_LEVEL` is set somewhere. Remove it |
| An agent never gets planning or checking work | The doctor found no strong model for it. Pin one in `models.json` if your plan has it |
| An agent keeps failing | It's marked unavailable for that run automatically. Check its login or quota with the doctor |
| A worker sits waiting for input | It probably started an interactive skill. Check that the doctor shows the rules as found for that agent |
| Cursor lists the pods skills twice | Cursor loads several global skill folders; same content, harmless |
| OpenCode doesn't follow the rules | You created `~/.config/opencode/AGENTS.md` after setup. Run setup again |
| `Cannot find module …/pods-doctor.mjs` | Use `orca-pods doctor` instead of the old path |
| `EALLOWGIT`: packages of type "git" have been disabled | Keep `--allow-git=root` in the [install command](#installation) |
| npx asks "Ok to proceed?" every time | Install the [short command](#installation) once, or add `-y` after `npx` |
| `orca-pods` isn't found, or a command does something unexpected | See [Typed the wrong command?](#typed-the-wrong-command) |
| Skill not found | Run the `npx skills add` command again, then the doctor, and restart the session |
