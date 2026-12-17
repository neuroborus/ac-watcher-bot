---
name: documentation-structure
description: Place, move or split maintained Markdown in Power Status and verify that links, anchors and reading routes still reach their owners.
---

# Documentation Structure

## Choose the owner

- Use the [README](../../../README.md) for user-facing behavior and commands,
  [AGENTS.md](../../../AGENTS.md) for the repository map and agent instruction
  routes, and the canonical `.agents/skills/` directory for conditional
  procedures. Use links when another document needs the same information.
- Apply [instruction-authoring](../instruction-authoring/SKILL.md) to
  agent-governing text and [skill-authoring](../skill-authoring/SKILL.md) to
  skill bundles.

## Move or split content

1. Read the affected documents and their entry routes. Search for references
   to the old path and headings, including these in instructions and code.
2. Choose a coherent owner for each section and keep its meaning during a
   move. Link focused skill references from the entry point and state when
   readers need them.
3. Update affected links, anchors and consumers that load content by path.
   Keep the shared Codex and Claude skill trees pointed at the same files.
4. Inspect the resulting files and follow the changed reading routes. For a
   substantive split, record where each moved section ended up in the handoff.
5. Apply [finalization](../finalization/SKILL.md). Check any authoring line
   limits and obtain the independent review required by the task or skill.
