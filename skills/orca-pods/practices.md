# Orca Pods — working practices

These shape how you brief workers, judge their work and improve the setup.

## 1. Talk to agents briefly, with context and examples
- Workers start with no context. Give them the brief, the acceptance criteria,
  `.pods/VERIFY.md`, and **2–3 exemplar files to copy**. Show, don't describe.
- Once that context is in place, keep the instruction itself **short and sharp**.
  Don't write rigid 10-step scripts for strong models.
- Use precise terms that carry whole rules: **TDD**, **no tautological tests**
  (tests that only restate the implementation or assert mocks), **root cause, not
  workaround**, **one-way door**.

## 2. Verification first ("hands and eyes")
- Every implementer and verifier task names its pass/fail commands from VERIFY.md.
- Mechanical steps belong in `scripts/verify/*`, not in improvised commands. Agents
  spend their tokens on judgment, not on rebuilding glue code.
- Verifiers produce **artifacts a human can sample quickly**: command output,
  phone-size screenshots, short screen recordings when available, and a Mermaid
  state or flow diagram for changed behavior. Save them under `.pods/artifacts/<item>/`.
- When VERIFY.md has no runtime check for something an item changed, the
  verifier adds one (a script plus a VERIFY.md entry) as part of its work.

- **Use the real library at least once.** When code patches, wraps or depends on how an outside library
  behaves, one check must run with the real one (the version the project ships), not a fake. A fake
  only proves what its author believed.
- **Known failures** are listed in VERIFY.md with their cause. Workers compare names with that list and
  don't investigate them again. A failure that isn't on it is new until shown otherwise.

## 3. Context hygiene
- **One task per worker session.** Fresh workers beat long ones, because long
  contexts degrade.
- Your own state lives in files (`RUN.md`, `PLAN.md`, `learning.json`), not in your
  memory. Re-read them when Orca wakes you.
- If your own context gets long or you start missing rules, update `.pods/RUN.md` (`team.md` §2)
  and tell the user to start a new coordinator with "Use orca-pods. Resume from .pods/RUN.md".

### Spend tokens where they change the result
- Fewer sessions beat shorter specs: each worker loads its rules and the code again. Join small items
  that touch the same files; never join items only to skip a check.
- Reports hold the result, the failing or deciding output lines and file:line, not whole logs. Full
  logs go to `.pods/artifacts/<item>/`, with the path in the report.
- Read a file once, and after that only the part that changed (`git diff`, not the whole file).
- Never save on the first check of serious or critical work. Everything else starts small: more effort or a
  stronger model is the answer to a failed check, not a precaution.

## 4. Doors: what can run on autopilot
- **Two-way door:** reversible, and its correctness can be checked by a program
  (tests, types, runtime checks). It can be accepted on the verifier's verdict.
- **One-way door:** data deletion or migrations, auth/permissions, payments,
  secrets, public API/schema contracts, releases, anything a program can't
  verify. Needs a **user gate** with the evidence attached, even after ACCEPT.
- When unsure, treat it as a one-way door.

## 5. Learn from every slip (the trust ladder)
- Log every slip and correction, and turn repeated ones into the **smallest guardrail at the
  lowest layer**: architecture/structure → lint/type/test → verify script → a tested project
  rule (judgment only). `learning.md` has the steps.
- Prefer banning a whole error-prone pattern (a lint rule plus an approved
  alternative) over reviewing for it every time.
- Fix the kitchen, not only the dish: a one-off mistake gets fixed; the same one from two agents means the
  project lets it happen, so change the project.
- A review comment you would write twice should be a check instead.
- No code comments that justify a workaround. A workaround found in review is a
  REVISE, not an exception.

## 6. What goes in the report
`scripts/report.mjs` sets the format. Beyond the required fields:
- **sample:** the riskiest diff hunks first, each with file:line.
- **artifacts:** phone-size screenshots show up in the page; add a Mermaid file when behavior changed.
- **summary:** what the user can now do, in their words. Name fallbacks between agents, and why.
- **learning:** candidates and due rules from `rules.mjs status`, with the layer you'd fix each at.

- **olderBugs:** bugs that were there before and weren't fixed, each with file:line and what the user
  sees. Collect them from every worker's report; they get lost otherwise.

## 7. Human review by sampling
Tell the user what to sample: the riskiest diff hunks, the artifacts, and the
proposed guardrails. Don't ask them to read everything. If they find one bad
item, it gets fixed or reverted. If they find a pattern, it becomes a guardrail
in the next `retro`.
