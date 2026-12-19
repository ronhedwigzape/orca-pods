# Orca Pods — modes

**The project's own pipeline comes first** (`pipeline.md`): the steps below are the default, and the
project's stages are added to them or replace them.

The mode comes from the prompt's meaning (`SKILL.md` §1), and the lane from its §3. Models and effort come from
each item's gravity (`SKILL.md` §2).

## quick — small change, low risk
Always the fast lane (`SKILL.md` §4).

## standard — normal feature or fix
Work that fits one session goes through the fast lane (`SKILL.md` §4). For the team lane:
1. **Brief (cold start).** If the request is short or ambiguous, ask the user the
   questions you need in **one** batch (goal, what to avoid, what "done" looks
   like, examples of good existing code), directly
   in chat. Skip this if the objective already answers them or `no-gate` is set.
   Write the answers to `.pods/BRIEF.md`. This is the one place where interactive
   skills (brainstorming, grilling) are welcome, if you have them, because the
   user is present.
2. **Look around yourself**: the files involved and 2–3 **exemplar files** that show the patterns to copy.
   Use an explorer (cheap) only for a large project you don't know; it writes `.pods/MAP.md`, which later
   runs reuse.
3. **Plan.** Group issues by shared root cause first, so two workers never fix the same cause. Write
   `.pods/PLAN.md` yourself: work items with files, testable acceptance criteria, gravity, dependencies,
   parallel-safe, **door type** (one-way/two-way), and exemplars. Make items as large as one session can
   carry, and join those that touch the same files. Use a planner only when the design itself is hard.
   **Access table:** when an item decides who may see or do something, PLAN.md lists every role,
   what it may do today and what it may do after, also for records with no owner and for when the
   sign-in or role service is down. Anything unclear is a question for the user.
4. **Critique** (plan-critic, other family), only when the plan has a serious or critical item. First record
   who wrote the plan: `crew.mjs done --item plan --role planner --agent <you> --model <yours>`.
5. **Plan gate** (unless `no-gate`) → the user approves PLAN.md. An access table needs the user's
   yes before its tests are written, also with `no-gate`. If the rule changes later, ask again.
6. **Per item** (parallel-safe items run in parallel, up to the limit `crew.mjs start` printed):
   - critical: test-writer → implementer, in the test-writer's worktree (`--worktree path:<path>`) once
     that worker has finished → integrate tests and code together → verifier (`new-child`)
   - all others: implementer, who writes failing tests first → integrate → verifier, who also judges the
     tests against the criteria. One verifier may take several small items that are ready at the same
     time, with one verdict for each.
   One-way-door items also need a user gate after ACCEPT.
   **Never merge tests that still fail** into `pods/<slug>`: every other worker would have to sort
   through them.
   **Settle risks before the verifier starts** (`team.md` §4).
7. **Final check.** Run the whole test suite yourself, once, after the last merge; `crew.mjs merge` runs it
   again and refuses while it fails. Add a final verifier for `git diff BASE..HEAD` (a family that built none of it) only when
   items touch the same files or data, or one is critical. It looks at where they meet, not at every item again.
8. **Learn** (`practices.md` §5) → **Report**.

## critical — auth, payments, data, architecture, irreversible work
The team lane of `standard`, with critique, test-writer and final verifier, plus:
- **Two solutions** only when the right approach is really open, or the user asks: two implementers from
  different families (`--name <item>-a/-b`), each in its own worktree with `--base-branch <the
  test-writer's branch>`. A judge compares them read-only; integrate the winner, then verify it.
- Every one-way-door item is gated, with its verification evidence attached.

