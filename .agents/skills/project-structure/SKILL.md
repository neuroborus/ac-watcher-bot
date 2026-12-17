---
name: project-structure
description: Place and review source, configuration, tests and operational files using the Power Status ownership map.
---

# Project Structure

Read the [repository map](../../../AGENTS.md#repository-map) before adding or
moving files. Trace how callers reach the changed behavior before changing its
location or imports.

## Choose the owner

- Keep application startup in `src/index.js` and cron coordination with the
  worker. Keep the low-level ICMP probe in the ping service.
- Keep environment-derived defaults in `src/configs/`, Telegram API and command
  behavior in `src/services/telegram/`, MongoDB schemas in `src/mongo.js`, and
  database queries in `src/services/mongo.service.js`.
- Keep interval construction, prediction and rendering within
  `src/services/history/`. Keep Vega and Sharp rendering in the graph child
  process so their rendering allocations stay out of the parent process.
- Use the existing service entry points for their callers. Use direct imports
  within a service when its public entry point would create a cycle.
- Preserve the CommonJS application layout and target the Node.js Alpine
  runtime defined in the [Dockerfile](../../../Dockerfile).
  Use an existing module where its callers already share the contract. Extract
  a module when there is a distinct responsibility or a real shared consumer.

## Check the changed boundary

- Compare behavior through the normal entry point, including optional settings
  and data already in MongoDB. Inspect imports and configuration used at startup.
- Use [contract-review](../contract-review/SKILL.md) for external behavior or
  stored shapes and [effect-review](../effect-review/SKILL.md) when ownership
  of an external call, job, file or subprocess changes.
- For documentation placement use
  [documentation-structure](../documentation-structure/SKILL.md).
  Run the checks selected by [finalization](../finalization/SKILL.md).
