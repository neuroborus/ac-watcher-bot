---
name: contract-review
description: Review changes to Power Status command behavior, configuration, persisted data, and graph inputs or outputs through their actual producers and consumers.
---

# Contract Review

Identify the owning module, supported inputs, existing callers and documented
behavior. Read the actual definitions and call paths before changing a command,
configuration flag, stored shape or data format.

1. Choose a representative supported flow and a rejected or missing-input flow
   when relevant. Trace both from the entry point through parsing, defaults,
   normalization and validation to the observable result.
2. Check required and optional values, including values present in existing
   deployments or records. Use the owning code and documentation to establish
   accepted forms. Preserve backward compatibility outside the requested change.
3. For Telegram commands compare registration, help and access checks with the
   actual reply or side effect. For configuration compare the config reader,
   example environment and affected deployment variables. For graph data check
   the processor, renderer input and child process result together.
4. Trace failures to the observable reply, status, log, skipped operation or
   retry. Verify that diagnostics identify the failed constraint without
   exposing tokens, connection strings or private payloads.
5. For persisted changes check existing document shapes, reads and writes,
   defaults, indexes and retention if affected. Verify what happens when the
   operation is interrupted or retried. Use
   [effect-review](../effect-review/SKILL.md) for effect ownership.

Use a focused check through the real boundary with synthetic values. Report the
checked paths, any consumer left unverified and each mismatch with its owning
module, evidence and required correction.
