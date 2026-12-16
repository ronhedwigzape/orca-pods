# Orca Pods — modes

The mode comes from the prompt's meaning (`SKILL.md` §1). Models and effort come from
each item's gravity (`SKILL.md` §2).

## quick — small change, ≤ ~3 files, low risk
`implement → verify`. No brief, no plan gate. The verifier writes any missing tests.
If it turns out to touch a one-way door, stop and gate it. If it outgrows ~3 files,
say so and continue as `standard`.

## standard — normal feature or fix
1. **Brief (cold start).** If the request is short or ambiguous, ask the user the
   questions you need in **one** batch (goal, what to avoid, what "done" looks
   like, examples of good existing code), directly
   in chat. Skip this if the objective already answers them or `no-gate` is set.
   Write the answers to `.pods/BRIEF.md`. This is the one place where interactive
   skills (brainstorming, grilling) are welcome, if you have them, because the
   user is present.
2. **Explore** (explorer, cheap) → repo map, plus 2–3 **exemplar files** that show
   the patterns new code should copy.
3. **Root-cause pass.** If the objective bundles several issues or bug reports,
   group them by shared root cause first, so two workers never fix the same cause.
4. **Plan** (planner) ⇄ **critique** (plan-critic, other family). Merge both into
   `.pods/PLAN.md`: work items with files, testable acceptance criteria, risk,
   gravity, dependencies, parallel-safe, **door type** (one-way/two-way), and the
   exemplars to follow.
5. **Plan gate** (unless `no-gate`) → the user approves PLAN.md.
6. **Per item** (parallel-safe items run in parallel, up to `maxParallelWorkers`):
   test-writer → integrate → implementer (`new-child`) → integrate → verifier
   (`new-child`). One-way-door items also need a user gate after ACCEPT.
7. **Final verify** of `git diff BASE..HEAD` by a strong verifier from a family
   different from the main implementer.
8. **Learn** (`practices.md` §5) → **Report**.

## critical — auth, payments, data, architecture, irreversible work
`standard`, plus for high-risk items:
- **Best of two:** two implementers from different families (`--name <item>-a/-b`).
  A judge compares them read-only and runs both; integrate the winner, then verify it.
- Two final verifiers from different families when 3+ families are available.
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
   - `.pods/FEATURES.md` — a **feature map**: user-facing screens/features with
     the names everyone uses, so agents and humans share vocabulary.
3. **guardrail-smith** proposes the first deterministic guardrails from what the
   explorer saw (lint rules against known anti-patterns, import/directory
   boundaries, type constraints). Each one is a work item, not prose.
4. A verifier runs `.pods/VERIFY.md` end to end on the current code. It must pass,
   or fail only for known reasons that are documented in the file.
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
4. Clear the handled entries from GARDEN.md. Keep the unhandled ones.

## retro — improve the kitchen from past runs
1. Read `.pods/LEARNINGS.md`, recent `.pods/REPORT.md` files, and REVISE/REJECT
   findings. If the user allows it, also read the transcripts of past agent sessions.
2. Find **repeated** slips: the same shortcut, misunderstanding or correction twice or more.
3. For each one, choose the **lowest layer that prevents it**, in this order:
   architecture/structure → lint/type/test → `scripts/verify` → a skill or
   AGENTS.md line (judgment only). Write the **smallest** rule that stops the slip.
4. Propose the changes as a PLAN.md and gate it. Approved items run through the
   standard flow. Changes to the global skills are drafted in `.pods/proposals/`
   for the user to copy into the kit; never edit `~/.orca-pods` or global skills yourself.
5. Prune: remove rules from AGENTS.md/skills that a deterministic check now covers.
