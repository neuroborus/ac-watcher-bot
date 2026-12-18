const {SAMPLE_SECOND, SAMPLE_WINDOW_MS} = require('../configs/watcher.config');

const OFFSET_MS = SAMPLE_SECOND * 1000;

function createHeartbeatSampler(onSample) {
    // At most the current window and the previous, still eligible window hold receipts.
    const presence = new Set();
    let readyAt;
    let lastEvaluated = -Infinity;
    let lastSample;
    let sampling = false;

    function discardExpired(now) {
        for (const boundary of presence) {
            if (boundary + SAMPLE_WINDOW_MS <= now) presence.delete(boundary);
        }
    }

    function record() {
        const now = Date.now();
        discardExpired(now);
        const start = Math.floor((now - OFFSET_MS) / SAMPLE_WINDOW_MS) * SAMPLE_WINDOW_MS + OFFSET_MS;
        const boundary = start + SAMPLE_WINDOW_MS;
        if (start >= readyAt && boundary > lastEvaluated) presence.add(boundary);
    }

    function start() {
        readyAt = Date.now();
        return record;
    }

    async function sample(date) {
        const boundary = date.getTime();
        const now = Date.now();
        discardExpired(now);
        if (boundary <= lastEvaluated || boundary > now) return;

        lastEvaluated = boundary;
        const isAvailable = presence.delete(boundary);
        if (readyAt === undefined || boundary - SAMPLE_WINDOW_MS < readyAt ||
            now >= boundary + SAMPLE_WINDOW_MS || sampling) return;

        const followsGap = lastSample !== undefined && boundary - lastSample !== SAMPLE_WINDOW_MS;
        lastSample = boundary;
        sampling = true;
        try {
            await onSample(isAvailable, date, followsGap);
        } finally {
            sampling = false;
        }
    }

    return {start, sample};
}

module.exports = {createHeartbeatSampler};
