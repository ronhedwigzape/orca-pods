# Agent instructions for orca-pods

## Branches: merge when done, then delete

The owner wants the branch list to hold only `master` and work still in progress.

- **Merge a branch as soon as it is done, without asking.** Done means the work is complete, committed and pushed, and this project's checks pass on it. Run `git merge --no-ff <branch>` on `master`, then push. Never force-push `master`.
- **Then delete it, here and on GitHub**: `git branch -d <branch>` and `git push origin --delete <branch>`. Remove its worktree first if it has one.
- **Check before deleting**: after `git fetch --prune`, `git log origin/master..<branch>` must print nothing. If it prints commits, the branch is not merged, so keep it. Never use `git branch -D`.
- **Keep a branch that is unfinished, failing, in use by another agent, or not known to be done.** Name it in your report with the reason.
- **Before you report**, run `git branch -a` and clear what is done.
