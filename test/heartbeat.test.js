const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {once} = require('node:events');
const http = require('node:http');
const {Duplex} = require('node:stream');
const {test} = require('node:test');

const {listenForHeartbeats} = require('../src/services/heartbeat-listener');
const {createHeartbeatSampler} = require('../src/services/heartbeat-sampler');

const authorization = 'Bearer synthetic_token-01';
const authDigest = createHash('sha256').update(authorization).digest();
const boundary = Date.UTC(2026, 0, 15, 12, 0, 55);

// Let Node parse the wire headers without a network socket.
async function request(server, {method = 'POST', path = '/v1/heartbeat',
    headers = [`Authorization: ${authorization}`], body = ''} = {}) {
    let response = '';
    const socket = new Duplex({
        read() {},
        write(chunk, encoding, done) {
            response += chunk.toString();
            done();
        }
    });
    const closed = once(socket, 'close');
    server.emit('connection', socket);
    socket.push([
        `${method} ${path} HTTP/1.1`, 'Host: watcher.test', 'Connection: close',
        ...headers, `Content-Length: ${body.length}`, '', body,
    ].join('\r\n'));
    socket.push(null);
    await closed;
    return response;
}

test('Heartbeat HTTP contract logs endpoint responses and accepts only after activation', async (t) => {
    let server;
    const debug = t.mock.method(console, 'debug', () => {});
    t.mock.method(http.Server.prototype, 'listen', function (port, host) {
        assert.equal(port, 3033);
        assert.equal(host, '0.0.0.0');
        server = this;
        process.nextTick(() => this.emit('listening'));
        return this;
    });
    const listener = await listenForHeartbeats(authDigest);

    async function requestWithExpectedLog(expectedLog, options) {
        const before = debug.mock.callCount();
        const response = await request(server, options);
        assert.deepEqual(debug.mock.calls.slice(before).map(({arguments: args}) => args),
            expectedLog === undefined ? [] : [[expectedLog]]);
        return response;
    }

    assert.match(await requestWithExpectedLog('POST /v1/heartbeat 503'), /^HTTP\/1\.1 503 /);
    const record = t.mock.fn();
    listener.activate(record);
    assert.match(await requestWithExpectedLog(undefined, {path: '/missing', method: 'GET'}), /^HTTP\/1\.1 404 /);
    const otherMethod = await requestWithExpectedLog('GET /v1/heartbeat 405', {method: 'GET', headers: []});
    assert.match(otherMethod, /^HTTP\/1\.1 405 /);
    assert.match(otherMethod, /^Allow: POST\r$/im);

    for (const fields of [[], [authorization, authorization], ['bearer synthetic_token-01'],
        ['Bearer  synthetic_token-01'], ['Bearer\tsynthetic_token-01'], ['Bearer'],
        ['Bearer synthetic_token-01='], ['Bearer synthetic/token+01'], ['Bearer other'],
        [`${authorization}, ${authorization}`]]) {
        const response = await requestWithExpectedLog('POST /v1/heartbeat 401', {
            headers: fields.map((field) => `Authorization: ${field}`),
        });
        assert.match(response, /^HTTP\/1\.1 401 /);
        assert.match(response, /^WWW-Authenticate: Bearer\r$/im);
    }

    const authHeader = `Authorization: ${authorization}`;
    const lateDuplicate = await requestWithExpectedLog('POST /v1/heartbeat 401', {
        headers: [authHeader, ...Array(2000).fill('X: v'), authHeader],
    });
    assert.match(lateDuplicate, /^HTTP\/1\.1 401 /);
    assert.match(lateDuplicate, /^WWW-Authenticate: Bearer\r$/im);
    assert.equal(record.mock.callCount(), 0);

    const success = await requestWithExpectedLog('POST /v1/heartbeat 204', {
        path: '/v1/heartbeat?time=0', body: '{"time":0}',
    });
    assert.match(success, /^HTTP\/1\.1 204 /);
    assert.equal(success.split('\r\n\r\n')[1], '');
    assert.deepEqual(record.mock.calls.map(({arguments: args}) => args), [[]]);

    listener.activate();
    const diagnostic = await requestWithExpectedLog('POST /v1/heartbeat 200');
    assert.match(diagnostic, /^HTTP\/1\.1 200 /);
    assert.match(diagnostic.slice(diagnostic.indexOf('\r\n\r\n') + 4), /^(?:0\r\n\r\n)?$/);
    assert.equal(record.mock.callCount(), 1);
});

test('Heartbeat samples only complete half-open windows and consumes each eligible boundary once', async (t) => {
    t.mock.timers.enable({apis: ['Date'], now: boundary - 20_000});
    const samples = [];
    const monitor = createHeartbeatSampler((available, date, gap) => samples.push([available, +date, gap]));
    const record = monitor.start();
    record();
    const sample = (offset, delay = 0) => {
        t.mock.timers.setTime(boundary + offset + delay);
        return monitor.sample(new Date(boundary + offset));
    };

    await sample(0); // Startup only covered part of this window.
    record(); // The only receipt in this window is exactly on its opening boundary.
    await sample(60_000, 10_000);
    await sample(60_000, 10_000);
    await sample(0, 70_000);

    t.mock.timers.setTime(boundary + 180_000);
    record(); // A newer window must stay separate from the delayed empty one.
    record();
    await sample(180_000, 10_000); // The callback at +120s was missed.
    await sample(240_000, 10_000);
    record();
    await sample(300_000, 60_000); // A window with presence still expires at the next boundary.
    await sample(360_000);

    assert.deepEqual(samples, [
        [true, boundary + 60_000, false],
        [false, boundary + 180_000, true],
        [true, boundary + 240_000, false],
        [false, boundary + 360_000, true],
    ]);
});

test('An overlapping tick is skipped and a restarted sampler starts with fresh presence', async (t) => {
    t.mock.timers.enable({apis: ['Date'], now: boundary});
    const pending = Promise.withResolvers();
    const first = t.mock.fn(() => pending.promise);
    const monitor = createHeartbeatSampler(first);
    const record = monitor.start();
    record();
    t.mock.timers.setTime(boundary + 60_000);
    const running = monitor.sample(new Date());
    try {
        t.mock.timers.setTime(boundary + 120_000);
        await monitor.sample(new Date());
        assert.equal(first.mock.callCount(), 1);
    } finally {
        pending.resolve();
        await running;
    }
    t.mock.timers.setTime(boundary + 180_000);
    await monitor.sample(new Date());
    assert.deepEqual(first.mock.calls.map(({arguments: args}) => args), [
        [true, new Date(boundary + 60_000), false],
        [false, new Date(boundary + 180_000), true],
    ]);

    t.mock.timers.setTime(boundary + 185_000);
    record();
    const afterRestart = t.mock.fn();
    const restarted = createHeartbeatSampler(afterRestart);
    restarted.start();
    t.mock.timers.setTime(boundary + 240_000);
    await restarted.sample(new Date());
    t.mock.timers.setTime(boundary + 300_000);
    await restarted.sample(new Date());
    assert.deepEqual(afterRestart.mock.calls.map(({arguments: args}) => args), [
        [false, new Date(boundary + 300_000), false],
    ]);
});
