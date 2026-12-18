const fs = require('node:fs/promises');

const cron = require('node-cron');
const time = require('../tools/time');
const logger = require('../tools/logger');
const watcher = require('../configs/watcher.config');
const notifications= require('./notifications');
const telegram = require('./telegram');
const ping = require('./ping.service');
const mongo = require('./mongo.service');
const history = require('./history');
const {createHeartbeatSampler} = require('./heartbeat-sampler');

const {MONGO_CONNECTED} = require('../configs/mongo.config');
const {SAMPLE} = require('../configs/history.config');

const WHERE = 'Worker';

let previousStatus;
let pendingConfirmation;
let isClearingLogFiles = false;
let isPenguining = false;

function startWorker(mode, listener) {
    console.log('Worker started!');
    const tasks = [];
    const heartbeat = mode === 'heartbeat' ? createHeartbeatSampler(handleHeartbeatSample) : undefined;

    function schedule(pattern, callback, options) {
        const task = cron.createTask(pattern, callback, options);
        tasks.push(task);
        task.start();
    }

    try {
        if (heartbeat) {
            schedule(watcher.PING_PATTERN, ({date}) => heartbeat.sample(date), {
                timezone: 'UTC',
                missedExecutionTolerance: watcher.SAMPLE_WINDOW_MS
            });
        } else {
            schedule(watcher.PING_PATTERN, penguin);
        }
        schedule(watcher.EVERY_WEEK_PATTERN, async () => {
            // Actualize data for predictions and send graphs
            await clearLogFiles();
            if (!MONGO_CONNECTED) return;
            await graphDelivery(SAMPLE.WEEK);
        });

        schedule(watcher.EVERY_MONTH_PATTERN, async () => {
            if (!MONGO_CONNECTED) return;
            await graphDelivery(SAMPLE.MONTH);
        });
        listener?.activate(heartbeat?.start());
    } catch (err) {
        for (const task of tasks) task.destroy();
        throw err;
    }
}

async function graphDelivery(type) {
    try {
        console.trace('graphDelivery() started!');
        const file = await history.createGraph(type, time.maximizedYesterday());
        await telegram.service.photoToChannel(file)
        await telegram.service.photoToUsers(file);
        await fs.rm(file);
    } catch (err) {
        await notifications.sendAlert(`graphDelivery() -=> ${err}`, WHERE);
    }
}

/////////////////////////////
async function penguin() {
    if (isPenguining) {
        console.warn('penguin() is already running!');
        return;
    }
    const observedAt = new Date();
    if (watcher.SKIP_TIME.some(({HOUR, MINUTE}) =>
        observedAt.getHours() === HOUR && observedAt.getMinutes() === MINUTE)) {
        console.trace('penguin() -=> skip by SKIP_TIME!');
        return;
    }
    isPenguining = true;
    try {
        const isAvailable = await ping.getAvailability();
        await handleAvailabilitySample(isAvailable, observedAt);
    } catch (err) {
        await notifications.sendAlert(`penguin() -=> ${err}`, WHERE);
    } finally {
        isPenguining = false;
    }
}

async function handleHeartbeatSample(isAvailable, observedAt, followsGap) {
    if (followsGap) pendingConfirmation = undefined;
    try {
        await handleAvailabilitySample(isAvailable, observedAt);
    } catch (err) {
        await notifications.sendAlert(`Heartbeat sample -=> ${err}`, WHERE);
    }
}

async function handleAvailabilitySample(isAvailable, observedAt) {
    console.trace('Current status -> ' + (isAvailable ? 'on' : 'off'));

    let previous = previousStatus;
    if (previous === undefined) {
        try {
            previous = (await mongo.getLastHistory())?.isAvailable;
        } catch (err) {
            pendingConfirmation = undefined;
            throw err;
        }
    }

    if (previous === undefined) {
        pendingConfirmation = undefined;
        previousStatus = isAvailable;
        await mongo.createHistory(isAvailable);
        console.trace('Sent to db!');
        return;
    }

    if (isAvailable === previous) {
        if (pendingConfirmation) {
            console.trace('Previous state was established!');
            pendingConfirmation = undefined;
        }
        return;
    }

    if (pendingConfirmation?.isAvailable === isAvailable) {
        pendingConfirmation.count += 1;
    } else {
        pendingConfirmation = {isAvailable, count: 1};
    }
    if (pendingConfirmation.count < watcher.PINGS_TO_APPROVE) {
        console.trace(`Waiting for confirmation [${pendingConfirmation.count}/${watcher.PINGS_TO_APPROVE}]`);
        return;
    }

    pendingConfirmation = undefined;
    previousStatus = isAvailable;
    console.trace('Notifying...');
    await telegram.service.notifyAboutStatus(isAvailable);
    console.trace('Notified!');
    await mongo.createHistory(isAvailable, time.approveAgo(observedAt));
    console.trace('Sent to db!');
}

///////////////////////////////////

async function clearLogFiles() {
    if (isClearingLogFiles) {
        console.warn('clearLogFiles() -=> skip: already processing!');
        return;
    }

    console.trace('clearLogFiles() -=> started!');

    try {
        await notifications.sendInfo('Sending #backup of inner logs before deleting...', WHERE);
        await telegram.service.logsToAdmin('logs');

        logger.clearLogs();
        await time.sleep(5000); // Wait until fs will sync

    } catch (err) {
        await notifications.sendAlert(`clearLogFiles() -=> ${err}`, WHERE);
    } finally {
        isClearingLogFiles = false;
        console.trace('clearLogFiles() -=> ended!');
    }
}

module.exports = {
    startWorker
};
