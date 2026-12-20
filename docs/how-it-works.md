# How it works

[← Back to the README](../README.md)

## Two layers: Orca's mechanics, pods' policy

Orca ships its own **orchestration** skill. It's a small stub that pulls the full guide
from the installed Orca app (`orca skills get orchestration`), so it always matches
your Orca version. Pods is a policy layer on top of it:

| Concern | Orca's orchestration skill | Orca Pods |
|---|---|---|
| Commands, flags, dispatch, lifecycle preamble, waiting, gates, DAG mechanics | ✅ owns it (version-matched) | defers to it; never hard-codes it |
| When *not* to orchestrate (a simple hand-off) | ✅ decides | respects it |
| Which agent and model family gets which role | – | ✅ |
| Maker–checker pipeline, task specs, verdicts | – | ✅ |
| Effort per task, model tiers | – | ✅ |
| Verification recipe, feature map, guardrails, gardening, retro | – | ✅ |
| Fallback when an agent or family is missing | – | ✅ |
| A worker that stops: retry the same task, stop after three failed starts, flag a lost worker | ✅ owns it | names the cause, refreshes live quota, and claims unfinished work for an agent with tokens (`crew.mjs claim`) |
| An agent out of quota | – (the lead names the agent) | ✅ reads Orca's live quota, ranks headroom, and fails over across all remaining agents with tokens |
| The lead stops, or Orca restarts | keeps its records; a new lead can take the run over (`run-use`) | ✅ keep going starts the best remaining `top`-tier lead (never blocked by failed workers) |
| Finishing a verified `pods/<slug>` branch | – | ✅ `crew.mjs merge` checks all gates, merges into the repo's default/production branch, and deletes `pods/<slug>` (never pushes) |
| Which skills each step uses | – | ✅ matches project manifests and git diffs to the best installed skills |

Ask for a plain split or hand-off and Orca's skill works on its own. For project work, the
pods coordinator loads Orca's guide first, then runs the pods pipeline through it. If the two disagree on *how* to run a command, Orca's guide wins.

## The team

This is the largest form, for critical work. Most changes need only the lead agent and a verifier.

```text
                         YOU
                          │  "Add offline sync to the app"
                          ▼
                  ┌───────────────┐
                  │  COORDINATOR  │  plans the run, assigns agents + effort, owns git,
                  │  orca-pods    │  merges, judges verdicts, reports
                  └──────┬────────┘
                         │  dispatch via Orca orchestration
   ┌──────────────┬──────┴───────┬────────────────┬────────────────┐
   ▼              ▼              ▼                ▼                ▼
 EXPLORER      PLANNER  ⇄  PLAN-CRITIC     TEST-WRITER  →  IMPLEMENTER  →  VERIFIER
 maps repo     writes plan   attacks plan   tests from      makes tests     runs suite, reads
 (read-only)   (strong)      (other family) criteria only   pass (fast)     diff, ACCEPT /
                                            (other family)                  REVISE / REJECT
                                                                            (other family, strong)
```

| Stage | Maker | Checker |
|---|---|---|
| Planning a team run | the lead agent | you, and a plan-critic from another family when the plan has serious or critical items |
| Building | the lead agent (fast lane) or an implementer | verifier checks the result and the tests; for critical items a test-writer writes the tests first |
| Critical items with two possible solutions | two implementers from different families | judge picks the better one, then a verifier checks it |
| Whole run | all builders | one full test run, plus a final verifier where items meet |

Workers can use their own helper subagents for reading and checking (Claude Code subagents, or the Codex helpers
`explorer_fast` and `reviewer_deep`). Independent work items run in parallel worktrees,
up to `maxParallelWorkers`.

## Rules it enforces

- **No agent approves its own work.** Only the verifier's ACCEPT closes an item. Light changes need no
  verdict: tests prove them, and you're told that no second agent looked.
- **Checkers run a different model family than makers** whenever one is available.
  Two CLIs running the same model don't count. Where Orca records the model that actually ran,
  the coordinator checks it and repeats a check that fell back to the maker's family.
- **Workers don't run interactive skills.** Brainstorming and grilling skills are for the
  coordinator's brief, while you're present. A worker's spec is the approved design.
