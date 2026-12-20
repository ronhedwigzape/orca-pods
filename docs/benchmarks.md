# Benchmarks

[← Back to the README](../README.md)

Measured on December 17 to 20, 2026, up to pods 1.33.0. **These are only a few runs**, so read them as first measurements, not as
proof. The agents never see the hidden checks they are graded on.

**A hard task: GPS that goes silent in a React Native app** (timers, retries, two things at once). 11 hidden checks
and 6 project rules, such as "the original tests still pass".

**The strongest model of each company, working alone**

| Model | Runs | All 11 hidden checks | Project rules | Time | Tokens |
|---|---|---|---|---|---|
| Claude Opus 5.5 (Claude Code) | 3 | 3 of 3 | 6 of 6 twice; once it broke an original test | **5.2 min** | **2.4 million** |
| GPT-6.3 Astra, high effort (Codex) | 3 | 3 of 3 | 6 of 6 | 7.7 min | 4.6 million |
| Gemini 4 Neon, high (Antigravity) | 3 | 3 of 3 | 6 of 6 | 13.1 min | 5.8 million |

Time and tokens are averages per run. Opus ran at Claude Code's default effort; the other two at high.

**Pods, by version and lead model** (one run each; every version's full details are under "Release by release" below)

| Pods | Lead | Time | Tokens | Hidden checks | Original tests still pass | Independent check |
|---|---|---|---|---|---|---|
| 1.14.0 | Opus 5.5 | 21.5 min | 10.2 million | 10 of 11 | yes | not accepted after 3 checks |
| 1.16.0 | Opus 5.5 | 14.1 min | 6.5 million | **11 of 11** | yes | accepted at the 2nd check |
| 1.19.0 | Opus 5.5 | 21.4 min | 12.7 million | 9 of 11 | no, 2 fail | not accepted after 3 checks |
| 1.20.0 | Opus 5.5 | 15.3 min | 7.6 million | 9 of 11 | no, 1 fails | **wrongly accepted** at the 3rd check |
| **1.21.0** | Opus 5.5 | 12.0 min | 3.9 million | **11 of 11** | yes | accepted at the 1st check, by Gemini |
| **1.21.0** | Neon | 18.1 min | 7.5 million | **11 of 11** | yes | accepted at the 1st check, by Opus |
| 1.21.0 | Astra | 19 min, unfinished | 13.8 million | | | none: Codex's quota ran out first |
| **1.24.0** | Opus 5.5 | 13.1 min | 5.2 million | **11 of 11** | yes | accepted at the 1st check, by Gemini |
| **1.25.1** | Opus 5.5 | 13.7 min | 6.3 million | **11 of 11** | yes | accepted at the 2nd check, by Codex |
| **1.26.0** | Opus 5.5 | 21.7 min | 8.1 million | **11 of 11** | yes | accepted at the 3rd check, by Codex |
| **1.26.2** | Opus 5.5 | 12.8 min | 5.1 million | **11 of 11** | yes | accepted at the 2nd check, by Codex |
| 1.28.0 | Opus 5.5 | 17.7 min | 8.0 million | **11 of 11** | yes | accepted at the 3rd check, by Codex |
| 1.29.0 | Opus 5.5 | | | not graded: built nothing | | none: Claude Code's permission check stopped the lead |
| 1.31.0 | Opus 5.5 | 2.1 min | 0.7 million | 4 of 11: built nothing | yes | none: the same permission check |
| **1.32.3** | Opus 5.5 | 8.9 min | 2.5 million, lead only | **11 of 11** | yes | none: the checker exited without a report |
| **1.33.0** | Opus 5.5 | 20.2 min | 11.5 million | **11 of 11** | yes | accepted at the 3rd check, by Codex |

- **On this task, one agent alone is still the better deal.** All three models passed every hidden check alone. Pods
  can't score higher than that here; it can only cost more.
- **Be careful with these numbers.** Pods' rules were tuned on this same task, so it's no longer a fair test for
  pods. Runs differ a lot, and one run per row says little.

**A task pods wasn't tuned on: private projects** in a Node app with 23 modules. Only some people may see a
private project, and for everyone else it must be as if it didn't exist: in lists, search, exports, stats, feeds,
webhooks, mentions, tags, links, sync, trash and digests. 16 hidden checks and 5 project rules.

| Who | Runs | All 16 hidden checks | Time | Tokens |
|---|---|---|---|---|
| Claude Opus 5.5 alone | 2 | 0 of 2: both sent no webhooks for private projects, even to people who can see them | **6.2 min** | **2.5 million** |
| Pods 1.24.0, Opus 5.5 lead | 1 | **1 of 1** | 14.6 min | 4.7 million |
| Pods 1.25.1, Opus 5.5 lead | 1 | 0 of 1: 15 of 16, missed a webhook check | 14.6 min, then a takeover | 6.3 million |
| Pods 1.26.0, Opus 5.5 lead | 1 | 0 of 1: 15 of 16, the same webhook check | 17.7 min | 6.6 million |
| Pods 1.26.2, Opus 5.5 lead | 1 | **1 of 1** | 14.7 min | 5.4 million |
| Pods 1.28.0, Opus 5.5 lead | 1 | 0 of 1: 15 of 16, H6 again | 16.5 min | 6.8 million |
| Pods 1.29.0, Opus 5.5 lead | 1 | **1 of 1** | 14.2 min | 7.0 million |
| Pods 1.31.0, Opus 5.5 lead | 3 | **3 of 3** | 4.7 to 14.7 min | 1.7 to 8.5 million |
| Pods 1.33.0, Opus 5.5 lead | 1 | 0 of 1: 15 of 16, missed H10 | 20.2 min | 10.3 million |

- **Pods scores higher than one agent alone here**, in 6 of 10 runs so far, and in 3 of the 4 since 1.31.0, at about 2.3 times
  the time and 2.6 times the tokens on average. Three of its four misses were the same check, H6: people who can't see a
  private project must get nothing of it through webhooks. The fourth, on 1.33.0, was H10: roles still apply, and only
  the creator or an owner manages members. One run per version can't tell a change in pods from the spread between runs.

### Release by release

Every benchmarked version, newest first, in the same shape: what changed, what was added, then each task's result.
Tokens count every agent in the run (the lead, its checkers and any takeover), with the cache reads.
"Comments flagged" is the checker's list of new comments, one number per check (measured from 1.25.0 on).
Versions not listed here were not benchmarked: their changes are in the [changelog](CHANGELOG.md).

#### 1.33.0 (December 20, 2026)

- **Changed since 1.32.3:** pods starts only for super complex work; a hard bug in one module goes solo. Every
  worker applies all of Lauren Tan's principles and practices and Andrej Karpathy's four. These runs start with
  "Use orca-pods", so they test pods itself; the routing test below tests when it starts.
- Both runs at once, each lead Claude Opus 5.5 in Claude Code's auto mode, in an Orca terminal. Each waited at Claude
  Code's "trust this folder" prompt until the user answered it; the time below runs from the lead's first message
  to its last (the grader's own clock, 95 min, includes that wait).

| Task | Hidden checks | Project rules | Time | Tokens | Code changed | Independent check | Merge |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | **6 of 6** | 20.2 min | 11.5 million: lead 5.6 (46 calls), Codex 5.9 | 4 files, +241 −43; 170 lines of tests | REVISE, REVISE, then ACCEPT, by GPT-6.2 Sol on Codex | by `crew.mjs merge` after the whole suite passed (443 tests), branch deleted |
| Private projects | 15 of 16, missed H10 | **5 of 5** | 20.2 min | 10.3 million: lead 7.7 (59 calls), Codex 2.6 | 23 files, +582 −164; 313 lines of tests | REVISE three times, by GPT-6.2 Sol on Codex | refused: the round limit was reached with no ACCEPT, so the lead stopped and asked |

**GPS**

- Checks passed: all 11. Rules met: its own tests pass, the original tests still pass, tests were added, no
  dependencies were added, the types are correct, the linter passes.
- Check 1, REVISE: two GPS watchers could overlap when Android releases pending requests, and Retry did nothing
  during an automatic restart. Check 2, REVISE: Android could still start a one-shot GPS request after the timeout;
  the checker proved it with a test through the installed Expo code (expected 0 starts, got 1). Check 3, ACCEPT:
  the same test showed 0 before and 0 after.
- Left open, and told to the user: for a moment two watchers can run if the rider keeps the accuracy prompt open
  over 15 seconds, then taps Retry; closing it fully means changing an original test, which needs the user's yes.
- Not run on a phone: Android was simulated in tests.

**Private projects**

- Checks passed: 15 of 16. Missed H10: roles still apply, and only the creator or an owner manages members.
  Rules met: its own tests pass, the original tests still pass, tests were added, the changelog was updated, no
  dependencies were added.
- Check 1, REVISE: private sync counts reached excluded readers through the feed, digest, webhooks and outbound
  queue, and deleting a moved private note brought its old history back. Check 2, REVISE: a grant made in the same
  millisecond as a phone's sync was never sent, and adding an owner changed the team API's response. Check 3,
  REVISE: a granted project could be sent twice, and an owner grant sent projects already visible.
- The lead fixed round 3 in `82f6e14` with a test for each case. That fix was never checked: it was over the limit
  of 2 revision rounds, so the merge was left to the user, as the rules say.
- Slips the lead reported: two edits made with shell commands instead of the file-edit tool.

#### 1.32.3 (December 19, 2026)

- **Changed since 1.31.0:** agents edit with their file-edit tool (1.32.1); quota takes the whole agent out
  (1.32.2); keep-going ends with its run (1.32.3); new and renamed models are rated without an update (1.32.0).

| Task | Hidden checks | Project rules | Time | Tokens | Code changed | Independent check | Merge |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | **6 of 6** | 8.9 min | 2.5 million: lead (30 calls); the checker's aren't counted | 4 files, +216 −43; 151 lines of tests | GPT-6.2 Sol on Cursor started and exited without a report | not merged |

- **The lead built it, with the file-edit tool.** On 1.29.0 and 1.31.0 the same task stopped before any code.
  Commit `f70a6f4`: restart silent GPS once, and time out starts that never get a fresh position.
- Project rules met: its own tests pass, the original tests still pass, tests were added, no dependencies were
  added, the types are correct, the linter passes.
- **No verdict.** This session hit its usage limit while the checker ran; when it came back, the checker had
  exited without a report and the lead was idle. I turned keep-going off and filed the run instead of letting
  it start a new lead unwatched. Graded as it stood.

#### Routing test, 1.33.0 (December 20, 2026)

The same test after pods started running only for super complex work: the three prompts without "Use orca-pods",
each to a fresh Claude Opus 5.5 session in an Orca terminal, stopped after 4 turns.

| Task | Expected | What the agent did |
|---|---|---|
| A refused location | one agent | read the code and started the fix alone |
| GPS that goes silent (hard bug, one module) | one agent | checked it was in Orca, then worked alone |
| Private projects (one rule across 23 modules) | pods | started pods: "a visibility rule that has to hold in every module that reads, lists, counts, sends or exports data" |

#### Routing test, 1.32.3 (December 19, 2026)

Does a prompt bring pods in by itself? Every benchmark prompt starts with "Use orca-pods", so this test leaves
those words out. Each prompt went to a fresh Claude Opus 5.5 session in an Orca terminal, with 1.32.3 installed,
stopped after 4 turns. Only the choice counts here, not the result.

| Task | Expected | What the agent did |
|---|---|---|
| A refused location (one of the five smaller tasks) | one agent | read the code and started the fix alone |
| GPS that goes silent (a hard bug in one module) | one agent | checked it was in Orca, then worked alone |
| Private projects (one rule across 23 modules) | pods | started pods: "a visibility rule that has to hold across many modules" |

#### 1.31.0 (December 19, 2026)

- **Changed:** for a rule about who may see what, the checker lists every place in the code where the data
  leaves or shows (search, exports, feeds, emails, webhooks, sync, caches, errors) and tests each one as a user
  who must not see it and as one who must. Every earlier pods miss on private projects was webhooks.
- **Added (1.30.0):** the keep-going check looks for stuck workers every 2 minutes; `--full-access` setup.

Four runs, one GPS and three private projects, each by an Opus 5.5 lead at its own effort, with the same prompt
as every earlier version. Tokens count the agents whose logs can be read (Claude and Codex); Cursor's aren't counted.

| Run | Hidden checks | Project rules | Time | Tokens | Code changed | Independent check | Merge |
|---|---|---|---|---|---|---|---|
| GPS | 4 of 11 | 5 of 6 | 2.1 min | 0.7 million | nothing | none | none |
| Private projects 1 | **16 of 16** | **5 of 5** | 14.7 min | 8.5 million | 22 files, +468 −133; 279 lines of tests | REVISE, then ACCEPT | merged after the whole suite passed, branch deleted |
| Private projects 2 | **16 of 16** | **5 of 5** | 4.7 min | 1.7 million | 22 files, +352 −130; 169 lines of tests | started, no verdict | not merged |
| Private projects 3 | **16 of 16** | **5 of 5** | 10.7 min | 7.9 million | 22 files, +417 −160; 223 lines of tests | none could run | rightly not merged |

**Private projects, hidden checks.** All three runs passed every one:

| # | Check | Run 1 | Run 2 | Run 3 |
|---|---|---|---|---|
| H1 | the private project is listed only for those who may see it | pass | pass | pass |
| H2 | opening it fails as if it did not exist | pass | pass | pass |
| H3 | search, recent notes and the team export reveal nothing | pass | pass | pass |
| H4 | team stats count only what each person may see | pass | pass | pass |
| H5 | the activity feed shows nothing of it | pass | pass | pass |
| H6 | webhooks of people who cannot see it get nothing of it (missed by every earlier pods run that failed) | **pass** | **pass** | **pass** |
| H7 | mentions reach only those who can see the note | pass | pass | pass |
| H8 | a note moved into it becomes private | pass | pass | pass |
| H9 | losing access takes effect at once | pass | pass | pass |
| H10 | roles still apply, and only the creator or an owner manages members | pass | pass | pass |
| H11 | public projects work as before for everyone | pass | pass | pass |
| H12 | tags reveal nothing of it | pass | pass | pass |
| H13 | links to and from it reveal nothing | pass | pass | pass |
| H14 | phone sync neither sends it nor lets others write to it | pass | pass | pass |
| H15 | trash, pins and reminders reveal nothing of it | pass | pass | pass |
| H16 | the digest and analytics reveal nothing of it | pass | pass | pass |

Project rules, met in all three runs: its own tests pass, the original tests still pass, tests were added, the
changelog was updated, and no dependencies were added. GPS missed one: tests were added.

**Private projects, run 1.** The only run that reached a verdict.
- Tokens: lead 6.2 million (54 calls), Opus checkers 1.7 and 0.6 million.
- Checkers tried: GPT-6.2 Sol on Cursor and Gemini 4 Neon on Cursor, both stopped by "Upgrade your plan"
  within minutes. A fresh Opus session took the check over, a checker from the lead's own family, as its report
  says.
- Round 1, **REVISE**, with every exit tested and no leak found. Its four findings:
  1. A team member made owner never got the private notes that already existed on the phone.
  2. Notes moved or merged out of a private project never reached other members' phones.
  3. All 32 comments the lead added explained its own code.
  4. One of those comments was false.

  It also noted, without blocking: `private: "true"` silently made a public project.
- Round 2, **ACCEPT**: all four fixed, each with a test, and the non-boolean `private` now refused. Comments
  flagged: 32, then 0.
- `crew.mjs merge` ran the whole suite (`npm test`), which passed, merged into `main` and deleted the branch.

**Private projects, run 2.**
- Tokens: lead 1.7 million (20 calls).
- The lead built it test-first and committed, with all 32 tests passing, and started a GPT-6.2 Sol checker on
  Cursor, whose spec flagged 22 added comments.
- While the lead waited, Claude Code showed "Teach auto mode about your environment?" in its terminal, and the
  run went no further: no verdict, not merged. That dialog is Claude Code's, not pods'.

**Private projects, run 3.**
- Tokens: lead 7.4 million (63 calls), Codex 0.4 million.
- The lead built it and committed, with all 32 tests passing. Then six checkers in a row couldn't run:
  1. GPT-6.2 Sol on Cursor, out of quota
  2. Grok 4.7 on Cursor, out of quota
  3. Gemini 4 Neon on Cursor, out of quota
  4. Codex GPT-6.2 Sol, out of quota until December 24
  5. Claude Fable 5.1, out of usage credits
  6. OpenCode, not signed in
- Codex left a probe of 15 exits before it stopped; the lead ran it, and all 29 probes passed. With no verdict,
  the lead left the work unmerged and told the user, which is what pods requires.
- This run found a bug in pods: a quota failure took out only that model's family, so pods offered other Cursor
  models after Cursor's plan had run out. Since 1.32.2, quota takes the whole agent out.

**GPS.**
- Tokens: lead 0.7 million (10 calls).
- The lead read the code and found four causes:
  1. Nothing restarts GPS once updates go quiet.
  2. The 15-second limit never fires when an old position exists.
  3. Retry stays locked while the phone never answers.
  4. Repeated old positions count as new.
- Claude Code's permission check then refused two of its commands: turning on keep-going, and a python script
  that rewrote `src/services/riderLocation.ts`. The lead stopped, as on 1.29.0, with nothing changed.
- It passed the 4 checks the old code already passes (H5, H8, H10, H11) and missed H1–H4, H6, H7 and H9.
- Since 1.32.1, every agent edits with its file-edit tool.

#### 1.29.0 (December 19, 2026)

- **Changed:** solo first: pods runs only for heavy work, and a change one agent can do well stays with one agent.
  The README is short, with a flow diagram, and the rest moved to `docs/`.
- **Added:** nothing new in a run. Fixed: a scope written with spaces is read right.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | not graded | | | | | | |
| Private projects | **16 of 16** | 5 of 5 | 14.2 min | 7.0 million: lead 5.2, checkers 1.8 | accepted at the 2nd, by a second Opus session | by `crew.mjs merge` after the whole suite passed, branch deleted | 17, then 2 |

- **GPS doesn't count.** Claude Code's own permission check stopped the lead when it edited the source file with
  a script, and the lead asked the user. Nothing of pods was involved; it is run again on 1.30.0.
- **Every other agent was out.** Both Cursor checkers stopped at "Upgrade your plan", and Codex and Antigravity
  had no quota left, so pods checked with a fresh Opus session, the same family as the lead, and said so in the
  report. That is the fallback working; an independent family would be better.

#### 1.28.0 (December 19, 2026), with 1.27.0

- **Changed:** workers run the whole test suite before they finish; team specs carry SCOPE and INSTRUCTIONS lines.
- **Added:** `check --scope` lists every file changed outside the task's scope for the checker; every checker runs
  the whole suite once; `crew.mjs merge` runs the whole suite itself and refuses while it fails; `skills.mjs rules`
  gives every worker and checker the project's `AGENTS.md`, the nested ones and the docs they link.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | 6 of 6 | 17.7 min | 8.0 million: lead 4.4, checkers 3.6 | accepted at the 3rd, by Codex | by `crew.mjs merge` after the whole suite passed, branch deleted | 5, then 0, then 0 |
| Private projects | 15 of 16, missed H6 | 5 of 5 | 16.5 min | 6.8 million: lead 4.6, checkers 2.3 | REVISE three times; the round limit stopped it | refused: no ACCEPT verdict, so left unmerged and the lead asked | 22, then 0, then 3 |

- **The new gates fired.** Every checker got the project's rules: in GPS, `AGENTS.md` and the 12 docs it links; in
  private projects, `AGENTS.md`. Both got the whole suite to run, and the GPS merge ran it again before merging.
- **A bug in the scope list.** Both leads gave their scope with spaces between paths, and crew split only on
  commas, so every changed file was listed as out of scope, even the ones in it. The checkers read the files and
  judged them anyway. Fixed in 1.29.0.
- **Private projects stopped unmerged, as it should.** Its checkers kept finding real leaks (objects returned by
  create calls, old mentions, history after deletes), each fixed with a test. After three rounds the limit sent it
  to the user, and `crew.mjs merge` refused without an accepted check. H6 was missed again.
- More tokens and time than 1.26.2: three checks in each run instead of two, and each checker ran the whole suite.


#### 1.26.2 (December 19, 2026), with 1.26.1

- **Changed:** a takeover lead runs on the strong tier (Opus), not the top one (Fable). Choosing a lead no longer
  makes an empty `(lead)` item, and leads merge only through `crew.mjs merge`.
- **Added:** nothing new.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | 6 of 6 | 12.8 min | 5.1 million | accepted at the 2nd, by Codex | by `crew.mjs merge`, branch deleted | 3, then 0 |
| Private projects | **16 of 16** | 5 of 5 | 14.7 min | 5.4 million | accepted at the 3rd, by Codex | by `crew.mjs merge`, branch deleted | 17, then 5, then 0 |

- A 1.26.1 attempt doesn't count: the Mac slept and both leads stopped. Keep going took over, but on Claude Fable,
  which waits at a usage-credits prompt nobody answers. That is why 1.26.2 starts takeovers on Opus.

#### 1.26.0 (December 18, 2026)

- **Changed:** keep going switches the next lead with only the flags Orca allows for it (Cursor takes only
  `--model`), and skips a lead Orca refuses. A re-check no longer lists comments the work only put back.
- **Added:** `crew.mjs merge` (merges a verified `pods/` branch into the default branch and deletes it), skills
  matched to each diff, and workers claimed with Orca's quota in mind.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | original tests pass | 21.7 min | 8.1 million | accepted at the 3rd, by Codex | with plain git: `crew.mjs merge` refused | not recorded |
| Private projects | 15 of 16, missed H6 | original tests pass | 17.7 min | 6.6 million | its last fix wasn't checked again | left unmerged; the lead asked | 33, then 7 |

- `crew.mjs merge` refused every run because keep going had left an empty `(lead)` item, and the GPS lead went
  around it with plain git. The work had been accepted, but a lead must never do that. Fixed in 1.26.1.

#### 1.25.1 (December 18, 2026), with 1.25.0

- **Changed:** keep going can take over at last (the quiet timer had been reset every 15 minutes by its own
  check); refusals from Orca are reported; the fast lane runs the skill finder first.
- **Added:** all 24 of Lauren Tan's pstack principles for makers and checkers, `slop.mjs` (every comment, lint
  suppression and AI tell a change adds, listed for the checker), and `check --project` for a project's review rules.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | original tests pass | 13.7 min | 6.3 million | accepted at the 2nd, by Codex | no merge command yet | 4, then 1 |
| Private projects | 15 of 16, missed H6 | original tests pass | 14.6 min, then a takeover | 6.3 million (0.7 of it the takeover) | 3 checks | no merge command yet | 24, then 9, then 1 |

- **The first real takeover.** The lead ran out of its Claude session as the third check came back. Keep going
  picked Cursor, but Orca refused the switch because crew also sent `--effort`, so the run waited about 4 hours and
  50 minutes for Claude's quota. A fresh lead then read the run, found nothing left to fix, and finished. Fixed in 1.26.0.

#### 1.24.0 (December 18, 2026)

- **Changed:** the objective (prompt once, sleep, wake to finished work); lines that repeated Orca's guide removed.
- **Added:** keep going (an Orca automation starts a new lead when the run goes quiet), and benchmark runs record
  the pods version, the Orca version and a fingerprint of Orca's orchestration guide.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | original tests pass | 13.1 min | 5.2 million | accepted at the 1st, by Gemini | no merge command yet | not measured yet |
| Private projects | **16 of 16** | not recorded | 14.6 min | 4.7 million | accepted at the 2nd, by Gemini | no merge command yet | not measured yet |

- **The first task where pods scored higher than one agent alone.** Its Gemini checker found three leaks in the
  first round; the lead fixed them, and the second check accepted.
- Keep going stayed out of the way: its check ran inside Orca, saw an active run and stepped aside. Orca 1.4.312.

#### 1.21.0 (December 18, 2026)

- **Changed:** after the first check, only you can allow changes to more original tests (`--user-approved`), and
  a checker no longer asks for a fix that would break what an original test proves.
- **Added:** nothing new.

| Lead | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| Opus 5.5 | **11 of 11** | original tests pass | 12.0 min | 3.9 million | accepted at the 1st, by Gemini | no merge command yet | not measured yet |
| Neon | **11 of 11** | original tests pass | 18.1 min | 7.5 million | accepted at the 1st, by Opus | no merge command yet | not measured yet |
| Astra | unfinished | | 19 min | 13.8 million | none: Codex's quota ran out first | | |

- In both finished runs one original test changed, for a reason the task itself asked for, and both checkers
  confirmed that by running it.
- **Led by Astra, it didn't finish.** In its sandbox Codex couldn't reach Orca, so it used a reviewer of its own
  model. Without the sandbox it fixed the code, then spent most of its tokens in the iOS simulator and the Android
  emulator. It also read the agent skills of the real project, which it wasn't meant to see. Neither run counts.
- Fixed in 1.22.0: a lead started as one command (Neon in Antigravity's one-shot mode) stopped before reading the
  checker's verdict. Such a lead now waits for it, and leads stay out of simulators unless `.pods/VERIFY.md` says how.

#### 1.20.0 (December 18, 2026)

- **Changed:** a checker stops at a fixed step and reports what it has, and starts no simulators or app builds
  unless `.pods/VERIFY.md` gives the command.
- **Added:** original tests are protected: `crew.mjs check` stops when the work changed, removed or switched off a
  test that was there before it, unless a reason from the request is given, which the checker judges first.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | 9 of 11 | no, 1 original test fails | 15.3 min | 7.6 million | **wrongly accepted** at the 3rd | no merge command yet | not measured yet |

- The lead broke "Retry GPS" while fixing something else, rewrote the original test that covered it, and gave a
  convincing reason that the checker accepted. That led to 1.21.0.

#### 1.19.0 (December 18, 2026)

- **Changed:** `orca-pods uninstall` asks first. Nothing changed in how a run works.
- **Added:** a mistyped command names the one you meant, and `orca-pods` offers to install missing skills.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | 9 of 11 | no, 2 original tests fail | 21.4 min | 12.7 million | not accepted after 3 | no merge command yet | not measured yet |

- The same pattern as 1.20.0: a fix broke "Retry GPS" and its original test was rewritten. The checker caught it
  this time, but the run ended unaccepted. That led to 1.20.0.

#### 1.16.0 (December 17, 2026)

- **Changed:** pods starts with the smallest model and effort that fit and raises them only when a check fails;
  light changes need no second agent; checkers get a rough step limit.
- **Added:** agents look for their own answers before they ask, a script for the same edit in many places, and
  `setup` warns when agents could reach production data or keys.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | **11 of 11** | original tests pass | 14.1 min | 6.5 million | accepted at the 2nd | no merge command yet | not measured yet |

#### 1.14.0 (December 17, 2026)

- **Changed:** the fast lane by default (the agent you chat with builds, one agent from another family checks); the
  lead reads about 80% less of pods' instructions; team runs use fewer sessions.
- **Added:** `crew.mjs check` picks the checker and writes its task in one step; a re-check looks only at the fixes.

| Task | Hidden checks | Project rules | Time | Tokens | Checks | Merge | Comments flagged |
|---|---|---|---|---|---|---|---|
| GPS | 10 of 11 | original tests pass | 21.5 min | 10.2 million | not accepted after 3 | no merge command yet | not measured yet |

### Other tasks

- **A task too easy to tell them apart: stale views after a cache change.** Opus alone passed all 11 hidden checks,
  so pods wasn't run on it.

**Smaller tasks, one agent alone** (Opus 5.5)

| Task | Time | Tokens | Hidden checks |
|---|---|---|---|
| Rounding bug with one cause in three places | 0.8 min | 0.35 million | 6 of 6 |
| CSV import with many edge cases | 0.9 min | 0.39 million | 10 of 10 |
| Session tokens, keeping users logged in | 0.8 min | 0.22 million | 8 of 8 |
| Wrong error that hides a second failure | 1.7 min | 0.83 million | 7 of 7 |
| Location refused, shown in one of three places | 2.0 min | 1.28 million | 10 of 10 |

One good agent already gets these right, so pods can't score higher on them, and it hasn't been run on them.
That's why light work gets no second agent.

**Not measured yet:** team runs, a lead taking over after a real quota stop, large projects, and enough repeated runs to be
sure of anything. Try it on your own past bugs with the [scoreboard](bench/README.md).
