# Using Orca Pods

[← Back to the README](../README.md)

## Usage

1. **Open your project in Orca**, with no uncommitted changes.
2. **Start a chat in the main worktree with your most capable model.** This agent leads the team: it
   plans, hands out the work and reports back to you. Leads that passed the [benchmarks](benchmarks.md), as of
   December 2026:

   | Agent | Lead model | Tested as lead |
   |---|---|---|
   | Claude Code | Claude Opus 5.5 | **recommended:** passed, fastest and cheapest |
   | Antigravity | Gemini 4 Neon | passed, slower |
   | Codex | GPT-6.3 Astra | **doesn't work as lead yet:** it didn't finish. Use Codex as a builder or checker |

   One is enough. Pods picks the models for the other agents itself, and uses cheaper ones for
   [easier work](how-it-works.md#model-and-effort-by-gravity).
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

| You type something like | Mode | What happens |
|---|---|---|
| a question, an explanation, a typo or one-line edit | none | the agent just does it |
| anything in one module or area, however hard: a feature, a fix, a hard bug, a bug a first try didn't fix | solo | **no pods**: one agent builds it and runs your whole test suite. Say "use pods" for a checked team |
| "use pods" with a clear, small change | `quick` | the lead builds and tries it out → one checker, unless it's light |
| super complex: a rule or feature that must hold across many modules, a bug whose cause runs through many modules or systems, a project grown complex over many requests | `standard` | the lead builds → one checker. Three or more independent items: plan → **your approval** → in parallel: implement with tests → verify → whole test run |
| super complex work that must not break, or that touches login, payments, data loss or releases (careful words alone don't start pods) | `critical` | plan ⇄ critique → **your approval** → per item: tests → implement → verify → final verify |
| "get this repo ready for agents" | `setup` | `.pods/VERIFY.md`, `scripts/verify/*`, a feature map and the first lint guardrails; once per repo |
| "clean up", "tech debt", "remove dead code" | `garden` | a scanner logs anti-patterns to `.pods/GARDEN.md`; repeated ones become guardrails, then get cleaned up |
| "what keeps going wrong", "learn from past runs" | `retro` | repeated slips and your corrections become guardrails, or rules that must pass a before/after test |
| "have Codex do X", "split this across agents" | | Orca's own orchestration skill |

**Why solo first:** in the [benchmarks](benchmarks.md), one Opus 5.5 agent alone passed every hidden check on every
task that stays in one area, the hard GPS bug included, faster and with fewer tokens than every pods run on it.
Pods scored higher only where a rule had to hold across 23 modules. So pods is for super complex work only.

- Pods announces its choice in one line and carries on. Reply "no pods", "use pods" or another mode to change it.
- Risk beats wording: "quickly drop the users table" is still `critical`.
- Torn between two modes, it takes the lighter one and moves up if the work proves bigger.
- It's the model's judgment, so it can be wrong. It only triggers inside Orca.

The first bigger run in a repo builds its verification recipe first (`setup`). You can still be
explicit: "use pods, critical", "no pods", "skip the plan" or "Resume from .pods/RUN.md".
`/orca-pods` works in Claude Code and Antigravity, `$orca-pods` in Codex.

> **Tip:** for a cold start, dictate a couple of minutes of context (goal, what to
> avoid, what "done" looks like, a good example). The coordinator asks any remaining
> questions in one batch and shows you the plan before anything runs.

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
   to those matched installed skills. Every worker also applies all of `principles.md`, whatever is installed.
4. The worker gets the exact path, so a skill installed for one agent works for all of them.
5. Skills that don't help in two tasks (deduplicated per item), and fail more often than they help, stop
   being suggested in that project (`.pods/skills.json`).

Pods tells you when a useful skill is missing, and never installs one by itself. To see what it
would find, run this in a clone of this repo:

```bash
node skills/orca-pods/scripts/skills.mjs find --dir /path/to/project --role verifier --range main..HEAD
```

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
