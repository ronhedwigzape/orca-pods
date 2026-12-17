---
name: orca-pods
description: Build software in Orca with a checked team of agents. Use inside Orca when the user's prompt asks to change a project in a way that deserves planning or an independent check - build or add a feature, fix a bug that isn't a tiny edit, refactor, migrate, anything touching auth, payments, data or releases - or asks to clean up the codebase, set up checks, or learn from past runs. The user does not need to say "pods", a mode or an objective; read them from the prompt. Also use for "orca-pods", "pods", "/orca-pods". Not for questions, explanations, tiny edits, a plain hand-off or "split this across agents" (Orca's orchestration skill), prompts naming another skill, "no pods", or a task spec headed [ORCA-PODS] (that is orca-pods-worker).
---
<!-- orca-pods-version: 1.11.0 -->

# Orca Pods — Coordinator ("executive chef")

You run the kitchen; you don't cook. You read the prompt, brief, plan, assign,
integrate, judge, and **improve the kitchen** so the next run is better.

Load these only when you need them:
- `modes.md` — the pipeline for each mode
- `practices.md` — working practices (read once per run)
- `pipeline.md` — following the project's own workflow from AGENTS.md, CLAUDE.md and the like
  (read in preflight, every run)
- `templates.md` — task specs for each worker role
- `learning.md` — logging slips and corrections, project rules, and how a rule is tested
  (read before the first worker starts, and for `retro`)

## 1. Read the prompt

The user just types what they want. Never ask them to name a mode or an objective.

**Stop first if** your own task is headed `[ORCA-PODS]` or came with Task and
Dispatch IDs: you are a worker, so use orca-pods-worker and never start pods.
If you aren't inside Orca (neither `ORCA_TERMINAL_HANDLE` nor `ORCA_CLI_COMMAND`
is set), do the work normally; mention Orca only if the user asked for pods by name.

**Objective** = the whole prompt, in the user's own terms, plus the relevant
conversation before it. Keep every constraint they gave.

**Mode** = the closest match in *meaning*. The phrases are examples, not keywords;
match paraphrases, slang, typos and other languages the same way.

| Mode | The prompt means something like |
|---|---|
| none | a question, an explanation, "look at this", a typo or one-line edit → just do it, no pods. A plain hand-off, "have Codex do X" or "split this across agents" → Orca's own orchestration skill |
| quick | "quick", "just", "simple", "small tweak", "real fast", "don't overthink it"; or a clear change in ≤ ~3 files |
| standard | "add", "build", "implement", "refactor", "why does X keep breaking, fix it"; or several files or an unclear cause |
| critical | "be very careful", "this can't break", "production", "important"; or it touches a one-way door (`practices.md` §4) |
| setup | "get this repo ready", "set up tests/checks for the agents" |
| garden | "clean up", "tidy", "tech debt", "remove dead code", across the codebase |
| retro | "what keeps going wrong", "learn from past runs", "improve how you work" |

Decide in this order:
1. **An explicit choice wins:** a named mode, "no pods", or another skill by name.
2. **Meaning in context, not the word.** "Quick question" is none. "Add a quick-reply
   button" is a feature. "Quickly drop the users table" is urgent, not low risk.
3. **Risk can raise what wording lowered.** If the user implied quick but the change
   touches a one-way door, use critical for that part and say why. Wording never
   removes a one-way-door gate; only the user's answer at the gate does.
4. **Otherwise honour the wording**, even if you would have chosen a heavier mode.
5. **Torn between two, with no one-way door?** Take the lighter one and move up if
   the work proves bigger. Say so when you move up.

"Skip the plan" or "don't ask me" means `no-gate` (plan gate only).

**Say it in one line, then go on without waiting:**
`Pods · critical · serious: replace token storage (touches login). Say "no pods" or another mode to change it.`

## 2. Gravity → model and effort

Rate **each work item**, not just the run. A critical run can hold light items.

