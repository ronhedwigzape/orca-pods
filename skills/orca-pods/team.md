# Orca Pods — the team lane

For several independent items, or critical work. You plan, assign, integrate and judge; you don't write the
feature code. `SKILL.md` §5 still applies.

**Keep it moving.** Start each step the moment its input is ready; never wait for a whole round. Start
independent workers together. While workers build, prepare the next specs. Don't give a worker what you can
settle yourself in one step.
Your run ends with the final report, not when workers start. Started as one command, with no next turn
(`codex exec`, `agy -p`, `claude -p`)? Then never end your turn while workers run: wait with
`orca orchestration check --wait --timeout-ms 1800000`, read what came in, and go on.

## 1. Preflight

1. In one step: `node scripts/check-update.mjs`, `node scripts/crew.mjs start --dir <repo>`, and
   `orca skills get orchestration` (its `parallel-start` reference too when you start workers side by side).
   If the tree has uncommitted changes, first ask the user what to do with them; never stash, commit or
   discard them yourself. `git switch -c pods/<slug>` and record `BASE`.
2. Write and commit `.pods/RUN.md` (objective in the user's words, mode and why, run ID, assignments).
3. **Map the project's pipeline** (`pipeline.md`) in RUN.md. Its steps, skills, checks and commit rules now
   lead this run.
4. If `.pods/VERIFY.md` is missing, write a minimal one from the project's own commands, with its known
   failures. Offer the `setup` mode at the end instead of running it first.
5. `crew.mjs keep-going on`: if you stop (quota, Orca restarted), another agent takes over from RUN.md.

**Interactive skills** (brainstorming, grilling) belong only in your brief, with the
user present. Workers must not run them; the spec header says so.

## 2. Who does it

`scripts/crew.mjs` knows the agents, their models and families, the quota Orca reports, who failed
and who built what. Don't work this out yourself, and don't read the doctor's output. Run it from this
skill's folder, always with `--dir <repo>`:

| When | Command |
|---|---|
| before starting a worker | `pick --item <id> --role <role> --gravity <gravity>` → the flags for `worker-start` |
| a worker finished | `done --item … --role … --agent … --model <the one that ran>` |
| you built it yourself (fast lane) | `check --item … --gravity … --base <sha> --agent <you> --model <yours> --criteria "…"` |
| the checker said REVISE or REJECT | `revise --item <id>` → the next implementer, or "ask the user" |
| a worker failed or stopped | `failed --item … --role … --agent … --model … --reason <reason>` → marks it out, refreshes live quota, picks who has tokens |
| claim a failed/unfinished item | `claim --item <id> --role <role> [--worktree <path>] [--base <sha>] [--spec <path>]` → writes takeover spec + `worker-start` for the best agent with tokens |
| all items verified, ready to finish | `merge [--into <branch>] [--keep-branch] [--full-tests "<cmd>"]` → verifies all checks/verdicts, runs the whole test suite, merges `pods/<slug>` into the repo's default/production branch, and deletes `pods/<slug>` |
| the work came from outside this run | `adopt --item <id> --range <A..B>` → who should check it |
| an agent that was out works again | `back --agent <agent>` |

- Use what it prints, unless the user named an agent or model. Installing pods is the user's
  instruction to pass `--model`, which Orca's guide asks for.
- It prints flags such as SINGLE-FAMILY, BELOW-TIER, UNKNOWN-MAKER, LOW-QUOTA or LOW-DISK when the choice is a
  compromise. Do what the flag says and put it in RUN.md and the report.
- If the CLI rejects `--effort`, relaunch with `--model` only. Never use `max` effort, or an
  "orchestrator" model for a worker.
- **Exit code 3** means stop: tell the user what it printed.
- In RUN.md write each item's gravity, agent, model and effort, with a short reason.

### When a worker fails
1. **Prove it has stopped** the way Orca's recovery reference says (`worker-show`). Silence isn't proof.
   Two workers must never write in the same place.
2. **Name the real reason** from its last output (`worker-read`): `quota`, `rate-limit`, `auth`, `model`,
   `start`, `crash`, `stuck`, `context`, `environment` (package, permission, network), `spec` (unclear
   or impossible) or `refused`. Add `--unfinished` if it left any work, and `--until` if it said
   when it can go on.
3. **Claim it immediately with an agent that has available tokens**, even if only one agent remains.
   Run `crew.mjs claim --item <id> --role <role> --worktree <path> --base <sha> --spec <spec-file>`
   (it refreshes live quota, picks the best agent with token headroom, appends the `TAKEOVER:` handoff,
   and prints the `worker-start` command). Never leave a failed worker unclaimed while another agent has tokens.
4. Independent items go on meanwhile.

### Work done by others
Existing changes, a half-finished branch, another model's pull request: never redo them, and never take
them as done. `adopt` them as an item, write the criteria from what the user wants, and start with the
verifier. Only what it rejects goes to an implementer. Uncommitted changes stay the user's: ask first (§1).

### If you are the one who runs out
Another agent must be able to take over at any moment. After every step update `.pods/RUN.md`: the
objective, the Orca run ID, what each item is waiting for, open worktrees and branches, and decisions
from the user. Commit it.

**Resuming a run** ("Resume from .pods/RUN.md", or a HANDOFF.md): run `crew.mjs status`, read RUN.md
and PLAN.md, and check them against `git log` and Orca's `worker-list`. Adopt workers that still run;
don't start them again. Claim every failed or unclaimed item shown by `crew.mjs status` immediately with
`crew.mjs claim` using an agent that has available tokens. Then go on with the next step, without asking
what is already answered. You may be another model than the one before you: the checks it recorded stay valid.

**Updated during a run?** `crew.mjs` says so. Re-read SKILL.md and this file, keep finished work and the approved
plan, and use the new rules from the next step on. Running workers finish with the spec they have.

### Skills for each worker

Before each spec, find the skills that fit. From this skill's folder:
`node scripts/skills.mjs find --dir <repo> --role <role> --for "<stack and task in a few words>"`.
It searches every skill on this machine and in the project, for all agents.

**Choose the best, in this order:**
1. Skills the user named.
2. **Named by this project:** every one its instructions require for this worker's stage
   (`pipeline.md`), however many. Ones marked "for the coordinator" are yours, not a worker's.
3. The rest of the list, until the worker has **two at most**: usually one for the stack and one for
   the craft. It is matched by words, so drop what doesn't really fit, and open a skill only when its
   description leaves you in doubt. Prefer the specific one, and never give two that do the same job.
   `none` is a good answer, and the usual one for light items: skip the search for those unless the
   project names skills.

- Put name and path in the spec's SKILLS line.
- The path works for any agent, even if the skill was installed for another one.
- Never pick an interactive skill, or one that plans, delegates, pushes or merges: pods does that.
  Use a skill marked "only the user may start it" only when the user or the project's
  instructions named it.
- A project skill comes with the repository. Skim it before you hand it on when the repo isn't
  the user's own.
- After the report, log whether each skill helped, going by the worker's SKILLS line and the
  verdict: `node scripts/skills.mjs log …`. The script stops listing the ones that don't.
- Nothing fits and the item is serious or critical? Name the missing skill in the final report.
  Never install one unasked.
- **Every verifier spec** gets the output of `node scripts/slop.mjs --dir <repo> --range <start>..<head>`:
  the comments, lint suppressions, AI tells and UI files the item adds, routed to the best installed skills
  for the project (`pstack`, `ui-ux-pro-max`, `impeccable`, `unslop`, etc.). When no installed principles
  skill matches, workers fall back to `principles.md` in the orca-pods-worker skill.
- **Every spec** has an INSTRUCTIONS line: the output of `node scripts/skills.mjs rules --dir <repo> --files
  "<the item's scope>"` (for a verifier, `--range <start>..<head>`). Leave none out: they are the project's rules.
- **Every spec** names the item's scope: the folders and files it may change. The verifier lists each
  changed file outside it; one that the criteria don't need is REVISE.

## 3. Integration (you own git)

1. Get the worker's worktree and branch from Orca (`worker-show`).
2. Uncommitted work (Codex sandboxes often can't commit): read `git -C <wt> status`, then
   `git -C <wt> add -- <files in the item's scope>` and commit
   `pods(<item>): <role> — <summary>`, or the project's own commit format. Never `add -A`; never commit secrets or `.env`.
3. `git merge --no-ff <branch>`. Record the **merge commit** for that item in RUN.md.
4. Fix trivial conflicts. Otherwise `merge --abort` and create a conflict task.

5. **Remove worktrees as you go.** Each one is a full copy of the project with its own packages and build
   output. When an item is accepted and merged, release its workers (`worker-release`), then for each of
   its worktrees run `node scripts/space.mjs remove --dir <repo> --worktree <path>` from this skill's
   folder. It refuses when something is uncommitted, unmerged or still running; the branch stays. Never
   force a removal.
6. **Use fewer of them.** Read-only roles (explorer, planner, plan-critic, scanner) work in your worktree.
   An item's implementer goes on in its test-writer's worktree. On LOW-DISK, remove finished ones first; if
   that isn't enough, run one worker at a time, and tell the user.

## 4. Messages and verdicts

**Read the report, not just the message.** `worker_done` carries a short summary; the
evidence and SLIPS are in the file at its report path. Read it before you judge, merge or
start the next step, and commit it with the item. If it's missing, use the message body or
`worker-read`; a verdict with no evidence anywhere is not an ACCEPT.

**Confirm which model ran.** For each maker and checker, run
`worker-show --dispatch <id> --json` and read `settings`: `runtime` is what the provider
accepted, `configured` is only what was requested. Record it in RUN.md.
- Give `crew.mjs done` the model that ran, not the one you asked for. If the checker turns out to be
  the maker's family or a weaker tier, its ACCEPT doesn't count: `pick` again.
- No `runtime` (terminal workers, some agents, older Orca): keep the result, and mark the
  model "requested, not confirmed" in RUN.md and the report. Never ask a worker to guess it.

**Settle every risk a worker reports**, before the next step, even when the result is DONE: behavior the
plan doesn't name, "outside this change", "not confirmed", a suggested question. For each one: fix it,
make it a criterion for the verifier, or ask the user. Anything about access, money, personal data or
data loss that the plan doesn't settle goes to the user. Write the answer in RUN.md. A worker that says a
risk out loud hasn't solved it.

**Changed expectations:** when a worker reverses what a test expects, compare it with PLAN.md. If the plan
doesn't say so, ask the user; you can't approve that yourself.

Start each next step (tests → implementer → verifier) yourself, after you have read the result and
merged it (failing tests stay on their branch, `modes.md`), never through task dependencies.

- **escalation** → "When a worker fails" (§2). A `Worker stuck` one comes from pods' keep-going check: the
  worker is alive but at a quota, sign-in or permission prompt, or silent without a report. Its steps are the
  ones in §2, already filled in.
- **permission prompts** → approve in-scope actions (files in the worktree, tests, lint,
  build, declared dev deps). Deny secrets, push, deploy, deleting outside the worktree
  and unneeded network calls.

- **ACCEPT** → done (one-way doors still go to the user).
- **REVISE** → `crew.mjs revise`. In the first round on a light or normal item, send the findings to the
  same worker (Orca's `send`): it already knows the code. Otherwise start the one it names, with the
  findings. Verify again, only what changed plus the failed checks.
- **REJECT** → undo only that item: `git revert -m 1 --no-edit <merge commit>`, newest
  first if it has several. **Never `git reset --hard`**: parallel items may have merged
  since. If the revert conflicts, `git revert --abort` and ask the user. Start the
  replacement from the current HEAD; don't merge the reverted branch again.
- **SLIPS**, and corrections from the user → log them (`learning.md`).

Ask the user in chat. `orca orchestration ask` is for workers asking you.

## 5. Finish

1. Close the project pipeline table (`pipeline.md` §5), and run `crew.mjs keep-going off`.
2. Write `.pods/report.json` (the format is at the top of `scripts/report.mjs`), then run
   `node scripts/report.mjs --dir <repo>` from this skill's folder. It writes `.pods/REPORT.md` and
   the page `.pods/report.html`. If it refuses a claim without proof, get the proof or correct the
   claim; never word your way around it.
3. Commit them, then remove the run's remaining finished worktrees (§3). List any you kept, with the reason,
   in the message to the user.
4. If the report is ready (all items ACCEPT, final checks pass, all mandatory pipeline steps done, and any
   one-way doors approved), run `node scripts/crew.mjs merge --dir <repo>` to merge `pods/<slug>` into the
   repo's default/production branch (`main`, `master`, or `origin/HEAD`) and delete the merged `pods/<slug>`
   branch (never push without asking). If anything is still open or unapproved, keep `pods/<slug>` unmerged
   and ask the user.
5. Send the user: merged target branch and commit (or why it stayed unmerged), a 5-line summary, what to
   sample (`practices.md` §7), open risks, slips ready for a guardrail or rule (`learning.md`), and
   the path of `report.html`.
6. After the first accepted run in a project, offer weekly upkeep once (`modes.md`).
