# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/).

## [1.33.1] - 2026-12-20

### Fixed
- The benchmark numbers in the orca-pods skill, the README and the docs now include the 1.33.0 runs: GPS passed
  11 of 11 and was merged after Codex accepted it; private projects passed 15 of 16 and was rightly left unmerged
  at the round limit. Pods has now passed 9 of 12 GPS runs and 6 of 10 private-projects runs.

## [1.33.0] - 2026-12-20

### Changed
- **Pods starts only for super complex work**: one rule that must hold across many modules, a bug whose cause
  runs through many modules or systems, or a project grown complex over many requests. Anything in one module
  or area stays with one agent, however hard: a hard bug, timers and races, a bug a first try didn't fix, or
  high stakes in one place. "A bug one agent already failed to fix" and "auth, payments, data loss, releases"
  no longer start pods by themselves; a one-way door in solo work still waits for the user's yes.
- **Every pods worker applies all the principles, always**, not only when no principles skill is installed:
  Lauren Tan's 24 pstack principles, the practices from her talk "All Code Is Slop (Except Mine)" and pstack's
  playbooks (restate the goal, blast radius, architect from the call site, model state machines and races first,
  evidence of action and state, corrections become checks, trust before scale, a decision trail), and Andrej
  Karpathy's four (think before coding, simplicity first, surgical changes, goal-driven execution).

### Fixed
- README and docs claims checked against the benchmark data: "less than half the time and tokens" was no
  longer true after the 1.32.3 GPS run, the Node badge said 18 while the skills CLI needs 22.20, pstack's star
  count was wrong, and the cost of pods is 2 to 3 times one agent's. The benchmark tables now include the GPS
  runs on 1.29.0, 1.31.0 and 1.32.3.

## [1.32.3] - 2026-12-19

### Fixed
- **Keep going ends with its run.** `crew.mjs merge` removes the run's keep-going automation, a tick after the
  merge removes it too, and a tick whose project folder is gone (moved or deleted) removes itself. Before, a run
  the lead ended without `keep-going off` left an automation firing every 2 minutes.

### Changed
- Benchmarks: the 1.31.0 runs have every test detail, each hidden check by run, and every checker tried.

## [1.32.2] - 2026-12-19

### Fixed
- **Quota takes the whole agent out**, whichever model it ran. After Cursor's plan limit stopped a GPT checker,
  pods offered Grok on Cursor next, which hit the same limit.

### Changed
- Benchmarks: private projects passed all 16 hidden checks in all 3 runs on 1.31.0 (6 of 9 overall). GPS on
  1.31.0 stopped before building, as on 1.29.0, which 1.32.1 fixes.

## [1.32.1] - 2026-12-19

### Fixed
- **Leads and workers edit files with their file-edit tool**, never with a shell script that rewrites them.
  In the GPS benchmark on 1.29.0 and again on 1.31.0, Claude Code's permission check refused the lead's
  python rewrite of the source file, and the lead stopped with nothing built. A step a permission check
  refuses now stays refused: the agent finishes what doesn't need it and names the refused step in its report.

## [1.32.0] - 2026-12-19

### Added
- **New and renamed models need no update**, for every vendor. A known line keeps its tier in any new version
  (Opus 7, GPT-7 Luna). A model pods has never heard of is rated from the vendor's description, then its name
  (mini, flash, pro). One that still can't be rated takes the tier of the model of its family that has just
  left the list, and is picked before older ones. The doctor remembers each agent's list in
  `~/.orca-pods/models-seen.json`, and names a model it still can't rate once, so you can pin it.
- Gemini Helium is rated fast and picked before Hydrogen. In Cursor, Grok is rated strong and Composer fast.

### Fixed
- A model whose name has no version number, such as `gemini-helium`, was never offered as a fallback.

## [1.31.0] - 2026-12-19

### Added
- **Every exit, for rules about who may see what.** When the criteria say who may see or do something, the
  checker must first list every place in the code where that data leaves or shows (reads, lists, search, counts,
  exports, feeds, notifications, emails, webhooks, sync, caches, links, errors), test each as a user who must not
  see it and as one who must, and report the list with each result. An untested exit is UNPROVEN, a leak is
  REVISE. The lead lists and tests the same exits before the first check. In every private-projects benchmark
  pods missed, the miss was the same exit: webhooks.

