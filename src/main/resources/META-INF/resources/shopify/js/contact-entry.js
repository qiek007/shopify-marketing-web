(() => {
    'use strict';
    const entry = document.getElementById('contact-v2-entry');
    if (!entry || document.getElementById('contact-hub')) return;
    fetch(entry.dataset.check, { credentials: 'same-origin', cache: 'no-store' })
        .then(response => response.ok ? response.json() : null)
        .then(access => {
            if (!access || access.read !== true) return;
            entry.hidden = false;
            entry.style.removeProperty('display');
        })
        .catch(() => { /* The original customer page must remain usable during rolling upgrades. */ });
})();
