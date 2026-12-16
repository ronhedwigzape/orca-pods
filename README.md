<div align="center">

# Orca Pods

**Maker–checker agent teams for [Orca](https://github.com/stablyai/orca): every change is built by one AI model and verified by another.**

[![skills.sh](https://skills.sh/b/ronhedwigzape/orca-pods)](https://skills.sh/ronhedwigzape/orca-pods)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Version](https://img.shields.io/badge/version-1.4.0-green.svg)
![Node](https://img.shields.io/badge/node-%E2%89%A518-339933.svg)
![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey.svg)

```bash
npx skills add ronhedwigzape/orca-pods -g -y
```

</div>

Orca Pods turns Orca's built-in orchestration into a small software team. One agent
coordinates; every role is filled by a **pair** of agents. One builds, and another,
ideally running a model from a different **model family**, checks the work. Effort is
chosen per task, the work is verified against your project's own pass/fail recipe,
and the setup keeps working when an agent is missing, logged out or out of quota.

It installs once into your user profile, so it applies to every project, new or existing,
with nothing to add per repo.

## Table of contents

- [Features](#features)
- [Supported agents](#supported-agents)
- [Requirements](#requirements)
- [Installation](#installation)
- [Set up Orca](#set-up-orca)
- [Usage](#usage)
- [How it works](#how-it-works)
- [Configuration](#configuration)
- [What the installer changes](#what-the-installer-changes)
- [Troubleshooting](#troubleshooting)
- [Limitations](#limitations)
- [Working with other agents and skills](#working-with-other-agents-and-skills)
- [Updating and uninstalling](#updating-and-uninstalling)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgments](#acknowledgments)

## Features

- **Maker–checker pairs.** No agent approves its own work. Plans are critiqued, tests are
  written before code by a different agent, and a verifier from another model family
  issues ACCEPT / REVISE / REJECT.
- **Cross-model-family checking.** Checkers run a different family (Anthropic, OpenAI,
  Google, …) from makers, because different models catch different mistakes.
- **Per-task effort.** Each task is rated low / medium / high and launched with that
  model tier and effort. Planners and verifiers run a level higher, and failures retry a level higher.
- **Verification-first.** A `setup` mode builds a deterministic pass/fail recipe and a
  feature map for your repo. Every implementer and verifier runs it and saves evidence.
- **Guardrails over prose.** Repeated mistakes become lint rules, types, tests or verify
  scripts, not more instructions. `garden` and `retro` modes keep the codebase and the
  rules improving.
- **Resilient.** Roles fall back to whatever agents are available, down to a single-family
  mode, and failing agents are re-assigned mid-run.
- **Layered on Orca, not reinventing it.** All orchestration mechanics come from Orca's
  own version-matched orchestration skill.
- **Safe by default.** Work lands on a `pods/<slug>` branch that you merge, irreversible
  changes always go to you, and the installer backs up every file it touches and
  uninstalls cleanly.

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
[Working with other agents and skills](#working-with-other-agents-and-skills).

## Requirements

- [Orca](https://github.com/stablyai/orca) with **Orchestration** enabled
  (Settings → AI Capabilities; older builds: Settings → Experimental)
- At least one supported agent CLI, signed in
- **Node.js 18+** for the full installer (you already have it if you installed the CLIs with npm)
- macOS, Windows or Linux

## Installation

### Quick: skills only

```bash
npx skills add ronhedwigzape/orca-pods -g -y
```

This installs the `orca-pods` and `orca-pods-worker` skills **globally** (`-g`) into
**every AI agent detected on your machine** (`-y`, no prompts), on macOS, Windows and
Linux. The coordinator then detects your agents on its own and uses default settings.

- Run it from your normal terminal, not from inside an agent session. Inside an
  agent, the skills CLI installs only for that agent.
- If the CLI detects no agents at all, `-y` installs for every agent it knows. Install
  your agent CLIs first.
- On **Windows**, add `--copy` if you get a symlink permission error (symlinks need
  Developer Mode or admin rights).
- Requires Node.js 22.20+ (the skills CLI's minimum).
- To choose agents yourself, drop `-y` and pick from the list.

### Full install (recommended)

Adds the global worker rules (so workers skip interactive skills), effort defaults,
Codex helper agents, `models.json` and the health-check doctor.

**macOS / Linux**

```bash
git clone https://github.com/ronhedwigzape/orca-pods.git
cd orca-pods
node install.mjs --dry-run   # preview every change
node install.mjs
```

**Windows (PowerShell)**

```powershell
git clone https://github.com/ronhedwigzape/orca-pods.git
cd orca-pods
node install.mjs --dry-run
node install.mjs
```

No git? Download the ZIP from GitHub (**Code → Download ZIP**), extract it, and run
`node install.mjs` inside the extracted folder.

### Installer options

| Option | Effect |
|---|---|
| `--dry-run` | Show what would change; change nothing |
| `--all` | Include Claude, Codex and Antigravity even if their CLI isn't installed yet |
| `--with opencode,cursor` | Include extras even if their CLI isn't on `PATH` yet (they're auto-detected when they are) |
| `--with gemini` | Also install for legacy Gemini CLI. Google ended consumer access in June 2026; it still works with paid Gemini API or Enterprise keys |
| `--force` | Replace Codex agent files you already have |
| `--uninstall` | Remove everything the kit added |

### After installing

1. **Remove `CLAUDE_CODE_EFFORT_LEVEL`** if you ever set it (macOS: `~/.zshrc`;
   Windows: System → Environment Variables). It overrides per-task effort, and the doctor warns you about it.
2. **Antigravity:** run `agy` once (it offers to migrate an old Gemini CLI config), then
   `/skills` to check that `orca-pods` is listed.
3. **Fill in model IDs** in `~/.orca-pods/models.json` for the agents you use (see
   [Configuration](#configuration)). This is optional, but it enables per-task model and effort.
4. **OpenCode:** make sure `"model"` is set in `~/.config/opencode/opencode.json`.
5. Restart Orca and any open agent sessions.

## Set up Orca

Once per machine:

1. **Settings → AI Capabilities → Orchestration:** turn it on. If the Agents pane offers to
   **Update** global skills, do it so Orca's own skills are current.
2. **Settings → Agents → Installed agents:** enable the agents you have.
3. **Settings → Agents → Agent permissions:** **Auto** is recommended. With **Manual**, the
   coordinator approves or denies each worker's in-scope permission prompts. Avoid **Yolo**.
4. **Settings → Repository** (per repo, optional): add your install command (for example
   `npm ci`) under *Auto-run commands on worktree create*, so new worker worktrees can run tests immediately.
5. In a terminal **inside Orca**, check everything:

   ```bash
   orca status --json
   node ~/.orca-pods/bin/pods-doctor.mjs
   ```

   You want `orca status` to succeed, `orchestration skill: available`, and at least one ✔ agent.

## Usage

### First run in a repo

```text
Use the orca-pods skill. Mode: setup.
```

This builds the repo's verification recipe and feature map. Review and merge the
`pods/setup-…` branch. From then on, every run verifies against it. If you skip
this step, the first `standard` run does it for you.

### Everyday runs

Open the repo in Orca with a clean working tree, start an agent session in the main
worktree (Claude if you have it; any supported agent can coordinate), and send a prompt:

```text
Use the orca-pods skill. Mode: standard.
Objective: Add offline sync to the React Native app — queue writes while offline,
replay on reconnect, show sync status in the header.
```

```text
Use the orca-pods skill. Mode: quick, no-gate.
Objective: Fix the date formatting bug in OrderCard (shows UTC instead of local time).
```

```text
Use the orca-pods skill. Mode: critical.
Objective: Replace the auth token storage with secure storage and add refresh-token rotation.
```

```text
Use the orca-pods skill. Mode: garden.     # weekly upkeep
Use the orca-pods skill. Mode: retro.      # every few runs: turn slips into guardrails
Use the orca-pods skill. Resume from .pods/HANDOFF.md
```

Shortcuts: `/orca-pods` in Claude Code and Antigravity, `$orca-pods` in Codex.

> **Tip:** for a cold start, dictate a couple of minutes of context (goal, what to
> avoid, what "done" looks like, a good example). The coordinator asks any remaining
> questions in one batch and shows you the plan before anything runs.

### Modes

| Mode | Pipeline | Use for |
|---|---|---|
| `quick` | implement → verify | small fixes, ≤ ~3 files |
| `standard` *(default)* | explore → plan ⇄ critique → **your approval** → per item: tests → implement → verify → final verify | normal features |
| `critical` | standard + best-of-two implementations judged on high-risk items + double final verification | auth, payments, data, architecture |
| `setup` | builds `.pods/VERIFY.md` + `scripts/verify/*`, a feature map, and the first lint/boundary guardrails | once per repo, before the first real run |
| `garden` | a scanner logs anti-patterns to `.pods/GARDEN.md`; repeated patterns become guardrails, then get cleaned up | weekly, or after a big push |
| `retro` | mines learnings and REVISE findings for repeated slips, then proposes the smallest guardrail at the lowest layer | every few runs |

Add `no-gate` to skip the plan-approval step.

### What happens during a run

1. The coordinator runs preflight, creates `pods/<slug>`, and writes `.pods/RUN.md`
   showing which agent and model family got which role.
2. Workers appear in Orca as separate terminals and worktrees.
3. In `standard` and `critical` you get a **decision gate** to approve `.pods/PLAN.md`. Answer it in Orca.
4. The coordinator sleeps between steps; Orca wakes it when a worker finishes, asks or stops.
5. You get another gate if an item fails verification twice, and for every irreversible change.
6. Review `pods/<slug>` in Orca's source control (start with `.pods/REPORT.md`), then merge it yourself.

To stop a run, tell the coordinator "stop the run".

### What you get

| File (in `.pods/`) | Contents |
|---|---|
| `VERIFY.md` + `scripts/verify/*` | the repo's pass/fail recipe (made by `setup`, grown by verifiers) |
| `FEATURES.md` | feature map with user-facing names |
| `BRIEF.md`, `PLAN.md`, `RUN.md` | your answers, the approved plan, assignments and fallbacks |
| `REPORT.md` | who built and checked what, verdicts, the VERIFY result, a diagram, what to sample, proposed guardrails |
| `artifacts/<item>/` | outputs, screenshots and diagrams from verification |
| `LEARNINGS.md` | slips reported by workers, used by `retro` |
| `GARDEN.md` | the gardening buffer |
| `HANDOFF.md` | written only when the coordinator hands over to a fresh session |

Commit `.pods/` with your code. It's the team's memory, and it travels between machines through git.

## How it works

### Two layers: Orca's mechanics, pods' policy

Orca ships its own **orchestration** skill. It's a small stub that pulls the full guide
from the installed Orca app (`orca skills get orchestration`), so it always matches
your Orca version. Pods is a policy layer on top of it:

| Concern | Orca's orchestration skill | Orca Pods |
|---|---|---|
| Commands, flags, dispatch, lifecycle preamble, waiting, gates, DAG mechanics | ✅ owns it (version-matched) | defers to it; never hard-codes it |
| When *not* to orchestrate (a simple hand-off) | ✅ decides | respects it |
| Which agent and model family gets which role | – | ✅ |
| Maker–checker pipeline, task specs, verdicts | – | ✅ |
| Effort per task, model tiers | – | ✅ |
| Verification recipe, feature map, guardrails, gardening, retro | – | ✅ |
| Fallback when an agent or family is missing | – | ✅ |

Ask for orchestration *without* saying "pods" and Orca's skill works on its own. Say
"orca-pods" or name a pods mode and the coordinator loads Orca's guide first, then runs
the pods pipeline through it. If the two disagree on *how* to run a command, Orca's guide wins.

### The team

```text
                         YOU
                          │  "Use orca-pods. Mode: standard. Objective: …"
                          ▼
                  ┌───────────────┐
                  │  COORDINATOR  │  plans the run, assigns agents + effort, owns git,
                  │  orca-pods    │  merges, judges verdicts, reports
                  └──────┬────────┘
                         │  dispatch via Orca orchestration
   ┌──────────────┬──────┴───────┬────────────────┬────────────────┐
   ▼              ▼              ▼                ▼                ▼
 EXPLORER      PLANNER  ⇄  PLAN-CRITIC     TEST-WRITER  →  IMPLEMENTER  →  VERIFIER
 maps repo     writes plan   attacks plan   tests from      makes tests     runs suite, reads
 (read-only)   (strong)      (other family) criteria only   pass (fast)     diff, ACCEPT /
                                            (other family)                  REVISE / REJECT
                                                                            (other family, strong)
```

| Stage | Maker | Checker |
|---|---|---|
| Planning | planner | plan-critic (different model family) |
| Building | implementer | test-writer writes the tests first; verifier checks the result |
| Risky items (`critical`) | two implementers from different families | judge picks the better one, then a verifier checks it |
| Whole run | all implementers | final verifier reviews the complete diff |

Leads can use their own helper subagents (Claude Code subagents, or the Codex helpers
`explorer_fast` and `reviewer_deep`). Independent work items run in parallel worktrees,
up to `maxParallelWorkers`.

### Rules it enforces

- **No agent approves its own work.** Only the verifier's ACCEPT closes an item.
- **Checkers run a different model family than makers** whenever one is available.
  Two CLIs running the same model don't count.
- **Workers don't run interactive skills.** Brainstorming and grilling skills are for the
  coordinator's brief, while you're present. A worker's spec is the approved design.
- **Tests come before code, from a different agent.** Implementers may not delete, skip or weaken tests.
- **The verifier trusts evidence, not reports.** It runs the suite itself and reads the diff
  against the original acceptance criteria.
- **Revision loops are capped.** After 2 REVISE rounds the coordinator asks you.
- **`main` is never touched.** Everything lands on `pods/<slug>`, and you merge it.

### Effort per task

| Agent | How effort is applied |
|---|---|
| Claude Code | `--model opus/sonnet/haiku --effort <level>` per worker |
| Codex | `--model <id> --effort <level>` when Codex model IDs are set; otherwise `~/.codex/config.toml` (medium, high in plan mode, low for helpers) |
| Antigravity | `--model <id> --effort <level>` when Antigravity model IDs are set; otherwise its default model |
| Cursor | `--model <id> --effort <level>` when Cursor model IDs are set |
| OpenCode | its own configured model (Orca doesn't pass a model) |

### Resilience: when an agent is missing

At the start of every run the coordinator checks which agents exist, which model
family each runs, and which ones Orca has enabled. It then fills each role from a preference list:

| Role | Preference |
|---|---|
| explorer, scanner | antigravity → claude → opencode → cursor → codex |
| planner | claude → codex → antigravity → cursor → opencode |
| implementer | codex → claude → cursor → opencode → antigravity |
| plan-critic, test-writer, verifier, judge | first available agent whose **family differs from the maker's** |

- **3+ families:** full diversity, and extra agents add parallel capacity.
- **2 families:** makers and checkers alternate between them.
- **1 family:** the checker is still a separate session, uses a stronger tier (for example,
  Opus checks Sonnet) and higher effort, and must show executed test output. The report is flagged SINGLE-FAMILY MODE.
- **Cursor as a family switch:** with only one family installed, Cursor running a model
  from another family still gives you a cross-family checker.
- **Mid-run failure:** a worker that can't start, or hits a login, quota, rate-limit or
  model error, is re-assigned to the next agent in its list.

### Working practices built in

The skills encode working practices described publicly by Andrej Karpathy and by
Lauren Tan (pstack, and the GrokBot team's 11,000 PRs a month):

| Practice | How Orca Pods applies it |
|---|---|
| Verification is the #1 skill | `setup` builds a pass/fail recipe plus scripts; verifiers save artifacts (output, phone-size screenshots, Mermaid diagrams) |
| Deterministic code for mechanics, tokens for judgment | verification glue lives in `scripts/verify/*`, so agents don't rebuild it every session |
| Guardrails over prose (inverse trust pyramid) | repeated slips become structure → lint/type/test → verify script → prose, in that order |
| Ban error-prone patterns | comments that justify workarounds trigger an automatic REVISE; lint messages point to the root-cause fix |
| Codebase gardening with a buffer | `garden` logs findings first, then fixes systemic causes before cleaning up |
| Group issues by root cause | a root-cause pass before planning, so two workers never fix the same cause |
| Brief first, then plan | one batch of questions (goal, what to avoid, what "done" means, examples), then a plan you approve |
| Short prompts plus examples | every task names 2–3 exemplar files to copy and uses precise terms (TDD, "no tautological tests") |
| One task per session | workers are fresh sessions; the coordinator keeps state in `.pods/*` and hands off when its context gets long |
| Turn corrections into rules | workers report `SLIPS:`; repeats become guardrail proposals |
| Cheap models for volume, strong for judgment | scanners use the cheap tier; planners, verifiers and judges the strong tier |
| One-way vs two-way doors | only reversible, machine-checkable changes are accepted on a verifier's verdict |
| Review by sampling | the report tells you which hunks and artifacts to check first |

## Configuration

`~/.orca-pods/models.json` (created by the full installer):

| Key | Purpose |
|---|---|
| `claude.strong / fast / cheap` | model aliases or IDs per tier (defaults: `opus`, `sonnet`, `haiku`; set `strong` to `sonnet` on a plan without Opus) |
| `codex.*`, `antigravity.*`, `cursor.*` | model IDs per tier, taken from each CLI's model menu. Blank = don't pass `--model`/`--effort` |
| `cursor.altFamily` | a model from a family you don't otherwise have, so Cursor can be your cross-family checker |
| `maxParallelWorkers` | parallel workers (start at 3–4) |
| `reviseLimit` | REVISE rounds before you're asked (default 2) |

Role preferences, the effort rubric and the pipeline live in `skills/orca-pods/SKILL.md`
(plus `modes.md`, `practices.md` and `templates.md`). Edit them in your clone and re-run
`node install.mjs` to update every agent. After 5–10 runs, the verdict history in
your `REPORT.md` files shows which agent does which role best on *your* code, so
reorder the preference table to match.

`retro` drafts proposed skill changes in `.pods/proposals/` and never edits global skills directly.

## What the installer changes

| Location | Change |
|---|---|
| `~/.claude/skills/`, `~/.codex/skills/`, `~/.gemini/config/skills/` | adds `orca-pods/` and `orca-pods-worker/`. Existing skills aren't touched, and shared or symlinked folders are handled once |
| `~/.config/opencode/skills/`, `~/.cursor/skills/` | same skills, **only if** that agent doesn't already load them from Claude's or Codex's folder, to avoid duplicates |
| `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/AGENTS.md` | appends a short rules block between `<!-- orca-pods:start/end -->` markers; your own text is kept |
| `~/.config/opencode/AGENTS.md` | gets the block **only if the file already exists** (otherwise OpenCode reads `~/.claude/CLAUDE.md`) |
| Cursor CLI | nothing (it has no global rules file); the `[ORCA-PODS]` header in each task spec carries the protocol |
| `~/.claude/settings.json` | adds `"effortLevel": "medium"` only if you have no `effortLevel` |
| `~/.codex/config.toml` | adds, only if missing: `model_reasoning_effort = "medium"`, `plan_mode_reasoning_effort = "high"`, `[agents] default_subagent_reasoning_effort = "low"` (tagged `# orca-pods`) |
| `~/.codex/agents/` | adds `explorer_fast.toml` and `reviewer_deep.toml` (kept if present, unless `--force`) |
| `~/.orca-pods/` | `models.json` (re-installs only **add** keys), `bin/pods-doctor.mjs`, `bin/agents.mjs`, `state.json`, a copy of this README |
| Old Gemini CLI copies | when upgrading from v1.3 or earlier, removes the pods skills and rules from `~/.gemini/skills` and `~/.gemini/GEMINI.md`, except where another agent shares them |

Every modified file is backed up first as `<file>.bak-orca-pods-<timestamp>`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `orca status --json` fails | Open Orca, enable Settings → AI Capabilities → Orchestration (older: Experimental), and run it from a terminal inside Orca |
| Doctor says `orchestration skill: missing` | Same setting, then **Update** global skills in Orca's Agents settings and restart your sessions |
| The agent used plain Orca orchestration instead of pods | Say "orca-pods" or a pods mode explicitly; pods only triggers on those words |
| A flag is rejected | Tell the coordinator to re-read `orca skills get orchestration --full`, and update Orca's skills if the guide looks old |
| Codex can't commit | Expected in Codex's sandbox; the coordinator commits worker changes with `git -C <worktree>` |
| Effort seems ignored in Claude | `CLAUDE_CODE_EFFORT_LEVEL` is set somewhere. Remove it |
| Antigravity always uses one model | Fill the `antigravity` tiers in `~/.orca-pods/models.json` |
| Doctor shows `gemini*` with a legacy warning | Gemini CLI is still installed. Pods uses Antigravity first; remove `gemini` unless you rely on a paid Gemini API or Enterprise key |
| An agent keeps failing | It's marked unavailable for that run automatically. Check its login or quota with the doctor |
| A worker sits waiting for input | It probably started an interactive skill. Check that the doctor shows `rules: yes` for that agent |
| Cursor lists the pods skills twice | Cursor loads both `~/.claude/skills` and `~/.codex/skills`; same content, harmless |
| OpenCode doesn't follow the rules | You created `~/.config/opencode/AGENTS.md` after installing. Re-run the installer |
| Skill not found | Run the doctor, re-run `node install.mjs`, and restart the session |

## Limitations

- Orca's orchestration is still evolving. Pods takes every command from Orca's
  version-matched guide, but if Orca changes how orchestration *works*, the pods flow needs re-checking.
- More agents means more tokens: `standard` uses roughly 4–6 sessions per work item. Use `quick` for small things.
- Checks are only as good as your test suite. Verifiers add tests where they're missing,
  but a real suite makes the setup far stronger.
- Role preferences are sensible defaults, not benchmark results. Tune them with your own reports.

## Working with other agents and skills

**Other agents** (Copilot, Grok, Pi, …): copy `skills/orca-pods` and
`skills/orca-pods-worker` into the agent's global skills folder (and add the rules block
to its global rules file, if it has one). Add its Orca agent ID and model family to the
tables in `skills/orca-pods/SKILL.md`, and to `bin/agents.mjs` if you want the installer
and doctor to handle it.

**Other skill packs** (for example superpowers or mattpocock-skills) stay installed and active:

- The **coordinator** may use them freely, especially brainstorming and grilling during the brief.
- **Workers** may use non-interactive ones (TDD, debugging, verification, code review).
  The rules block tells them to skip interactive planning skills.
- If a pack fights the pods flow, a `retro` surfaces it as a repeated slip.

## Updating and uninstalling

```bash
cd orca-pods
git pull
node install.mjs              # update; safe to re-run
node install.mjs --uninstall  # remove everything the kit added
```

Uninstalling removes the skills, rules blocks, Codex agents, `~/.orca-pods` and the
settings keys the installer added. Backups stay next to the files that changed.
See [CHANGELOG.md](CHANGELOG.md) for what changed in each version.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Ron Hedwig Zape

## Acknowledgments

- [Orca](https://github.com/stablyai/orca) by Stably AI, whose orchestration skill provides the mechanics pods builds on.
- Andrej Karpathy, and Lauren Tan ([pstack](https://github.com/cursor/plugins/tree/main/pstack)),
  for the working practices the skills encode.
- The [Agent Skills](https://skills.sh) ecosystem.

*Orca Pods is an independent project. It isn't affiliated with Stably AI, Orca Security,
Anthropic, OpenAI, Google, Cursor or OpenCode.*
