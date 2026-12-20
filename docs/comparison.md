# How it compares, and its limits

[← Back to the README](../README.md)

## How it compares

The most used projects in this space, as of December 20, 2026. Stars are from GitHub. Each ✅ is something
that project's own README describes; – means its README doesn't describe it, not that it can't be done.

| Project | Stars | What it is | Runs other packs' skills | Another model checks the work | Separate agents work in parallel | Goes on after a quota limit | Published benchmark |
|---|---|---|---|---|---|---|---|
| [mattpocock/skills](https://github.com/mattpocock/skills) | 353K | single skills for real engineering | – | – | – | – | – |
| [obra/superpowers](https://github.com/obra/superpowers) | 341K | a full method: brainstorm, plan, TDD, review | – | – | subagents in one session | – | – |
| [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 166K | design knowledge for UI work | – | – | – | – | – |
| [garrytan/gstack](https://github.com/garrytan/gstack) | 145K | roles as slash commands: review, QA, ship | – | – | – | – | ✅ review panel: 78.9% of planted bugs vs 42.2% |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 126K | skills for each stage of the lifecycle | – | – (fresh-context review) | – | – | – |
| [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | 57K | an agile method with personas | – | – | – | – | – |
| [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) | 41K | teams of agents for Claude Code | – | – | ✅ with Codex and Gemini | ✅ waits for the reset | – |
| [compound-engineering](https://github.com/EveryInc/compound-engineering-plugin) | 27K | plan, work, review, and keep the lessons | – | ✅ optional cross-model work | – | – | – |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack) (Lauren Tan) | 27K, for the cursor/plugins repo it lives in | principles and playbooks, routed by `/poteto-mode` | its own skills | – | – | – (resume by hand) | – |
| **Orca Pods** | new | conducts all of the above, in Orca | ✅ any installed pack | ✅ always, from another family | ✅ Orca workers, any agent | ✅ the next agent goes on; a new lead takes over | ✅ [hidden checks](benchmarks.md), losses included |

**What this means:**

- **Pods doesn't replace these; it runs them.** Install the packs you like. Pods picks from them for each
  step, and a checker from another model family judges the result. The others mostly route only their own
  skills, and most run on one model.
- **Where pods is ahead:** an independent checker on every change above light, a hand-off to the next agent
  when one runs out, a lead that takes over by itself, and benchmarks that also report where pods loses.
- **Where pods is behind:** it needs Orca, few people use it yet, and in [our benchmarks](benchmarks.md) one
  good agent alone is still faster and cheaper on small tasks. gstack has a published benchmark with a bigger
  measured win.

## Limitations

- Orca's orchestration is still evolving. Pods takes every command from Orca's
  version-matched guide, but if Orca changes how orchestration *works*, the pods flow needs re-checking.
- A second opinion costs time and tokens: 2 to 3 times those of one agent in the [benchmarks](benchmarks.md). Team
  runs cost more.
- Checks are only as good as your test suite. Verifiers add tests where they're missing,
  but a real suite makes the setup far stronger.
- Pods pays back only on super complex work. In the [benchmarks](benchmarks.md), one good agent alone passed every task
  that stays in one area, and on the one pods also ran (GPS) it was faster and cheaper than every pods run; pods scored higher only on a rule that had to hold across 23 modules
  (6 of 10 runs passed, against 0 of 2 alone). That is why it now runs only for super complex work.
- Role preferences are sensible defaults, not benchmark results. Tune them with your own reports.
