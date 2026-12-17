---
name: instruction-authoring
description: Write or change agent-governing instructions and skills while preserving their behavior, permissions and reading routes.
---

# Instruction Authoring

- Keep rules that change a concrete decision, permission or behavior. State a
  general obligation once with its closest owner and link to it from actual
  consumers. Keep always-loaded instructions to shared constraints and routing.
- Read the affected instructions and how they are discovered, including the
  canonical [AGENTS.md](../../../AGENTS.md) and its Claude aliases when they
  apply. Resolve links from the files that contain them.
- Compare each changed rule before and after the edit. Preserve supported
  behavior, invocation policy and permission boundaries. Describe intended
  behavior changes when they are part of the task.
- Keep examples neutral and self-contained. Describe semantic guidance as
  instructions and reserve enforcement claims for checks that actually exist.
- Check that the normal entry point or reading route delivers the intended
  instructions. A match for copied wording alone cannot establish that the rule
  will be found or applied.
- For skills follow [skill-authoring](../skill-authoring/SKILL.md). Use the
  independent review gate selected by the task for the full resulting
  instructions and the consumers they affect.
