# Engineering principles

Lauren Tan's principles from pstack, in short. Makers apply them while they work; checkers judge the diff
against them, and a clear breach of one is REVISE. When pstack is installed, `principle-<name>` is the full rule:
open it when a principle decides your work.

## Shape before code
- **foundational-thinking:** get the data shape right before the logic: core types first, every access path traced.
  Ask what happens if another actor changes shared state at the same time; if not "nothing", isolate it.
- **model-the-domain:** a state machine, union, map or typed model instead of scattered conditionals. A second
  boolean that must stay in sync with the first, or one more branch in an if/else chain, means you skipped this.
- **type-system-discipline:** make illegal states unrepresentable; brand primitives that mean different things;
  parse external data into types at the boundary; derive types from the schema that owns the shape.
- **boundary-discipline:** validate where data enters (CLI, config, network, external APIs); inside, trust the
  types. Business logic in pure functions the shell calls.
- **redesign-from-first-principles:** integrate a requirement as if it had been there from day one, through every
  type, doc and example, instead of bolting it on.
- **exhaust-the-design-space:** when the feel or the shape is unclear, build two or three small prototypes and
  compare them before you commit to one.

## Less, then better
- **laziness-protocol:** the smallest diff that solves it; one source of truth for each decision.
- **subtract-before-you-add:** remove dead code, redundant guards and stubs first, then build on the simpler base.
  No validators, parsers or guards the spec doesn't need.
- **minimize-reader-load:** inline wrappers with one caller and adapters with one implementation; returns over
  mutation, locals over fields. A new reader finds where X comes from, and what changes it, in 30 seconds.
- **experience-first:** choose the user's experience over your convenience: fewer, finished features, with the
  details right (states, errors, feedback). The next engineer who reads the code is a user too.
- **migrate-callers-then-delete-legacy-apis:** move every caller to the new API and delete the old one in the same
  change; no compatibility layer nobody needs. Only when nothing outside the project depends on it.
- **outcome-oriented-execution:** in a planned rewrite, aim at the end state; no temporary compatibility code that
  outlives the migration.

## Safe by construction
- **make-operations-idempotent:** a state change converges however many times it runs and wherever the last run
  stopped: read the current state, apply only the difference, write to a temp path and rename.
- **separate-before-serializing-shared-state:** give each concurrent actor its own file, key or branch; a lock only
  when one shared writer is a real invariant.
- **fix-root-causes:** fix the first place the system went wrong, and every place with the same fault. A guard,
  retry, swallowed error or clamp is a fix only when the state it handles is legitimate.
- **attack-the-premise:** after two fixes that share one assumption fail the same check, write the assumption down
  and test it before a third fix.

## Proof
- **prove-it-works:** check the real thing: run it, read the actual value. "It compiles", a self-report or a cached
  result is a proxy.
- **test-behavior-not-implementation:** a test must fail when the behavior breaks and survive a change to the
  internals. Expected values come from the requirement, not from the code under test.
- **sequence-verifiable-units:** small units that each end green: the failing test, then the fix; the subtraction,
  then the reshape. Each commit stands on its own.
- **explain-the-number:** before you trust a measurement, name what limits it, what else it could be measuring,
  the run count and the spread.
- **build-the-lever:** for any non-trivial edit or check, write the small script, codemod or check that does or
  proves it, and make it safe to rerun.

## Working
- **guard-the-context-window:** bulk reading goes to subagents; keep summaries, not raw output.
- **never-block-on-the-human:** proceed with reversible work and show the result; only irreversible actions wait.
- **encode-lessons-in-structure:** a lesson becomes a lint rule, type, test or script; prose only when judgment
  can't be encoded.

## Comments and prose (no-comments, unslop)
- **Code says it, not comments.** Agents read the comment instead of the code, and a stale comment misleads every
  agent after you. Add a comment only for a license, a constraint of something outside this code (a dependency,
  platform, vendor or protocol) with its link, or a public API's doc. When you want to explain your own code, change
  the code: a better name, a type, a smaller function. No commented-out code, no narration, no history.
- **Suppressions hide findings.** No `eslint-disable`, `@ts-ignore`, `noqa` and the like, unless the rule is
  style-only or wrong; say which in the report.
- **Plain prose.** Docs, UI text, commit messages and reports in plain words: no AI tells (delve, seamless, robust,
  leverage, "it's worth noting"), no filler, no emoji. With an unslop skill installed, follow it for prose.
- The coordinator's `scripts/slop.mjs` lists every new comment, suppression and AI tell in a diff, and the
  checker's spec carries that list.
