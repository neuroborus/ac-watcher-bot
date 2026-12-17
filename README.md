### See [example](https://t.me/+Y5mFPRPLt0I2MmUy)

### Description

This is a telegram bot for monitoring and collecting statistics of power outages. <br>
It collects information by pinging home router. <br>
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

The [Oracle workflow](.github/workflows/deploy-oracle.yml) supplies `MONGO_URL`
to the container. For AWS IAM deployments, provision the chosen credential
source separately in the running container.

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