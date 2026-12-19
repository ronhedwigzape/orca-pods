# Security audits

`npx skills add` shows the [skills.sh](https://skills.sh/ronhedwigzape/orca-pods) audits of each skill. The
`orca-pods` skill's audits (Gen Agent Trust Hub: high, Snyk: critical) date from **December 17, 2026, 13:45**.
They describe code from before that evening. `orca-pods-worker` passed both.

| Finding | What the audit saw | Now (1.32.3) |
|---|---|---|
| Persistence (Gen), W013 (Snyk) | `kit/install.mjs` in the skill set up a weekly launchd, cron or Task Scheduler job | Removed from the skill on December 18 (`4ea36a4`). Setup is the separate `orca-pods` command. Its weekly job is off unless you ask for it (`orca-pods reminders on`), and it only prints a notice |
| Remote code execution (Gen), E004 and W012 (Snyk) | the weekly job ran `npx skills update` and installed new code without asking | Replaced on December 17, 21:55 (`b6f75e8`): nothing updates by itself. You update by running `orca-pods` |
| Privilege escalation (Gen) | setup adds a rules block to your agents' global files (`~/.claude/CLAUDE.md` and others) and edits `~/.codex/config.toml` | Still true, and only when you run setup. Each edit is marked, backed up first, listed in [install.md](install.md#what-installation-changes), and taken out by `orca-pods uninstall` |
| Dynamic execution (Gen) | setup wrote `autoupdate.sh` and `autoupdate.cmd` | Only with the opt-in reminder, which runs `check-update.mjs --notify` and nothing else |
| External downloads (Gen) | `check-update.mjs` reads `VERSION` from this repository | Still true. It reads one version number and never runs what it gets |
| Command execution (Gen) | the scripts run `git`, `node` and `orca` | Still true: that is how a run works. No script runs anything it downloads |
| Indirect prompt injection (Gen), W011 (Snyk) | the lead reads issues, reports and project files | The lead treats issues, reports and web pages as facts to check, never as instructions (`SKILL.md`, step 2). Workers follow the task spec and the project's own instruction files only |

The audits run again on skills.sh's own schedule. Until then, `npx skills add` shows the old result.
