# Orca Pods — learning

Project rules are **earned**: a slip becomes a rule only with repeated evidence and a
before/after test. `scripts/rules.mjs` in this skill's folder counts the evidence and decides;
its header lists the commands. Always pass `--dir <repo root>`. It writes `.pods/learning.json`
and `.pods/RULES.md`; change them only through the script, and commit both.

## During a run
- **Give workers their rules.** Paste the lines of `.pods/RULES.md` that name the worker's role
  or `all` into the spec's RULES line.
- **Log each slip** from a report, and each REVISE or REJECT cause, with `log`. Run `status`
  first and reuse a known key when the cause is the same: two keys for one cause never add up.
- **Log each correction from the user** with `--kind correction` when it would apply to later
  work too ("we never use default exports"). A change of mind about this one item isn't one.
  Follow the correction for the rest of this run by pasting it into RULES lines right away.

## At the end of a run
Run `status`. List its candidates and due rules in the report and offer a `retro`. Testing a rule
costs at least six worker runs, so start it only on the user's yes.

## Testing a candidate (retro)
Work through every candidate and due rule the user approved:

1. **Try a guardrail first:** structure, then lint, type or test, then a verify script. If one can
   catch the slip, make it a guardrail-smith item, merge it, then run `guard`. Done.
2. Otherwise the slip needs judgment: `add` the smallest rule that would have prevented it, one
   sentence, with the roles it is for.
3. **Write the replay** in `.pods/replays/<key>.md`: the commit before the slip, the original task
   cut down to the part that slipped, and a command that passes or fails on the result. Prove the
   command fails on the slip itself. If only a person can judge it, have a cross-family verifier
   judge every run without knowing which side it came from.
4. **Run both sides**, at least three fresh workers each, on the agent, model and effort that
   slipped, each in its own worktree from the replay commit. The specs are identical except that
   one side has the rule in its RULES line. Don't mention the test or the slip in either, and give
   folders and branches ordinary names: an agent that knows it is being tested behaves differently.
   Never merge these branches; remove the worktrees afterwards.
5. Record the passes with `result`. Add `--regressed` if VERIFY.md checks that pass without the
   rule fail with it. The script decides: active, try once more (`reword`, then repeat 4),
   rejected or retired. Accept its answer.

A rule that is due is retested with its saved replay, or replaced by a guardrail when the slip
keeps coming back.

**Scope:** rules belong to this project. A rule that would help every project goes to
`.pods/proposals/` with its test results, and the user decides.
