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

`plan` shows what would run and costs nothing. `start` uses your AI quota. Use the same `--model` for
all three ways, and at least three runs of each before you draw a conclusion. The tasks are small, so
they say little about large projects. Tokens aren't measured for pods, because its agents run in
several apps; compare the minutes and the number of sessions instead.
