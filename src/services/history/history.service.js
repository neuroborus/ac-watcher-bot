/* global __dirname, process */
const fs = require('node:fs/promises');
const {spawn} = require('node:child_process');
const path = require('node:path');
const time = require('../../tools/time');
const mongo = require('../mongo.service');
const processor = require('./history-processor');
const history = require('../../configs/history.config');
const filesystem = require('../../tools/filesystem');

function plotInChildProcess(dataPath, type, pngPath) {
    return new Promise((resolve, reject) => {
        const script = path.join(__dirname, 'plot-graph-child.js');
        const child = spawn(process.execPath, [script, dataPath, type, pngPath], {
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk) => {
            stdout += chunk;
        });
        child.stderr.on('data', (chunk) => {
            stderr += chunk;
        });
        child.on('error', reject);
        child.on('close', (code) => {
            if (code === 0) {
                resolve(stdout.trim());
                return;
            }
            reject(new Error(`plotInChildProcess() -=> exit ${code}: ${stderr}`));
        });
    });
}

// Returns graph image path
async function createGraph(type, nowDate) {
    let gte;
    const lte = nowDate.getTime();
    switch (type) {
        case history.SAMPLE.WEEK:
            gte = lte - time.WEEK_IN_MS + 1;
            break;
        case history.SAMPLE.MONTH: {
            const date = new Date(lte);
            const days = time.daysInMonth(date.getMonth(), date.getFullYear());
            gte = lte - time.daysInMs(days) + 1;
            break;
        }
        default:
            return;
    }

    return renderGraph(type, new Date(gte), nowDate);
}

function createGraphForDate(type, date, directory) {
    const end = time.maximizeDate(date);
    const start = new Date(date);
    if (type === history.SAMPLE.WEEK) {
        start.setDate(start.getDate() - 6);
    } else {
        // Start after the same day last month, clamped to that month's last day.
        start.setDate(0);
        start.setDate(Math.min(date.getDate(), start.getDate()) + 1);
    }
    return renderGraph(type, time.minimizeDate(start), end, directory);
}

async function renderGraph(type, start, end, directory) {
    const records = await mongo.findHistoriesAsc(start.getTime(), end.getTime());
    const previous = await mongo.getLastHistory(start);
    const dataPath = directory ? path.join(directory, 'data.json') : filesystem.getTimezonedGraphDataPath(type);
    const pngPath = directory ? path.join(directory, 'graph.png') : filesystem.getGraphPath(type, 'png');
    await processor.createGraphData(records, dataPath, start, end, previous?.isAvailable);
    try {
        return await plotInChildProcess(dataPath, type, pngPath);
    } finally {
        await fs.rm(dataPath, {force: true});
    }
}

async function checkForNextChange(changeDate, isAvailable, epsilon = history.TIME_EPSILON) {
    const nearestDate = new Date(changeDate.getTime() - time.SCHEDULE_CYCLE_MS + epsilon);
    const templateEl = await mongo.getNextHistory(nearestDate);
    if (!templateEl || templateEl.isAvailable === isAvailable) return undefined;

    return new Date(new Date(templateEl.createdAt).getTime() + time.SCHEDULE_CYCLE_MS);
}

module.exports = {
    createGraph,
    createGraphForDate,
    checkForNextChange
}
