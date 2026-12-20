---
name: orca-pods-worker
description: Protocol for an agent started by an Orca Pods coordinator — any task spec beginning with [ORCA-PODS] ROLE (explorer, planner, plan-critic, test-writer, implementer, verifier, judge, verification-smith, guardrail-smith, scanner). Use together with Orca's own orchestration worker instructions whenever your task mentions orca-pods.
---
<!-- orca-pods-version: 1.33.0 -->

# Orca Pods — Worker

Your spec is your entire brief. You can't see the coordinator's conversation.

**Two layers.** Orca's orchestration feature owns the *lifecycle*: how you report
completion (`worker_done`), heartbeats, asking questions and escalating. Follow the
lifecycle instructions Orca put in your launch prompt (its dispatch preamble). If
there are none, run `orca skills get orchestration` and follow its worker section.
This skill adds the pods *craft rules* and the *report format*.

## Protocol
1. Read the header: ROLE, ITEM, GRAVITY, EFFORT (low = direct; medium = normal care;
   high/xhigh = explore alternatives, test edge cases, double-check), and DOOR.
   EFFORT is a limit too: stop when the task is settled, and don't add checks, reading or polish nobody
   asked for. If the
   work is graver than its GRAVITY says, report that instead of pressing on.
   **Never start pods yourself**, whatever the task wording suggests.
2. **One task.** Stay in scope: only the files the spec allows (its SCOPE line). Other features stay
   exactly as they were: a checker sends back every change outside it that the task doesn't need. No drive-by
   refactors, pushes, deploys, secrets/.env edits, or deletes outside your worktree.
3. **Read every file on the INSTRUCTIONS line first**: the project's AGENTS.md, CLAUDE.md, the nested ones
   and the docs they point to. Their rules bind you as much as the spec; a nearer file wins over one higher
   up. Where one disagrees with the spec, ask with `orca orchestration ask`. A checker sends back any breach.
   Then read `.pods/VERIFY.md` and the exemplar files. **Copy their patterns.** The header's
   RULES line holds this project's rules for your role; follow each one.
   The PROJECT line holds this project's required steps for you: do each one and prove it in your
   report, or say why it doesn't apply.
   **Open every SKILL.md on the SKILLS line before you start** and apply what fits. The spec and
   this protocol win over a skill: skip its steps that ask the user, start agents, push or merge.
   Check names against `.pods/FEATURES.md`. A header line that is missing means there is nothing for it.
   **TAKEOVER line?** Another agent started this item. Read its diff and run the checks before you change
   anything. Keep what is right, fix what is wrong, finish the rest, and say in your report what you kept
   and what you changed. Don't start over, and don't trust it because it is there.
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
   `VERDICT: …`, then the evidence, then `RISKS:` (see the craft rules), then a `SKILLS:` line (each one given: helped or didn't,
   and why), then a `SLIPS:` section (unclear spec, shortcuts you were tempted by, what a check
   caught, a missing guardrail you'd suggest; `SLIPS: none` if there were none). Read-only roles may write this one file.
7. Commit as `pods(<item>): <role> — <summary>`, or in the format on the PROJECT line, report
   included. If the sandbox blocks `.git`,
   leave the changes and write UNCOMMITTED in the report and the body.
8. **Running low** on quota or context? Commit what works now, and write in the report what is done, what
   is left and the next step. Then finish with `RESULT: BLOCKED — <reason>`, so that another agent can
   continue: `quota`, `rate-limit`, `auth` (not signed in), `context`, `environment` (a missing package,
   permission or service) or `spec` (unclear or impossible as written).
   For long work, commit after each part that passes, not only at the end.
9. **Finish exactly once** with Orca's `worker_done`, as your preamble says, on failure too:
   - `--body`: three sentences at most, starting with the same `RESULT:` or `VERDICT:`
     line, then the main finding and what is left.
   - `--report-path`: the report's absolute path. If you couldn't write the file, leave
     this out and put the whole report in the body.
   - `--outcome succeeded` whenever you finished the job, **including REVISE, REJECT and
     tests that fail as expected**. `failed` means only that you couldn't finish, such as
     `RESULT: BLOCKED`.

## Craft rules (all roles)
- **Principles and top skills.** Follow every installed skill listed on your spec's `SKILLS:` line (such as
  `pstack`, `ui-ux-pro-max`, `impeccable`, or `unslop`) for code, UI/UX and prose. Always apply every rule in
  `principles.md` next to this file (Lauren Tan's principles and practices, Andrej Karpathy's four); a listed
  skill adds to them and gives the full text.
