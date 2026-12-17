# Contributing to Orca Pods

Thanks for helping improve Orca Pods.

## Reporting issues

Open an issue with:
- your OS, Orca version and the agent CLIs you use (`npx -y --allow-git=root ronhedwigzape/orca-pods doctor` prints all of this)
- the pods mode and prompt you ran
- what happened, and what you expected (the relevant part of `.pods/REPORT.md` or `.pods/RUN.md` helps a lot)

## Proposing changes

1. Fork the repo and create a branch.
2. Keep skill changes **small and specific**: each new rule should prevent one mistake
   you actually saw. Where possible, prefer a deterministic check (a script or lint) to new prose.
3. Don't hard-code Orca orchestration commands in the skills. They come from
   `orca skills get orchestration`, so they stay in step with Orca.
4. Run `npm test`, then test setup against a throwaway home folder before opening a pull request:

   ```bash
   node skills/orca-pods/kit/install.mjs --home /tmp/pods-test --all --dry-run
   node skills/orca-pods/kit/install.mjs --home /tmp/pods-test --all
   node skills/orca-pods/kit/install.mjs --home /tmp/pods-test --uninstall
   ```

5. If the change should make pods work better, say how you know. [`bench/`](bench/README.md) compares
   it with a plain agent.
6. Add an entry under a new version in `CHANGELOG.md`. Raising `VERSION` on `master` publishes a GitHub release with that entry.
7. Open a pull request that explains the problem and how you tested the change.

## Adding an agent

Add it to `skills/orca-pods/kit/bin/agents.mjs` (skills folder, rules file, model family) and to the
agent and role tables in `skills/orca-pods/SKILL.md`, then update the README's
*Supported agents* table.
