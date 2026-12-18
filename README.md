### See [example](https://t.me/+Y5mFPRPLt0I2MmUy)

### Description

This is a telegram bot for monitoring and collecting statistics of power outages. <br>
It collects information from authenticated heartbeats or by pinging a home router. <br>
Allows to collect and visualise statistics, forecast future `reinstatement`/`outages`. <br>
Provides ability to set up notifications about it in different ways.

* Most features are available without database connection.

![](./docs/august.jpg)
![](./docs/week.jpg)

## Runtime requirements

- Use Node.js 24 or later for local runs. The Docker image uses Node.js 24 Alpine.
- If `IS_MONGO_CONNECTED=true`, use a MongoDB server supported by Mongoose 9.
  Its compatibility matrix lists MongoDB 6.x through 9.x. The underlying
  MongoDB driver requires server 4.4 or newer. [Mongoose compatibility](https://mongoosejs.com/docs/compatibility.html) · [MongoDB driver server support](https://www.mongodb.com/docs/drivers/node/current/reference/upgrade/#version-76-server-release-support-changes)

### MongoDB Atlas with AWS IAM

If `MONGO_URL` contains inline AWS credentials, move them to an AWS SDK
credential source available to the running bot before upgrading. For example,
provide `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` in the process environment,
plus `AWS_SESSION_TOKEN` when using temporary credentials. Set
`authMechanism=MONGODB-AWS` in `MONGO_URL` and omit the AWS username, password,
and session token from the URI. [MongoDB driver upgrade guide](https://www.mongodb.com/docs/drivers/node/current/reference/upgrade/#version-70-breaking-changes) · [AWS IAM authentication](https://www.mongodb.com/docs/drivers/node/current/security/authentication/aws-iam/)

The [Oracle workflow](.github/workflows/deploy-oracle-trigger.yml) supplies `MONGO_URL`
to the container. For AWS IAM deployments, provision the chosen credential
source separately in the running container.

## Monitoring modes

`WATCH_MODE=heartbeat` is the default when `WATCH_MODE` is unset or empty.
It requires `HEARTBEAT_AUTH_SHA256`, the 64-character lowercase hex SHA-256
digest of the full `Authorization` header value. Configure one heartbeat
client to send `POST /v1/heartbeat` over HTTPS every 30 seconds with
`Authorization: Bearer <token>`. Generate the token and digest locally in a
private terminal, then put the token in the client's protected configuration
and the digest in the server's runtime configuration.

```sh
node - <<'NODE'
const {createHash, randomBytes} = require('node:crypto');
const token = randomBytes(32).toString('base64url');
const digest = createHash('sha256').update(`Bearer ${token}`, 'utf8').digest('hex');
console.log(`Client token: ${token}`);
console.log(`HEARTBEAT_AUTH_SHA256: ${digest}`);
NODE
```

In heartbeat mode, a successful request returns an empty `204`. The bot
samples presence in complete one-minute windows ending at second 55 UTC and
confirms a change after two consecutive contrary samples. A receipt belongs
to the window in which the server accepts it. Missing heartbeats can
indicate power loss, a stopped client, or a network failure.

`WATCH_MODE=icmp` requires a nonblank `PINGING_HOST`. An unset or empty digest
keeps ping-only operation. Supplying the digest also enables the heartbeat
endpoint for diagnostics. Success returns an empty `200` and leaves status
and history untouched. The ICMP probe continues to supply availability.

In both modes, the application writes a DEBUG record for each request to the
heartbeat endpoint, with the method, fixed path, and HTTP response status.

### Oracle rollout

Before upgrading an installation that should keep outbound ICMP, set the
GitHub Actions variable `WATCH_MODE` to `icmp`. Set the
`HEARTBEAT_AUTH_SHA256` Actions secret whenever the listener is enabled.
Leave it unset or empty for ping-only operation. The Oracle workflow passes
both values at container startup and publishes port `3033` only on host
loopback (`127.0.0.1:3033`).

Use the existing host HTTPS proxy or provision one before rollout. Verify
that remote clients reach the endpoint over HTTPS through the proxy and
cannot reach the plaintext backend directly. The proxy must forward
Authorization unchanged and reject duplicate Authorization fields or preserve
them so the bot can reject them.

To validate traffic before switching modes, keep `WATCH_MODE=icmp`, set the
digest secret, and check the application's DEBUG records for
`POST /v1/heartbeat 200` every 30 seconds. After switching to
`WATCH_MODE=heartbeat`, check for `POST /v1/heartbeat 204` at the same
interval and verify presence sampling on the minute boundaries.

# Basic Features:

## Tracking power `outages` or `reinstatement`:
![](./docs/message.png)
- By personal message, in channel, in group;
- Pinned status message in a group with un-pinning previous and clearing action message;
- Prediction of future `outages` or `reinstatement` based on previous week with immediate notification `(database required)`.

## Statistics and information:
- Ability to draw an outage graph for the previous week or month at any time `(database required)`;
- Regular sending of graphs to the channel `(database required)`;
- Internal logging with the ability to retrieve any level of internal logs at any time.
  ![](./docs/graphs-message.png)

## Automatic Telegram notifications

Users listed in `TG_USERS_IDS` receive automatic private status updates and
scheduled graphs by default. Set `IS_NOTIFY_USERS=false` to turn off those
deliveries. Leaving the setting unset, empty or set to `true` keeps deliveries
enabled. Listed users can still run `/status`, graph commands, and other commands
they already have access to. Administrator deliveries follow their existing rules.

Groups listed in `TG_GROUPS_IDS` receive automatic status updates by default.
Set `IS_NOTIFY_GROUPS=false` to skip those updates and the associated deletion,
message tracking and pinning. Unset, empty and `true` keep updates enabled.
Listed groups can still request `/status` and graphs. A requested group status
still replaces the previous status message and pins the new one if configured.

Both flags opt out only on the exact lowercase value `false`. For Oracle
deployments, configure `IS_NOTIFY_USERS` and `IS_NOTIFY_GROUPS` as GitHub Actions
variables.

## Available Commands

- **/graphs**: Retrieve graphs for the last week and month.
- **/graph_week**: Retrieve the graph for the last week.
- **/graph_month**: Retrieve the graph for the last month.
- **/status**: Check the current status of the service.
- **/me**: Get user and chat information, as well as service health details.


- **/trace**: Retrieve TRACE level internal logs.
- **/debug**: Retrieve DEBUG level internal logs.
- **/info**: Retrieve INFO level internal logs.
- **/warn**: Retrieve WARN level internal logs.
- **/error**: Retrieve ERROR level internal logs.
- **/logs**: Retrieve logs of ALL levels (TRACE, DEBUG, INFO, WARN, ERROR).