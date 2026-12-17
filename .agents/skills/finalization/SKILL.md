---
name: finalization
description: Verify the exact Power Status change, run the checks appropriate to its scope and prepare a handoff.
---

# Finalization

1. Compare the worktree and index with the starting scope. Inspect all files
   delivered by the task, including new files and symbolic links. Preserve
   unrelated user changes.
2. Use the [repository guide](../../../AGENTS.md#working-in-this-repo) to
   select the current checks. For application changes validate syntax and use
   a focused test through the changed entry point. For agent guidance check
   relative paths, anchors, skill metadata and symlink targets. Apply
   [skill-authoring](../skill-authoring/SKILL.md) when skills change.
3. Compare affected guidance, commands, environment settings and deployment
   documentation with current behavior. Inspect the complete change for
   credentials and machine-local paths or configuration.
4. Use synthetic input and isolate side effects when a check could ping a real
   target, send Telegram messages, write MongoDB data or trigger a deployment.
   Report any live check that is needed but unavailable.
5. Run `git diff --check HEAD` for tracked changes and inspect whitespace in
   added untracked files separately. If changes are staged, run
   `git diff --cached --check` and verify the set of staged paths.
6. Correct failures attributable to this change, rerun the affected checks
   and complete any independent review required by the task. Revalidate after
   any changes to the accepted result.

Report the result, validation and any relevant limitations or baseline
failures. Include Git status when it matters to the handoff. Stage, commit,
push or deploy only with authorization for that action.
