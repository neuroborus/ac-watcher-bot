---
name: test-authoring
description: Write and review focused, deterministic Power Status tests for observable regressions and distinct behavior.
---

# Test Authoring

- Name the concrete regression or observable contract the test protects. Use
  a representative case for equivalent inputs and retain distinct failure,
  concurrency and recovery cases.
- Use the smallest reliable check with `node:test` when adding automated
  coverage. Verify behavior through an entry point or the owning boundary and
  keep assertions independent of incidental implementation details.
- Use synthetic identifiers, fixed dates and isolated paths. Stub Telegram,
  MongoDB, network probes or process effects when their actual interaction is
  outside the behavior being proved.
- Control time, retries and interleavings with clocks, events or promises.
  Await completion and cleanup. Use a child process or temporary storage when
  its interaction is the contract under test.
- For lifecycle changes verify actual state across the relevant failed and
  retried operations. For graph and prediction changes choose dates against
  the intended timezone, schedule boundary or period.
- Run the focused check and any applicable existing checks. Report failures
  and interrupted runs as observed. Using live Telegram, MongoDB or a monitored
  host for validation requires authorization for the actual effects.