- **Tests come before code**, and for critical items from a different agent. Nobody may delete, skip or weaken tests.
  In the fast lane a script checks this: if a test from before the work was changed or removed, the check doesn't
  start without a reason from your request, and the checker judges that reason first. Once the checker has found
  something, only you can allow such a change.
- **The verifier trusts evidence, not reports.** It runs the suite itself and reads the diff
  against the original acceptance criteria.
- **Checks have a limit.** A checker gets a number of steps, then reports what it has. It starts no phone simulators
  or app builds unless your `.pods/VERIFY.md` gives the command, and says what it didn't run.
- **Revision loops are capped.** After 2 REVISE rounds the coordinator asks you.
- **Work happens on `pods/<slug>`, then merges when verified.** Development never touches `main`/`master` directly; once all tests, checks, principles, and verdicts pass (and any one-way doors are approved), `crew.mjs merge` merges `pods/<slug>` into the repo's default/production branch and deletes the merged `pods/<slug>` branch so old branches don't pile up. Pods never pushes without asking.

## Model and effort by gravity

| Role | light | normal | serious | critical |
|---|---|---|---|---|
| lead (Chief of Staff / takeover) | top / high | top / high | top / high | top / high |
| the checker | none | fast / medium | strong / high | strong / high |
| the same checker, after a fix | – | fast / low | strong / medium | strong / medium |
| implementer (team runs) | cheap / low | fast / medium | strong / medium | strong / high |
| planner (team runs) | – | strong / medium | strong / medium | strong / high |

**Start small, and spend more only on evidence.** When a check fails, the next try gets more effort, then a
stronger model. Nothing gets the highest effort as a precaution, except critical work when only one model
family is available. A checker also gets a rough limit on its steps, so it stops when the question is settled.

**Light work has no second agent.** A renamed label or a docs fix is proven by your tests and by the agent
using it, and pods tells you that nobody else checked it. A script reads the diff first: if it's larger than
it sounded, or touches things like login, payments, migrations or release workflows, it gets a checker anyway.
Want one regardless? Say "have it checked".

**Your own chat** runs on the model and effort you pick, and it does most of the work in everyday runs. A
strong model at **medium** effort is a good default. Raise it for a hard problem, not for every task.

The full table is at the top of `skills/orca-pods/scripts/crew.mjs`. The doctor reads the models Orca lists on
your machine and sorts them into tiers, taking the newest of each line:

