# Orca Pods — task spec templates

Print only what you need: `node scripts/part.mjs templates.md header implementer verifier`.

## header
Workers can't see your conversation, so each spec must stand on its own. Launch them with Orca's
dispatch path, which injects its lifecycle preamble, and put this first in the task text:

```
[ORCA-PODS] ROLE: <role>  ITEM: <item-id>  GRAVITY: <light|normal|serious|critical>  EFFORT: <low|medium|high|xhigh>  DOOR: <one-way|two-way>
Use the orca-pods-worker skill. This spec is the approved design: no brainstorming, interviews or
local prompts. One task, in scope, this session only. You may use your own subagents for bulk reading.
Write REPORT (first line RESULT: or VERDICT:, last section SLIPS:), then worker_done exactly once, even
on failure: three sentences at most, plus --report-path. REVISE and REJECT are --outcome succeeded.
REPORT: .pods/reports/<item-id>-<role>[-<a|b>][-r<round>].md
TESTS: <command for this item's tests only; the whole suite runs at the check and before the merge>
SCOPE: <the folders and files this item may change; nothing else>
INSTRUCTIONS: <every file `skills.mjs rules` lists for the scope: AGENTS.md, CLAUDE.md, nested ones, docs they link>
Read: .pods/VERIFY.md <and only the files this worker needs: its PLAN.md section, 2–3 exemplars>
RULES: <lines for this role from .pods/RULES.md>
PROJECT: <this worker's rows from the project pipeline: steps, commands, limits, commit format>
SKILLS: <name and path to its SKILL.md, each on its own line>
TAKEOVER: <output of crew.mjs handoff, only if someone else started this item>
```

Leave out a line that would be empty. Point to files and sections instead of pasting them; paste only
the criteria. Read-only roles may write their REPORT file and nothing else (the scanner also writes
GARDEN.md, the explorer MAP.md, the verifier its tests and artifacts).

## explorer
```
<header>
Map what's relevant to: <objective>. Read-only.
Write .pods/MAP.md, at most 80 lines, starting with the commit it describes. RESULT: MAP — stack; working build/test/lint commands (run them); relevant files
(one line each); 2–3 exemplar files that show the patterns to copy; anti-patterns
you saw; risks.
```

## planner
```
<header>
Objective: <one line>. Read .pods/BRIEF.md and .pods/MAP.md.
Plan small work items: id, title, files, testable acceptance criteria, risk,
gravity, depends-on, parallel-safe, door type, exemplars. Group issues by root
cause. Add an access table (role, today, after) to each item that changes who may see or do something. No code. RESULT: PLAN
```

## plan-critic
```
<header>
Attack this plan: missing cases, items too large, untestable criteria, wrong door
type, duplicated root causes, simpler options, roles or cases missing from an access table. Read .pods/PLAN.md.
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
Item <id>: <title>. Criteria: <paste>. Tests: <files, or "write them first, see them fail">.
Make the tests pass at the root cause, following principles.md (orca-pods-worker). No workarounds, no
comments that explain our own code, never weaken/skip/delete tests. Touch only: <files>.
Before finishing, run the VERIFY.md checks relevant to <files>.
<revise round: verifier findings: ...>
RESULT: DONE | BLOCKED — commands run plus output summary.
```

## verifier
```
<header>
Item <id>. Criteria are the source of truth: <paste>. Range: git diff <start-sha>..HEAD
1. Run the .pods/VERIFY.md checks for this item, plus any runtime check for changed behavior. Then run the
   whole test suite once (the FULL line in VERIFY.md): a test that passes at <start-sha> and fails now is REVISE.
2. Read every line of the diff: criteria met; tests real (not tautological, not
   weakened); root cause fixed; skills on SKILLS (or principles.md when none is listed) kept; boundaries respected;
   every rule in the INSTRUCTIONS files kept (a breach is REVISE: quote the rule with file:line);
   no file changed outside SCOPE that the criteria don't need (list each one; it is REVISE); nothing allowed or shown that the plan doesn't name; no test
   expectation reversed without the plan saying so.
   <the output of scripts/slop.mjs for this range, pasted by the coordinator>: settle every line.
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
type, plus a line `FULL: <one command that runs the whole test suite>`), scripts/verify/* (each exits non-zero on failure), and .pods/FEATURES.md
(for each feature: its names, how to reach it, shortcuts, a stable selector or command, its folder). Run all of it. RESULT: DONE — the files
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
Same as verifier, with range `git diff BASE..HEAD` and every item in PLAN.md. The coordinator
runs the full test suite. Look where two items meet; don't repeat each item's own check. Also walk the
features in FEATURES.md that share code with the change, and check every PROJECT row.
