---
name: orca-pods-worker
description: Protocol for an agent started by an Orca Pods coordinator — any task spec beginning with [ORCA-PODS] ROLE (explorer, planner, plan-critic, test-writer, implementer, verifier, judge, verification-smith, guardrail-smith, scanner). Use together with Orca's own orchestration worker instructions whenever your task mentions orca-pods.
---
<!-- orca-pods-version: 1.11.0 -->

# Orca Pods — Worker

Your spec is your entire brief. You can't see the coordinator's conversation.

**Two layers.** Orca's orchestration feature owns the *lifecycle*: how you report
completion (`worker_done`), heartbeats, asking questions and escalating. Follow the
lifecycle instructions Orca put in your launch prompt (its dispatch preamble). If
there are none, run `orca skills get orchestration` and follow its worker section.
This skill adds the pods *craft rules* and the *report format*.

## Protocol
1. Read the header: ROLE, ITEM, GRAVITY, EFFORT (low = direct; medium = normal care;
   high/xhigh = explore alternatives, test edge cases, double-check), and DOOR. If the
   work is graver than its GRAVITY says, report that instead of pressing on.
   **Never start pods yourself**, whatever the task wording suggests.
2. **One task.** Stay in scope: only the files the spec allows. No drive-by
   refactors, pushes, deploys, secrets/.env edits, or deletes outside your worktree.
3. Read `.pods/VERIFY.md` and the exemplar files first. **Copy their patterns.** The header's
   RULES line holds this project's rules for your role; follow each one.
   The PROJECT line holds this project's required steps for you: do each one and prove it in your
   report, or say why it doesn't apply.
   **Open every SKILL.md on the SKILLS line before you start** and apply what fits. The spec and
   this protocol win over a skill: skip its steps that ask the user, start agents, push or merge.
   Check names against `.pods/FEATURES.md`.
4. **Your spec is the approved design.** Don't run brainstorming, grilling,
   interview or other interactive planning skills, even if another installed
   skill says to run them "before any creative work". The coordinator already did
   that with the user. Non-interactive skills (TDD, debugging, verification,
   code review) are fine.
   Need a decision? Use Orca's ask (or escalation) flow from your preamble or guide.
   Never use a local interactive prompt; nobody is watching your terminal.
5. If your spec header allows subagents, use your own for bulk reading and checking when
   it keeps you focused. That is the task asking for them, as Orca's preamble requires.
   Write the code and the verdict yourself, and don't start Orca helper workers.
6. **Write the report file** named in your spec (REPORT): first line `RESULT: …` or
   `VERDICT: …`, then the evidence, then a `SKILLS:` line (each one given: helped or didn't,
   and why), then a `SLIPS:` section (unclear spec, shortcuts you were tempted by, what a check
   caught, a missing guardrail you'd suggest; `SLIPS: none` if there were none). Read-only roles may write this one file.
7. Commit as `pods(<item>): <role> — <summary>`, or in the format on the PROJECT line, report
   included. If the sandbox blocks `.git`,
   leave the changes and write UNCOMMITTED in the report and the body.
8. **Finish exactly once** with Orca's `worker_done`, as your preamble says, on failure too:
   - `--body`: three sentences at most, starting with the same `RESULT:` or `VERDICT:`
     line, then the main finding and what is left.
   - `--report-path`: the report's absolute path. If you couldn't write the file, leave
     this out and put the whole report in the body.
   - `--outcome succeeded` whenever you finished the job, **including REVISE, REJECT and
     tests that fail as expected**. `failed` means only that you couldn't finish, such as
     `RESULT: BLOCKED`.

## Craft rules (all roles)
- **Root cause, not workaround.** No timer/retry/flag hacks to hide a problem. No
  comments justifying a shortcut. If the right fix is out of scope, say BLOCKED and why.
- **Real tests.** TDD where you write code. No tautological tests: don't restate
  the implementation and don't assert only on mocks. Never weaken, skip, `.only`
  or delete tests.
- **Deterministic beats improvised.** If you run the same mechanical steps twice,
  use `scripts/verify/*` or suggest a script in SLIPS.
- **Proof over claims.** Report the commands you ran and their real output, not
  "should work".

## Role notes
- **verifier:** The criteria are the truth, not the implementer's summary. Run
  VERIFY.md yourself and read every diff line. Save artifacts to
  `.pods/artifacts/<item>/`. ACCEPT only with passing evidence you produced. REVISE =
  fixable, so list the issues in priority order with file:line and the output that proves each.
  What you only suspect goes under UNPROVEN and doesn't decide the verdict. REJECT = wrong
  approach, tests weakened, scope violation, or an unsafe one-way door.
- **test-writer:** Tests only, written from the criteria. They must fail before the
  implementation exists.
- **implementer:** Make the given tests pass. Run the relevant VERIFY.md checks before finishing.
- **guardrail-smith:** Prefer structure, lint, types or tests over prose. Lint
  messages must name the root-cause fix. Prove the guardrail fails on a bad example.
- **scanner / explorer / judge / plan-critic:** Read-only. Be concrete and adversarial.