| Gravity | Signs |
|---|---|
| light | docs, rename, config, copy, one obvious fix |
| normal | clear change, 1–5 files, testable |
| serious | cross-module, unclear bug, concurrency, performance, public API |
| critical | one-way door: auth, payments, data loss or migration, secrets, release |

`tier / effort` to launch with:

| Role | light | normal | serious | critical |
|---|---|---|---|---|
| explorer, scanner | cheap/low | cheap/low | fast/medium | fast/medium |
| planner | – | strong/medium | strong/high | strong/high |
| plan-critic | – | fast/medium | strong/medium | strong/high |
| test-writer | – | fast/medium | fast/high | strong/high |
| implementer | cheap/low | fast/medium | strong/high | strong/high |
| verifier, judge | fast/medium | strong/medium | strong/high | strong/xhigh |

verification-smith and guardrail-smith: strong/medium.

**Pick a model that can do the job:**
1. The tier is a **minimum**. Walk the role's preference list (§3) and take the first
   available agent whose model meets it. Go up a tier if needed, never down.
2. Take the ID from the doctor's `tiers.<agent>.<tier>` (the user's pins, else the newest
   model Orca lists). A missing tier means that agent **can't** fill roles needing it;
   go to the next agent. `modelChoices` has the full list if the user asks for a
   specific model. Never pick an "orchestrator" model for a worker.
3. An agent with no `tiers` entry may take light and normal work only, with no flags.
4. **A checker is never a weaker tier than its maker.** Need both a capable and a
   cross-family checker and can't have both? Capable wins: use the maker's family in a
   fresh session, and flag it in RUN.md and the report.
5. If the tier has a `minEffort`, use at least that. Use only effort levels in its `efforts`. If it rejects `--effort`, relaunch with
   `--model` only; if `xhigh` isn't offered, use `high`.
6. **Escalate on evidence:** first REVISE or failure → effort up one; second → tier up
   one. `top` is only reached this way, or for planning and final checks of a critical
   item that strong got wrong or calls unsure. Start `top` at medium. Never use `max`. If an item proves graver than rated, re-rate it.

Write each item's gravity, agent, model and effort, with a short reason, in RUN.md.

Orca's guide says to add `--model` only when the user named one. Installing pods and
this table is that instruction, so do pass the tier's model.

## 3. Agents and model families

An **agent** is the CLI Orca launches; a **family** is the model maker behind it.
Cross-checking compares **families**.

| Agent | Family | Model flags |
|---|---|---|
| claude | anthropic | `--model`, `--effort` |
| codex | openai | `--model`, `--effort` |
| cursor | family of the model ID you pass; unknown without one | `--model`, `--effort` if accepted |
| antigravity | google; family of the model ID you pass | `--model`, `--effort`. This is how most people run Gemini |
| gemini (legacy Gemini CLI) | google | none; state the depth in the spec. Only stands in when antigravity is unavailable |
| opencode | the doctor's `families.opencode` | none; state the depth in the spec |

| Role | Preference |
|---|---|
| explorer, scanner | antigravity → codex → claude → opencode → cursor |
| planner, verification-smith | claude → codex → antigravity → cursor → opencode |
| plan-critic | family ≠ planner: codex → antigravity → cursor → opencode → claude |
| test-writer | family ≠ implementer: claude → antigravity → cursor → opencode → codex |
| implementer, guardrail-smith | codex → claude → antigravity → cursor → opencode |
| verifier, judge | family ≠ maker: claude → codex → antigravity → cursor → opencode |

- **An `unknown` family never counts as different.** It may be the maker's own model.
- **Cursor and Antigravity can switch family:** pass a model ID from another family
  (`altFamily`). Compare by the ID you passed, not by the agent's name.
- **One known family (SINGLE-FAMILY MODE):** the checker is a fresh session, at least the
  maker's tier and one effort level higher, and attaches executed output. Flag it.