### Changed
- The README's evidence table counts the 1.29.0 run: pods passed private projects in 3 of 6 runs.

## [1.30.0] - 2026-12-19

### Added
- **Stuck workers are found within minutes.** Orca tells the lead when a worker exits or is lost, and pods
  leaves that to Orca. It says nothing about a worker that is still alive but has stopped: at a quota, sign-in or
  permission prompt, or done with its turn without `worker_done`. The keep-going check now runs every 2 minutes
  instead of 15 and reads Orca's own record of each worker of the run (its state and last message). After 2
  minutes at rest it asks a silent worker to report, and wakes the lead with a `Worker stuck` escalation, the
  steps filled in (mark the agent out, stop the worker, give its work to the best agent with quota), for a
  quota, rate limit, sign-in, full context or prompt, or a worker still silent 10 minutes after it was asked.
  Each worker is reported once per reason. `crew.mjs watch` looks right away.
- `orca-pods --full-access`: Codex runs with no sandbox and no approval prompts, for runs nobody watches.
  The install docs explain Orca's Yolo setting for the same purpose, and its risk.

### Changed
- crew records the lead's Orca terminal, so a stuck-worker escalation reaches the lead itself.

## [1.29.0] - 2026-12-19

### Changed
- **Solo first.** Pods now runs only for heavy work: a rule or feature that must hold across many modules, a bug
  one agent already failed to fix, a project grown complex over many requests, or login, payments, data loss and
  releases. A change one agent can do well, even a tricky one in one module, is done by that agent alone, with the
  project's instructions and whole test suite, and pods says so in one line. "use pods" still starts it. The
  benchmarks are the reason: one Opus 5.5 agent matched pods on every task that stays in one area, in less than
  half the time and tokens, and pods scored higher only on a rule across 23 modules.
- The README is short: who needs pods (with the benchmark evidence), a flow diagram, the quick start, and links.
  The rest moved to `docs/` (install, usage, how it works, benchmarks, comparison), with repeated parts merged,
  such as the two mode tables.

### Fixed
- `check --scope` split paths only on commas, so a scope written with spaces listed every changed file as out
  of scope, also the ones in it. Both 1.28.0 benchmark runs hit this. Spaces, commas and trailing slashes work now.

## [1.28.0] - 2026-12-19

### Added
- `skills.mjs rules [--files a,b | --range A..B]` lists the project's instruction files that bind that work:
  the root `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` and other global ones, each nested one in a folder above a
  touched file, and the docs they point to (links, `@imports`, `paths`). Changelogs, licenses and code are
  left out. Nested files are found up to six folders down.
- `crew.mjs check` gives the checker those files as PROJECT RULES: breaking one is REVISE, with the rule
  quoted at file:line, and a rule that disagrees with the criteria becomes a question for the user. Light
  work is told to keep them too.

### Changed
- The lead reads every file `rules` lists before it starts. Team specs carry an INSTRUCTIONS line, and
  workers read every file on it first, with a nearer file winning and a conflict with the spec asked about.

## [1.27.0] - 2026-12-19

### Added
- `crew.mjs merge` runs the whole test suite before it merges, and refuses while it fails. It finds the suite
  in `--full-tests "<cmd>"`, a `FULL:` line in `.pods/VERIFY.md`, or the project's own files (the package
  test script, Cargo, Go, Make, pytest, Composer). Only the user's words in `--user-approved` merge past a
  failing suite. With no suite, it says so, so that the user is told nothing ran the rest of the project.
- `crew.mjs check --scope "<folders and files>"`: every file the work changes outside its scope is listed
  for the checker, and a change to another feature that the criteria don't need is REVISE. Light work that
  strays outside its scope gets a checker. New test files don't count.
- Every checker also gets the whole suite to run once: a test that passed at the start and fails now is REVISE.

### Changed
- Workers run the whole suite once before they finish, and the team lane's specs carry a SCOPE line.

## [1.26.2] - 2026-12-19

### Fixed
- A keep-going takeover lead uses the strong tier again (Opus, not Fable). It runs with nobody watching, and a
  top model that bills usage credits stops at a prompt nobody answers, so both takeovers in the 1.26.1
  benchmark did nothing.

## [1.26.1] - 2026-12-18

