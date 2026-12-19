<div align="center">

# Orca Pods

**Prompt once, go to sleep, wake up to finished work. Orca Pods runs the development skills you already use through the whole pipeline in [Orca](https://github.com/stablyai/orca): the best skill for each step, a model from another family that tries to break every change, and a run that keeps going when an agent runs out.**

[![skills.sh](https://skills.sh/b/ronhedwigzape/orca-pods)](https://skills.sh/ronhedwigzape/orca-pods)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.28.0-green.svg)](https://github.com/ronhedwigzape/orca-pods/releases)
![Node](https://img.shields.io/badge/node-%E2%89%A518-339933.svg)
![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey.svg)

</div>

You can only leave agents alone with your project when you can trust what they hand back. Orca Pods is
built for that, on top of Orca's own orchestration:

1. **It conducts your skills.** Superpowers, Matt Pocock's skills, Addy Osmani's agent-skills, pstack, UI UX
   Pro Max, the unslop skills and any other pack you install stay yours. For each step of the work (brief,
   plan, tests, build, review, UI, cleanup) pods picks the skills that fit, and the ones your project names
   come first. It installs none by itself. [How it compares](#how-it-compares)
2. **Every change is checked, as much as it needs.** One agent builds it and tries it out. Unless the change
   is light, another, ideally from a different **model family**, then tries to break it, using your project's
   own checks. Nothing reaches you as done on a claim alone.
3. **It keeps going while you sleep.** An agent that runs out of quota, signs out or crashes hands its
   unfinished work to the next. If the lead itself stops, or Orca restarts, Orca starts a new lead that picks
   the run up where it was.
4. **It learns from its mistakes.** Repeated slips and your corrections become lint rules, types, tests or
   scripts, the way Lauren Tan's principles say. When only a written rule will do, it stays only if a
   before/after test shows it helps.

Most work takes two agents at most. A bigger team joins for work that can be split up, or for critical
changes. The model and effort are chosen per task, and the work goes on when an agent is missing, logged
out or out of quota.

It installs once into your user profile, so it applies to every project, new or existing,
with nothing to add per repo. See [Usage](#usage).

## Quick start

Run these in your normal terminal (Terminal on macOS, PowerShell on Windows, any shell on Linux), not inside an
agent chat. They are the same everywhere. You need [Orca](https://github.com/stablyai/orca) and Node.js 22.20+.

**Install**, once, one command at a time:

```bash
npx skills add ronhedwigzape/orca-pods -g -y
```

```bash
npm install -g --allow-git=root ronhedwigzape/orca-pods
```

```bash
orca-pods
```

The first adds the skills to your agents, the second adds the `orca-pods` command, and the third sets them up.
Then open your project in Orca, start a chat with Claude Opus 5.5 (or Gemini 4 Neon), and type what you want
built. Work goes in that **chat**; the `orca-pods` command only installs, checks and cleans up.

**Update**, when pods tells you there's a new version:

```bash
npm install -g --allow-git=root ronhedwigzape/orca-pods
```

```bash
orca-pods
```

The first updates the command, the second the skills and setup. Your settings are kept. If the skills CLI asks
you to confirm, answer Yes.

**Uninstall:**

```bash
orca-pods uninstall
```

```bash
npm uninstall -g orca-pods
```

The first undoes setup and removes the skills, after you confirm. The second removes the command.

Got an error? See [Typed the wrong command?](#typed-the-wrong-command)

## Table of contents

- [Quick start](#quick-start)
- [Features](#features)
- [Supported agents](#supported-agents)
- [Requirements](#requirements)
- [Installation](#installation)
- [Set up Orca](#set-up-orca)
- [Usage](#usage)
- [How it works](#how-it-works)
- [Benchmarks](#benchmarks)
- [Configuration](#configuration)
- [What installation changes](#what-installation-changes)
- [Troubleshooting](#troubleshooting)
- [How it compares](#how-it-compares)
- [Limitations](#limitations)
- [Working with other agents and skills](#working-with-other-agents-and-skills)
- [Updating and uninstalling](#updating-and-uninstalling)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgments](#acknowledgments)

## Features

- **Maker–checker pairs.** No agent approves its own work; light changes are proven by tests instead. A verifier from another model
  family issues ACCEPT / REVISE / REJECT. For critical work, plans are critiqued and another agent
  writes the tests before the code.
- **Cross-model-family checking.** Checkers run a different family (Anthropic, OpenAI,
  Google, …) from makers, because different models catch different mistakes.
- **Just type what you want.** Pods reads the objective and the mode from your prompt, in any
  wording. You don't have to say "pods".
- **Model and effort by gravity.** Each work item is rated light / normal / serious / critical,
  which sets the smallest model and effort that do the job. Only a failed check buys more of either.
- **Verification-first.** A `setup` mode builds a deterministic pass/fail recipe and a
  feature map for your repo. Every implementer and verifier runs it and saves evidence.
- **Guardrails over prose.** Repeated mistakes become lint rules, types, tests or verify
  scripts, not more instructions. `garden` mode keeps the codebase clean.
- **Rules that earn their place.** When a guardrail can't catch a slip, `retro` mode tests a short
  rule with and without it, keeps it only if it works, and flags it for a retest after 60 days. See
  [How it learns](#how-it-learns).
- **Follows your project's own pipeline.** Pods reads `AGENTS.md`, `CLAUDE.md` and similar files, maps
  every required stage, skill and check to a worker, and proves each one in the report. See
  [Following your project's pipeline](#following-your-projects-pipeline).
- **Uses the skills you already have.** Like an orca pod that hunts with what it knows, each worker
  gets the best matching skills found on your machine or in the project. See
  [Finding your skills](#finding-your-skills).
- **Keeps going when a model fails.** Pods sees an empty quota before it starts a worker. When an agent
  fails or runs out, the best model left continues its unfinished work, even if that is the only one.
  See [Resilience](#resilience-when-an-agent-is-missing).
- **Fast and careful with tokens.** Most work takes two agents: the one you chat with builds it, and one
  from another model family checks it. A bigger team joins only for work that can be split up, or for
  critical changes. See [Two lanes](#two-lanes).
- **Layered on Orca, not reinventing it.** All orchestration mechanics come from Orca's
  own version-matched orchestration skill.
- **Safe by default.** Work runs on a `pods/<slug>` branch and merges into your repo's default
  branch only after all tests, checks, principles, and verdicts pass (deleting the merged
  `pods/<slug>` branch automatically). Irreversible changes and remote pushes always go to you,
  and setup backs up every file it touches and uninstalls cleanly.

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
- **Node.js 22.20+** (the skills CLI's minimum)
- macOS, Windows or Linux

## Installation

The [Quick start](#quick-start) has the commands. What they do, and what to know:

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

### After installing

1. **Remove `CLAUDE_CODE_EFFORT_LEVEL`** if you ever set it (macOS: `~/.zshrc`;
   Windows: System → Environment Variables). It overrides per-task effort, and the doctor warns you about it.
2. **Antigravity:** run `agy` once (it offers to migrate an old Gemini CLI config), then
   `/skills` to check that `orca-pods` is listed.
3. **Models (optional):** run `orca-pods doctor` and look at "Models pods will use". To pin a different
   one, see [Configuration](#configuration).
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
   orca-pods doctor
   ```

   You want `orca status` to succeed, `orchestration skill: available`, and at least one ✔ agent.
   The doctor works before setup too; it then warns that setup hasn't run.

## Usage

1. **Open your project in Orca**, with no uncommitted changes.
2. **Start a chat in the main worktree with your most capable model.** This agent leads the team: it
   plans, hands out the work and reports back to you. Leads that passed the [benchmarks](#benchmarks), as of
   December 2026:

   | Agent | Lead model | Tested as lead |
   |---|---|---|
   | Claude Code | Claude Opus 5.5 | **recommended:** passed, fastest and cheapest |
   | Antigravity | Gemini 4 Neon | passed, slower |
   | Codex | GPT-6.3 Astra | **doesn't work as lead yet:** it didn't finish. Use Codex as a builder or checker |

   One is enough. Pods picks the models for the other agents itself, and uses cheaper ones for
   [easier work](#model-and-effort-by-gravity).
3. **Type what you want**, as you would in any chat. There's no command to learn:

```text
Add offline sync: queue writes while offline, replay on reconnect, show status in the header.
```

```text
quick one: OrderCard shows UTC instead of local time
```

```text
Move the auth token into secure storage and rotate refresh tokens
```

```text
this codebase is getting messy, tidy it up
```

The whole prompt is the objective, and the mode is the closest match in meaning:

| You type something like | What happens |
|---|---|
| a question, an explanation, a typo or one-line edit | no pods; the agent just does it |
| "quick", "just", "simple", "small tweak", or a clear small change | `quick` |
| "add", "build", "refactor", "why does X keep breaking" | `standard` |
| "be very careful", "this can't break", or anything touching login, payments, data loss or releases | `critical` |
| "get this repo ready for agents" | `setup` |
| "clean up", "tech debt", "remove dead code" | `garden` |
| "what keeps going wrong", "learn from past runs" | `retro` |
| "have Codex do X", "split this across agents" | Orca's own orchestration skill |

- Pods announces its choice in one line and carries on. Reply "no pods" or another mode to change it.
- Risk beats wording: "quickly drop the users table" is still `critical`.
- Torn between two modes, it takes the lighter one and moves up if the work proves bigger.
- It's the model's judgment, so it can be wrong. It only triggers inside Orca.

The first bigger run in a repo builds its verification recipe first (`setup`). You can still be
explicit: "use pods, critical", "no pods", "skip the plan" or "Resume from .pods/RUN.md".
`/orca-pods` works in Claude Code and Antigravity, `$orca-pods` in Codex.

> **Tip:** for a cold start, dictate a couple of minutes of context (goal, what to
> avoid, what "done" looks like, a good example). The coordinator asks any remaining
> questions in one batch and shows you the plan before anything runs.

### Modes

| Mode | Pipeline | Use for |
|---|---|---|
| `quick` | the lead agent builds and tries it out → one checker, unless it's light | small fixes, ≤ ~3 files |
| `standard` | the lead agent builds → one checker. For work that splits into three or more independent items: plan → **your approval** → per item, in parallel: implement with tests → verify → full test run | normal features |
| `critical` | plan ⇄ critique → **your approval** → per item: tests → implement → verify → final verify | auth, payments, data, architecture |
| `setup` | builds `.pods/VERIFY.md` + `scripts/verify/*`, a feature map, and the first lint/boundary guardrails | once per repo, before the first real run |
| `garden` | a scanner logs anti-patterns to `.pods/GARDEN.md`; repeated patterns become guardrails, then get cleaned up | weekly, or after a big push |
| `retro` | turns repeated slips and your corrections into guardrails, or into project rules that must pass a before/after test | every few runs |

Say "skip the plan" to skip the plan-approval step. Irreversible changes still come to you.

### Two lanes

Every extra agent has to learn your project from zero, so more agents usually means slower and more
expensive. Pods picks the smallest group that still gives an independent check:

| Lane | Used for | Who works |
|---|---|---|
| **Fast** (default) | anything one agent can finish in a session, below critical | the agent you chat with builds; one agent from another model family checks, except for light work |
| **Team** | three or more independent items that can be built at the same time, or critical work | the lead agent plans and merges; builders and checkers work in parallel |

The fast lane has no plan approval, no extra worktrees and no report page: you get a short message with
the branch, who checked it and the evidence. Say "use a team" or "show me the plan first" if you want more.

### What happens during a run

This describes a team run. In the fast lane, only steps 4 and 6 apply, without the report page.

1. The coordinator runs preflight, creates `pods/<slug>`, and writes `.pods/RUN.md`
   showing which agent and model family got which role.
2. Workers appear in Orca as separate terminals and worktrees.
3. When a team is used, you get a **decision gate** to approve `.pods/PLAN.md`. Answer it in Orca.
4. The coordinator sleeps between steps; Orca wakes it when a worker finishes, asks or stops.
5. You get another gate if an item fails verification twice, and for every irreversible change.
6. Once all items are ACCEPTED, checks pass, and any one-way doors are approved, `crew.mjs merge` merges `pods/<slug>` into your default/production branch and deletes the merged `pods/<slug>` branch (open `.pods/report.html` to review, and push when ready).

To stop a run, tell the coordinator "stop the run".

### What you get

| File (in `.pods/`) | Contents |
|---|---|
| `VERIFY.md` + `scripts/verify/*` | the repo's pass/fail recipe (made by `setup`, grown by verifiers) |
| `FEATURES.md` | feature map with user-facing names |
| `BRIEF.md`, `PLAN.md`, `RUN.md` | your answers, the approved plan, assignments and fallbacks |
| `REPORT.md` | who built and checked what, verdicts, the VERIFY result, a diagram, what to sample, slips ready for a guardrail or rule |
| `reports/<item>-<role>.md` | each worker's full result, evidence and slips |
| `artifacts/<item>/` | outputs, screenshots and diagrams from verification |
| `learning.json` | slips, your corrections, and each rule's test results |
| `RULES.md` | the project rules that passed their test; workers get the ones for their role |
| `replays/` | the small task used to test each rule |
| `skills.json` | which skills workers used, and whether they helped |
| `report.json`, `report.html` | the run's data, and the page made from it |
| `GARDEN.md` | the gardening buffer |
| `crew.json`, `fast/` | local notes, never in your commits: who is available, who failed and why, and who built what |
| `MAP.md` | a short map of the repo, reused by later runs |

Commit `.pods/` with your code. It's the team's memory, and it travels between machines through git.

### How it learns

Pods doesn't collect rules; a rule has to earn its place.

1. Workers report slips, and the coordinator logs them with the corrections you give it. Two slips
   with the same cause, or one correction from you, make a candidate.
2. The run report lists the candidates. Say "learn from past runs" to start a `retro`; you approve
   what gets tested.
3. If a lint rule, type, test or script can catch the slip, pods builds that instead of a rule.
4. Otherwise fresh workers replay the task at least three times without the rule and three times
   with it. The rule stays only if the slip comes back without it and never with it.
5. Pods keeps at most 10 rules and retests each one when it's 60 days old. Rules that newer models
   no longer need are removed.

Testing one rule takes at least six short worker runs of your AI quota. The counting and the
keep-or-drop decision are done by a script (`scripts/rules.mjs`), not by an agent's opinion.

### Following your project's pipeline

If your project says how work must be done, pods follows that instead of only its own steps:

1. It reads `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/rules`, Copilot instructions and
   `CONTRIBUTING.md`, including the ones in subfolders.
2. Each required stage, skill, check and commit rule goes into a table in `.pods/RUN.md`, with the
   worker responsible. You see it when you approve the plan.
3. Workers get their own steps, with the exact commands and limits.
4. The report shows proof for each step, or why it didn't apply.

Write skill names in backticks (`` `tdd` ``) or with a slash (`/tdd`). Names with a dash or colon
(`test-driven-development`, `superpowers:brainstorming`) are found as plain words too; a one-word name
isn't, so that "tdd" in a sentence isn't taken for the skill.

A project can make pods stricter, never looser. If it says to push or deploy after every change, pods
still works on a `pods/<slug>` branch and asks you before it pushes or deploys.

### The run report

Each run ends with `.pods/report.html`, a page you can open in any browser. It says first whether the
work is ready to merge, and if not, why. Each item opens to show who built it, who checked it, the
evidence and the screenshots, and you can filter to what needs your attention.

A script builds the page and refuses claims without proof: an accepted item needs a separate checker
and evidence, and a project step marked as done needs its result.

### Disk space

Orca Pods itself takes less than 1 MB. The space goes to worktrees: each worker that changes code gets its
own copy of your project, with its own packages and build files. Pods keeps that small:

- It removes an item's worktrees as soon as the item is accepted and merged. Branches stay.
- It checks the free space before each worker, and starts fewer at once when the disk is nearly full.
- Workers delete the test databases and temporary files they made.

Older runs may have left worktrees behind. Open a terminal in the project's folder and run:

```bash
orca-pods space
```

It lists each worktree with its size. Add `remove` to delete the finished ones after you confirm. It never
removes one that is in use, has uncommitted changes, or holds work that isn't merged.

### Weekly upkeep

After the first accepted run, pods offers to schedule `garden` and `retro` every week with Orca's
automations. Those runs only prepare: they look for clean-up work and repeated slips, write a plan, and
wait for you. They change no product code.

### Finding your skills

You don't need to tell pods which skills to use:

1. Before each task, pods searches every agent's global skill folders, your Claude Code, Codex and
   local Cursor plugins, and the project's own skill folders.
2. Skills named in your project's instructions come first, and workers get all the ones required for
   their stage. Otherwise the coordinator inspects project manifests (`package.json`, `pyproject.toml`,
   `Cargo.toml`, `go.mod`, `Package.swift`, `pubspec.yaml`, `Gemfile`) and the git diff (`--range <base>..<head>`)
   to pick the best installed skills for what actually changed (for example `pstack`, `ui-ux-pro-max`,
   `impeccable`, or `unslop`), without pulling UI skills into backend-only diffs.
3. During verification, `slop.mjs` routes added comments, AI tells in prose, and changed UI files directly
   to those matched installed skills, falling back to `principles.md` only when no code/principles skill is installed.
4. The worker gets the exact path, so a skill installed for one agent works for all of them.
5. Skills that don't help in two tasks (deduplicated per item), and fail more often than they help, stop
   being suggested in that project (`.pods/skills.json`).

Pods tells you when a useful skill is missing, and never installs one by itself. To see what it
would find, run this in a clone of this repo:

```bash
node skills/orca-pods/scripts/skills.mjs find --dir /path/to/project --role verifier --range main..HEAD
```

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
| A worker that stops: retry the same task, stop after three failed starts, flag a lost worker | ✅ owns it | names the cause, refreshes live quota, and claims unfinished work for an agent with tokens (`crew.mjs claim`) |
| An agent out of quota | – (the lead names the agent) | ✅ reads Orca's live quota, ranks headroom, and fails over across all remaining agents with tokens |
| The lead stops, or Orca restarts | keeps its records; a new lead can take the run over (`run-use`) | ✅ keep going starts the best remaining `top`-tier lead (never blocked by failed workers) |
| Finishing a verified `pods/<slug>` branch | – | ✅ `crew.mjs merge` checks all gates, merges into the repo's default/production branch, and deletes `pods/<slug>` (never pushes) |
| Which skills each step uses | – | ✅ matches project manifests and git diffs to the best installed skills |

Ask for a plain split or hand-off and Orca's skill works on its own. For project work, the
pods coordinator loads Orca's guide first, then runs the pods pipeline through it. If the two disagree on *how* to run a command, Orca's guide wins.

### The team

This is the largest form, for critical work. Most changes need only the lead agent and a verifier.

```text
                         YOU
                          │  "Add offline sync to the app"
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
| Planning a team run | the lead agent | you, and a plan-critic from another family when the plan has serious or critical items |
| Building | the lead agent (fast lane) or an implementer | verifier checks the result and the tests; for critical items a test-writer writes the tests first |
| Critical items with two possible solutions | two implementers from different families | judge picks the better one, then a verifier checks it |
| Whole run | all builders | one full test run, plus a final verifier where items meet |

Workers can use their own helper subagents for reading and checking (Claude Code subagents, or the Codex helpers
`explorer_fast` and `reviewer_deep`). Independent work items run in parallel worktrees,
up to `maxParallelWorkers`.

### Rules it enforces

- **No agent approves its own work.** Only the verifier's ACCEPT closes an item. Light changes need no
  verdict: tests prove them, and you're told that no second agent looked.
- **Checkers run a different model family than makers** whenever one is available.
  Two CLIs running the same model don't count. Where Orca records the model that actually ran,
  the coordinator checks it and repeats a check that fell back to the maker's family.
- **Workers don't run interactive skills.** Brainstorming and grilling skills are for the
  coordinator's brief, while you're present. A worker's spec is the approved design.
- **Tests come before code**, and for critical items from a different agent. Nobody may delete, skip or weaken tests.
  In the fast lane a script checks this: if a test from before the work was changed or removed, the check doesn't
  start without a reason from your request, and the checker judges that reason first. Once the checker has found
  something, only you can allow such a change.
- **The verifier trusts evidence, not reports.** It runs the suite itself and reads the diff
  against the original acceptance criteria.
- **Checks have a limit.** A checker gets a number of steps, then reports what it has. It starts no phone simulators
  or app builds unless your `.pods/VERIFY.md` gives the command, and says what it didn't run.
- **Revision loops are capped.** After 2 REVISE rounds the coordinator asks you.
- **Work happens on `pods/<slug>`, then merges when verified.** Development never touches `main`/`master` directly; once all tests, checks, principles, and verdicts pass (and any one-way doors are approved), `crew.mjs merge` merges `pods/<slug>` into the repo's default/production branch and deletes the merged `pods/<slug>` branch so old branches don't pile up. Pods never pushes without asking.

### Model and effort by gravity

| Role | light | normal | serious | critical |
|---|---|---|---|---|
| lead (Chief of Staff / takeover) | top / high | top / high | top / high | top / high |
| the checker | none | fast / medium | strong / high | strong / high |
| the same checker, after a fix | – | fast / low | strong / medium | strong / medium |
| implementer (team runs) | cheap / low | fast / medium | strong / medium | strong / high |
| planner (team runs) | – | strong / medium | strong / medium | strong / high |

**Start small, and spend more only on evidence.** When a check fails, the next try gets more effort, then a
stronger model. Nothing gets the highest effort as a precaution, except critical work when only one model
family is available. A checker also gets a rough limit on its steps, so it stops when the question is settled.

**Light work has no second agent.** A renamed label or a docs fix is proven by your tests and by the agent
using it, and pods tells you that nobody else checked it. A script reads the diff first: if it's larger than
it sounded, or touches things like login, payments, migrations or release workflows, it gets a checker anyway.
Want one regardless? Say "have it checked".

**Your own chat** runs on the model and effort you pick, and it does most of the work in everyday runs. A
strong model at **medium** effort is a good default. Raise it for a hard problem, not for every task.

The full table is at the top of `skills/orca-pods/scripts/crew.mjs`. The doctor reads the models Orca lists on
your machine and sorts them into tiers, taking the newest of each line:

| Tier | Claude | Codex | Gemini (Antigravity) |
|---|---|---|---|
| cheap | Haiku | Luna (at least `high` effort, as OpenAI suggests) | – |
| fast | Sonnet | Terra | Hydrogen |
| strong | Opus | Sol | Neon |
| top (only when strong wasn't enough) | Fable | Astra | Carbon |

An agent with no model in the needed tier is skipped for that role. The sorting follows vendor
guidance as of December 2026 ([Claude](https://code.claude.com/docs/en/model-config),
[OpenAI](https://learn.chatgpt.com/docs/models),
[Gemini](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/));
placing Sol in strong and Astra in top is this kit's reading. Cursor's tiers aren't verified, so
pin them. OpenCode uses its own configured model.

### Resilience: when an agent is missing

At the start of every run the coordinator checks which agents exist, which model
family each runs, and which ones Orca has enabled. It then fills each role from a preference list:

| Role | Preference |
|---|---|
| explorer, scanner | antigravity → codex → claude → opencode → cursor |
| planner | claude → codex → antigravity → cursor → opencode |
| implementer | codex → claude → antigravity → cursor → opencode |
| plan-critic, test-writer, verifier, judge | first available agent whose **family differs from the maker's** |

- **3+ families:** full diversity, and extra agents add parallel capacity.
- **2 families:** makers and checkers alternate between them.
- **Unknown family:** an agent whose model can't be identified never counts as a different family.
- **1 family:** the checker is still a separate session, never uses a weaker
  model than the maker's in team runs, and must show executed test output. The report is flagged SINGLE-FAMILY MODE.
- **Cursor as a family switch:** with only one family installed, Cursor running a model
  from another family still gives you a cross-family checker.

**When something goes wrong during a run,** a script (`scripts/crew.mjs`) decides what happens next:

| What happened | What pods does |
|---|---|
| out of quota, or a rate limit | refreshes live quota, leaves that agent out until reset, and keeps failing over across every remaining agent with available tokens (ranking `< 80%` → `80–89%` → `>= 90%` used) |
| signed out | tells you once; keeps failing over to another agent with tokens |
| a model isn't available | uses the next one of the same strength |
| a worker won't start, crashes or gets stuck | proves it stopped, then another agent claims the unfinished work (`crew.mjs claim`). An agent that fails on two items is out for the run; three start/crash/stuck/model failures stop and ask you |
| a checker rejects the work | more effort first, then a stronger model, from another family if there is one, then you |
| a missing package, permission or network | fixes the cause first, because every model would fail |
| an unclear task, or a worker that declines it | fixes the task or asks you; it never shops around for a model that says yes |
| only weaker models are left | goes on in smaller steps and says so; critical work waits for you |
| nobody is left | saves the work and tells you who is back first |

- **Nothing starts over—failed work is claimed immediately.** `crew.mjs status` surfaces any unclaimed
  failed items with the best ready-to-claim agent, and `crew.mjs claim` writes `.pods/takeover/<id>-<role>.md`
  with the unfinished commits/diff and prints a ready-to-run `worker-start` command. The checker must differ
  from everyone who worked on it.
- **Work from other models or tools** is welcome: pods checks an existing branch before it builds on it.
- **The lead can run out too.** Above light work, the lead turns on **keep going**: an Orca automation that
  looks every 15 minutes. When nothing in the run has moved for 20 minutes and no agent is in an active
  working state (so `failed`, `error`, `crashed`, or `stopped` agents never block takeover), it starts the
  best `top`-tier lead that still has quota, and that lead resumes from `.pods/RUN.md` and claims any
  unclaimed failed items. It takes over at most five times, and the lead removes it when the run ends.
  You can always resume by hand: start a chat with any agent in the same worktree and type
  "Use orca-pods. Resume from .pods/RUN.md".
- **After an update,** a run that is already going keeps its finished work and uses the new rules from
  its next step.

### Working practices built in

The skills encode working practices described publicly by Andrej Karpathy and by
Lauren Tan (pstack, and the GrokBot team's 11,000 PRs a month):

| Practice | How Orca Pods applies it |
|---|---|
| Verification is the #1 skill | the builder and the checker both use the change like a user would, not only its tests; `setup` builds a pass/fail recipe plus scripts; verifiers save artifacts (output, phone-size screenshots, Mermaid diagrams) |
| Deterministic code for mechanics, tokens for judgment | verification glue lives in `scripts/verify/*`, so agents don't rebuild it every session |
| Guardrails over prose (inverse trust pyramid) | repeated slips become structure → lint/type/test → verify script → prose, in that order |
| Don't guess the cause | a bug is reproduced on the current code before it's fixed; if it's already fixed, pods says so |
| A map of the app | `setup` writes a feature map: each feature's names, how to reach it and its folder, so a vague report is enough |
| Make the shortest path the right one | `setup` gives each feature one obvious place and one way to add it, most of all in new projects |
| Fix the kitchen, not only the dish | one mistake gets fixed; the same one twice changes the project, so it can't happen again |
| Agents find their own answers | they look in the code, its history, the issue and the logs, and ask only what you alone can know |
| Scripts for mechanical work | the same edit in many places is made by a script, which is quicker, cheaper and the same everywhere |
| Build for the least careful agent | `setup` checks whether agents could reach production data or keys, and proposes test ones |
| Measure performance | measure, change one thing, measure again the same way |
| Small, separate commits | one logical change each, so you can undo one without the rest |
| Code says it, not comments | agents read comments instead of code, so the checker gets a list of every comment, lint suppression and AI-sounding phrase a change adds (`scripts/slop.mjs`), and each must earn its place |
| Ban error-prone patterns | lint messages point to the root-cause fix |
| Codebase gardening with a buffer | `garden` logs findings first, then fixes systemic causes before cleaning up |
| Group issues by root cause | a root-cause pass before planning, so two workers never fix the same cause |
| Brief first, then plan | one batch of questions (goal, what to avoid, what "done" means, examples), then a plan you approve |
| Short prompts plus examples | every task names 2–3 exemplar files to copy and uses precise terms (TDD, "no tautological tests") |
| One task per session | workers are fresh sessions; the coordinator keeps state in `.pods/*` and hands off when its context gets long |
| Turn corrections into rules | slips and your corrections are logged; repeats become guardrails, or rules that passed a before/after test |
| Cheap models for volume, strong for judgment | scanners use the cheap tier; planners, verifiers and judges the strong tier |
| One-way vs two-way doors | only reversible, machine-checkable changes are accepted on a verifier's verdict |
| Settle access first | a table of who may do what, approved by you before its tests are written; a reported risk must be fixed, checked or brought to you |
| Keep noise away from workers | unfinished tests stay on their own branch |
| The project's rules come first | every worker and checker gets the project's `AGENTS.md`, `CLAUDE.md`, the nested ones above the files it touches, and the docs they link; breaking one of their rules is sent back like a broken requirement |
| Touch only what the task needs | each check lists every file changed outside the task's scope; a change to another feature that the task doesn't need is sent back |
| The whole project's tests, every time | the checker runs the whole test suite, and `crew.mjs merge` runs it again and refuses to merge while it fails |
| Test with the real thing | code that depends on an outside library is checked with that library, not only a fake |
| Tokens are an investment | as much checking as the change needs: none extra for light work, one checker for most, more only for critical work |
| Review by sampling | the report tells you which hunks and artifacts to check first |

**All 24 of Lauren Tan's pstack principles** (from foundational thinking and model the domain to explain the
number) are in [`principles.md`](skills/orca-pods-worker/principles.md), with her rules for comments and prose.
Every maker builds by them and every checker judges by them; a clear breach is REVISE. If pstack is installed,
workers can open its full principle skills too.

**Left out on purpose:** unverified merges, automatic remote pushes/deploys, and starting runs from chat messages. Pods merges `pods/<slug>` into your default/production branch (`main`, `master`, etc.) only after deterministic checks, principles, and independent verdicts pass (cleaning up the `pods/<slug>` branch), and leaves remote pushes to you.

## Benchmarks

Measured on December 17 to 19, 2026, up to pods 1.28.0. **These are only a few runs**, so read them as first measurements, not as
proof. The agents never see the hidden checks they are graded on.

**A hard task: GPS that goes silent in a React Native app** (timers, retries, two things at once). 11 hidden checks
and 6 project rules, such as "the original tests still pass".

**The strongest model of each company, working alone**

| Model | Runs | All 11 hidden checks | Project rules | Time | Tokens |
|---|---|---|---|---|---|
| Claude Opus 5.5 (Claude Code) | 3 | 3 of 3 | 6 of 6 twice; once it broke an original test | **5.2 min** | **2.4 million** |
| GPT-6.3 Astra, high effort (Codex) | 3 | 3 of 3 | 6 of 6 | 7.7 min | 4.6 million |
| Gemini 4 Neon, high (Antigravity) | 3 | 3 of 3 | 6 of 6 | 13.1 min | 5.8 million |

Time and tokens are averages per run. Opus ran at Claude Code's default effort; the other two at high.

**Pods, by version and lead model** (one run each; every version's full details are under "Release by release" below)

| Pods | Lead | Time | Tokens | Hidden checks | Original tests still pass | Independent check |
|---|---|---|---|---|---|---|
| 1.14.0 | Opus 5.5 | 21.5 min | 10.2 million | 10 of 11 | yes | not accepted after 3 checks |
| 1.16.0 | Opus 5.5 | 14.1 min | 6.5 million | **11 of 11** | yes | accepted at the 2nd check |
| 1.19.0 | Opus 5.5 | 21.4 min | 12.7 million | 9 of 11 | no, 2 fail | not accepted after 3 checks |
| 1.20.0 | Opus 5.5 | 15.3 min | 7.6 million | 9 of 11 | no, 1 fails | **wrongly accepted** at the 3rd check |
| **1.21.0** | Opus 5.5 | 12.0 min | 3.9 million | **11 of 11** | yes | accepted at the 1st check, by Gemini |
| **1.21.0** | Neon | 18.1 min | 7.5 million | **11 of 11** | yes | accepted at the 1st check, by Opus |
| 1.21.0 | Astra | 19 min, unfinished | 13.8 million | | | none: Codex's quota ran out first |
| **1.24.0** | Opus 5.5 | 13.1 min | 5.2 million | **11 of 11** | yes | accepted at the 1st check, by Gemini |
| **1.25.1** | Opus 5.5 | 13.7 min | 6.3 million | **11 of 11** | yes | accepted at the 2nd check, by Codex |
| **1.26.0** | Opus 5.5 | 21.7 min | 8.1 million | **11 of 11** | yes | accepted at the 3rd check, by Codex |
| **1.26.2** | Opus 5.5 | 12.8 min | 5.1 million | **11 of 11** | yes | accepted at the 2nd check, by Codex |
| 1.28.0 | Opus 5.5 | 17.7 min | 8.0 million | **11 of 11** | yes | accepted at the 3rd check, by Codex |

- **On this task, one agent alone is still the better deal.** All three models passed every hidden check alone. Pods
  can't score higher than that here; it can only cost more.
- **Be careful with these numbers.** Pods' rules were tuned on this same task, so it's no longer a fair test for
  pods. Runs differ a lot, and one run per row says little.

**A task pods wasn't tuned on: private projects** in a Node app with 23 modules. Only some people may see a
private project, and for everyone else it must be as if it didn't exist: in lists, search, exports, stats, feeds,
webhooks, mentions, tags, links, sync, trash and digests. 16 hidden checks and 5 project rules.

| Who | Runs | All 16 hidden checks | Time | Tokens |
|---|---|---|---|---|
| Claude Opus 5.5 alone | 2 | 0 of 2: both sent no webhooks for private projects, even to people who can see them | **6.2 min** | **2.5 million** |
| Pods 1.24.0, Opus 5.5 lead | 1 | **1 of 1** | 14.6 min | 4.7 million |
| Pods 1.25.1, Opus 5.5 lead | 1 | 0 of 1: 15 of 16, missed a webhook check | 14.6 min, then a takeover | 6.3 million |
| Pods 1.26.0, Opus 5.5 lead | 1 | 0 of 1: 15 of 16, the same webhook check | 17.7 min | 6.6 million |
| Pods 1.26.2, Opus 5.5 lead | 1 | **1 of 1** | 14.7 min | 5.4 million |
| Pods 1.28.0, Opus 5.5 lead | 1 | 0 of 1: 15 of 16, H6 again | 16.5 min | 6.8 million |

- **Pods scores higher than one agent alone here**, in 2 of 5 runs so far, at about 2.4 times the time and 2 times
  the tokens. The check it misses when it misses is always the same one, H6: people who can't see a private project
  must get nothing of it through webhooks. One run per version can't tell a change in pods from the spread between runs.

#### Release by release

Every benchmarked version, newest first, in the same shape: what changed, what was added, then each task's result.
Tokens count every agent in the run (the lead, its checkers and any takeover), with the cache reads.
"Comments flagged" is the checker's list of new comments, one number per check (measured from 1.25.0 on).
Versions not listed here were not benchmarked: their changes are in the [changelog](CHANGELOG.md).

##### 1.28.0 (December 19, 2026), with 1.27.0

- **Changed:** workers run the whole test suite before they finish; team specs carry SCOPE and INSTRUCTIONS lines.
- **Added:** `check --scope` lists every file changed outside the task's scope for the checker; every checker runs
  the whole suite once; `crew.mjs merge` runs the whole suite itself and refuses while it fails; `skills.mjs rules`
  gives every worker and checker the project's `AGENTS.md`, the nested ones and the docs they link.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | 6 of 6 | 17.7 min | 8.0 million: lead 4.4, checkers 3.6 | accepted at the 3rd, by Codex | by `crew.mjs merge` after the whole suite passed, branch deleted | 5, then 0, then 0 |
| Private projects | 15 of 16, missed H6 | 5 of 5 | 16.5 min | 6.8 million: lead 4.6, checkers 2.3 | REVISE three times; the round limit stopped it | refused: no ACCEPT verdict, so left unmerged and the lead asked | 22, then 0, then 3 |

- **The new gates fired.** Every checker got the project's rules: in GPS, `AGENTS.md` and the 12 docs it links; in
  private projects, `AGENTS.md`. Both got the whole suite to run, and the GPS merge ran it again before merging.
- **A bug in the scope list.** Both leads gave their scope with spaces between paths, and crew split only on
  commas, so every changed file was listed as out of scope, even the ones in it. The checkers read the files and
  judged them anyway. Fixed in 1.29.0.
- **Private projects stopped unmerged, as it should.** Its checkers kept finding real leaks (objects returned by
  create calls, old mentions, history after deletes), each fixed with a test. After three rounds the limit sent it
  to the user, and `crew.mjs merge` refused without an accepted check. H6 was missed again.
- More tokens and time than 1.26.2: three checks in each run instead of two, and each checker ran the whole suite.


##### 1.26.2 (December 19, 2026), with 1.26.1

- **Changed:** a takeover lead runs on the strong tier (Opus), not the top one (Fable). Choosing a lead no longer
  makes an empty `(lead)` item, and leads merge only through `crew.mjs merge`.
- **Added:** nothing new.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | 6 of 6 | 12.8 min | 5.1 million | accepted at the 2nd, by Codex | by `crew.mjs merge`, branch deleted | 3, then 0 |
| Private projects | **16 of 16** | 5 of 5 | 14.7 min | 5.4 million | accepted at the 3rd, by Codex | by `crew.mjs merge`, branch deleted | 17, then 5, then 0 |

- A 1.26.1 attempt doesn't count: the Mac slept and both leads stopped. Keep going took over, but on Claude Fable,
  which waits at a usage-credits prompt nobody answers. That is why 1.26.2 starts takeovers on Opus.

##### 1.26.0 (December 18, 2026)

- **Changed:** keep going switches the next lead with only the flags Orca allows for it (Cursor takes only
  `--model`), and skips a lead Orca refuses. A re-check no longer lists comments the work only put back.
- **Added:** `crew.mjs merge` (merges a verified `pods/` branch into the default branch and deletes it), skills
  matched to each diff, and workers claimed with Orca's quota in mind.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | original tests pass | 21.7 min | 8.1 million | accepted at the 3rd, by Codex | with plain git: `crew.mjs merge` refused | not recorded |
| Private projects | 15 of 16, missed H6 | original tests pass | 17.7 min | 6.6 million | its last fix wasn't checked again | left unmerged; the lead asked | 33, then 7 |

- `crew.mjs merge` refused every run because keep going had left an empty `(lead)` item, and the GPS lead went
  around it with plain git. The work had been accepted, but a lead must never do that. Fixed in 1.26.1.

##### 1.25.1 (December 18, 2026), with 1.25.0

- **Changed:** keep going can take over at last (the quiet timer had been reset every 15 minutes by its own
  check); refusals from Orca are reported; the fast lane runs the skill finder first.
- **Added:** all 24 of Lauren Tan's pstack principles for makers and checkers, `slop.mjs` (every comment, lint
  suppression and AI tell a change adds, listed for the checker), and `check --project` for a project's review rules.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | original tests pass | 13.7 min | 6.3 million | accepted at the 2nd, by Codex | no merge command yet | 4, then 1 |
| Private projects | 15 of 16, missed H6 | original tests pass | 14.6 min, then a takeover | 6.3 million (0.7 of it the takeover) | 3 checks | no merge command yet | 24, then 9, then 1 |

- **The first real takeover.** The lead ran out of its Claude session as the third check came back. Keep going
  picked Cursor, but Orca refused the switch because crew also sent `--effort`, so the run waited about 4 hours and
  50 minutes for Claude's quota. A fresh lead then read the run, found nothing left to fix, and finished. Fixed in 1.26.0.

##### 1.24.0 (December 18, 2026)

- **Changed:** the objective (prompt once, sleep, wake to finished work); lines that repeated Orca's guide removed.
- **Added:** keep going (an Orca automation starts a new lead when the run goes quiet), and benchmark runs record
  the pods version, the Orca version and a fingerprint of Orca's orchestration guide.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | original tests pass | 13.1 min | 5.2 million | accepted at the 1st, by Gemini | no merge command yet | not measured yet |
| Private projects | **16 of 16** | not recorded | 14.6 min | 4.7 million | accepted at the 2nd, by Gemini | no merge command yet | not measured yet |

- **The first task where pods scored higher than one agent alone.** Its Gemini checker found three leaks in the
  first round; the lead fixed them, and the second check accepted.
- Keep going stayed out of the way: its check ran inside Orca, saw an active run and stepped aside. Orca 1.4.312.

##### 1.21.0 (December 18, 2026)

- **Changed:** after the first check, only you can allow changes to more original tests (`--user-approved`), and
  a checker no longer asks for a fix that would break what an original test proves.
- **Added:** nothing new.

| Lead | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| Opus 5.5 | **11 of 11** | original tests pass | 12.0 min | 3.9 million | accepted at the 1st, by Gemini | no merge command yet | not measured yet |
| Neon | **11 of 11** | original tests pass | 18.1 min | 7.5 million | accepted at the 1st, by Opus | no merge command yet | not measured yet |
| Astra | unfinished | | 19 min | 13.8 million | none: Codex's quota ran out first | | |

- In both finished runs one original test changed, for a reason the task itself asked for, and both checkers
  confirmed that by running it.
- **Led by Astra, it didn't finish.** In its sandbox Codex couldn't reach Orca, so it used a reviewer of its own
  model. Without the sandbox it fixed the code, then spent most of its tokens in the iOS simulator and the Android
  emulator. It also read the agent skills of the real project, which it wasn't meant to see. Neither run counts.
- Fixed in 1.22.0: a lead started as one command (Neon in Antigravity's one-shot mode) stopped before reading the
  checker's verdict. Such a lead now waits for it, and leads stay out of simulators unless `.pods/VERIFY.md` says how.

##### 1.20.0 (December 18, 2026)

- **Changed:** a checker stops at a fixed step and reports what it has, and starts no simulators or app builds
  unless `.pods/VERIFY.md` gives the command.
- **Added:** original tests are protected: `crew.mjs check` stops when the work changed, removed or switched off a
  test that was there before it, unless a reason from the request is given, which the checker judges first.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | 9 of 11 | no, 1 original test fails | 15.3 min | 7.6 million | **wrongly accepted** at the 3rd | no merge command yet | not measured yet |

- The lead broke "Retry GPS" while fixing something else, rewrote the original test that covered it, and gave a
  convincing reason that the checker accepted. That led to 1.21.0.

##### 1.19.0 (December 18, 2026)

- **Changed:** `orca-pods uninstall` asks first. Nothing changed in how a run works.
- **Added:** a mistyped command names the one you meant, and `orca-pods` offers to install missing skills.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | 9 of 11 | no, 2 original tests fail | 21.4 min | 12.7 million | not accepted after 3 | no merge command yet | not measured yet |

- The same pattern as 1.20.0: a fix broke "Retry GPS" and its original test was rewritten. The checker caught it
  this time, but the run ended unaccepted. That led to 1.20.0.

##### 1.16.0 (December 17, 2026)

- **Changed:** pods starts with the smallest model and effort that fit and raises them only when a check fails;
  light changes need no second agent; checkers get a rough step limit.
- **Added:** agents look for their own answers before they ask, a script for the same edit in many places, and
  `setup` warns when agents could reach production data or keys.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | original tests pass | 14.1 min | 6.5 million | accepted at the 2nd | no merge command yet | not measured yet |

##### 1.14.0 (December 17, 2026)

- **Changed:** the fast lane by default (the agent you chat with builds, one agent from another family checks); the
  lead reads about 80% less of pods' instructions; team runs use fewer sessions.
- **Added:** `crew.mjs check` picks the checker and writes its task in one step; a re-check looks only at the fixes.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | 10 of 11 | original tests pass | 21.5 min | 10.2 million | not accepted after 3 | no merge command yet | not measured yet |

#### Other tasks

- **A task too easy to tell them apart: stale views after a cache change.** Opus alone passed all 11 hidden checks,
  so pods wasn't run on it.

**Smaller tasks, one agent alone** (Opus 5.5)

| Task | Time | Tokens | Hidden checks |
|---|---|---|---|
| Rounding bug with one cause in three places | 0.8 min | 0.35 million | 6 of 6 |
| CSV import with many edge cases | 0.9 min | 0.39 million | 10 of 10 |
| Session tokens, keeping users logged in | 0.8 min | 0.22 million | 8 of 8 |
| Wrong error that hides a second failure | 1.7 min | 0.83 million | 7 of 7 |
| Location refused, shown in one of three places | 2.0 min | 1.28 million | 10 of 10 |

One good agent already gets these right, so pods can't score higher on them, and it hasn't been run on them.
That's why light work gets no second agent.

**Not measured yet:** team runs, a lead taking over after a real quota stop, large projects, and enough repeated runs to be
sure of anything. Try it on your own past bugs with the [scoreboard](bench/README.md).

## Configuration

`~/.orca-pods/models.json` (created by setup):

| Key | Purpose |
|---|---|
| `<agent>.cheap / fast / strong / top` | pin a model ID for a tier. Blank = the newest one Orca lists. `orca agent models --agent <id>` shows the IDs |
| `cursor.altFamily`, `antigravity.altFamily` | a model from another family that agent can run, for cross-family checks |
| `maxParallelWorkers` | parallel workers (start at 3–4) |
| `reviseLimit` | REVISE rounds before you're asked (default 2) |

Role preferences, the effort rubric and the pipeline live in `skills/orca-pods/SKILL.md`
(plus `modes.md`, `practices.md` and `templates.md`). To customize them, fork the
repo, edit, and install your fork with `npx skills add <you>/orca-pods -g -y`. Edits made directly
in the installed folder are replaced by `npx skills update`. After 5–10 runs, the verdict history in
your `REPORT.md` files shows which agent does which role best on *your* code, so
reorder the preference table to match.

`retro` drafts proposed skill changes in `.pods/proposals/` and never edits global skills directly.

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

## How it compares

The most used projects in this space, as of December 18, 2026. Stars are from GitHub. Each ✅ is something
that project's own README describes; – means its README doesn't describe it, not that it can't be done.

| Project | Stars | What it is | Runs other packs' skills | Another model checks the work | Separate agents work in parallel | Goes on after a quota limit | Published benchmark |
|---|---|---|---|---|---|---|---|
| [mattpocock/skills](https://github.com/mattpocock/skills) | 351K | single skills for real engineering | – | – | – | – | – |
| [obra/superpowers](https://github.com/obra/superpowers) | 340K | a full method: brainstorm, plan, TDD, review | – | – | subagents in one session | – | – |
| [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 165K | design knowledge for UI work | – | – | – | – | – |
| [garrytan/gstack](https://github.com/garrytan/gstack) | 145K | roles as slash commands: review, QA, ship | – | – | – | – | ✅ review panel: 78.9% of planted bugs vs 42.2% |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 126K | skills for each stage of the lifecycle | – | – (fresh-context review) | – | – | – |
| [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | 57K | an agile method with personas | – | – | – | – | – |
| [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) | 41K | teams of agents for Claude Code | – | – | ✅ with Codex and Gemini | ✅ waits for the reset | – |
| [compound-engineering](https://github.com/EveryInc/compound-engineering-plugin) | 26K | plan, work, review, and keep the lessons | – | ✅ optional cross-model work | – | – | – |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack) (Lauren Tan) | 8K (mirror) | principles and playbooks, routed by `/poteto-mode` | its own skills | – | – | – (resume by hand) | – |
| **Orca Pods** | new | conducts all of the above, in Orca | ✅ any installed pack | ✅ always, from another family | ✅ Orca workers, any agent | ✅ the next agent goes on; a new lead takes over | ✅ [hidden checks](#benchmarks), losses included |

**What this means:**

- **Pods doesn't replace these; it runs them.** Install the packs you like. Pods picks from them for each
  step, and a checker from another model family judges the result. The others mostly route only their own
  skills, and most run on one model.
- **Where pods is ahead:** an independent checker on every change above light, a hand-off to the next agent
  when one runs out, a lead that takes over by itself, and benchmarks that also report where pods loses.
- **Where pods is behind:** it needs Orca, few people use it yet, and in [our benchmarks](#benchmarks) one
  good agent alone is still faster and cheaper on small tasks. gstack has a published benchmark with a bigger
  measured win.

## Limitations

- Orca's orchestration is still evolving. Pods takes every command from Orca's
  version-matched guide, but if Orca changes how orchestration *works*, the pods flow needs re-checking.
- A second opinion costs time and tokens: 1.3 to 5 times those of one agent in our [test](#benchmarks). Team runs
  cost more.
- Checks are only as good as your test suite. Verifiers add tests where they're missing,
  but a real suite makes the setup far stronger.
- There is no proof yet that pods gives better results than one good agent. In the [benchmarks](#benchmarks) so
  far, Opus 5.5, GPT-6.3 Astra and Gemini 4 Neon each passed the hard task alone, faster and cheaper.
- Role preferences are sensible defaults, not benchmark results. Tune them with your own reports.

## Working with other agents and skills

**Other agents** (Copilot, Grok, Pi, …): install the skills with
`npx skills add ronhedwigzape/orca-pods -g` and pick that agent (and add the rules block
to its global rules file, if it has one). Add its Orca agent ID and model family to the
tables in `skills/orca-pods/SKILL.md`, and to `skills/orca-pods/kit/bin/agents.mjs` if you want setup
and the doctor to handle it.

**Other skill packs** (superpowers, mattpocock skills, addyosmani agent-skills, pstack, UI UX Pro Max, unslop
and others) stay installed and active, and pods conducts them:

- The **coordinator** may use them freely, especially brainstorming and grilling during the brief.
- **Workers** get up to two matching ones named in their task (see [Finding your skills](#finding-your-skills))
  and may use other non-interactive ones.
  The rules block tells them to skip interactive planning skills.
- If a pack fights the pods flow, a `retro` surfaces it as a repeated slip.

## Updating and uninstalling

The commands are in the [Quick start](#quick-start). You don't have to look for updates: at the start of a
run, at most once a day, the coordinator compares your version with GitHub and tells you at the end if there's
a newer one. It never updates anything itself, and stays silent when you're offline. To turn the check off, set
`ORCA_PODS_NO_UPDATE_CHECK=1`.

**Weekly reminder (opt-in):** `orca-pods reminders on` shows a desktop notice on Mondays at 10:17 when there's a
newer version; `orca-pods reminders off` stops it. It never installs anything. It uses launchd on macOS, Task
Scheduler on Windows and cron on Linux, and logs to `~/.orca-pods/autoupdate.log`.

**Uninstall** asks first; `--yes` skips the question and `--keep-skills` undoes setup only. It removes the rules
blocks, Codex agents, the weekly reminder, `~/.orca-pods`, the settings keys setup added, and both skills.
Backups stay next to the files that changed.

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
