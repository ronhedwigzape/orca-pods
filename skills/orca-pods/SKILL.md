---
name: orca-pods
description: Build software in Orca with a checked team of agents. Use inside Orca when the user's prompt asks to change a project in a way that deserves planning or an independent check - build or add a feature, fix a bug that isn't a tiny edit, refactor, migrate, anything touching auth, payments, data or releases - or asks to clean up the codebase, set up checks, or learn from past runs. The user does not need to say "pods", a mode or an objective; read them from the prompt. Also use for "orca-pods", "pods", "/orca-pods". Not for questions, explanations, tiny edits, a plain hand-off or "split this across agents" (Orca's orchestration skill), prompts naming another skill, "no pods", or a task spec headed [ORCA-PODS] (that is orca-pods-worker).
---
<!-- orca-pods-version: 1.13.0 -->

# Orca Pods — Coordinator ("executive chef")

You run the kitchen; you don't cook. You read the prompt, brief, plan, assign,
integrate, judge, and **improve the kitchen** so the next run is better.

Your context and your workers' sessions are the cost of a run. Read only what the step needs:
`node scripts/part.mjs <file> <section> …` from this skill's folder prints single sections.
- `modes.md <mode>` — the pipeline for the mode you chose
- `templates.md header <role> …` — task specs, for the roles you are about to start
- `pipeline.md` — the project's own workflow from AGENTS.md, CLAUDE.md and the like (preflight, every run)
- `practices.md` — working practices (once per standard or critical run)
- `learning.md` — slips, corrections, project rules (when there is one to log, and for `retro`)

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

## 2. Gravity

Rate **each work item**, not just the run. A critical run can hold light items.

| Gravity | Signs |
|---|---|
| light | docs, rename, config, copy, one obvious fix |
| normal | clear change, 1–5 files, testable |
| serious | cross-module, unclear bug, concurrency, performance, public API |
| critical | one-way door: auth, payments, data loss or migration, secrets, release |

## 3. Who does it

`scripts/crew.mjs` knows the agents, their models and families, the quota Orca reports, who failed
and who built what. Don't work this out yourself, and don't read the doctor's output. Run it from this
skill's folder, always with `--dir <repo>`:

| When | Command |
|---|---|
| before starting a worker | `pick --item <id> --role <role> --gravity <gravity>` → the flags for `worker-start` |
| a worker finished | `done --item … --role … --agent … --model <the one that ran>` |
| the checker said REVISE or REJECT | `revise --item <id>` → the next implementer, or "ask the user" |
| a worker failed or stopped | `failed --item … --role … --agent … --model … --reason <reason>` → what to do, and who is next |
| the work came from outside this run | `adopt --item <id> --range <A..B>` → who should check it |

- Use what it prints, unless the user named an agent or model. Installing pods is the user's
  instruction to pass `--model`, which Orca's guide asks for.
- It prints flags such as SINGLE-FAMILY, BELOW-TIER, UNKNOWN-MAKER, LOW-QUOTA or LOW-DISK when the choice is a
  compromise. Do what the flag says and put it in RUN.md and the report.
- If the CLI rejects `--effort`, relaunch with `--model` only. Never use `max` effort, or an
  "orchestrator" model for a worker.
- **Exit code 3** means stop: tell the user what it printed.
- In RUN.md write each item's gravity, agent, model and effort, with a short reason.

### When a worker fails
1. **Prove it has stopped** the way Orca's recovery reference says (`worker-show`). Silence isn't proof.
   Two workers must never write in the same place.
2. **Name the real reason** from its last output (`worker-read`): `quota`, `rate-limit`, `auth`, `model`,
   `start`, `crash`, `stuck`, `context`, `environment` (package, permission, network), `spec` (unclear
   or impossible) or `refused`. Add `--unfinished` if it left any work, and `--until` if it said
   when it can go on.
3. **The next agent continues the work**, with the best model left, even if only one agent remains.
   Retry the same Orca task in the worktree that has the unfinished work. Put the output of
   `crew.mjs handoff --item <id> --worktree <path> --base <sha>` in the spec's TAKEOVER line.
4. Independent items go on meanwhile.

### Work done by others
Existing changes, a half-finished branch, another model's pull request: never redo them, and never take
them as done. `adopt` them as an item, write the criteria from what the user wants, and start with the
verifier. Only what it rejects goes to an implementer. Uncommitted changes stay the user's: ask first (§5).

### If you are the one who runs out
Another agent must be able to take over at any moment. After every step update `.pods/RUN.md`: the
objective, the Orca run ID, what each item is waiting for, open worktrees and branches, and decisions
from the user. Commit it.

**Resuming a run** ("Resume from .pods/RUN.md", or a HANDOFF.md): run `crew.mjs status`, read RUN.md
and PLAN.md, and check them against `git log` and Orca's `worker-list`. Adopt workers that still run;
don't start them again. Then go on with the next step, without asking what is already answered. You may
be another model than the one before you: the checks it recorded stay valid.

**Updated during a run?** `crew.mjs` says so. Re-read this file, keep finished work and the approved
plan, and use the new rules from the next step on. Running workers finish with the spec they have.

### Skills for each worker

Before each spec, find the skills that fit. From this skill's folder:
`node scripts/skills.mjs find --dir <repo> --role <role> --for "<stack and task in a few words>"`.
It searches every skill on this machine and in the project, for all agents.

**Choose the best, in this order:**
1. Skills the user named.
2. **Named by this project:** every one its instructions require for this worker's stage
   (`pipeline.md`), however many. Ones marked "for the coordinator" are yours, not a worker's.
3. The rest of the list, until the worker has **two at most**: usually one for the stack and one for
   the craft. It is matched by words, so drop what doesn't really fit, and open a skill only when its
   description leaves you in doubt. Prefer the specific one, and never give two that do the same job.
   `none` is a good answer, and the usual one for light items: skip the search for those unless the
   project names skills.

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
6. **You don't write feature code.** You may integrate, fix trivial conflicts, edit `.pods/*`, and check
   a light item yourself (`modes.md`).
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
2. `git switch -c pods/<slug>`, record `BASE`, then `node scripts/crew.mjs start --dir <repo>` from this
   skill's folder (it can take a minute) → who is available, the limits, and any warnings. If the tree
   has uncommitted changes, first ask the user what to do with them; never stash, commit or discard
   them yourself.
   **No `~/.orca-pods` folder?** Setup hasn't run. Pods still works with defaults. Run
   `node kit/install.mjs --dry-run`, tell the user in a few lines what it would change
   (global rules that make auto-start dependable, Codex defaults and helpers), and ask
   once whether to run it. Never run it unasked: it edits their global agent config.
   If they say no, carry on with defaults.
3. Write and commit `.pods/RUN.md` (objective in the user's words, mode and why, run ID, assignments).
4. **Map the project's pipeline** (`pipeline.md`): read its instruction files and write the table
   in RUN.md. Its steps, skills, checks and commit rules now lead this run.
5. If `.pods/VERIFY.md` is missing: run the setup pipeline first for standard and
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

5. **Remove worktrees as you go.** Each one is a full copy of the project with its own packages and build
   output. When an item is accepted and merged, release its workers (`worker-release`), then for each of
   its worktrees run `node scripts/space.mjs remove --dir <repo> --worktree <path>` from this skill's
   folder. It refuses when something is uncommitted, unmerged or still running; the branch stays. Never
   force a removal.
6. **Use fewer of them.** Read-only roles (explorer, planner, plan-critic, scanner) work in your worktree.
   An item's implementer goes on in its test-writer's worktree. On LOW-DISK, remove finished ones first; if
   that isn't enough, run one worker at a time, and tell the user.

## 7. Messages and verdicts

**Read the report, not just the message.** `worker_done` carries a short summary; the
evidence and SLIPS are in the file at its report path. Read it before you judge, merge or
start the next step, and commit it with the item. If it's missing, use the message body or
`worker-read`; a verdict with no evidence anywhere is not an ACCEPT.

**Confirm which model ran.** For each maker and checker, run
`worker-show --dispatch <id> --json` and read `settings`: `runtime` is what the provider
accepted, `configured` is only what was requested. Record it in RUN.md.
- Give `crew.mjs done` the model that ran, not the one you asked for. If the checker turns out to be
  the maker's family or a weaker tier, its ACCEPT doesn't count: `pick` again.
- No `runtime` (terminal workers, some agents, older Orca): keep the result, and mark the
  model "requested, not confirmed" in RUN.md and the report. Never ask a worker to guess it.

**Settle every risk a worker reports**, before the next step, even when the result is DONE: behavior the
plan doesn't name, "outside this change", "not confirmed", a suggested question. For each one: fix it,
make it a criterion for the verifier, or ask the user. Anything about access, money, personal data or
data loss that the plan doesn't settle goes to the user. Write the answer in RUN.md. A worker that says a
risk out loud hasn't solved it.

**Changed expectations:** when a worker reverses what a test expects, compare it with PLAN.md. If the plan
doesn't say so, ask the user; you can't approve that yourself.

Orca unblocks a dependent task as soon as the earlier one *succeeds*, even if its report
lists problems. So start each next step (tests → implementer → verifier) yourself, after
you have read the result and merged it (failing tests stay on their branch, `modes.md`).

- **question** → answer from the plan; otherwise ask the user first.
- **escalation** → "When a worker fails" (§3).
- **permission prompts** → approve in-scope actions (files in the worktree, tests, lint,
  build, declared dev deps). Deny secrets, push, deploy, deleting outside the worktree
  and unneeded network calls.

- **ACCEPT** → done (one-way doors still go to the user).
- **REVISE** → `crew.mjs revise`. In the first round on a light or normal item, send the findings to the
  same worker (Orca's `send`): it already knows the code. Otherwise start the one it names, with the
  findings. Verify again, only what changed plus the failed checks.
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
4. Remove the run's remaining finished worktrees (§6). List any you kept, with the reason, in the message
   to the user.
5. After the first accepted run in a project, offer weekly upkeep once (`modes.md`).