### Fixed
- `crew.mjs merge` refused every run that had keep going on: choosing a lead created an empty `(lead)` item
  with no verdict. Choosing a lead now makes no item, and a saved one is dropped.
- Leads merge only through `crew.mjs merge`; when it refuses, the branch stays unmerged and the report says why.

## [1.26.0] - 2026-12-18

### Added
- `crew.mjs merge` merges `pods/<slug>` into the repo's default branch once every check and verdict has
  passed, and deletes the merged branch. It refuses while anything is open, aborts on a conflict, and never
  pushes.
- Skills are matched to each diff, so a checker gets the review, prose or UI skill that fits what changed.
- Workers are claimed with Orca's quota in mind.

### Fixed
- Keep going now switches the next lead with the flags Orca allows for that agent: Cursor takes only
  `--model`, and Codex takes effort as `-c model_reasoning_effort`. Before, every switch to them failed, and a
  run waited hours for the first lead's quota. Orca's reason is shown, and a lead it refuses is skipped for an
  hour.
- A takeover gives the new lead its own quiet time before another takeover can start.
- A re-check no longer lists a comment that the work only put back as it was at the start.

## [1.25.1] - 2026-12-18

### Fixed
- Keep going could never take over: each 15-minute check rewrote `.pods/crew.json`, and the quiet timer read
  that file's time. Crew now records the lead's last action, and checks and `status` don't count as one.
- `keep-going off` and the lead switch report it when Orca refuses, instead of saying it worked;
  `keep-going --dir <repo> on` works with the flags in any order.
- `status` marks an agent OUT only when none of its models can run, and shows keep going.
- `check` sees a staged move out of `.pods/` as uncommitted work, and notes a user approval once per item.
- The skill finder lists every instruction file and named skill, and a damaged `.pods/skills.json` no longer
  stops the search (logging still refuses to overwrite it).

### Added
- The fast lane runs the skill finder at the start, so nested `AGENTS.md` files and the skills a project
  names are read there too. `crew.mjs check --project "<rules>"` gives the checker the project's review rules.
- Worker reports list RISKS in the order the rules give, and BLOCKED names all six reasons crew knows.

Found with the help of a Gemini review.

## [1.25.0] - 2026-12-18

### Added
- All 24 of Lauren Tan's pstack principles, with her rules for comments and prose, in
  `skills/orca-pods-worker/principles.md`. Makers build by them and checkers judge by them; a clear breach is REVISE.
- `scripts/slop.mjs` lists every comment, lint suppression and AI tell a change adds (after pstack's no-comments
  and unslop). Every checker's task carries the list, and the checker must settle each line. An installed unslop
  skill is named for prose.

## [1.24.0] - 2026-12-18

### Added
- **Keep going.** Above light work the lead turns on an Orca automation (`crew.mjs keep-going on`). When nothing
  in the run has moved for 20 minutes and no agent of it is working, because the lead ran out of quota or Orca
  restarted, it starts the best lead that still has quota, and that lead resumes from `.pods/RUN.md`. If the lead
  it would start is out too, it switches to the next one first. At most five takeovers; `keep-going off` at the end.
- Each benchmark run records the pods version, the Orca version and a fingerprint of Orca's orchestration guide,
  and says when the guide changed since the last run.

### Changed
- The objective: prompt once, sleep, and wake to finished work. Pods conducts the skill packs you use
  (superpowers, mattpocock skills, agent-skills, pstack, UI UX Pro Max, unslop, …) step by step. The README,
  package and GitHub descriptions say so, and a new "How it compares" section compares pods with the most used
  projects.
- Removed lines in `team.md` that repeated Orca's orchestration guide (task dependencies, answering questions).

## [1.23.0] - 2026-12-18

### Changed
- Setup moved out of the skills into the `orca-pods` command (`setup/`). The skills your agents load no longer
  hold an installer or anything that schedules jobs, and the coordinator never runs setup or updates: it tells you
  to run `orca-pods` yourself. This answers the skills.sh security audits.
- `orca-pods` now updates the command too, when npm installed it, as well as the skills. **To update from 1.22.0
  or earlier, run `npm install -g --allow-git=root ronhedwigzape/orca-pods` first, then `orca-pods`.**
- Setup's "Next steps" ask you to turn on Orchestration only when it's off.
- In the team lane, a lead started as one command, with no next turn, waits for every worker with
  `orca orchestration check --wait`, not only for the checker. A Claude-led benchmark run stopped after
  starting its first worker.
