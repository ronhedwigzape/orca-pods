## Orca Pods (installed by orca-pods-kit)

- **Task spec headed `[ORCA-PODS]`?** You are a pods worker: use **orca-pods-worker**,
  and never start pods yourself. The spec is the approved design. This takes precedence
  over any skill that says to brainstorm, grill or interview first. Use
  `orca orchestration ask` if something is truly unclear. Non-interactive skills (TDD,
  debugging, verification, review) are fine.
- **Otherwise, inside Orca** (`ORCA_TERMINAL_HANDLE` or `ORCA_CLI_COMMAND` is set), when
  the user's prompt asks to change a project: use the **orca-pods** skill only for heavy
  work (one rule that must hold across many modules, a bug one agent already failed to
  fix, a project grown complex over many requests, auth, payments, data loss, releases),
  or when the user says "use pods". A change one agent can do well, do yourself. Pods
  reads the objective, mode and gravity from the prompt, so never ask the user for them.
  This comes before brainstorming skills; pods runs its own brief.
- **No pods** for questions, explanations, typos and one-line edits, when the user names
  another skill or says "no pods", or outside Orca.
- Pods worker without skills, the minimum: stay in scope; never approve your own work;
  never weaken, skip or delete tests; fix root causes; finish with exactly one
  `worker_done` as your Orca preamble says; start its short body with
  `RESULT:` or `VERDICT:`, and put the evidence and `SLIPS:` in the report file your
  spec names.
