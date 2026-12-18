const PING_EVERY_MINUTES = 1;
const SAMPLE_SECOND = 55;
const PING_PATTERN = `${SAMPLE_SECOND} */${PING_EVERY_MINUTES} * * * *`;
const SAMPLE_WINDOW_MS = PING_EVERY_MINUTES * 60_000;

function readWatcherSettings() {
    const {WATCH_MODE, PINGING_HOST, HEARTBEAT_AUTH_SHA256} = process.env;
    const mode = WATCH_MODE || 'heartbeat';
    if (mode !== 'heartbeat' && mode !== 'icmp') {
        throw new Error('Invalid WATCH_MODE');
    }
    if (mode === 'icmp' && !PINGING_HOST?.trim()) {
        throw new Error('Invalid PINGING_HOST');
    }
    let authDigest;
    if (mode === 'heartbeat' || HEARTBEAT_AUTH_SHA256) {
        if (!/^[0-9a-f]{64}$/.test(HEARTBEAT_AUTH_SHA256 ?? '')) {
            throw new Error('Invalid HEARTBEAT_AUTH_SHA256');
        }
        authDigest = Buffer.from(HEARTBEAT_AUTH_SHA256, 'hex');
    }
    return {mode, authDigest};
}

module.exports = {
    readWatcherSettings,
    HERE: 'Watcher',
    PING_EVERY_MINUTES,
    PING_PATTERN,
    SAMPLE_SECOND,
    SAMPLE_WINDOW_MS,
    EVERY_WEEK_PATTERN: '1 0 * * 1',
    EVERY_MONTH_PATTERN: '1 0 1 * *',
    FOLDER_NAME: 'ac-watcher',
    REPEATABLE_WEEKS: process.env.SCHEDULE_REPEATABLE_WEEKS || 1,
    PREDICTION: process.env.IS_PREDICTION === 'true',
    PINGS_TO_APPROVE: 2, // Short circuit happens sometimes for 1 minute
    PING_TIMEOUT_SEC: 60,
    SKIP_TIME: [ // Router reboots at 3 AM
        {
            HOUR: 3,
            MINUTE: 0
        },
        {
            HOUR: 3,
            MINUTE: 1
        },
        {
            HOUR: 3,
            MINUTE: 2
        }
    ]
};
