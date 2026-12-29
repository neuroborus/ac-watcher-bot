/* global __dirname, process */
const fs = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');

require('dotenv').config({path: path.join(__dirname, '..', '.env')});

const {SAMPLE, TIMEZONE} = require('../src/configs/history.config');
const {MONGO_CONNECTED, MONGO_URL} = require('../src/configs/mongo.config');
const {createGraphForDate} = require('../src/services/history');

async function start() {
    const [mode, date] = process.argv.slice(2);
    const end = new Date(`${date}T00:00:00`);
    if (process.argv.length !== 4 || !Object.hasOwn(SAMPLE, mode) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) || end.getDate() !== Number(date.slice(-2))) {
        throw new Error('Usage: npm run generate-graph -- WEEK|MONTH yyyy-mm-dd');
    }
    if (TIMEZONE !== undefined) {
        try {
            new Intl.DateTimeFormat('en', {timeZone: TIMEZONE});
        } catch {
            throw new Error('Invalid TZ. Use an IANA time zone such as Europe/Kyiv.');
        }
    }
    if (!MONGO_CONNECTED || !MONGO_URL) {
        throw new Error('Set IS_MONGO_CONNECTED=true and MONGO_URL to generate a graph.');
    }

    const output = path.join(__dirname, '..', 'LOCAL_ARTIFACTS');
    const target = path.join(output, `${SAMPLE[mode]}-${date}.png`);
    await fs.mkdir(output, {recursive: true});
    const directory = await fs.mkdtemp(path.join(output, '.graph-'));
    try {
        await mongoose.connect(MONGO_URL, {autoCreate: false, autoIndex: false});
        const png = await createGraphForDate(SAMPLE[mode], end, directory);
        await fs.rename(png, target);
        console.log(target);
    } catch {
        throw new Error('Could not export graph. Check MongoDB access and the graph renderer.');
    } finally {
        await fs.rm(directory, {recursive: true, force: true});
    }
}

start()
    .finally(() => mongoose.disconnect())
    .catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
