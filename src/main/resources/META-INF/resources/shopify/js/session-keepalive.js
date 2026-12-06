(function () {
    'use strict';

    var script = document.currentScript || document.getElementById('session-keepalive');
    if (!script || !window.fetch) return;

    var contextPath = script.getAttribute('data-context-path') || '';
    var endpoint = contextPath + '/session/keepalive';
    var maximumIntervalMs = script.hasAttribute('data-mobile') ? 180000 : 600000;
    var retryIntervalMs = 30000;
    var requestTimeoutMs = 10000;
    var intervalMs = maximumIntervalMs;
    var nextPingAt = 0;
    var timerId = null;
    var inFlight = false;
    var stopped = false;

    function schedule(delayMs) {
        if (stopped) return;
        window.clearTimeout(timerId);
        nextPingAt = Date.now() + delayMs;
        timerId = window.setTimeout(ping, delayMs);
    }

    function updateInterval(response) {
        var timeoutSeconds = parseInt(
                response.headers.get('X-Session-Timeout-Seconds'), 10);
        if (!isFinite(timeoutSeconds) || timeoutSeconds <= 0) return;
        intervalMs = Math.min(maximumIntervalMs, Math.floor(timeoutSeconds * 1000 / 3));
    }

    function ping() {
        if (stopped || inFlight) return;
        inFlight = true;
        window.clearTimeout(timerId);
        var controller = window.AbortController ? new window.AbortController() : null;
        var options = {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            redirect: 'manual',
            headers: {'X-Requested-With': 'XMLHttpRequest'}
        };
        if (controller) options.signal = controller.signal;
        var timeoutId;
        var deadline = new Promise(function (resolve) {
            timeoutId = window.setTimeout(function () {
                resolve(null);
                if (controller) controller.abort();
            }, Math.min(requestTimeoutMs, intervalMs));
        });
        function finish(response) {
            window.clearTimeout(timeoutId);
            inFlight = false;
            if (response && (response.status === 401 || response.status === 403
                    || response.type === 'opaqueredirect' || response.redirected
                    || (response.status >= 300 && response.status < 400))) {
                stopped = true;
                return;
            }
            if (!response || response.status !== 204) {
                schedule(Math.min(retryIntervalMs, intervalMs));
                return;
            }
            updateInterval(response);
            schedule(intervalMs);
        }
        Promise.race([window.fetch(endpoint, options), deadline]).then(finish, function () { finish(null); });
    }

    function catchUp() {
        if (!document.hidden && Date.now() >= nextPingAt) ping();
    }

    document.addEventListener('visibilitychange', catchUp);
    window.addEventListener('focus', catchUp);
    window.addEventListener('pageshow', catchUp);
    window.addEventListener('online', function () { if (!document.hidden) ping(); });
    schedule(1000);
}());
