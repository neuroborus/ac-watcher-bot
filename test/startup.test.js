const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {once} = require('node:events');
const {test} = require('node:test');
const {Worker} = require('node:worker_threads');

const authorization = 'Bearer synthetic_startup-token';
const digest = createHash('sha256').update(authorization).digest('hex');

function bootWithStubs() {
    const http = require('node:http');
    const {createRequire} = require('node:module');
    const {workerData} = require('node:worker_threads');
    const requireProject = createRequire(workerData);
    const cron = requireProject('node-cron');
    const {SYNTHETIC_AUTHORIZATION, BIND_FAILURE, REGISTRATION_FAILURE} = process.env;
    let server;

    function stub(module, exports) {
        require.cache[requireProject.resolve(module)] = {exports};
    }

    function requestStatus() {
        const request = {
            url: '/v1/heartbeat', method: 'POST', resume() {},
            headersDistinct: {authorization: [SYNTHETIC_AUTHORIZATION]},
        };
        server.emit('request', request, {
            writeHead(status) {
                this.statusCode = status;
                console.log(`HTTP ${status}`);
                return this;
            },
            end() {},
        });
    }

    http.Server.prototype.listen = function (port, host) {
        console.log(`Bind ${host}:${port}`);
        server = this;
        process.nextTick(() => {
            if (BIND_FAILURE) {
                this.emit('error', Object.assign(new Error('Synthetic bind failure'), {code: 'EADDRINUSE'}));
            } else {
                console.log('Listening');
                this.emit('listening');
            }
        });
        return this;
    };
    http.Server.prototype[Symbol.asyncDispose] = async function () {
        console.log('Listener closed');
    };

    stub('dotenv', {config() {}});
    stub('./src/tools/logger', {inject() {}});
    stub('./src/services/telegram', {init: {startBot: () => console.log('Telegram startup')}});
    stub('./src/services/notifications', {
        sendInfo: () => console.log('Telegram info'),
        sendAlert: () => console.log('Telegram alert'),
    });
    stub('./src/services/mongo.service', {connectToMongo() {}});
    stub('./src/services/ping.service', {getAvailability() { throw new Error('Unexpected ICMP probe'); }});
    stub('./src/services/history', {});

    let started = 0;
    cron.createTask = () => ({
        start() {
            started += 1;
            if (server) requestStatus();
            if (started === 2 && REGISTRATION_FAILURE) throw new Error('Synthetic registration failure');
            if (started === 3 && server) queueMicrotask(requestStatus);
        },
        destroy() {
            console.log('Task destroyed');
        },
    });

    requireProject('./src/index');
}

async function boot(settings) {
    const worker = new Worker(`(${bootWithStubs})()`, {
        eval: true,
        workerData: require.resolve('../package.json'),
        env: {SYNTHETIC_AUTHORIZATION: authorization, ...settings},
        stdout: true,
        stderr: true,
    });
    const [[status], stdout, stderr] = await Promise.all([
        once(worker, 'exit'),
        Array.fromAsync(worker.stdout.setEncoding('utf8')),
        Array.fromAsync(worker.stderr.setEncoding('utf8')),
    ]);
    return {status, stdout: stdout.join(''), stderr: stderr.join('')};
}

test('Invalid watcher settings exit nonzero before binds or Telegram effects', async () => {
    for (const [settings, invalid] of [
        [{WATCH_MODE: 'synthetic-invalid-mode', HEARTBEAT_AUTH_SHA256: digest}, 'WATCH_MODE'],
        [{WATCH_MODE: 'icmp', PINGING_HOST: ' \t '}, 'PINGING_HOST'],
        [{WATCH_MODE: ''}, 'HEARTBEAT_AUTH_SHA256'],
        [{HEARTBEAT_AUTH_SHA256: digest.toUpperCase()}, 'HEARTBEAT_AUTH_SHA256'],
        [{WATCH_MODE: 'icmp', PINGING_HOST: 'router.test', HEARTBEAT_AUTH_SHA256: `${digest}\n`},
            'HEARTBEAT_AUTH_SHA256'],
    ]) {
        assert.deepEqual(await boot(settings), {status: 1, stdout: '', stderr: `Invalid ${invalid}\n`});
    }
});

test('A bind failure reports the port and exits nonzero before Telegram startup or alerts', async () => {
    const {status, stdout, stderr} = await boot({HEARTBEAT_AUTH_SHA256: digest, BIND_FAILURE: '1'});
    assert.equal(status, 1);
    assert.equal(stdout, 'Bind 0.0.0.0:3033\n');
    assert.equal(stderr, 'Could not bind heartbeat HTTP listener on port 3033 (EADDRINUSE)\n');
});

test('Startup binds before Telegram and gates acceptance until monitor registration', async () => {
    for (const [mode, response] of [[undefined, 204], ['', 204], ['icmp', 200]]) {
        const settings = {PINGING_HOST: 'router.test', HEARTBEAT_AUTH_SHA256: digest};
        if (mode !== undefined) settings.WATCH_MODE = mode;
        const {status, stdout, stderr} = await boot(settings);
        assert.equal(status, 0);
        assert.equal(stderr, '');
        assert.deepEqual(stdout.trim().split('\n'), [
            'Bind 0.0.0.0:3033', 'Listening', 'Telegram startup', 'Telegram info', 'Worker started!',
            'HTTP 503', 'POST /v1/heartbeat 503',
            'HTTP 503', 'POST /v1/heartbeat 503',
            'HTTP 503', 'POST /v1/heartbeat 503',
            `HTTP ${response}`, `POST /v1/heartbeat ${response}`,
        ]);
    }

    for (const digestSetting of [{}, {HEARTBEAT_AUTH_SHA256: ''}]) {
        assert.deepEqual(await boot({WATCH_MODE: 'icmp', PINGING_HOST: 'router.test', ...digestSetting}), {
            status: 0, stdout: 'Telegram startup\nTelegram info\nWorker started!\n', stderr: '',
        });
    }
});

test('A monitor registration failure releases the listener and partially started jobs', async () => {
    const {stdout, stderr} = await boot({HEARTBEAT_AUTH_SHA256: digest, REGISTRATION_FAILURE: '1'});
    assert.match(stderr, /^Error: Synthetic registration failure/);
    assert.deepEqual(stdout.trim().split('\n').slice(-8), [
        'HTTP 503', 'POST /v1/heartbeat 503',
        'HTTP 503', 'POST /v1/heartbeat 503',
        'Task destroyed', 'Task destroyed', 'Listener closed', 'Telegram alert',
    ]);
});