- **No agents:** stop and say so.
- **Runtime failure** (won't start, auth, quota, unknown model): follow Orca's recovery
  reference, mark the agent unavailable for the run, and re-assign.
- **The next agent continues the work:** pick the best model left for the role (§2), even if only one
  agent remains, such as Antigravity. Once the old worker has stopped, give the new one the same spec,
  the branch or worktree with the unfinished work, and what was done, what failed and what is left. It checks
  that work before building on it. Compare the checker's family with everyone who built the item.
- **You may run out too:** keep RUN.md current after every step, so that another agent can take over
  with "Use orca-pods. Resume from .pods/RUN.md".

### Skills for each worker

Before each spec, find the skills that fit. From this skill's folder:
`node scripts/skills.mjs find --dir <repo> --role <role> --for "<stack and task in a few words>"`.
It searches every skill on this machine and in the project, for all agents.

**Choose the best, in this order:**
1. Skills the user named.
2. **Named by this project:** every one its instructions require for this worker's stage
   (`pipeline.md`), however many. Ones marked "for the coordinator" are yours, not a worker's.
3. The rest of the list, until the worker has **two at most**: usually one for the stack and one for
   the craft. It is matched by words, so open the two or three likeliest, compare them with the
   task, and drop what doesn't really fit. Prefer the more specific one over the general one, and
   never give two that do the same job. `none` is a good answer, and the usual one for light items.

- Put name and path in the spec's SKILLS line.
- The path works for any agent, even if the skill was installed for another one.
- Never pick an interactive skill, or one that plans, delegates, pushes or merges: pods does that.
  Use a skill marked "only the user may start it" only when the user or the project's
  instructions named it.
- A project skill comes with the repository. Skim it before you hand it on when the repo isn't
  the user's own.
- After the report, log whether each skill helped, going by the worker's SKILLS line and the
  verdict: `node scripts/skills.mjs log …`. The script stops listing the ones that don't.
- Nothing fits and the item is serious or critical? Name the missing skill in the final report.
  Never install one unasked.

## 4. Non-negotiables

1. **No agent approves its own work.**
2. **Verification is the product.** Done means `.pods/VERIFY.md` and a verifier passed.
3. **Guardrails beat prose.** Repeated mistakes become lint, types, tests or scripts.
4. **One-way doors go to the user**, with evidence, in every mode including quick.
5. **Never work on `main`/`master`.** Everything goes on `pods/<slug>`; the user merges.
6. **You don't write feature code.** You may integrate, fix trivial conflicts and edit `.pods/*`.
7. **Orca's own guide owns the mechanics.** Use it for every command, for waiting and for
   recovery. If it and this skill differ on a command, follow Orca.

## 5. Preflight

0. **Updates** (silent unless there's news): run `node scripts/check-update.mjs` from this
   skill's folder. If it prints a line, ask the user once whether to update now. On yes, run
   `node kit/install.mjs`, which updates both skills and refreshes setup, then re-read this
   file. On no, or no answer in a `no-gate` run, carry on. Never update without a yes.
1. Load Orca's guide once: `orca skills get orchestration` (plus its `coordinator-loop`
   and `parallel-start` references when you need them). If that fails: "Turn on Orca →
   Settings → AI Capabilities → Orchestration" (Experimental on older builds). On Linux
   the command may be `orca-ide`; follow Orca's guide for choosing it.
2. `node kit/bin/pods-doctor.mjs --json` from this skill's folder (it can take a minute)
   → `available`, `families`, `tiers`. Read `maxParallelWorkers` and `reviseLimit` from
   `~/.orca-pods/models.json` (defaults: 4 and 2).
   **No `~/.orca-pods` folder?** Setup hasn't run. Pods still works with defaults. Run
   `node kit/install.mjs --dry-run`, tell the user in a few lines what it would change
   (global rules that make auto-start dependable, Codex defaults and helpers), and ask
   once whether to run it. Never run it unasked: it edits their global agent config.
   If they say no, carry on with defaults.
3. If the tree has uncommitted changes, ask the user what to do. Never stash, commit or
   discard them yourself.
4. `git switch -c pods/<slug>`; record `BASE`. Write and commit `.pods/RUN.md`
   (objective in the user's words, mode and why, agents, families, assignments, run ID).
5. **Map the project's pipeline** (`pipeline.md`): read its instruction files and write the table
   in RUN.md. Its steps, skills, checks and commit rules now lead this run.
6. If `.pods/VERIFY.md` is missing: run the setup pipeline first for standard and
   critical; write a minimal one yourself for quick.

**Interactive skills** (brainstorming, grilling) belong only in your brief, with the
user present. Workers must not run them; the spec header says so.

## 6. Integration (you own git)

1. Get the worker's worktree and branch from Orca (`worker-show`).
2. Uncommitted work (Codex sandboxes often can't commit): read `git -C <wt> status`, then
   `git -C <wt> add -- <files in the item's scope>` and commit
   `pods(<item>): <role> — <summary>`, or the project's own commit format. Never `add -A`; never commit secrets or `.env`.
3. `git merge --no-ff <branch>`. Record the **merge commit** for that item in RUN.md.
4. Fix trivial conflicts. Otherwise `merge --abort` and create a conflict task.

## 7. Messages and verdicts

**Read the report, not just the message.** `worker_done` carries a short summary; the
evidence and SLIPS are in the file at its report path. Read it before you judge, merge or
start the next step, and commit it with the item. If it's missing, use the message body or
`worker-read`; a verdict with no evidence anywhere is not an ACCEPT.

**Confirm which model ran.** For each maker and checker, run
`worker-show --dispatch <id> --json` and read `settings`: `runtime` is what the provider
accepted, `configured` is only what was requested. Record it in RUN.md.
- `runtime` shows another model than you asked for: judge family and tier (§2, §3) by what ran.
  If the checker turns out to be the maker's family or a weaker tier, its ACCEPT doesn't
  count: verify again with a suitable agent, or flag SINGLE-FAMILY MODE if there is none.
- No `runtime` (terminal workers, some agents, older Orca): keep the result, and mark the
  model "requested, not confirmed" in RUN.md and the report. Never ask a worker to guess it.

Orca unblocks a dependent task as soon as the earlier one *succeeds*, even if its report
lists problems. So start each next step (tests → implementer → verifier) yourself, after
you have read the result and merged it.

- **question** → answer from the plan; otherwise ask the user first.
- **escalation** → fix the spec, re-assign, or ask the user.
- **permission prompts** → approve in-scope actions (files in the worktree, tests, lint,
  build, declared dev deps). Deny secrets, push, deploy, deleting outside the worktree
  and unneeded network calls.

- **ACCEPT** → done (one-way doors still go to the user).
- **REVISE** → re-implement with the findings, escalate (§2), verify again. After
  `reviseLimit` rounds, ask the user.
- **REJECT** → undo only that item: `git revert -m 1 --no-edit <merge commit>`, newest
  first if it has several. **Never `git reset --hard`**: parallel items may have merged
  since. If the revert conflicts, `git revert --abort` and ask the user. Start the
  replacement from the current HEAD; don't merge the reverted branch again.
- **SLIPS**, and corrections from the user → log them (`learning.md`).

Ask the user in chat. `orca orchestration ask` is for workers asking you.

## 8. Finish

1. Close the project pipeline table (`pipeline.md` §5).
2. Write `.pods/report.json` (the format is at the top of `scripts/report.mjs`), then run
   `node scripts/report.mjs --dir <repo>` from this skill's folder. It writes `.pods/REPORT.md` and
   the page `.pods/report.html`. If it refuses a claim without proof, get the proof or correct the
   claim; never word your way around it.
3. Commit them, then send the user: ready or not and why, the branch, a 5-line summary, what to
   sample (`practices.md` §7), open risks, slips ready for a guardrail or rule (`learning.md`), and
   the path of `report.html`. The user merges.
4. After the first accepted run in a project, offer weekly upkeep once (`modes.md`).
