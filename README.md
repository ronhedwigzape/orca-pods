<div align="center">

# Orca Pods

**Built so you can prompt once, go to sleep and wake up to finished work. Orca Pods runs the development skills you already use through the whole pipeline in [Orca](https://github.com/stablyai/orca): the best skill for each step, a checker from another model family (whenever one has quota) that tries to break every change, and a run that keeps going when an agent runs out.**

[![skills.sh](https://skills.sh/b/ronhedwigzape/orca-pods)](https://skills.sh/ronhedwigzape/orca-pods)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.33.1-green.svg)](https://github.com/ronhedwigzape/orca-pods/releases)
![Node](https://img.shields.io/badge/node-%E2%89%A522.20-339933.svg)
![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey.svg)

</div>

Orca Pods is for super complex work, the kind one agent gets wrong. It runs a checked team in Orca: the skills you
already use for each step, a checker from another model family (whenever one has quota) that tries to break every change, your project's own rules and whole test
suite as the bar, and a run that keeps going when an agent runs out. Work one agent can do well stays with one agent.

## Do you need it?

**Probably not.** For anything in one module or area, a hard bug included, use one good agent alone. In our
[benchmarks](docs/benchmarks.md), one Claude Opus 5.5 agent passed every hidden check on every task that stays in
one area. On the one such task we also gave pods, it was faster and used fewer tokens than every pods run:

| Task | One Opus 5.5 agent | Orca Pods (1.21.0 to 1.33.0) |
|---|---|---|
| Five smaller tasks: a rounding bug, CSV import, session tokens, a hidden error, a refused location | **all passed**, 0.8 to 2 min, 0.2 to 1.3 million tokens | not needed, so not run |
| A hard bug in one module: GPS that goes silent (timers, retries, races) | **3 of 3 passed**, 5.2 min, 2.4 million tokens | 9 of 12 runs passed every hidden check; those took 8.9 to 21.7 min, 2.5 to 11.5 million tokens. Of the other 3, Codex ran out of quota in one, and in 2 (before 1.32.1) Claude Code's permission check stopped the lead before it built anything |
| One rule across 23 modules: private projects that must stay hidden in lists, search, exports, feeds, webhooks… | 0 of 2 passed, 6.2 min, 2.5 million tokens | **6 of 10 runs passed every hidden check, including all 3 on 1.31.0**, the version where the lead and checker must test every way data leaves the app (3 runs are too few to prove that change caused it); the 1.33.0 run missed 1 of 16. All 10 took 4.7 to 20.2 min, 1.7 to 10.3 million tokens |

**Bring the team in only when the work is super complex:** a project that has grown complex over many requests,
a rule that must hold in many places at once, or a bug whose cause runs through many modules or systems. A hard
bug in one module stays with one agent, even one touching login, payments,
data loss or releases. Pods decides this from your prompt: it does everything else solo and says so, and you can always
say "use pods" or "no pods". In [routing tests](docs/benchmarks.md#routing-test-1330-december-20-2026) on 1.32.3 and 1.33.0 without those words,
the refused location and GPS prompts stayed with one agent, and private projects brought pods in.

## How a request flows

```mermaid
flowchart TD
    A["You type what you want in an Orca chat"] --> B{"Super complex work, or you said 'use pods'?"}
    B -- "no" --> S["Solo: one agent builds it, follows AGENTS.md, runs the whole test suite"]
    B -- "yes" --> R["Read the project's AGENTS.md and the docs it links; work on a pods/ branch"]
    R --> L{"Three or more independent items, or critical?"}
    L -- "no: fast lane" --> F["The lead builds it, in scope, with the best installed skills"]
    L -- "yes: team lane" --> T["Plan, your approval, then builders work in parallel"]
    F --> C["Check: an agent from another model family, when one has quota, tries to break it, runs the whole suite, and judges the project rules, the files outside the scope and every new comment"]
    T --> C
    C -- "REVISE" --> F
    C -- "ACCEPT" --> M["crew merge: the whole suite again, then merge into main and delete the branch; never pushes"]
    C -- "still REVISE after the round limit" --> U["Stops and asks you, branch left unmerged"]
    F -. "an agent runs out of quota, or Orca restarts" .-> K["Keep going: another agent takes over"]
    K -.-> F
```

## Quick start

Run these in your normal terminal (Terminal on macOS, PowerShell on Windows, any shell on Linux), not inside an
agent chat. They are the same everywhere. You need [Orca](https://github.com/stablyai/orca) and Node.js 22.20+.

**Install**, once, one command at a time:

```bash
npx skills add ronhedwigzape/orca-pods -g -y
```

```bash
npm install -g --allow-git=root ronhedwigzape/orca-pods
```

```bash
orca-pods
```

The first adds the skills to your agents, the second adds the `orca-pods` command, and the third sets them up.
Then open your project in Orca, start a chat with Claude Opus 5.5 (or Gemini 4 Neon), and type what you want
built. Work goes in that **chat**; the `orca-pods` command only installs, checks and cleans up.

**Update**, when pods tells you there's a new version:

```bash
npm install -g --allow-git=root ronhedwigzape/orca-pods
```

```bash
orca-pods
```

The first updates the command, the second the skills and setup. Your settings are kept. If the skills CLI asks
you to confirm, answer Yes.

**Uninstall:**

```bash
orca-pods uninstall
```

```bash
npm uninstall -g orca-pods
```

The first undoes setup and removes the skills, after you confirm. The second removes the command.

Got an error? See [Typed the wrong command?](docs/install.md#typed-the-wrong-command)

## Documentation

| Page | What's in it |
|---|---|
| [Install, update and set up](docs/install.md) | supported agents, requirements, setup options, Orca settings, uninstalling, what setup changes, troubleshooting |
| [Using Orca Pods](docs/usage.md) | how to prompt, modes and lanes, what a run gives you, how it learns, your project's pipeline, configuration, other skill packs |
| [How it works](docs/how-it-works.md) | Orca's mechanics and pods' policy, the team, the rules it enforces, model and effort, what happens when an agent is missing |
| [Benchmarks](docs/benchmarks.md) | every benchmarked version: what changed, what was added, hidden checks, time, tokens, checks and merges |
| [How it compares, and its limits](docs/comparison.md) | pods next to superpowers, gstack, pstack and others; what it can't do yet |
| [Security audits](docs/security.md) | each skills.sh audit finding, and what the code does now |

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Ron Hedwig Zape

## Acknowledgments

- [Orca](https://github.com/stablyai/orca) by Stably AI, whose orchestration skill provides the mechanics pods builds on.
- Andrej Karpathy, and Lauren Tan ([pstack](https://github.com/cursor/plugins/tree/main/pstack)),
  for the working practices the skills encode.
- The [Agent Skills](https://skills.sh) ecosystem.

*Orca Pods is an independent project. It isn't affiliated with Stably AI, Orca Security,
Anthropic, OpenAI, Google, Cursor or OpenCode.*
