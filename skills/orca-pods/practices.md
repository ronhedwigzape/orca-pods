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

## 3. Context hygiene
- **One task per worker session.** Fresh workers beat long ones, because long
  contexts degrade.
- Your own state lives in files (`RUN.md`, `PLAN.md`, `LEARNINGS.md`), not in your
  memory. Re-read them when Orca wakes you.
- If your own context gets long or you start missing rules, write
  `.pods/HANDOFF.md` (state, next steps, open dispatches) and tell the user to start
  a new coordinator with "Use orca-pods. Resume from .pods/HANDOFF.md".

## 4. Doors: what can run on autopilot
- **Two-way door:** reversible, and its correctness can be checked by a program
  (tests, types, runtime checks). It can be accepted on the verifier's verdict.
- **One-way door:** data deletion or migrations, auth/permissions, payments,
  secrets, public API/schema contracts, releases, anything a program can't
  verify. Needs a **user gate** with the evidence attached, even after ACCEPT.
- When unsure, treat it as a one-way door.

## 5. Learn from every slip (the trust ladder)
- Workers end their report file with a `SLIPS:` section: where the spec was unclear,
  which shortcut was tempting, what a check caught. You append these to `.pods/LEARNINGS.md`
  with date and item.
- At the end of each run, for every slip seen twice or more (this run or recorded
  earlier), propose the **smallest guardrail at the lowest layer**:
  architecture/structure → lint/type/test → verify script → prose (judgment only).
- Prefer banning a whole error-prone pattern (a lint rule plus an approved
  alternative) over reviewing for it every time.
- No code comments that justify a workaround. A workaround found in review is a
  REVISE, not an exception.

## 6. Report format (`.pods/REPORT.md`)
1. Objective, mode, SINGLE-FAMILY MODE yes/no, agents and families used, fallbacks and why.
2. Per item: maker → checker (agent/family, model confirmed or only requested), effort, rounds, verdict, door type, and the
   artifact paths a human should sample first.
3. VERIFY.md result on the final HEAD (full command output summary).
4. A Mermaid diagram of the changed flow or state, when behavior changed.
5. Proposed guardrails (from LEARNINGS), each with its layer.
6. Open risks, gated items and REJECTs.

## 7. Human review by sampling
Tell the user what to sample: the riskiest diff hunks, the artifacts, and the
proposed guardrails. Don't ask them to read everything. If they find one bad
item, it gets fixed or reverted. If they find a pattern, it becomes a guardrail
in the next `retro`.
