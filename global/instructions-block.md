## Orca Pods (installed by orca-pods-kit)

- **Orca's own orchestration skill owns the mechanics.** For any Orca orchestration
  work, get the current guide with `orca skills get orchestration` and follow its
  commands and worker lifecycle (worker_done, heartbeat, ask/escalation). Pods
  adds policy on top of it.
- User says "orca-pods", "pods" or names a pods mode? Use the **orca-pods** skill.
  Is your task spec headed `[ORCA-PODS] ROLE:`? Use **orca-pods-worker** together
  with Orca's lifecycle preamble.
- **As an orca-pods worker, the task spec is the approved design.** These rules take
  precedence over any skill that says to brainstorm, grill or interview first: don't
  run interactive planning skills and don't wait for local input. Use Orca's
  ask/escalation flow if something is truly unclear. Non-interactive skills (TDD,
  debugging, verification, review) are fine.
- Without skills, the minimum: stay in scope; never approve your own work; never
  weaken/skip/delete tests; report completion exactly once, even on failure, as
  Orca's preamble says; result starts `RESULT:`/`VERDICT:` and ends with `SLIPS:`.
- Always: fix root causes, not workarounds, and no comments justifying hacks. No
  tautological tests. Prove work with commands you ran (see `.pods/VERIFY.md` if present).
  When a mistake repeats, suggest a lint rule, type or test rather than another
  prose rule. One task per session.