- The README starts with a quick start: install, update and uninstall, the same on macOS, Windows and Linux.
  Repeated install and update text is gone.

## [1.22.0] - 2026-12-18

Both changes come from the benchmark that compared Opus 5.5, GPT-6.3 Astra and Gemini 4 Neon as leads.

### Changed
- A lead started as one command, with no next turn (`codex exec`, `agy -p`, `claude -p`), now waits for the checker's
  verdict with `orca orchestration check --wait`. Led by Neon, the lead stopped before the verdict came in.
- The lead, not only the checker, stays out of simulators, emulators, devices and app builds unless
  `.pods/VERIFY.md` gives the command. Led by Astra, the lead spent most of its tokens there and ran out of quota.
- The README recommends Claude Opus 5.5 as the lead, then Gemini 4 Neon. Codex doesn't work as the lead yet.

## [1.21.0] - 2026-12-18

### Changed
- After the first check, only the user can allow changes to more original tests (`--user-approved`). In a test with
  1.20.0, the lead rewrote one to settle a finding, gave a good-sounding reason, and the checker accepted it, although
  a feature was broken.
- A checker no longer asks for a fix that would break what an original test proves. It becomes a question for the user.

## [1.20.0] - 2026-12-18

Both changes come from the 1.19.0 benchmark, where pods did worse than one agent.

### Added
- Original tests are protected. `crew.mjs check` stops when the work changed, removed or switched off a test that was
  there before it. Going on needs `--tests-changed` with a reason from the request, and the checker judges that first.
  Re-checks look at this too.

### Changed
- A checker stops at a fixed step and reports what it has. Waiting on a slow command counts as a step.
- A checker starts no simulators, emulators or app builds unless `.pods/VERIFY.md` gives the command.

## [1.19.0] - 2026-12-18

### Added
- A mistyped command names the one you probably meant. At a terminal it offers to run it, unless it removes things.
- If the skills aren't installed yet, `orca-pods` offers to install them.
- The README starts with the three commands to run, in order, and has a table of common wrong commands.

### Changed
- `orca-pods uninstall` asks first at a terminal. Add `--yes` to skip the question.
- When the short command isn't installed, the suggestions show the longer one that works.

### Fixed
- `orca-pods uninstall --help` showed no help and uninstalled. Help now always shows help.
- A mistyped option, such as `uninstall --dryrun`, was ignored and the command ran anyway. Now it stops.

## [1.18.0] - 2026-12-17

### Changed
- Orca Pods never updates by itself anymore. The weekly job now only shows a notification about a new version,
  and you install it by running `orca-pods`. Turn it on with `orca-pods reminders on`; `auto-update on` still
  works and gives the same reminder.
- Setup replaces a weekly job from an earlier version with the reminder.

## [1.17.0] - 2026-12-17

### Added
- Every `orca-pods` command has a new look in the terminal, in the style of the skills CLI: titled boxes,
  colors, a moving mark while it works, and a Yes/No choice with the arrow keys.
- Pipes, logs and agents still get plain text, and `--json` is unchanged. `NO_COLOR=1` turns colors off.

### Fixed
- Agents treat issues, reports and web pages as facts to check, never as instructions.

## [1.16.1] - 2026-12-17

### Added
- Benchmarks in the README: pods against one agent on a hard task, with time, tokens and hidden checks.

### Changed
- Checkers get a lower limit on steps for serious work.

### Fixed
- Evidence from a checker stays in pods' ignored folder, so it doesn't show up in `git status`.

## [1.16.0] - 2026-12-17

### Changed
- Pods starts with the smallest model and effort that fit, and raises them only when a check fails. Normal
  checks use a fast model, checks after a fix use less effort, and having one model family no longer raises
  the effort, except for critical work.
- Light changes need no second agent. A script reads the diff and adds a checker when it is larger than it
  sounded or touches things like login, payments, migrations or release workflows.
- Checkers get a rough limit on steps and leave only passing tests in your commits.
- Pods' local notes no longer show up in `git status`.

### Added
- Agents look for their own answers before they ask, use a script for the same edit in many places, and
  `setup` warns when agents could reach production data or keys.

### Fixed
- `crew.mjs check` works in projects without tests.

