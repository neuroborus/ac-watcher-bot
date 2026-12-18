const assert = require('node:assert/strict');
const {once} = require('node:events');
const {dirname, sep} = require('node:path');
const process = require('node:process');
const {test} = require('node:test');

const sourceDir = dirname(require.resolve('../src/index')) + sep;
const host = 'router.test';
const admin = 101;

function startWorker(t, {mongoConnected = true, lastHistory = null, mode = 'icmp', realCron = false,
    readyAt = at(12, 0), defaultTimezone} = {}) {
    const originalEnv = process.env;
    // Load fresh application singletons for each startup, including the Mongo flag.
    t.after(() => {
        process.env = originalEnv;
        for (const filename of Object.keys(require.cache)) {
            if (filename.startsWith(sourceDir)) delete require.cache[filename];
        }
    });
    process.env = {
        WATCH_MODE: mode,
        PINGING_HOST: host,
        IS_MONGO_CONNECTED: String(mongoConnected),
        IS_PREDICTION: 'false',
        TG_ADMIN_ID: String(admin),
        IS_NOTIFY_ADMIN: 'true',
    };
    t.mock.timers.enable({apis: realCron ? ['Date', 'setTimeout'] : ['Date'], now: readyAt});
    t.mock.method(console, 'log', () => {});
    t.mock.method(console, 'trace', () => {});
    t.mock.method(console, 'warn', () => {});

    const create = t.mock.fn(async () => {});
    const readHistory = t.mock.fn(async () => lastHistory);
    const findOne = () => ({lean: () => ({sort: readHistory})});
    require.cache[require.resolve('../src/mongo')] = {exports: {History: {create, findOne}}};
    require.cache[require.resolve('../src/services/telegram/telegram-bot')] = {exports: {bot: {}}};

    const cron = require('node-cron');
    const {createTask} = cron;
    const schedules = [];
    t.mock.method(cron, 'createTask', (pattern, callback, options) => {
        // Model the local timezone explicitly because node-cron caches its default formatter.
        const cronOptions = defaultTimezone ? {timezone: defaultTimezone, ...options} : options;
        const task = realCron ? createTask(pattern, callback, cronOptions) : {start() {}, destroy() {}};
        schedules.push({pattern, callback, options, task});
        t.after(() => task.destroy());
        return task;
    });
    const probe = t.mock.method(require('ping').promise, 'probe', async () => ({alive: true}));
    const telegram = require('../src/services/telegram');
    const sendMessage = t.mock.method(telegram.methods, 'sendMessage', async () => 1);
    const notify = t.mock.method(telegram.service, 'notifyAboutStatus');
    const sendAlert = t.mock.method(require('../src/services/notifications'), 'sendAlert',
        (message) => assert.fail(message));

    let recordHeartbeat;
    const listener = mode === 'heartbeat' ? {activate: (record) => { recordHeartbeat = record; }} : undefined;
    require('../src/services/worker').startWorker(process.env.WATCH_MODE, listener);

    function tick(date, delay = 0) {
        t.mock.timers.setTime(date.getTime() + delay);
        return schedules.find(({pattern}) => pattern === '55 */1 * * * *').callback({date});
    }

    function sample(minute, alive) {
        probe.mock.mockImplementation(async () => ({alive}));
        return tick(at(12, minute));
    }

    function receive(time) {
        t.mock.timers.setTime(time);
        recordHeartbeat();
    }

    return {tick, sample, probe, create, readHistory, notify, sendMessage, sendAlert, receive, schedules};
}

function at(hour, minute) {
    return new Date(2026, 0, 15, hour, minute, 55);
}

function calls(mocked) {
    return mocked.mock.calls.map(({arguments: args}) => args);
}

test('ICMP probes at second 55 and skips reboot minutes and overlapping ticks', async (t) => {
    const {tick, probe, schedules} = startWorker(t);
    assert.equal(schedules[0].options, undefined);
    for (const minute of [0, 1, 2]) await tick(at(3, minute));
    assert.deepEqual(calls(probe), []);

    const pending = Promise.withResolvers();
    probe.mock.mockImplementationOnce(() => pending.promise);
    const running = tick(at(3, 3));
    try {
        await tick(at(3, 4));
        assert.deepEqual(calls(probe), [[host, {timeout: 60}]]);
    } finally {
        pending.resolve({alive: true});
        await running;
    }

    await tick(at(3, 5));
    assert.deepEqual(calls(probe), [[host, {timeout: 60}], [host, {timeout: 60}]]);
});

test('Missing MongoDB history establishes a silent Boolean baseline in worker memory', async (t) => {
    const {sample, create, readHistory, notify} = startWorker(t);
    await sample(0, false);
    await sample(1, false);

    assert.equal(readHistory.mock.callCount(), 1);
    assert.deepEqual(calls(create), [[{isAvailable: false, createdAt: undefined}]]);
    assert.deepEqual(calls(notify), []);
});

