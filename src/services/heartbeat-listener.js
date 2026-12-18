const {createHash, timingSafeEqual} = require('node:crypto');
const {once} = require('node:events');
const {createServer} = require('node:http');

const PORT = 3033;
const HEARTBEAT_PATH = '/v1/heartbeat';

function isAuthorized(fields, digest) {
    if (fields?.length !== 1 || !/^Bearer [A-Za-z0-9_-]+$/.test(fields[0])) return false;
    const hash = createHash('sha256').update(fields[0], 'utf8').digest();
    return timingSafeEqual(hash, digest);
}

async function listenForHeartbeats(digest) {
    let accept;
    const server = createServer((request, response) => {
        request.resume();
        if (request.url.split('?', 1)[0] !== HEARTBEAT_PATH) {
            response.writeHead(404).end();
            return;
        }

        if (request.method !== 'POST') {
            response.writeHead(405, {Allow: 'POST'}).end();
        } else if (!isAuthorized(request.headersDistinct.authorization, digest)) {
            response.writeHead(401, {'WWW-Authenticate': 'Bearer'}).end();
        } else {
            response.writeHead(accept?.() ?? 503).end();
        }
        console.debug(`${request.method} ${HEARTBEAT_PATH} ${response.statusCode}`);
    });
    // Keep every field within Node's header byte limit so duplicates remain visible.
    server.maxHeadersCount = 0;

    try {
        await once(server.listen(PORT, '0.0.0.0'), 'listening');
    } catch (error) {
        throw new Error(`Could not bind heartbeat HTTP listener on port ${PORT} (${error.code})`);
    }

    return {
        activate(recordHeartbeat) {
            accept = recordHeartbeat ? () => {
                recordHeartbeat();
                return 204;
            } : () => 200;
        },
        close() {
            const closed = server[Symbol.asyncDispose]();
            server.closeAllConnections();
            return closed;
        }
    };
}

module.exports = {listenForHeartbeats};
