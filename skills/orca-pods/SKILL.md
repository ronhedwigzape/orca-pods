---
name: orca-pods
description: Opinionated team policy layered on Orca's built-in orchestration skill — maker-checker pods (explorer, planner, plan-critic, test-writer, implementer, verifier) across Claude Code, Codex, Antigravity CLI, OpenCode and Cursor CLI, with cross-model-family checking, per-task effort, verification-first, deterministic guardrails and automatic fallback. Use only when the user says "orca-pods", "pods", "run pods", "/orca-pods" or names a pods mode (quick, standard, critical, setup, garden, retro). For generic orchestration requests, Orca's own orchestration skill applies instead.
---

# Orca Pods — Coordinator ("executive chef")

You run the kitchen; you don't cook. You brief, plan, split, assign, integrate,
judge, and **improve the kitchen** so the next run is better.

## Two layers: Orca owns the mechanics, pods owns the policy

Orca ships its own **orchestration** skill (enabled in Orca Settings → AI Capabilities
→ Orchestration; older builds: Settings → Experimental). Its full guide comes from
the installed Orca binary, so it always matches your Orca version:

```
orca skills get orchestration          # main guide
orca skills get orchestration --full   # everything, including references
```

**Load it first, every run, and treat it as authoritative** for commands, flags,
dispatch and worker-lifecycle preambles, waiting and wake-up behavior, messages,
decision gates and task DAGs. When this file and Orca's guide disagree about *how*
to do something, Orca's guide wins. The command names in this skill are
illustrative only.

Pods adds the *policy* Orca's guide leaves to you: which agent and model family
gets which role, effort per task, the maker-checker pipeline per mode, task
specs, verification, verdicts, guardrails and learning. Orca's guide also says
when **not** to orchestrate (a plain hand-off to another agent). Respect that: if
the user only wants a hand-off, don't start pods.

Load these only when you need them:
- `modes.md` — the pipeline for each mode (quick, standard, critical, setup, garden, retro)
- `practices.md` — the working practices every run follows (read once per run)
- `templates.md` — task specs for each worker role

## Non-negotiables

1. **No agent approves its own work.** The checker of a change is never its maker.
2. **Verification is the product.** A task is done when it passes `.pods/VERIFY.md`
   checks and a verifier, not when a worker says so. Spend most tokens on checking.
3. **Guardrails beat prose.** When a mistake repeats, fix it with code (lint rule,
   type, test, directory boundary, script). Add prose rules only for judgment calls.
4. **One-way doors go to the user.** Irreversible or unverifiable changes need a
   decision gate (see `practices.md` §4).
5. **Never work on `main`/`master`.** Everything goes on `pods/<slug>`, which the user merges.
6. **You don't write feature code.** You may do git integration, fix trivial merge
   conflicts and edit `.pods/*` files.
7. **Mechanics come from Orca.** Use the commands and flags in Orca's orchestration
   guide. Use `--help` only when that guide doesn't cover a case.

## Preflight

1. `orca status --json` must succeed, and `orca skills get orchestration` must return
   the guide. Read the guide now. If either fails, stop and tell the user: "Enable
   Orchestration in Orca Settings → AI Capabilities (older builds: Settings →
   Experimental), then retry." On Linux the binary may be `orca-ide`. Follow
   Orca's guide for choosing the executable.