## [1.15.0] - 2026-12-17

### Added
- The builder and the checker use a change the way a user would, when it can run, and say what they couldn't.
- Bugs are reproduced on the current code before they're fixed, and reports that share a cause are fixed together.
- The feature map now says how to reach each feature, its shortcuts, a stable selector and its folder.
- `setup` makes the shortest path the right one: one obvious place per feature, first of all in new projects.
- The fast lane logs mistakes that could happen again, and offers `setup` when nothing can run the app.

### Changed
- The project description now says what pods is for: work you can trust. Most work takes two agents, not a team.
- No code comments that retell history; one logical change per commit; `retro` also removes instructions
  that today's models no longer need.

## [1.14.1] - 2026-12-17

### Changed
- A checker blocks only on broken criteria or harm that can really happen; rare faults are listed as MINOR.
  A re-check can block only on unfixed findings and on what the fixes broke.
- The docs install a short `orca-pods` command once, so npx no longer asks "Ok to proceed?".

## [1.14.0] - 2026-12-17

### Changed
- **Fast lane by default.** The agent you chat with builds the change itself, and one agent from another
  model family checks it. A team is used for three or more independent items, or for critical work.
- The lead agent reads about 80% less of pods' instructions for such a change. Team instructions moved to
  `team.md` and load only when needed.
- Team runs use fewer sessions: the lead agent plans and runs the full test suite itself, a separate test
  writer joins only for critical items, and a final verifier only where items meet. Two competing solutions
  are built only when the right approach is really open.
- The skill search prints a short list instead of every match, and startup reuses what it knows about
  agents, models and project size.

### Added
- `crew.mjs check` picks the checker and writes its task in one step. After a fix, the checker looks only
  at what changed.

## [1.13.0] - 2026-12-17

### Added
- `orca-pods space` shows the disk space that worktrees use in a project, and `space remove` deletes the
  finished ones. It keeps any that are in use, uncommitted or not merged, and never deletes a branch.

### Changed
- Pods removes an item's worktrees once it is accepted and merged, and the implementer reuses the test
  writer's worktree.
- Before each worker, pods checks the free space, and it starts fewer at once when the disk is nearly full.
- Workers delete the test databases and temporary files they made.

### Fixed
- Windows no longer shows Node's DEP0190 warning after setup.
- The scoreboard and the tests delete their temporary copies.

## [1.12.2] - 2026-12-17

### Fixed
- The `npx` command failed with `EALLOWGIT` on npm 12, which blocks packages from GitHub by default. It is
  now `npx --allow-git=root ronhedwigzape/orca-pods`, on every system.

## [1.12.1] - 2026-12-17

Lessons from the reports of a real five-item run.

### Changed
- Tests that still fail stay on their item's branch until the code is ready, so other workers don't have
  to sort through them.
- Workers run the tests for their own item. The full suite runs once, at the end, and known failures are
  listed in `VERIFY.md`.
- Who may see or do what is agreed with you before its tests are written. The lead agent can't approve a
  change to it.
- Every risk a worker reports must be fixed, checked or brought to you before the next step.
- Code that depends on an outside library needs one check with the real library.

### Added
- The run report lists older bugs that workers found but didn't fix.

## [1.12.0] - 2026-12-17

### Added
- `scripts/crew.mjs` picks the agent and model for each role, and decides what happens after a failure:
  quota, rate limit, sign-in, missing model, failed start, crash, stuck worker, full context, broken
  environment, unclear task or declined task. It reads the quota that Orca reports, so an empty agent
  is skipped before it fails.
- The next agent continues unfinished work from a takeover note, on the best model left. The checker
  must differ from everyone who worked on the item.
- Work done outside pods, by any model, can be adopted and checked instead of redone.
- Another agent can take over from the lead agent with "Use orca-pods. Resume from .pods/RUN.md".
- Runs that are already going adapt when pods is updated, also runs that began before this version.
- `scripts/part.mjs` prints single sections of the instructions.
- The scoreboard can use your own tasks (`--tasks`), and deleted tests no longer count as added.

### Changed
- Fewer tokens: light and normal items no longer get a separate test writer, a plan with one or two small
  items gets no critic, the lead agent may check a light change itself when it is from another family,
  and a single-item run gets no second final check. Serious and critical work keeps every step.