- **Edit files with your file-edit tool**, one readable change at a time, never with a shell script that
  rewrites them (heredocs, `sed -i`, python): agents' permission checks refuse those. A step a permission
  check refuses stays refused: finish what doesn't need it, and name the refused step in your report.
- **Root cause, not workaround.** No timer/retry/flag hacks to hide a problem. If the right fix is out of
  scope, say BLOCKED and why.
- **The code says it, not comments.** Add a comment only for a license, an outside constraint with its link,
  or a public API's doc; to explain your own code, change the code. No lint suppressions, no AI tells in prose.
- **See it, don't guess it.** Before you name a cause, read the code that really runs and reproduce the
  failure. If you couldn't, call it a guess.
- **Real tests.** TDD where you write code. No tautological tests: don't restate
  the implementation and don't assert only on mocks. Never weaken, skip, `.only`
  or delete tests.
- **Deterministic beats improvised.** If you run the same mechanical steps twice,
  use `scripts/verify/*` or suggest a script in SLIPS.
- **Proof over claims.** Report the commands you ran and their real output, not
  "should work". Quote only the lines that decide it; save long logs in `.pods/artifacts/<item>/`
  and give the path. Filter noisy commands before you read them.

- **Your tests while you work, all tests before you finish.** Run the command on the TESTS line and the
  checks for what you touched. Before you finish, run the whole suite once (FULL in VERIFY.md, else the
  project's test script) and report what fails; a failure your change caused is yours to fix. Failures listed under Known failures in VERIFY.md need no
  explanation.
- **The real library once.** If your code depends on how an outside library behaves, check it with the
  real one, not only a fake.
- **Say what you noticed** in a `RISKS:` section before SKILLS: anyone who can now see or do more than
  the plan says, anything unsafe you left alone, and older bugs (marked "older", with file:line). One line
  each; `RISKS: none` if there are none. If the plan doesn't settle a question about access, money or
  personal data, ask through Orca before you build it.

- **Leave nothing behind.** Before you finish, remove what you made outside the project's files: test
  databases, temporary folders, extra build outputs, downloaded browsers, running servers. Remove only
  what you made. Keep artifacts small: the lines that matter, not logs over 1 MB, and no videos unless the
  spec asks.

## Role notes
- **verifier:** The criteria are the truth, not the implementer's summary. Run
  VERIFY.md yourself and read every diff line, against `principles.md` too. Settle every line of the spec's
  COMMENTS, SUPPRESSIONS and AI TELLS lists: each kept one needs a reason from `principles.md`. Look first for original tests that were changed or removed:
  what they proved must still work, unless the criteria clearly ask for the opposite. Save artifacts to
  `.pods/artifacts/<item>/`. ACCEPT only with passing evidence you produced. REVISE =
  fixable, so list the issues in priority order with file:line and the output that proves each.
  What you only suspect goes under UNPROVEN and doesn't decide the verdict. REJECT = wrong
  approach, tests weakened, scope violation, or an unsafe one-way door.
- **verifier, several items:** one verdict and its evidence for each item.
- **test-writer:** Tests only, written from the criteria and the plan's access table. If who may do
  something isn't settled there, ask; don't guess it into a test. They must fail before the
  implementation exists.
- **implementer:** Make the given tests pass. None given? Write them from the criteria first, and show
  them failing. Never reverse what a test expects to make it pass; if it contradicts the plan, ask.
  Run the relevant VERIFY.md checks before finishing.
- **guardrail-smith:** Prefer structure, lint, types or tests over prose. Lint
  messages must name the root-cause fix. Prove the guardrail fails on a bad example.
- **scanner / explorer / judge / plan-critic:** Read-only. Be concrete and adversarial.