| Tier | Claude | Codex | Gemini (Antigravity) |
|---|---|---|---|
| cheap | Haiku | Luna (at least `high` effort, as OpenAI suggests) | – |
| fast | Sonnet | Terra | Helium, then Hydrogen |
| strong | Opus | Sol | Neon |
| top (only when strong wasn't enough) | Fable | Astra | Carbon |

An agent with no model in the needed tier is skipped for that role. The sorting follows vendor
guidance as of December 2026 ([Claude](https://code.claude.com/docs/en/model-config),
[OpenAI](https://learn.chatgpt.com/docs/models),
[Gemini](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/));
placing Sol in strong and Astra in top is this kit's reading. In Cursor, Grok counts as strong and Composer as
fast; pin them if you disagree. OpenCode uses its own configured model.

**New and renamed models need no update.** Vendors add and retire models often. On each look the doctor:

1. Keeps a known line's tier in any new version: Opus 7 is still strong, GPT-7 Luna still cheap.
2. Rates a model it has never heard of from the vendor's own description ("most capable", "fast and
   affordable"), then from its name (mini, flash, pro).
3. Gives a model that still can't be rated the tier of the one it replaced: a Gemini model that appears as a
   Carbon model leaves the list takes Carbon's tier, and the newer model is picked first. It remembers what
   each agent listed in `~/.orca-pods/models-seen.json`.
4. Names any model left unrated in one warning, once, so you can pin it in `models.json` if you want it now.

## Resilience: when an agent is missing

At the start of every run the coordinator checks which agents exist, which model
family each runs, and which ones Orca has enabled. It then fills each role from a preference list:

| Role | Preference |
|---|---|
| explorer, scanner | antigravity → codex → claude → opencode → cursor |
| planner | claude → codex → antigravity → cursor → opencode |
| implementer | codex → claude → antigravity → cursor → opencode |
| plan-critic, test-writer, verifier, judge | first available agent whose **family differs from the maker's** |

- **3+ families:** full diversity, and extra agents add parallel capacity.
- **2 families:** makers and checkers alternate between them.
- **Unknown family:** an agent whose model can't be identified never counts as a different family.
- **1 family:** the checker is still a separate session, never uses a weaker
  model than the maker's in team runs, and must show executed test output. The report is flagged SINGLE-FAMILY MODE.
- **Cursor as a family switch:** with only one family installed, Cursor running a model
  from another family still gives you a cross-family checker.

**When something goes wrong during a run,** a script (`scripts/crew.mjs`) decides what happens next:

| What happened | What pods does |
|---|---|
| out of quota, or a rate limit | refreshes live quota, leaves that agent out until reset, and keeps failing over across every remaining agent with available tokens (ranking `< 80%` → `80–89%` → `>= 90%` used) |
| signed out | tells you once; keeps failing over to another agent with tokens |
| a model isn't available | uses the next one of the same strength |
| a worker won't start, crashes or gets stuck | proves it stopped, then another agent claims the unfinished work (`crew.mjs claim`). An agent that fails on two items is out for the run; three start/crash/stuck/model failures stop and ask you |
| a checker rejects the work | more effort first, then a stronger model, from another family if there is one, then you |
| a missing package, permission or network | fixes the cause first, because every model would fail |
| an unclear task, or a worker that declines it | fixes the task or asks you; it never shops around for a model that says yes |
| only weaker models are left | goes on in smaller steps and says so; critical work waits for you |
| nobody is left | saves the work and tells you who is back first |

- **Nothing starts over—failed work is claimed immediately.** `crew.mjs status` surfaces any unclaimed
  failed items with the best ready-to-claim agent, and `crew.mjs claim` writes `.pods/takeover/<id>-<role>.md`
  with the unfinished commits/diff and prints a ready-to-run `worker-start` command. The checker must differ
  from everyone who worked on it.
- **Work from other models or tools** is welcome: pods checks an existing branch before it builds on it.
- **The lead can run out too.** Above light work, the lead turns on **keep going**: an Orca automation that
  looks every 15 minutes. When nothing in the run has moved for 20 minutes and no agent is in an active
  working state (so `failed`, `error`, `crashed`, or `stopped` agents never block takeover), it starts the
  best `top`-tier lead that still has quota, and that lead resumes from `.pods/RUN.md` and claims any
  unclaimed failed items. It takes over at most five times, and the lead removes it when the run ends.
  You can always resume by hand: start a chat with any agent in the same worktree and type
  "Use orca-pods. Resume from .pods/RUN.md".
- **After an update,** a run that is already going keeps its finished work and uses the new rules from
  its next step.

### A worker that is alive but stuck

Orca tells the lead when a worker exits or is lost, and pods leaves that to Orca. Orca says nothing about a worker
whose process is still alive but has stopped working: waiting at a quota, sign-in or permission prompt, or done
with its turn without reporting. Pods' keep-going check looks for those every 2 minutes, from Orca's own records
of each worker (its state and last message), and acts after 2 minutes at rest:

| What it sees | What happens |
|---|---|
| the turn ended without `worker_done` | the worker is asked to report; 10 minutes later the lead is told |
| a quota, rate limit, sign-in or full context message | the lead is woken with the steps filled in: mark the agent out, stop the worker, give its work to the best agent with quota |
| a question or permission prompt | the lead is woken to answer it, or to replace the worker |

Each worker is reported once per reason. Run `crew.mjs watch` to look right away.

## Working practices built in

The skills encode working practices described publicly by Andrej Karpathy and by
Lauren Tan (pstack, and the Grok Bot team's 11,000 PRs a month, by her own report):

| Practice | How Orca Pods applies it |
|---|---|
| Verification is the #1 skill | the builder and the checker both use the change like a user would, not only its tests; `setup` builds a pass/fail recipe plus scripts; verifiers save artifacts (output, phone-size screenshots, Mermaid diagrams) |
| Deterministic code for mechanics, tokens for judgment | verification glue lives in `scripts/verify/*`, so agents don't rebuild it every session |
| Guardrails over prose (inverse trust pyramid) | repeated slips become structure → lint/type/test → verify script → prose, in that order |
| Don't guess the cause | a bug is reproduced on the current code before it's fixed; if it's already fixed, pods says so |
| A map of the app | `setup` writes a feature map: each feature's names, how to reach it and its folder, so a vague report is enough |
| Make the shortest path the right one | `setup` gives each feature one obvious place and one way to add it, most of all in new projects |
| Fix the kitchen, not only the dish | one mistake gets fixed; the same one twice changes the project, so it can't happen again |
| Agents find their own answers | they look in the code, its history, the issue and the logs, and ask only what you alone can know |
| Scripts for mechanical work | the same edit in many places is made by a script, which is quicker, cheaper and the same everywhere |
| Build for the least careful agent | `setup` checks whether agents could reach production data or keys, and proposes test ones |
| Measure performance | measure, change one thing, measure again the same way |
| Small, separate commits | one logical change each, so you can undo one without the rest |
| Code says it, not comments | agents read comments instead of code, so the checker gets a list of every comment, lint suppression and AI-sounding phrase a change adds (`scripts/slop.mjs`), and each must earn its place |
| Ban error-prone patterns | lint messages point to the root-cause fix |
| Codebase gardening with a buffer | `garden` logs findings first, then fixes systemic causes before cleaning up |
| Group issues by root cause | a root-cause pass before planning, so two workers never fix the same cause |
| Brief first, then plan | one batch of questions (goal, what to avoid, what "done" means, examples), then a plan you approve |
| Short prompts plus examples | every task names 2–3 exemplar files to copy and uses precise terms (TDD, "no tautological tests") |
| One task per session | workers are fresh sessions; the coordinator keeps state in `.pods/*` and hands off when its context gets long |
| Turn corrections into rules | slips and your corrections are logged; repeats become guardrails, or rules that passed a before/after test |
| Cheap models for volume, strong for judgment | scanners use the cheap tier; planners, verifiers and judges the strong tier |
| One-way vs two-way doors | only reversible, machine-checkable changes are accepted on a verifier's verdict |
| Settle access first | a table of who may do what, approved by you before its tests are written; a reported risk must be fixed, checked or brought to you |
| Keep noise away from workers | unfinished tests stay on their own branch |
| The project's rules come first | every worker and checker gets the project's `AGENTS.md`, `CLAUDE.md`, the nested ones above the files it touches, and the docs they link; breaking one of their rules is sent back like a broken requirement |
| Touch only what the task needs | each check lists every file changed outside the task's scope; a change to another feature that the task doesn't need is sent back |
| The whole project's tests, every time | the checker runs the whole test suite, and `crew.mjs merge` runs it again and refuses to merge while it fails |
| Test with the real thing | code that depends on an outside library is checked with that library, not only a fake |
| Tokens are an investment | as much checking as the change needs: none extra for light work, one checker for most, more only for critical work |
| Review by sampling | the report tells you which hunks and artifacts to check first |

**All 24 of Lauren Tan's pstack principles** (from foundational thinking and model the domain to explain the
number) are in [`principles.md`](../skills/orca-pods-worker/principles.md), with her rules for comments and prose,
the practices from her talk "All Code Is Slop (Except Mine)" (2026) and pstack's playbooks (restate the goal,
blast radius, architect from the call site, model state machines and races first, evidence of action and state,
corrections become checks, a decision trail), and Andrej Karpathy's four (think before coding, simplicity first,
surgical changes, goal-driven execution). Every pods maker builds by all of them and every checker judges by all of
them, whatever other skills are installed; a clear breach is REVISE. If pstack is installed, workers can open its
full principle skills too.

**Left out on purpose:** unverified merges, automatic remote pushes/deploys, and starting runs from chat messages. Pods merges `pods/<slug>` into your default/production branch (`main`, `master`, etc.) only after deterministic checks, principles, and independent verdicts pass (cleaning up the `pods/<slug>` branch), and leaves remote pushes to you.
