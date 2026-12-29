/* global __dirname, process */
require('dotenv').config();

const {readFileSync, writeFileSync, renameSync, unlinkSync} = require('node:fs');
const {join} = require('node:path');
const {connectMongo, History} = require('../src/mongo');

const file = join(__dirname, 'send-data-to-db.json');
const lock = file + '.lock';
const timestamp = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/;

function parseRecord(record, index) {
    const {createdAt, isAvailable} = record ?? {};
    if (typeof isAvailable !== 'boolean') throw new Error(`Expected boolean isAvailable in record ${index + 1}`);

    if (typeof createdAt !== 'string' || !timestamp.test(createdAt)) {
        throw new Error(`Expected ISO createdAt with Z or an offset in record ${index + 1}`);
    }
    const date = new Date(createdAt);
    const day = createdAt.slice(0, 10);
    if (Number.isNaN(date.getTime()) || !new Date(day).toISOString().startsWith(day)) {
        throw new Error(`Invalid date in record ${index + 1}`);
    }
    return {createdAt: date, isAvailable};
}

async function start() {
    try {
        writeFileSync(lock, '', {flag: 'wx', mode: 0o600});
    } catch {
        throw new Error('Cannot create send-data-to-db.json.lock. Check for a running or interrupted import.');
    }

    let pending = false;
    try {
        const original = readFileSync(file, 'utf8');
        const batch = JSON.parse(original);
        if (typeof batch?.applied !== 'boolean' || !Array.isArray(batch.records)) {
            throw new Error('Expected a boolean applied flag and a records array.');
        }
        if (batch.applied) return console.log('Batch already applied.');
        if (!batch.records.length) return console.log('No records to import.');

        const records = batch.records.map(parseRecord);
        try {
            await connectMongo();
        } catch {
            throw new Error('Could not connect to MongoDB or initialize indexes.');
        }

        // Keep the lock until the insert and local acknowledgement have both succeeded.
        pending = true;
        await History.insertMany(records);
        if (readFileSync(file, 'utf8') !== original) throw new Error('Batch changed during import.');
        batch.applied = true;
        writeFileSync(lock, JSON.stringify(batch, null, 4) + '\n');
        renameSync(lock, file);
        console.log(`Inserted ${records.length} records.`);
    } catch (error) {
        if (pending) throw new Error('Check MongoDB and the batch before removing send-data-to-db.json.lock.');
        if (error instanceof SyntaxError) throw new Error('Invalid JSON in scripts/send-data-to-db.json.');
        throw error;
    } finally {
        if (!pending) unlinkSync(lock);
    }
}

start()
    .finally(() => History.db.close())
    .catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
