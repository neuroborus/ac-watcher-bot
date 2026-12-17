---
name: effect-review
description: Review Power Status effects and ownership when changing Telegram delivery, MongoDB writes, scheduled jobs, graph files, subprocesses or deployment.
---

# Effect Review

Identify the operation, its callers, the owner of the effect and the state that
must remain consistent. Trace the real path from preparation through cleanup.
Review stays within the task's existing permissions.

1. **Preparation.** Check when configuration is used, state is read, and files,
   database clients or child processes are created. Identify what starts even
   when a feature is disabled.
2. **Invocation.** Compare logical events with actual effects. Check who owns
   the operation when cron ticks, user requests or retries overlap. Follow any
   synchronization from acquisition through release.
3. **Observation.** Identify the evidence of completed sends, persisted
   transitions or generated files. Follow partial failures through the
   resulting state and diagnostics.
4. **Recovery.** Trace retries, timeouts and process restarts. Determine which
   effects may have landed before the error and how that evidence is used
   before another attempt. Look for lost transitions, duplicate sends and
   stale pinned messages when those outcomes fit the operation.
5. **Cleanup.** Check all exits and identify the exact owned file, message or
   process being cleaned up. Verify cleanup preserves concurrent or previously
   valid results and leaves recoverable state after an interruption.

Validate observable before-and-after state with test credentials, isolated
files or injected effects. Use controlled interleavings to distinguish a race
from an ordinary failure. Record the operation, owner, evidence, impact and
correction for material mismatches and identify any live behavior left
unverified.