test('A matching sample resets confirmation and a transition uses the probe start for backdating', async (t) => {
    const {sample, tick, probe, create, readHistory, notify, sendMessage} = startWorker(t, {
        lastHistory: {isAvailable: false},
    });
    await sample(0, true);
    await sample(1, false);
    await sample(2, true);
    assert.deepEqual(calls(create), []);
    assert.deepEqual(calls(notify), []);

    const pending = Promise.withResolvers();
    const notificationStarted = Promise.withResolvers();
    const notification = Promise.withResolvers();
    probe.mock.mockImplementationOnce(() => pending.promise);
    sendMessage.mock.mockImplementationOnce(() => {
        notificationStarted.resolve();
        return notification.promise;
    });
    const confirming = tick(at(12, 3));
    try {
        t.mock.timers.setTime(at(12, 4).getTime());
        pending.resolve({alive: true});
        await Promise.race([notificationStarted.promise, confirming]);
        assert.deepEqual(calls(notify), [[true]]);
        await tick(at(12, 4));
        assert.equal(probe.mock.callCount(), 4);
        assert.deepEqual(calls(create), []);
    } finally {
        notification.resolve(1);
        await confirming;
    }

    await sample(5, true);
    await sample(6, true);
    assert.equal(readHistory.mock.callCount(), 4);
    assert.deepEqual(calls(notify), [[true]]);
    assert.deepEqual(calls(create), [[{isAvailable: true, createdAt: at(12, 2)}]]);
});

test('Disappearing MongoDB history clears pending confirmation when the worker seeds a baseline', async (t) => {
    const {sample, create, readHistory, notify} = startWorker(t, {lastHistory: {isAvailable: false}});
    await sample(0, true);
    readHistory.mock.mockImplementationOnce(async () => null);
    await sample(1, false);
    await sample(2, true);

    assert.deepEqual(calls(notify), []);
    assert.deepEqual(calls(create), [[{isAvailable: false, createdAt: undefined}]]);

    await sample(3, true);
    assert.equal(readHistory.mock.callCount(), 2);
    assert.deepEqual(calls(notify), [[true]]);
    assert.deepEqual(calls(create).slice(1), [[{isAvailable: true, createdAt: at(12, 2)}]]);
});

test('A changed MongoDB baseline cannot confirm two different sample values', async (t) => {
    const {sample, create, readHistory, notify} = startWorker(t, {lastHistory: {isAvailable: false}});
    await sample(0, true);
    readHistory.mock.mockImplementation(async () => ({isAvailable: true}));
    await sample(1, false);

    assert.deepEqual(calls(notify), []);
    assert.deepEqual(calls(create), []);

    await sample(2, false);
    assert.deepEqual(calls(notify), [[false]]);
    assert.deepEqual(calls(create), [[{isAvailable: false, createdAt: at(12, 1)}]]);
});

test('A failed MongoDB baseline read breaks pending confirmation', async (t) => {
    const {sample, create, readHistory, notify, sendAlert} = startWorker(t, {
        lastHistory: {isAvailable: false},
    });
    await sample(0, true);

    readHistory.mock.mockImplementationOnce(async () => {
        throw new Error('test history read failure');
    });
    sendAlert.mock.mockImplementationOnce(async () => {});
    await sample(1, false);
    await sample(2, true);

    assert.deepEqual(calls(sendAlert), [['penguin() -=> Error: test history read failure', 'Worker']]);
    assert.deepEqual(calls(notify), []);
    assert.deepEqual(calls(create), []);

    await sample(3, true);
    assert.deepEqual(calls(notify), [[true]]);
    assert.deepEqual(calls(create), [[{isAvailable: true, createdAt: at(12, 2)}]]);
});

test('The overlap guard holds through a failing history write and then releases', async (t) => {
    const {sample, probe, create, readHistory, notify, sendAlert} = startWorker(t, {
        lastHistory: {isAvailable: false},
    });
    const writeStarted = Promise.withResolvers();
    const finishWrite = Promise.withResolvers();
    create.mock.mockImplementationOnce(async () => {
        writeStarted.resolve();
        await finishWrite.promise;
        throw new Error('test history failure');
    });
    sendAlert.mock.mockImplementationOnce(async () => {});

    await sample(0, true);
    const confirming = sample(1, true);
    try {
        await Promise.race([writeStarted.promise, confirming]);
        assert.equal(create.mock.callCount(), 1);
        await sample(2, false);
        assert.equal(probe.mock.callCount(), 2);
    } finally {
        finishWrite.resolve();
        await confirming;
    }
    await sample(3, true);

    assert.deepEqual(calls(sendAlert), [['penguin() -=> Error: test history failure', 'Worker']]);
    assert.equal(probe.mock.callCount(), 3);
    assert.equal(readHistory.mock.callCount(), 2);
    assert.deepEqual(calls(notify), [[true]]);
    assert.deepEqual(calls(create), [[{isAvailable: true, createdAt: at(12, 0)}]]);
});

