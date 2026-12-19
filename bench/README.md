# Scoreboard

Does Orca Pods do better than one good agent? This measures it, with the same three tasks done
three ways:

- **plain:** one agent, the way you normally use it
- **placebo:** the same agent, plus text as long as the pods skill that doesn't help
- **pods:** the full team, in Orca

| Task | What it tests |
|---|---|
| `rounding` | a bug report that shows only one of three places with the same cause |
| `csv-import` | a feature with many edge cases |
| `session-tokens` | a security change that must keep existing users logged in |

The agents never see the hidden checks. Each result is also graded on the project's own rules:
passing tests, new tests, a changelog line and no new dependencies.

```bash
node bench/run.mjs plan
```

To compare models, give `start` another one. The model decides the agent: Claude Code for Claude, Codex for GPT,
Antigravity for Gemini. Tokens always include the input that was read again from the cache, so they can be compared.
A run in Codex or Antigravity that mentions a folder with the answer is left out, because they can't be kept from opening it.

```bash
node bench/run.mjs start --arm plain --task rounding --model gpt-6.3-astra --effort high
```

`plan` shows what would run and costs nothing. `start` uses your AI quota. Use the same `--model` for
all three ways, and at least three runs of each before you draw a conclusion. The tasks are small, so
they say little about large projects. The script doesn't count tokens for pods, because its agents run in
several apps. Add them up from each app's session logs.

Each run's `result.json` records the pods version, the Orca version, and a fingerprint of Orca's orchestration
guide (`orca skills get orchestration --full`), which pods builds on. When the guide changed since the last run,
`start` says so: check whether pods now repeats or contradicts it, before you compare the results.

## First results (December 17, 2026)

One run each with Claude Opus 5.5: plain and placebo both passed every hidden check and project rule,
in under a minute per task. So on tasks this small, pods can't do better than one agent. Use harder
tasks to learn more, for example your own. The [benchmarks page](../docs/benchmarks.md) shows the results on
harder tasks, pods included.

## Your own tasks

Past bugs that took several tries are the best tasks. Keep them in a folder outside this repo, above
all when the project is private:

```bash
node bench/run.mjs plan --tasks ~/my-bench/tasks
```

Each task is a folder with `task.json`, the code from before the fix in `repo/`, and the hidden checks
in `check/`. For `node --test` projects that is `check/hidden.test.mjs`, which finds the result in the
`REPO` environment variable. For Jest, the files in `check/` are copied over the result.

| In `task.json` | Meaning |
|---|---|
| `title`, `gravity`, `prompt` | needed; describe in the prompt everything that the hidden checks test |
| `repo` | another place for the starting code, so that tasks can share it |
| `modules` | an installed `node_modules` to copy in |
| `runner` | `node` (default) or `jest` |
| `testPattern` | which files are tests; default `^test/` |
| `commands` | more rules to check, such as `{"the types are correct": ["npx", "tsc", "--noEmit"]}` |
| `allow` | more commands the agent may run, such as `Bash(npx jest:*)` |
| `offLimits` | folders with the answer, such as the real project; a run that opens one doesn't count |
| `outdatedTests` | names of original tests that the right fix has to change |

Before you spend quota, make sure that the hidden checks fail on the old code and pass on a good fix.
Then run the plain agent, and keep the tasks that it sometimes fails.