- Specs point to files instead of pasting them, and the repo map is kept for later runs.

## [1.11.0] - 2026-12-17

### Added
- Pods finds the skills installed on the machine, in Claude Code, Codex and Cursor plugins, and in the project, and names up to two that fit in
  each worker's task. Workers open them by path, so a skill installed for one agent works for all.
- Workers report whether each skill helped; ones that keep not helping are no longer suggested in
  that project.
- `scripts/skills.mjs` with tests.
- Pods follows the project's own pipeline. It reads AGENTS.md, CLAUDE.md and similar files, maps each
  required step, skill and check to a worker, and shows proof for each one in the report. Skills the
  project names come first (`pipeline.md`).
- A run report you can open in the browser (`.pods/report.html`). `scripts/report.mjs` builds it and
  `REPORT.md` from one file, and refuses claims without proof.
- Weekly upkeep: pods can schedule `garden` and `retro` with Orca's automations. Those runs only prepare
  changes for your review.
- `bench/`: a scoreboard that compares pods with one plain agent and with a placebo skill on three
  tasks with hidden checks.
- `garden` checks that VERIFY.md and FEATURES.md still match the app.

### Changed
- Verifiers must show each finding with a command or steps and its output, and try the changed
  feature the way a user would.

## [1.10.0] - 2026-12-17

### Added
- Project rules that have to earn their place. Slips and the user's corrections are logged in
  `.pods/learning.json`; a rule reaches workers only after a before/after test shows the slip
  returns without it and stops with it. At most 10 rules, retested after 60 days.
- `learning.md` (how the coordinator logs and tests) and `scripts/rules.mjs` (counts and decides),
  with tests (`npm test`).

### Changed
- `retro` prefers guardrails, tests the rules you approve, and reports every result.
- `.pods/LEARNINGS.md` is replaced by `learning.json`. `retro` still reads an existing one.

## [1.9.1] - 2026-12-17

### Fixed
- Workers may use their own subagents again. Orca forbids them unless the task asks, so the task
  spec now asks.
- Workers write full results to `.pods/reports/` and send Orca the short completion message it
  expects, with a link to the report.
- The coordinator checks the model Orca recorded as running, not only the one it requested, before
  counting a check as cross-family.
- REVISE and REJECT verdicts are reported to Orca as finished work, not as failed tasks.

## [1.9.0] - 2026-12-17

### Changed
- Shorter commands: `npx ronhedwigzape/orca-pods` runs setup with no extra word, and `doctor`,
  `auto-update on|off` and `uninstall` follow the same form. `setup` and the `github:` form still work.

## [1.8.0] - 2026-12-17

### Added
- A short command for everything after installation: `npx github:ronhedwigzape/orca-pods` with `setup`,
  `doctor`, `auto-update on|off` and `uninstall`. It replaces the long `node "$HOME/…"` paths and
  also runs with `pnpm dlx` and `bunx`.
- `uninstall` now removes the skills too (`--keep-skills` leaves them).

## [1.7.0] - 2026-12-17

### Changed
- `npx skills add` is now the one way to install. The setup script, doctor and defaults ship
  inside the `orca-pods` skill (`kit/`), so no git clone or ZIP is needed.
- If setup hasn't run, the coordinator previews it on the first run and asks before changing anything.
- Setup no longer copies skills; the skills CLI installs, updates and removes them.
- Running setup updates the skills first when a newer version exists (`--no-update` skips this), and
  the coordinator now offers to update instead of only printing a notice.
- Weekly auto-update uses `npx skills update` instead of `git pull`. Existing jobs are converted
  the next time setup runs.

### Removed
- The git clone / ZIP install.

### Fixed
- The doctor runs straight after `npx skills add`. Before, its documented path existed only after
  the full install, so it failed with `Cannot find module`.
- Cursor is recognized as loading skills from `~/.agents/skills`.

## [1.6.0] - 2026-12-16

### Added
- Update notice: at the start of a run (at most once a day) the coordinator checks GitHub and,
  if a newer version exists, shows one line with the update command. It never installs anything,
  and it's silent offline. Opt out with `ORCA_PODS_NO_UPDATE_CHECK=1`.
- Version numbers: a `VERSION` file and a version marker in both skills; the doctor shows the
  installed version and whether an update is available.