## setup — "design the kitchen" (once per repo, then refresh as needed)
Goal: give agents hands and eyes, and make the right thing the easy thing.
1. Explorer maps the stack, build/test/lint commands, and app type.
2. **verification-smith** writes:
   - `.pods/VERIFY.md` — the pass/fail recipe, only deterministic commands:
     typecheck, lint, unit tests, and a **runtime check** suited to the app
     (examples: web → Playwright screenshot at phone size 390×844 plus console-error
     check; React Native → Expo web + Playwright, or Maestro flows on a simulator;
     Flutter → `flutter test` + integration_test; API → smoke requests with expected
     status codes).
   - `scripts/verify/*` — small scripts/CLIs wrapping the mechanical parts, so agents
     don't rewrite Playwright/CDP glue every session. Each script exits non-zero on failure.
   - `.pods/FEATURES.md` — a **feature map**, one short entry for each screen or feature: the names people
     use for it, what it does, how to get there from the start, shortcuts, the stable selector or
     command a script can use, and its folder. With it, "the sidebar is slow" or a bare screenshot is
     enough to find the right place.
3. **guardrail-smith** proposes the first deterministic guardrails from what the
   explorer saw (lint rules against known anti-patterns, import/directory
   boundaries, type constraints). Each one is a work item, not prose. Agents take the shortest path
   and copy what is there, so make the shortest path the right one: one obvious folder for each feature,
   one way to add one, and no file everything gets added to. Do this first in a new project: it has
   nothing good to copy yet.
   Also see whether agents here could reach production data or keys. If so, tell the user, and propose test
   credentials and a test database. Never open or copy the keys yourself.
4. A verifier runs `.pods/VERIFY.md` end to end on the current code. It must pass,
   or fail only for reasons listed under **Known failures** in that file: test name, cause, and
   whether it only happens in a worktree. Fix the ones that are easy to fix instead.
5. User gate → merge.

## garden — keep the codebase clean (run weekly or after big pushes)
Agents copy whatever patterns exist, so weeds spread. Gardening keeps the soil clean.
1. **Scanner** (cheap tier, read-only) scans for anti-patterns, workaround comments,
   timer hacks, duplicated helpers, dead code, god files, skipped/tautological
   tests and boundary violations. It **appends findings to `.pods/GARDEN.md`**
   (buffer) and fixes nothing.
2. You group the buffer by **systemic cause**. Every pattern that shows up 3+ times
   becomes a guardrail item (lint rule/type/boundary) **plus** a cleanup item. One-off
   findings become small fix items.
3. Run the items through the standard per-item flow. Guardrail items go first, so
   the cleanup is enforced afterwards.
4. A verification-smith checks that VERIFY.md and FEATURES.md still match the app.
5. Clear the handled entries from GARDEN.md. Keep the unhandled ones.

## retro — improve the kitchen from past runs
1. Run `rules.mjs status` and follow `learning.md`. Also read recent `.pods/REPORT.md` files,
   REVISE/REJECT findings and, in older projects, `.pods/LEARNINGS.md`; log what isn't in the log
   yet. If the user allows it, also read the transcripts of past agent sessions.
2. Propose the guardrails and the rules to test as a PLAN.md, with the number of worker runs the
   tests need, and gate it.
3. Approved guardrails run through the standard flow. Approved rules get their before/after test.
4. Changes to the global skills are drafted in `.pods/proposals/` for the user to copy into the
   kit; never edit `~/.orca-pods` or global skills yourself.
5. Prune: retire rules, and AGENTS.md or skill lines, that a deterministic check now covers, or that spell
   out steps today's models do well by themselves. Keep the workflow and the project's own decisions.
6. Report each rule's before/after result, including the ones that were rejected.

## Weekly upkeep — garden and retro on a schedule
Set it up only on the user's yes, with Orca's own automations (`orca automations create --help`):
weekly, in this repository, a new worktree for each run, at a time the user picks. Use this prompt:

> Use orca-pods for weekly upkeep. Run garden, then retro, and only prepare: scan, group and write
> the plan. Change no product code, test no rules and merge nothing. Finish with the three most
> useful changes and what each would cost in worker runs.

In an upkeep run nobody is there to answer. Stop at the plan gate, commit `.pods/` on
`pods/upkeep-<date>`, and report. If the last upkeep branch hasn't been reviewed, add to its findings
instead of starting another. If there is nothing worth changing, say so in one line.
