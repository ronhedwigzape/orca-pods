# Orca Pods — task spec templates

Workers can't see your conversation, so each spec must stand on its own. Launch
workers with Orca's dispatch path that injects its lifecycle preamble (see Orca's
guide), then put this pods header first in the task text:

```
[ORCA-PODS] ROLE: <role>  ITEM: <item-id>  GRAVITY: <light|normal|serious|critical>  EFFORT: <low|medium|high|xhigh>  DOOR: <one-way|two-way>
Follow Orca's orchestration lifecycle (from your launch preamble, or
`orca skills get orchestration`) and the orca-pods-worker skill. One task, this
session only. Stay in scope. This spec is the approved design: don't run
brainstorming, grilling, interview or other interactive planning skills. No local
interactive prompts. This task asks you to use your own subagents for bulk reading or
checking where that helps; don't start Orca helper workers.
Write the full result to REPORT (first line RESULT: or VERDICT:, ending with SLIPS:).
Report completion exactly once, even on failure: a body of at most three sentences
starting with that first line, plus --report-path. A REVISE or REJECT verdict is
--outcome succeeded.
REPORT: .pods/reports/<item-id>-<role>[-<a|b>][-r<round>].md
Verification recipe: .pods/VERIFY.md   Feature names: .pods/FEATURES.md
Copy patterns from: <2–3 exemplar files>
RULES: <lines for this role from .pods/RULES.md, or none>
PROJECT: <this worker's rows from the project pipeline: steps, commands, limits, commit format; or none>
SKILLS: <name and path to its SKILL.md, each on its own line; or none>
```

Keep the rest short. Read-only roles may write their REPORT file and nothing else (the
scanner also writes GARDEN.md, the verifier its tests and artifacts).

## explorer
```
<header>
Map what's relevant to: <objective>. Read-only.
RESULT: MAP — stack; working build/test/lint commands (run them); relevant files
(one line each); 2–3 exemplar files that show the patterns to copy; anti-patterns
you saw; risks.
```

## planner
```
<header>
Objective + brief: <paste BRIEF>   Map: <paste MAP>
Plan small work items: id, title, files, testable acceptance criteria, risk,
gravity, depends-on, parallel-safe, door type, exemplars. Group issues by root
cause. No code. RESULT: PLAN
```

## plan-critic
```
<header>
Attack this plan: missing cases, items too large, untestable criteria, wrong door
type, duplicated root causes, simpler options. <paste PLAN>
RESULT: CRITIQUE — numbered concrete changes.
```

## test-writer
```
<header>
Item <id>: <title>. Criteria: <paste>.
TDD: write tests that encode the criteria and fail now. No tautological tests (no
restating the implementation, no asserting on mocks alone). Test files only.
RESULT: TESTS — files, failing test names, command used.
```

## implementer
```
<header>
Item <id>: <title>. Criteria: <paste>. Tests: <files>.
Make the tests pass at the root cause. No workarounds, no comments justifying
hacks, never weaken/skip/delete tests. Touch only: <files>.
Before finishing, run the VERIFY.md checks relevant to <files>.
<revise round: verifier findings: ...>
RESULT: DONE | BLOCKED — commands run plus output summary.
```

## verifier
```
<header>
Item <id>. Criteria are the source of truth: <paste>. Range: git diff <start-sha>..HEAD
1. Run .pods/VERIFY.md (all applicable checks), plus any runtime check for changed behavior.
2. Read every line of the diff: criteria met; tests real (not tautological, not
   weakened); root cause fixed; no workaround comments; boundaries respected;
   no side effects outside scope.
3. Add a missing test or verify script if needed. Don't fix the implementation.
4. Save artifacts to .pods/artifacts/<item>/ (outputs, phone-size screenshots, a
   Mermaid diagram if behavior changed).
5. Use the changed feature the way a user would, beyond the criteria: odd input, wrong order,
   going back, reload, small screen. For serious and critical items, spend most of your effort here.
VERDICT: ACCEPT | REVISE | REJECT — evidence, then findings with file:line. Each finding needs
the command or steps that show it and the output you got. List what you suspect but couldn't
show under UNPROVEN; it doesn't decide the verdict.
```

## judge (critical)
```
<header>
Compare <branch-a> and <branch-b> for item <id> against: <criteria>. Read-only;
run VERIFY.md on each (temp worktree, removed after). RESULT: PICK A | PICK B — why,
results for both, and what's worth porting from the loser.
```

## verification-smith (setup)
```
<header>
Give agents hands and eyes for this repo. Write .pods/VERIFY.md (deterministic
pass/fail commands: typecheck, lint, tests, and one runtime check suited to the app
type), scripts/verify/* (each exits non-zero on failure), and .pods/FEATURES.md
(a feature map with user-facing names). Run all of it. RESULT: DONE — the files
plus a pass/fail table.
```

## guardrail-smith
```
<header>
Repeated slip: <description + examples, file:line>. Prevent it at the lowest layer:
structure/boundary → lint rule (with an error message that points to the root-cause
fix and the approved alternative) → type → test → verify script. Prose only if it
can't be made deterministic. Fix existing violations, or list them for a cleanup item.
RESULT: DONE — the guardrail, proof that it fails on a bad example, and the
violations count.
```

## scanner (garden)
```
<header>
Read-only. Scan for: workaround comments, timer/retry hacks, duplicated helpers,
dead code, files over ~800 lines, skipped or tautological tests, boundary violations,
and these known slips: <paste from rules.mjs status>. Append each finding to .pods/GARDEN.md as
`- [pattern] file:line — note`. Fix nothing. RESULT: SCAN — counts per pattern.
```

## verification-smith (garden upkeep)
```
<header>
Check that .pods/VERIFY.md and .pods/FEATURES.md still match the app: run every command, open
every listed feature, and look for features that aren't listed. Fix only those two files and
scripts/verify/*. A feature that stopped working is a bug: report it, don't edit it out.
RESULT: CLEAN | CHANGED | BLOCKED — features covered, what changed, bugs found.
```

## final-verifier
Same as verifier, with range `git diff BASE..HEAD` and every item in PLAN.md. Also walk the
features in FEATURES.md that share code with the change, and check every PROJECT row.
