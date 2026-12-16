# Orca Pods v1.4 — multi-agent, cross-checking setup for Orca

[![skills.sh](https://skills.sh/b/ronhedwigzape/orca-pods)](https://skills.sh/ronhedwigzape/orca-pods)

```bash
npx skills add ronhedwigzape/orca-pods
```

**Orca Pods** turns Orca's orchestration feature into a small software team.
One agent coordinates. Every role is filled by a pair of agents: one builds and
another, preferably running a model from a different **model family**, checks the work.
Effort is chosen per task, and the setup keeps working when any agent is missing,
logged out or out of quota.

**Supported agents:** Claude Code, Codex CLI and Antigravity CLI (`agy`, the successor
to Gemini CLI) as core, plus OpenCode
and Cursor CLI (extras, installed when detected or requested with `--with`). The
skills are standard `SKILL.md` folders, so any other agent that reads Agent Skills
can load them too (see §9).

Works on **macOS** and **Windows** (and Linux). Installs into your user profile,
so it applies to every project, new or existing, with nothing to add per repo.

---

## 1. What this setup does

### Pods and Orca's built-in Orchestration

Recent Orca builds ship their own **orchestration** skill (Settings → AI Capabilities
→ Orchestration). It's a small stub that pulls the full guide from the installed
Orca app (`orca skills get orchestration`), so it always matches your Orca version.
It covers the *mechanics*: dispatching workers, the worker lifecycle (worker_done,
heartbeats, ask/escalation), messages, task DAGs, decision gates and the
coordinator's wait loop.

Pods doesn't replace it. **Pods is a policy layer on top of it:**

| Concern | Orca's orchestration skill | Orca Pods |
|---|---|---|
| Commands, flags, dispatch, lifecycle preamble, waiting, gates, DAG mechanics | ✅ owns it (version-matched) | defers to it; never hard-codes it |
| When *not* to orchestrate (a simple hand-off to one agent) | ✅ decides | respects it |
| Which agent and model family gets which role | – | ✅ |
| Maker–checker pipeline per mode, task specs, verdicts | – | ✅ |
| Effort per task, model tiers | – | ✅ |
| VERIFY recipe, feature map, guardrails, gardening, retro, learnings | – | ✅ |
| Fallback when an agent or family is missing | – | ✅ |
| Workers' craft rules and result format | – | ✅ (in addition to Orca's lifecycle preamble) |

In practice:
- **Ask for orchestration without saying "pods"** ("split this across agents and
  supervise them") and Orca's skill works on its own, the generic way.
- **Say "orca-pods" or name a pods mode** and the pods coordinator loads Orca's guide
  first, then runs the pods pipeline through it. If the two ever disagree on *how*
  to run a command, Orca's guide wins.

### The team

```
                         YOU
                          │  "Use orca-pods. Mode: standard. Objective: …"
                          ▼
                  ┌───────────────┐
                  │  COORDINATOR  │  (the agent you open in Orca: any supported agent)
                  │  orca-pods    │  plans the run, assigns agents + effort, owns git, 
                  └──────┬────────┘  merges, judges verdicts, reports
                         │ orca orchestration worker-start …
   ┌──────────────┬──────┴───────┬────────────────┬────────────────┐
   ▼              ▼              ▼                ▼                ▼
 EXPLORER      PLANNER  ⇄  PLAN-CRITIC     TEST-WRITER  →  IMPLEMENTER  →  VERIFIER
 maps repo     writes plan   attacks plan   tests from      makes tests     runs suite, reads
 (read-only)   (strong)      (other family) criteria only   pass (fast)     diff, ACCEPT /
                                            (other family)                  REVISE / REJECT
                                                                            (other family, strong)
```

Every role is a **maker–checker pair**:

| Role | Maker | Checker |
|---|---|---|
| Planning | planner | plan-critic (different model family) |
| Building | implementer | test-writer writes the tests first; verifier checks the result |
| Risky items (critical mode) | two implementers from different model families | judge picks the better one, then a verifier checks it |
| Whole run | all implementers | final verifier reviews the complete diff |

Each lead can also use its own helper subagents so it isn't overloaded: Claude
Code subagents, or the Codex helpers `explorer_fast` (low effort) and
`reviewer_deep` (high effort) this kit installs. Independent work items run in
**parallel worktrees** (up to `maxParallelWorkers`).

### Rules it enforces

- **No agent approves its own work.** Only the verifier's ACCEPT closes an item.
- **Checkers run a different model family than makers** whenever one is available
  (Anthropic, OpenAI, Google, xAI, …). A different model is what catches different
  mistakes, so two different CLIs running the same model don't count.
- **Workers don't run interactive skills.** Brainstorming, grilling and interview
  skills (from superpowers, mattpocock-skills, etc.) are for the coordinator's
  brief, while you're present. A worker's spec is the approved design. The global
  rules say this explicitly, and that file takes precedence over skills.
- **Tests come before code, from a different agent.** Implementers may not delete,
  skip or weaken tests.
- **The verifier trusts evidence, not reports.** It runs the suite itself and
  reads the diff against the original acceptance criteria.
- **Revision loops are capped.** After 2 REVISE rounds (`reviseLimit`) the
  coordinator asks you through an Orca decision gate.
- **`main` is never touched.** Everything lands on `pods/<slug>`, and you merge it.

### Automatic effort

The coordinator rates each task **low / medium / high** (rubric in the skill) and
launches each worker with that effort:

| Vendor | How effort is applied |
|---|---|
| Claude | `--model opus/sonnet/haiku --effort <level>` per worker |
| Codex | `--model <id> --effort <level>` if you fill Codex model IDs in `~/.orca-pods/models.json`. If they're blank, it uses `~/.codex/config.toml` (medium; high in plan mode; low for helpers) |
| Antigravity | `--model <id> --effort <level>` per worker if you fill Antigravity model IDs in `models.json`. If they're blank, it uses its own default model |

Planner and verifier run one level above the implementer. A task that comes back
REVISE or failed is retried one level higher.

### Modes

| Mode | Pipeline | Use for |
|---|---|---|
| `quick` | implement → verify | small fixes, ≤ ~3 files |
| `standard` (default) | explore → plan ⇄ critique → **your approval** → per item: tests → implement → verify → final verify | normal features |
| `critical` | standard + best-of-two implementations judged on high-risk items + double final verification | auth, payments, data, architecture |
| `setup` | builds the repo's **verification recipe** (`.pods/VERIFY.md` + `scripts/verify/*`), a **feature map**, and the first lint/boundary guardrails | once per repo, **before your first real run** |
| `garden` | a scanner logs anti-patterns to a buffer (`.pods/GARDEN.md`); repeated patterns become guardrails, then get cleaned up | weekly, or after a big push |
| `retro` | mines `LEARNINGS.md`, reports and REVISE findings for repeated slips, then proposes the smallest guardrail at the lowest layer | every few runs |

Add `no-gate` to skip the plan-approval step.

### Working practices built in

These come from the three talks you shared (Karpathy's habits, and Lauren Tan
on pstack and on GrokBot's 11,000 PRs a month). Each one is enforced in the
skills, not just suggested:

| Practice | How the setup applies it | Where |
|---|---|---|
| **Verification is the #1 skill**: give agents hands and eyes | `setup` mode builds a pass/fail recipe plus reusable scripts. Every implementer and verifier runs it. Verifiers save artifacts (output, phone-size screenshots, Mermaid diagrams) | `modes.md` setup, `practices.md` §2 |
| **Deterministic code for mechanical steps, tokens for judgment** | verification glue lives in `scripts/verify/*`, so agents don't rebuild Playwright/CDP scripts each session | `practices.md` §2 |
| **Inverse trust pyramid**: guardrails over prose | repeated slips become structure → lint/type/test → verify script → prose, in that order. `retro` prunes prose rules that a check now covers | `practices.md` §5, `modes.md` retro |
| **Ban error-prone patterns; no comments justifying hacks** | workaround comments are an automatic REVISE. Lint messages must point to the root-cause fix | worker skill "Craft rules" |
| **Codebase gardening with a buffer** | `garden` logs findings first, then fixes systemic causes with guardrails before cleaning up | `modes.md` garden |
| **Executive chef**: the coordinator doesn't cook; it groups issues by root cause | a root-cause pass before planning, so two workers never fix the same cause | `modes.md` standard §3 |
| **Brief, then ask for a plan** | a cold-start brief: one batch of questions (goal, what to avoid, what "done" means, examples), then a plan you approve | `modes.md` standard §1 |
| **Short prompts plus examples (show, don't describe)** | every task names 2–3 exemplar files to copy and uses precise terms: TDD, "no tautological tests", "root cause", "one-way door" | `practices.md` §1, `templates.md` |
| **One task per chat; avoid context rot** | every worker is a fresh one-task session. The coordinator keeps state in `.pods/*` files and hands off through `HANDOFF.md` when its context gets long | `practices.md` §3 |
| **Turn corrections into rules (smallest possible)** | every worker reports `SLIPS:`. Repeats become guardrail proposals. Skill changes are drafted in `.pods/proposals/` for you to apply | `practices.md` §5 |
| **Cheap models for volume, strong for judgment** | scanners and explorers use the cheap tier; planners, verifiers and judges use the strong tier | `SKILL.md` effort |
| **One-way vs two-way doors** | only reversible, machine-checkable changes are accepted on a verifier's verdict. Irreversible ones always come to you with evidence | `practices.md` §4 |
| **Review by sampling** | the report tells you which hunks and artifacts to check first, instead of asking you to read everything | `practices.md` §6–7 |
| **A feature map as shared vocabulary** | `.pods/FEATURES.md` gives agents and you the same names for screens and features | `modes.md` setup |
| **Recurring work and custom evals** | run `garden` and `retro` on a schedule. Your VERIFY.md plus past REPORTs become your own evals for comparing models and roles | §6 Tuning |

### When a model is missing (resilience)

At the start of every run the coordinator runs `pods-doctor --json` (which agents
exist, and which model family each runs) and checks which agents Orca has enabled.
It fills each role from a preference list, skipping agents that aren't there:

| Role | Preference |
|---|---|
| explorer, scanner | antigravity → claude → opencode → cursor → codex |
| planner | claude → codex → antigravity → cursor → opencode |
| implementer | codex → claude → cursor → opencode → antigravity |
| plan-critic, test-writer, verifier, judge | first available agent whose **family differs from the maker's** |

| Agent | Model family |
|---|---|
| Claude Code / Codex / Antigravity CLI | Anthropic / OpenAI / Google (Antigravity: or the family of the model ID you configure) |
| OpenCode | whatever `"model"` says in `~/.config/opencode/opencode.json` (the doctor reads it) |
| Cursor CLI | the family of the model ID passed at launch (`models.json` → `cursor` tiers). Cursor can switch the family: with only Claude installed, Cursor running a GPT or Gemini model still gives you a cross-family checker |

- **3+ families:** full diversity. Extra agents (Cursor, OpenCode) add parallel
  capacity for implementers.
- **2 families:** makers and checkers alternate between them.
- **1 family (single-family mode):** the checker is still a separate session, uses
  a stronger model tier (for example, Opus checks Sonnet) and higher effort, and
  must show executed test output. The report is flagged SINGLE-FAMILY MODE.
- **Mid-run failure:** if a worker can't start or hits a login, quota, rate-limit
  or model error, that agent is marked unavailable for the run and the task is
  re-assigned to the next agent in its list. Any agent can be the coordinator.

### What you get at the end

A branch `pods/<slug>` containing the work, plus these files in the repo's `.pods/` folder:

| File | What it is |
|---|---|
| `VERIFY.md` + `scripts/verify/*` | the repo's pass/fail recipe (made by `setup`, grown by verifiers) |
| `FEATURES.md` | feature map with user-facing names |
| `BRIEF.md`, `PLAN.md`, `RUN.md` | your answers, the approved plan, assignments and fallbacks |
| `REPORT.md` | who built and checked what, verdicts, the VERIFY result, a diagram, what to sample, proposed guardrails |
| `artifacts/<item>/` | outputs, screenshots and diagrams from verification |
| `LEARNINGS.md` | slips reported by workers, used by `retro` |
| `GARDEN.md` | the gardening buffer |
| `HANDOFF.md` | written only when the coordinator hands over to a fresh session |

Commit `.pods/` with your code. It's the kitchen's memory, and it carries over
between your machines through git.

---

## 2. What the installer changes

| Location | Change |
|---|---|
| `~/.claude/skills/`, `~/.codex/skills/`, `~/.gemini/config/skills/` (Antigravity, shared with the Antigravity App) | adds `orca-pods/` (coordinator) and `orca-pods-worker/` (worker protocol). Your existing skills aren't touched. Shared or symlinked folders are handled once |
| `~/.config/opencode/skills/`, `~/.cursor/skills/` (extras) | same skills, **only if** that agent doesn't already load them from Claude's or Codex's folder (OpenCode reads `~/.claude/skills`; Cursor CLI reads `~/.claude/skills` and `~/.codex/skills`), to avoid duplicates |
| `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/AGENTS.md` (Antigravity) | appends a short rules block between `<!-- orca-pods:start/end -->` markers. Your own text is kept. Re-running updates only that block |
| `~/.config/opencode/AGENTS.md` (OpenCode) | gets the block **only if the file already exists**. If it doesn't, OpenCode falls back to `~/.claude/CLAUDE.md` (which has the block), and creating the file would stop OpenCode from reading your CLAUDE.md |
| Upgrading from Gemini CLI (v1.3 and earlier) | Antigravity also reads `~/.gemini/skills` and `~/.gemini/GEMINI.md`, so the installer removes the old Gemini copies of the pods skills and rules. It skips any folder or file that another agent shares (for example a symlink to a common `~/.agents` folder) |
| Cursor CLI | Cursor CLI has no global rules file, so nothing is written. The `[ORCA-PODS]` header in every task spec carries the same protocol |
| `~/.claude/settings.json` | adds `"effortLevel": "medium"` **only if you have no effortLevel** |
| `~/.codex/config.toml` | adds, only if missing: `model_reasoning_effort = "medium"`, `plan_mode_reasoning_effort = "high"`, `[agents] default_subagent_reasoning_effort = "low"` (each tagged `# orca-pods`) |
| `~/.codex/agents/` | adds `explorer_fast.toml`, `reviewer_deep.toml` (an existing file is kept unless you pass `--force`) |
| `~/.orca-pods/` | `models.json` (your model IDs and limits. Re-installs only **add** new keys and never change your values), `bin/pods-doctor.mjs`, `bin/agents.mjs`, `state.json`, a copy of this README |

Every modified file is backed up first as `<file>.bak-orca-pods-<timestamp>`.
`--uninstall` removes everything above, including the settings keys it added.

---

## 3. Install

**Quick, skills only** (any agent that reads Agent Skills):
```bash
npx skills add ronhedwigzape/orca-pods
```
This installs the `orca-pods` and `orca-pods-worker` skills. The coordinator then
detects your agents on its own and uses default settings.

**Full install (recommended):** adds the global worker rules (so workers skip
interactive skills), effort defaults, Codex helper agents, `models.json` and the
health-check doctor:
```bash
git clone https://github.com/ronhedwigzape/orca-pods.git
cd orca-pods && node install.mjs
```
On Windows, run the same two commands in PowerShell. Or download the ZIP from GitHub
and follow the steps below.

Requirements: **Node 18+** (you already have it if you installed the CLIs with npm),
Orca, and at least one supported agent CLI, signed in (Claude Code, Codex CLI,
Antigravity CLI `agy`, OpenCode or Cursor CLI `cursor-agent`).

### macOS
```bash
cd ~/Downloads && unzip orca-pods-main.zip && cd orca-pods-main
node install.mjs --dry-run     # preview
node install.mjs               # install
```

### Windows (PowerShell)
```powershell
cd $HOME\Downloads
Expand-Archive .\orca-pods-main.zip -DestinationPath . -Force
cd .\orca-pods-main
node install.mjs --dry-run
node install.mjs
```

Options:
- `--all`: include Claude, Codex and Antigravity even if their CLI isn't installed yet.
- `--with gemini`: also install for **legacy Gemini CLI**. Google ended consumer access in June 2026; it still works with paid Gemini API or Enterprise keys.
- `--with opencode,cursor`: include the extras even if their CLI isn't on PATH yet.
  If they are on PATH, they're detected automatically.
- `--force`: replace Codex agent files.
- `--uninstall`: remove everything this kit added.

Upgrading from v1.0/v1.1: just run `node install.mjs` again.

### After installing (both machines)
1. **Remove `CLAUDE_CODE_EFFORT_LEVEL`** if you ever set it (macOS: `~/.zshrc`;
   Windows: System → Environment Variables). It overrides per-task effort. The
   doctor warns you if it's set.
2. **Antigravity:** install Antigravity CLI and run `agy` once. If you used Gemini CLI
   before, it offers to migrate your config. In `agy`, run `/skills` and check that
   `orca-pods` is listed. Optionally fill `antigravity` model IDs in `models.json` so the
   coordinator can choose model and effort per task.
3. **Codex (optional but recommended):** put your Codex model IDs in
   `~/.orca-pods/models.json` (`codex.strong`, `codex.fast`, `codex.cheap`) so
   Codex gets per-task effort too. Use the IDs your `codex` `/model` menu shows.
4. **Claude (optional):** in `~/.orca-pods/models.json`, `opus/sonnet/haiku`
   aliases are the defaults. On a plan without Opus, set `strong` to `sonnet`.
5. **Cursor CLI (if you use it):** fill `models.json` → `cursor.strong/fast/cheap`
   with model IDs from `cursor-agent --list-models` (or its `/model` menu). Put a
   model from a family you don't otherwise have in `altFamily`, so Cursor can act
   as your cross-family checker.
6. **OpenCode (if you use it):** make sure `"model"` is set in
   `~/.config/opencode/opencode.json`, so the doctor knows its family.
7. Restart Orca and any open agent sessions so they load the new skills and rules.

---

## 4. Set up Orca (once per machine)

1. **Settings → AI Capabilities → Orchestration:** turn it on. This enables
   Orca's built-in orchestration skill. (Older builds: Settings → Experimental →
   orchestration.) If the Agents pane offers to **Update** global skills, do it so
   Orca's own skills are current.
2. **Settings → Agents → Installed agents:** make sure Claude Code, Codex and
   Antigravity (whichever you have) are enabled.
3. **Settings → Agents → Agent permissions:** **Auto** is recommended. With
   **Manual**, the coordinator approves or denies each worker's permission
   prompts within the task's scope. Avoid **Yolo** for pods.
4. **Settings → Repository (per repo, optional):** add your install command (for
   example `npm ci`) under *Auto-run commands on worktree create*, so every new
   worker worktree can run tests immediately.
5. Open a terminal **inside Orca** and run:
   ```bash
   orca status --json
   node ~/.orca-pods/bin/pods-doctor.mjs
   ```
   You want `orca status` to succeed, `orchestration skill: available`, and at least one ✔ agent.

---

## 5. Run it in Orca

0. **First time in a repo, run setup:**
   ```
   Use the orca-pods skill. Mode: setup.
   ```
   Review and merge the `pods/setup-…` branch. From then on, every run verifies
   against it. (If you skip this, the first standard run does it for you.)
1. Open your repo in Orca and make sure the working tree is clean (commit or stash).
2. Start a **new agent session** in the repo's main worktree. Use Claude if you
   have it. Otherwise use Codex or Antigravity; any of them can coordinate.
3. Send one of these prompts:

```
Use the orca-pods skill. Mode: standard.
Objective: Add offline sync to the React Native app — queue writes while offline,
replay on reconnect, show sync status in the header.
```

```
Use the orca-pods skill. Mode: quick, no-gate.
Objective: Fix the date formatting bug in OrderCard (shows UTC instead of local time).
```

```
Use the orca-pods skill. Mode: critical.
Objective: Replace the auth token storage with secure storage and add refresh-token rotation.
```

```
Use the orca-pods skill. Mode: garden.          (weekly upkeep)
Use the orca-pods skill. Mode: retro.           (every few runs: turn slips into guardrails)
Use the orca-pods skill. Resume from .pods/HANDOFF.md
```

For a cold start, it works best to dictate a couple of minutes of context (goal,
what to avoid, what "done" looks like, a good example). The coordinator then asks
any remaining questions in one batch and shows you the plan before anything runs.

Shortcuts: in Claude Code you can type `/orca-pods`. In Codex, mention
`$orca-pods`. In Antigravity, type `/orca-pods` or ask for it by name.

4. **What happens next:**
   - The coordinator runs preflight, creates `pods/<slug>`, and writes `.pods/RUN.md`
     showing which agent and family got which role.
   - Workers appear in Orca as separate terminals and worktrees. Watch them in the
     sidebar.
   - In `standard`/`critical` you get a **decision gate** to approve `.pods/PLAN.md`.
     Answer it in Orca.
   - The coordinator sleeps between steps. Orca wakes it when a worker finishes,
     asks something or stops.
   - You get another gate if an item fails verification twice.
5. **Finish:** review `pods/<slug>` in Orca's source control (`.pods/REPORT.md` first),
   then merge it into your main branch yourself.

To stop a run, tell the coordinator "stop the run". It stops its workers with
`worker-stop` and reports what was completed.

---

## 6. Tuning

`~/.orca-pods/models.json`:
- `maxParallelWorkers`: start at 3–4. Raise it if your machine and quotas cope.
- `reviseLimit`: 2 is a good default.
- Model IDs per tier, as above.

Role preferences, the effort rubric and the pipeline live in
each agent's skills folder (`orca-pods/SKILL.md`). Edit `skills/orca-pods/SKILL.md`
in this kit and re-run `node install.mjs` to push the change to all three CLIs.

To keep both machines identical, put this kit folder in a private git repo, then
`git pull && node install.mjs` on each machine.

**Improving the skills themselves:** `retro` drafts proposed skill changes in
`.pods/proposals/` (it never edits global skills directly). Apply the ones you
agree with to this kit and re-run the installer. Keep edits small. Each rule
should prevent one slip you actually saw.

**Your own evals:** VERIFY.md plus the verdict history in REPORT.md files tell you
which agent and model does which role best on *your* code. After 5–10 runs, reorder the
preference table in `SKILL.md` to match.

**Your other global skills:** you already have skill packs installed (superpowers,
mattpocock-skills, and others). They can coexist. If one conflicts with the pods
flow (for example, a skill that insists on its own planning ritual inside a worker),
note it in a `retro` and decide whether to keep it.

---

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `orca status --json` fails | Open Orca, enable Settings → AI Capabilities → Orchestration (older: Experimental), and run it from a terminal inside Orca |
| Doctor says `orchestration skill: missing` | Same setting. Then use **Update** for global skills in Orca's Agents settings and restart your agent sessions |
| The agent used plain Orca orchestration instead of pods | Say "orca-pods" or a pods mode explicitly. Pods only triggers on those words, so it doesn't take over Orca's generic orchestration |
| A flag is rejected | Tell the coordinator to re-read `orca skills get orchestration --full`. Pods takes its commands from that guide, so update Orca's skills if the guide looks old |
| Codex can't commit | Expected in Codex's sandbox. The coordinator commits worker changes with `git -C <worktree>` |
| Effort seems ignored in Claude | `CLAUDE_CODE_EFFORT_LEVEL` is set somewhere. Remove it |
| Antigravity always uses one model | Fill `antigravity` tiers in `~/.orca-pods/models.json` |
| Doctor shows `gemini*` with a legacy warning | You still have Gemini CLI installed. Pods uses Antigravity first. Remove `gemini` unless you rely on a paid Gemini API or Enterprise key |
| An agent keeps failing | It's marked unavailable for that run automatically. Check its login or quota with `pods-doctor` |
| A worker sits waiting for input | It probably started an interactive skill. The coordinator reads its terminal (`worker-read`) and answers through `ask` or relaunches it. If it happens often, check that the rules block is in that agent's rules file (doctor shows `rules:`) |
| Cursor lists the pods skills twice | Cursor CLI loads both `~/.claude/skills` and `~/.codex/skills`. It's the same content, so this is harmless |
| OpenCode doesn't follow the rules | If you created `~/.config/opencode/AGENTS.md` after installing, re-run the installer so the block is added there too |
| Skill not found | `node ~/.orca-pods/bin/pods-doctor.mjs`, then re-run `node install.mjs` and restart the session |

---

## 8. Limits to know

- Orca's orchestration is still evolving. Pods takes all commands from Orca's own
  version-matched guide, so command changes in Orca shouldn't break pods. If Orca
  changes how orchestration *works* (not just its flags), re-check the pods flow.
- More agents means more tokens. `standard` uses roughly 4–6 sessions per work
  item. Use `quick` for small things.
- The checks are only as good as your test suite. Projects with no tests get
  verifier-written tests, but a real suite makes this setup far stronger.
- Vendor role preferences are sensible defaults, not benchmark results. After a
  few runs, read the reports and reorder the lists in `SKILL.md` to match what
  works on your projects.

---

## 9. Other agents and your other skills

**Other agents (Copilot, Antigravity, Grok, Pi, …).** The two pods skills are
standard Agent Skills, so you can use another agent too. Copy
`skills/orca-pods` and `skills/orca-pods-worker` into its global skills folder,
and its rules file if it has one. Then add its Orca agent ID to the preference
table in `skills/orca-pods/SKILL.md` with its model family, and to
`bin/agents.mjs` if you want the installer and doctor to handle it. Re-run
`node install.mjs`.

**Your other skill packs** (superpowers, mattpocock-skills, etc.) stay installed and
active:
- **Coordinator:** may use them freely, especially brainstorming and grilling
  during the brief while you're present.
- **Workers:** may use non-interactive ones (TDD, systematic debugging,
  verification-before-completion, code review). The rules block tells workers to
  skip interactive planning skills, and superpowers itself says user instructions
  in CLAUDE.md/AGENTS.md take precedence over skills.
- **If a pack fights the pods flow** in practice, a `retro` will surface it as a
  repeated slip, and you decide whether to keep it.

---

## License

MIT © 2026 Ron Hedwig Zape. Credits: the working practices draw on public talks and writing by Andrej Karpathy and Lauren Tan (pstack), and the pods build on [Orca](https://github.com/stablyai/orca)'s orchestration skill. This project isn't affiliated with Stably AI, Orca Security, Anthropic, OpenAI, Google, Cursor or OpenCode.