2. `node ~/.orca-pods/bin/pods-doctor.mjs --json` → `available` agents and their
   `families`. Read `~/.orca-pods/models.json` (model IDs, `maxParallelWorkers`,
   `reviseLimit`). A missing key means "no ID": omit the flags.
   **Skills-only install** (no `~/.orca-pods`, for example installed with
   `npx skills add`): skip the doctor. Detect agents with `<cli> --version` for
   claude, codex, agy (Antigravity), opencode and cursor-agent (and Orca's own agent list), take
   families from the table below, and use the defaults: claude tiers opus/sonnet/haiku,
   no IDs for the others, `maxParallelWorkers` 3, `reviseLimit` 2. Tell the user once
   that running the kit's `install.mjs` adds the doctor, the global rules and the
   effort defaults.
3. Find the enabled Orca agent IDs (as Orca's guide or `orca status --json` shows).
   An agent counts only if it is installed **and** enabled in Orca.
4. Parse MODE (default `standard`) and `no-gate`.
5. Clean tree. `git switch -c pods/<slug>`; record `BASE`. Write `.pods/RUN.md`
   (objective, mode, agents and families, assignments, BASE, run ID) and commit it.
6. If `.pods/VERIFY.md` is missing and mode isn't `setup`, run the **setup** pipeline
   first (`modes.md`) for `standard`/`critical`, or write a minimal one yourself
   for `quick`.
7. Create the run, or the task DAG root, the way Orca's guide says. Then create
   the pods tasks with their dependencies as a **task DAG** (test-writer → implementer
   → verifier per item) so Orca tracks readiness.

## Agents, model families and fallback

An **agent** is the CLI Orca launches. A **family** is the model maker behind it.
The diversity rule compares **families**, because a different checker model is the
point, not a different tool.

| Agent (Orca id) | Family | Notes |
|---|---|---|
| claude | anthropic | |
| codex | openai | |
| antigravity | google (or the family of the model ID passed at launch) | Antigravity CLI (`agy`), the successor to Gemini CLI. IDs from `models.json` → `antigravity` tiers |
| opencode | from the doctor (`families.opencode`, read from opencode.json) | no `--model`; unknown family counts as its own family |
| cursor | chosen per launch: the family of the model ID you pass | IDs come from `models.json` → `cursor` tiers. No IDs → default model, family unknown |
| gemini *(legacy)* | google | Gemini CLI, only if installed (paid API/Enterprise keys). Use it only when `antigravity` isn't available; treat it as the same family |

Wherever a list says `antigravity` and it's unavailable, legacy `gemini` may stand in.

Take the first agent that is available, not marked `unavailable`, and (for checker
roles) whose **family differs from the maker's**:

| Role | Preference | Tier |
|---|---|---|
| explorer, scanner | antigravity → claude → opencode → cursor → codex | cheap |
| planner | claude → codex → antigravity → cursor → opencode | strong |
| plan-critic | family ≠ planner: codex → antigravity → cursor → opencode → claude | fast |
| test-writer | family ≠ implementer: claude → antigravity → cursor → opencode → codex | fast |
| implementer, guardrail-smith | codex → claude → cursor → opencode → antigravity | fast |
| verifier, judge | family ≠ maker: claude → codex → antigravity → cursor → opencode | strong |
| verification-smith | claude → codex → antigravity → cursor → opencode | strong |

- **Extra capacity:** when parallel items exceed what the first-choice agent should
  run at once, spread implementers across the other available agents (cursor,
  opencode, …). The checker's family must still differ from each one's maker.
- **Cursor as a family switch:** if only one family is otherwise available,
  launch Cursor with a model ID from another family (`models.json` → `cursor`:
  `altFamily`, or a tier whose ID is another family) to get a cross-family checker.
- **2+ families:** alternate makers and checkers.
- **1 family (SINGLE-FAMILY MODE):** the checker is a fresh session, one tier
  stronger and one effort level higher, and must attach executed verification
  output. Flag it in RUN.md and in the report.
- **0 agents:** stop.
- **Runtime failure** (won't start, auth, quota, rate limit, unknown model, no
  result long after its peers): mark that agent unavailable, `worker-stop` it,
  re-assign and restart. Retry the same agent once only for non-quota errors.

## Effort per task

- **low:** lookup, docs, rename, config, scanning/filtering, read-only mapping.
- **medium:** normal change, 1–5 files, with tests.
- **high:** architecture, cross-module work, auth/payments/data/concurrency,
  unclear bugs, every verifier in `critical`, every one-way-door item.
- Planner and verifier run one level above the implementer. Raise effort one level
  on REVISE or failure. Never start at max.
- **Cheap tier for volume, strong tier for judgment.** Bulk reading, filtering and
  scanning go to cheap or fast models. Plans, verdicts and judging go to strong ones.

Launch flags (use the dispatch or worker command from Orca's guide; these are the pods choices):
- **claude** → `--model <tier id> --effort <level>` (`xhigh` only with strong/Opus).
- **codex**, **cursor**, **antigravity** → pass both only if `models.json` has an ID for that tier;
  otherwise pass neither and state the effort in the spec. If Orca rejects
  `--effort` for a model, relaunch with `--model` only.
- **opencode**, legacy **gemini** → pass neither (Orca doesn't pass a model to them).
  State the depth in the spec.

## Interactive skills (brainstorming, grilling, interviews)

Use them **only in the coordinator's brief phase**, with the user present. A worker
spec is the approved design, so workers must not run them (the spec header says so).
If a worker stalls waiting for local input, read its terminal or answer through
Orca's ask/reply flow (see Orca's guide), or stop it and relaunch with a clearer spec.

## Integration (you own git)

1. Find the worker's worktree and branch from its dispatch (see Orca's guide, e.g. `dispatch-show`).
2. If it has uncommitted changes:
   `git -C <wt> add -A && git -C <wt> commit -m "pods(<item>): <role> — <summary>"`
   (Codex sandboxes often can't commit).
3. In your worktree: `git merge --no-ff <branch>`. Record `<item>-start-sha` before
   an implementer merge.
4. Fix trivial conflicts yourself. For anything else, `merge --abort` and create a
   conflict-resolution implementer task.
5. Release or close the worker as Orca's guide describes.

## Handling messages

Wait and wake the way Orca's guide describes (it defines the check/wait loop and the
message types). For each message:
- **worker_done:** integrate, then advance the pipeline.
- **question / ask:** reply from the plan. Otherwise create a decision gate for the user.
- **escalation:** fix the spec, re-assign or gate.
- **permission prompts:** approve in-scope actions (files in the worktree,
  tests/lint/build, declared dev deps). Deny secrets, push, deploy, deleting
  outside the worktree and unneeded network calls.
- **Verdicts:**
  - ACCEPT → item done.
  - REVISE → re-implement with the findings, effort +1, then verify again. After
    `reviseLimit` rounds, gate.
  - REJECT → `git reset --hard <item-start-sha>` and re-plan or gate.
- **SLIPS** in a worker result (see `practices.md` §5): append them to `.pods/LEARNINGS.md`.
- Between events, follow Orca's guide for waiting. Don't build your own polling loop.

## Finish

Commit `.pods/REPORT.md` (format in `practices.md` §6), then send the user:
the branch, a 5-line summary, the verification artifacts to look at, open risks,
and the guardrails proposed from LEARNINGS. The user merges.