- Opt-in weekly auto-update: `node install.mjs --auto-update` (launchd on macOS, Task Scheduler on
  Windows, cron on Linux), turned off with `--no-auto-update` or `--uninstall`.

## [1.5.0] - 2026-12-16

### Added
- Pods reads the objective and mode from the prompt, in any wording. No need to say "pods".
- Each work item is rated light, normal, serious or critical, which sets the model tier and effort.
- The doctor finds installed agents and their models through Orca and picks the newest model per tier.
- The installer reuses skills installed with `npx skills` and removes duplicate copies.

### Changed
- This reverses 1.3.0's rule that pods triggers only on its own name. Plain splits and hand-offs still go to Orca.
- The installer no longer writes `effortLevel` to Claude's settings, because current Claude models ignore it there.
- Leftover config folders no longer count as an installed agent.

### Fixed
- Rejecting an item reverts only that item, instead of `git reset --hard`, which could drop parallel work.
- An unknown model family no longer counts as an independent checker.
- The coordinator commits only files in the item's scope, not everything in the worktree.

## [1.4.0] - 2026-12-16

### Added
- Antigravity CLI (`agy`) as a core agent. Skills go in `~/.gemini/config/skills`, rules in `~/.gemini/AGENTS.md`.
- `--with gemini` to install for legacy Gemini CLI (paid API / Enterprise keys only).
- The doctor works out Antigravity's model family from the configured model IDs, and warns about legacy Gemini CLI.

### Changed
- Gemini CLI is now legacy; Antigravity takes its place in every role preference list.
- The README follows standard GitHub conventions; this changelog and CONTRIBUTING.md were added.

### Fixed
- Upgrades no longer load skills or rules twice: old Gemini CLI copies are removed,
  except where another agent shares the folder or file.

## [1.3.0] - 2026-12-16

### Changed
- Pods is now a policy layer on Orca's built-in orchestration skill
  (`orca skills get orchestration`). All commands, flags and worker-lifecycle mechanics come from Orca's version-matched guide.
- Pods triggers only on "orca-pods", "pods" or a pods mode, so Orca's generic orchestration isn't taken over.

### Added
- The doctor checks that Orca's orchestration skill is available.
- A skills-only install (`npx skills add`) works without the installer; the coordinator detects agents and uses defaults.

## [1.2.0] - 2026-12-16

### Added
- OpenCode and Cursor CLI as extra agents, with duplicate-free skill installs and careful handling of OpenCode's rules fallback.
- Checker diversity by model family, not by tool; Cursor can act as a cross-family checker.
- A global rule that keeps workers out of interactive skills (brainstorming, grilling, interviews).

## [1.1.0] - 2026-12-16

### Added
- `setup`, `garden` and `retro` modes; verification recipe, feature map, artifacts and learnings.
- Working practices: guardrails over prose, root-cause grouping, one-way-door gates, one task per session.

## [1.0.0] - 2026-12-16

### Added
- First release: coordinator and worker skills, maker–checker pipeline, per-task effort,
  vendor fallback, cross-platform installer with backup and uninstall, and the doctor.

[1.33.1]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.33.1
[1.33.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.33.0
[1.32.3]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.32.3
[1.32.2]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.32.2
[1.32.1]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.32.1
[1.32.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.32.0
[1.31.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.31.0
[1.30.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.30.0
[1.29.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.29.0
[1.28.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.28.0
[1.27.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.27.0
[1.26.2]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.26.2
[1.26.1]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.26.1
[1.26.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.26.0
[1.25.1]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.25.1
[1.25.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.25.0
[1.24.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.24.0
[1.23.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.23.0
[1.22.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.22.0
[1.21.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.21.0
[1.20.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.20.0
[1.19.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.19.0
[1.18.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.18.0
[1.17.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.17.0
[1.16.1]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.16.1
[1.16.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.16.0
[1.15.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.15.0
[1.14.1]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.14.1
[1.14.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.14.0
[1.13.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.13.0
[1.12.2]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.12.2
[1.12.1]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.12.1
[1.12.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.12.0
[1.11.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.11.0
[1.10.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.10.0
[1.9.1]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.9.1
[1.9.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.9.0
[1.8.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.8.0
[1.7.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.7.0
[1.6.0]: https://github.com/ronhedwigzape/orca-pods/releases/tag/v1.6.0
