const fs = require('node:fs/promises');
const history = require('../../configs/history.config');
const time = require('../../tools/time');
const {availabilityToStatus} = require('./history-status');

function format(date) {
    return date.toLocaleString(history.LOCALE, {timeZone: history.TIMEZONE});
}

async function createGraphData(records, dataPath, start, end, previousAvailability) {
    const intervals = [];
    let cursor = start;
    let available = previousAvailability ?? !records[0]?.isAvailable;

    function fillUntil(limit) {
        while (cursor < limit) {
            const dayEnd = time.maximizeDate(cursor);
            const until = dayEnd < limit ? dayEnd : limit;
            intervals.push({
                start: format(cursor),
                end: format(until),
                status: availabilityToStatus(available),
            });
            cursor = dayEnd < limit ? new Date(dayEnd.getTime() + 1) : limit;
        }
    }

    for (const record of records) {
        fillUntil(record.createdAt);
        available = record.isAvailable;
    }
    fillUntil(end);
    await fs.writeFile(dataPath, JSON.stringify(intervals));
}

module.exports = {createGraphData};
