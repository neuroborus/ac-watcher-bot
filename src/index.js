const dotenv = require('dotenv');
dotenv.config();

const {HERE, readWatcherSettings} = require('./configs/watcher.config');
const {listenForHeartbeats} = require('./services/heartbeat-listener');

async function start() {
    let settings;
    let listener;
    try {
        settings = readWatcherSettings();
        if (settings.authDigest) listener = await listenForHeartbeats(settings.authDigest);
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
        return;
    }

    let notifications;
    try {
        const logger = require('./tools/logger');
        const telegram = require('./services/telegram');
        const worker = require('./services/worker');
        notifications = require('./services/notifications');
        const mongo = require('./services/mongo.service');

        await logger.inject();
        telegram.init.startBot();
        await mongo.connectToMongo();
        await notifications.sendInfo('Started!', HERE);
        worker.startWorker(settings.mode, listener);
    } catch (error) {
        await listener?.close();
        if (!notifications) throw error;
        console.error(error);
        await notifications.sendAlert(HERE, error);
    }
}

start();