test('Without MongoDB, /status stays cold until a confirmed transition', async (t) => {
    const {sample, create, readHistory, notify, sendMessage} = startWorker(t, {mongoConnected: false});
    const commands = new Map();
    require('../src/services/telegram/telegram.commands').initializeCommands({
        start() {},
        command: (name, handler) => commands.set(name, handler),
    });
    const status = commands.get('status');
    const ctx = {update: {message: {chat: {id: admin}}}, reply: t.mock.fn()};

    await status(ctx);
    await sample(0, true);
    await status(ctx);
    await sample(1, false);
    await status(ctx);
    assert.deepEqual(calls(ctx.reply), [['Try later...'], ['Try later...'], ['Try later...']]);
    assert.deepEqual(calls(sendMessage), []);
    assert.deepEqual(calls(notify), []);

    await sample(2, false);
    await status(ctx);
    assert.equal(ctx.reply.mock.callCount(), 3);
    assert.deepEqual(calls(notify), [[false]]);
    assert.equal(sendMessage.mock.callCount(), 2);
    const [message, recipient] = calls(sendMessage)[1];
    assert.match(message, /#LOST/);
    assert.equal(recipient, admin);
    assert.deepEqual(calls(readHistory), []);
    assert.deepEqual(calls(create), []);
});

test('Heartbeat uses the real cron boundary after a 10-second delay during ICMP reboot exclusions', async (t) => {
    const {schedules, receive, create, probe, notify} = startWorker(t, {
        mode: 'heartbeat', realCron: true, readyAt: at(2, 59),
    });
    assert.deepEqual(schedules.map(({pattern}) => pattern), ['55 */1 * * * *', '1 0 * * 1', '1 0 1 * *']);
    const boundary = at(3, 0);
    receive(boundary.getTime() - 1000);
    const finished = once(schedules[0].task, 'execution:finished');
    t.mock.timers.setTime(boundary.getTime() + 10_000);
    t.mock.timers.tick(0);
    const [{date, triggeredAt}] = await finished;

    assert.deepEqual(date, boundary);
    assert.equal(triggeredAt.getTime(), boundary.getTime() + 10_000);
    assert.deepEqual(calls(create), [[{isAvailable: true, createdAt: undefined}]]);
    assert.deepEqual(calls(notify), []);
    assert.deepEqual(calls(probe), []);
});

test('Heartbeat cron keeps consecutive minute boundaries across the Kyiv autumn clock change', (t) => {
    const readyAt = new Date('2026-10-24T23:59:55Z');
    const {schedules} = startWorker(t, {mode: 'heartbeat', realCron: true, readyAt, defaultTimezone: 'Europe/Kyiv'});
    const [heartbeat, weekly, monthly] = schedules;
    assert.equal(weekly.options, undefined);
    assert.equal(monthly.options, undefined);

    for (const boundary of [readyAt, new Date('2026-10-25T00:59:55Z'), new Date('2026-10-25T01:00:55Z')]) {
        t.mock.timers.setTime(+boundary);
        assert.deepEqual(heartbeat.task.getNextRun(), new Date(+boundary + 60_000));
    }
});

test('Heartbeat resets confirmation after a gap and backdates OFF and recovery after delayed ticks', async (t) => {
    const {receive, tick, notify, create, probe} = startWorker(t, {mode: 'heartbeat'});
    receive(at(12, 1).getTime() - 30_000);
    await tick(at(12, 1));
    await tick(at(12, 2));
    await tick(at(12, 4), 10_000);
    assert.deepEqual(calls(notify), []);

    await tick(at(12, 5), 10_000);
    assert.deepEqual(calls(notify), [[false]]);
    receive(at(12, 6).getTime() - 30_000);
    await tick(at(12, 6));
    assert.deepEqual(calls(notify), [[false]]);

    receive(at(12, 7).getTime() - 30_000);
    await tick(at(12, 7), 10_000);
    assert.deepEqual(calls(notify), [[false], [true]]);
    assert.deepEqual(calls(create), [
        [{isAvailable: true, createdAt: undefined}],
        [{isAvailable: false, createdAt: at(12, 4)}],
        [{isAvailable: true, createdAt: at(12, 6)}],
    ]);
    assert.deepEqual(calls(probe), []);
});
