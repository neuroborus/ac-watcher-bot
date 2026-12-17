# Power Status

Power Status is a Telegram bot that uses router reachability to track power
outages. It can store transitions in MongoDB, estimate the next transition from
the configured schedule cycle, and generate week and month graphs. See the
[README](README.md) for user-facing behavior and commands.

## Repository map

| Path | Responsibility |
| --- | --- |
| [`src/index.js`](src/index.js) | Environment loading and service startup |
| [`src/configs/`](src/configs/) | Environment flags, recipients and scheduling defaults |
| [`worker.js`](src/services/worker.js), [`ping.service.js`](src/services/ping.service.js) | Scheduled reachability checks, transition confirmation and scheduled deliveries |
| [`src/services/telegram/`](src/services/telegram/) | Commands, chat access, notifications and Telegram API calls |
| [`src/mongo.js`](src/mongo.js), [`mongo.service.js`](src/services/mongo.service.js) | MongoDB setup, models and persistence operations |
| [`src/services/history/`](src/services/history/) | Prediction, graph data and child-process rendering |
| [`src/tools/`](src/tools/) | Time, messages, logs and local file paths |
| [`scripts/`](scripts/) | Manual maintenance scripts |
| [`Dockerfile`](Dockerfile), [Oracle workflow](.github/workflows/deploy-oracle.yml) | Node.js 24 Alpine container and deployment |

## Working in this repo

- Follow the existing CommonJS JavaScript conventions in `src/`. Keep feature
  changes at their current owners and preserve behavior at the entry points.
- Use [`.env.example`](.env.example) to inspect configuration names. Use test
  values and isolated services for local checks. `npm start` starts the bot and
  can send messages to configured Telegram recipients. The Oracle workflow
  deploys on a push to `main` or a manual dispatch.
- The package has no configured test or lint script. For runtime code, start
  with `find src -type f -name '*.js' -print0 | xargs -0 -n 1 node --check`
  and exercise changed behavior with controlled inputs. Run `node --check` on
  any modified maintenance script and use `git diff --check` for diff hygiene. See
  [finalization](.agents/skills/finalization/SKILL.md) for scope-specific checks.

## Git commits

For authorized commits, use a single Conventional Commit subject in the form
`type(scope)[!]: imperative summary`.

- Use a lowercase type from `feat`, `fix`, `refactor`, `perf`, `test`, `docs`,
  `build`, `ci`, `chore`, or `revert` and a short, required kebab-case scope.
  Reuse applicable scopes from recent history.
- Reserve `!` for breaking changes. Write an imperative summary without a
  trailing period and keep the full subject within 72 Unicode code points.
- Omit the body, footer, and authorship trailers such as `Co-authored-by`.

## Project skills

Edit skills in [`.agents/skills/`](.agents/skills/). Claude loads the same
content through `.claude/skills` and reads this guide via `CLAUDE.md`.

| When | Skill |
| --- | --- |
| Place code, configuration or test coverage | [project-structure](.agents/skills/project-structure/SKILL.md) |
| Review changes to commands, configuration or stored data contracts | [contract-review](.agents/skills/contract-review/SKILL.md) |
| Review side effects, retries, concurrency or cleanup | [effect-review](.agents/skills/effect-review/SKILL.md) |
| Add or review a test | [test-authoring](.agents/skills/test-authoring/SKILL.md) |
| Add, move or split maintained Markdown | [documentation-structure](.agents/skills/documentation-structure/SKILL.md) |
| Edit instructions for agents | [instruction-authoring](.agents/skills/instruction-authoring/SKILL.md) |
| Add or update a skill | [skill-authoring](.agents/skills/skill-authoring/SKILL.md) |
| Complete work requested with subagent quality control | [subagent-quality-loop](.agents/skills/subagent-quality-loop/SKILL.md) |
| Verify the resulting change and hand it off | [finalization](.agents/skills/finalization/SKILL.md) |
