// Standalone Shelly Script for Power Status. Replace REPLACE_WITH_RAW_TOKEN
// with the raw client token (without the Bearer prefix). The proxy must serve
// the configured HTTPS URL directly without redirects. Enable Run on startup
// to resume sending after a reboot.
let config = {
    url: 'https://ac-watcher.hasso.tech/v1/heartbeat',
    token: 'REPLACE_WITH_RAW_TOKEN',
};

let intervalMs = 30000;
let timeoutSeconds = 10;
let callbackDeadlineMs = 20000;
let nextRequestId = 0;
let activeRequestId = 0;
let watchdog = null;
let lastOutcome = '';

function hasOnlyCharacters(value, allowed) {
    for (let i = 0; i < value.length; i++) {
        if (allowed.indexOf(value.slice(i, i + 1)) < 0) return false;
    }
    return value.length > 0;
}

function validPort(value) {
    let number = 0;
    for (let i = 0; i < value.length; i++) {
        let digit = '0123456789'.indexOf(value.slice(i, i + 1));
        if (digit < 0) return false;
        number = number * 10 + digit;
        if (number > 65535) return false;
    }
    return number > 0;
}

function validAuthority(authority) {
    // Check separators and safe characters here. Shelly parses the host or address.
    let port;
    if (authority.slice(0, 1) === '[') {
        let bracket = authority.indexOf(']');
        if (bracket < 0 || !hasOnlyCharacters(authority.slice(1, bracket), '0123456789abcdefABCDEF:.')) return false;
        port = authority.slice(bracket + 1);
    } else {
        let colon = authority.indexOf(':');
        let host = colon < 0 ? authority : authority.slice(0, colon);
        if (!hasOnlyCharacters(host, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-')) return false;
        port = colon < 0 ? '' : authority.slice(colon);
    }
    return port === '' || (port.slice(0, 1) === ':' && validPort(port.slice(1)));
}

function configured() {
    if (typeof config.url !== 'string' ||
        config.url.indexOf('https://') !== 0) return false;
    let target = config.url.slice(8);
    let pathStart = target.indexOf('/');
    if (pathStart < 1 || target.slice(pathStart) !== '/v1/heartbeat' ||
        !validAuthority(target.slice(0, pathStart))) {
        return false;
    }
    return typeof config.token === 'string' && config.token.length <= 1017 &&
        config.token !== 'REPLACE_WITH_RAW_TOKEN' &&
        hasOnlyCharacters(config.token, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-');
}

function report(outcome) {
    if (outcome === lastOutcome) return;
    lastOutcome = outcome;
    print('Power Status heartbeat:', outcome);
}

function clearRequest() {
    activeRequestId = 0;
    if (watchdog !== null) {
        Timer.clear(watchdog);
        watchdog = null;
    }
}

function onCallbackDeadline(requestId) {
    if (requestId !== activeRequestId) return;
    watchdog = null;
    activeRequestId = 0;
    report('RPC callback timed out');
}

function onResponse(result, errorCode, errorMessage, requestId) {
    if (requestId !== activeRequestId) return;
    clearRequest();
    if (errorCode !== 0) report('RPC error ' + errorCode);
    else if (!result || typeof result.code !== 'number') report('No HTTP status');
    else if (result.code === 204) report('HTTP 204 (heartbeat accepted)');
    else if (result.code === 200) report('HTTP 200 (ICMP diagnostics)');
    else report('HTTP ' + result.code);
}

function sendHeartbeat() {
    if (activeRequestId !== 0) return;
    activeRequestId = ++nextRequestId;
    try {
        // HTTP.Request owns the network timeout. The watchdog frees the
        // script to retry on its regular schedule if a callback never arrives.
        watchdog = Timer.set(callbackDeadlineMs, false, onCallbackDeadline, activeRequestId);
        Shelly.call('HTTP.Request', {
            method: 'POST',
            url: config.url,
            headers: {Authorization: 'Bearer ' + config.token},
            body: '{}',
            timeout: timeoutSeconds,
            ssl_ca: null,
        }, onResponse, activeRequestId);
    } catch (error) { // eslint-disable-line no-unused-vars -- Preserve the explicit Shelly catch binding.
        clearRequest();
        report('Could not start HTTP request');
    }
}

if (configured()) {
    Timer.set(intervalMs, true, sendHeartbeat);
    sendHeartbeat();
} else {
    print('Power Status heartbeat: check the HTTPS URL and set the raw client token (without the Bearer prefix)');
}
