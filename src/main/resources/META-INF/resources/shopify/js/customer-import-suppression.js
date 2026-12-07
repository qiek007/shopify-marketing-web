(function () {
    'use strict';

    document.querySelectorAll('[data-import-release-all]').forEach(function (panel) {
        const form = panel.closest('form');
        const action = form.elements.suppressionAction;
        const namesOnly = form.elements.namesOnly;
        const reason = form.elements.suppressionReleaseReason;
        const confirmation = form.elements.suppressionReleaseConfirm;

        function update() {
            if (namesOnly.checked && action.value === 'RELEASE_ALL') action.value = 'KEEP';
            const releaseAll = action.value === 'RELEASE_ALL';
            panel.hidden = !releaseAll;
            reason.required = releaseAll;
            reason.disabled = !releaseAll;
            confirmation.required = releaseAll;
            confirmation.disabled = !releaseAll;
            if (!releaseAll) confirmation.checked = false;
        }

        action.addEventListener('change', update);
        namesOnly.addEventListener('change', update);
        form.addEventListener('reset', function () { setTimeout(update, 0); });
        update();
    });
}());
