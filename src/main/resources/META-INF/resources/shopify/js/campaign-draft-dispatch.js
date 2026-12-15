(function () {
    'use strict';
    var editor = document.querySelector('[data-campaign-editor-form]');
    var dialog = document.getElementById('draft-dispatch-dialog');
    if (!editor || !dialog || !window.CampaignScheduleWindow) return;

    var triggers = editor.querySelectorAll('[data-draft-dispatch]');
    var confirmation = dialog.querySelector('form');
    var submit = confirmation.querySelector('[type="submit"]');
    var time = confirmation.querySelector('[type="datetime-local"]');
    var policy = window.CampaignScheduleWindow;
    var mode;
    var busy = false;

    function setReady(ready) {
        triggers.forEach(function (button) { button.disabled = busy || !ready; });
    }
    window.CampaignDraftDispatch = { setReady: setReady };

    function validDraft() {
        if (!editor.reportValidity()) return false;
        if (editor.elements.name.value.trim() === '') {
            alert('请填写活动名称');
            editor.elements.name.focus();
            return false;
        }
        if (!editor.querySelector('[name="providers"]:checked:not(:disabled)')) {
            alert('至少选择一个邮件通道');
            return false;
        }
        return true;
    }

    triggers.forEach(function (button) {
        button.addEventListener('click', function () {
            if (busy || button.disabled || !validDraft()) return;
            mode = button.dataset.draftDispatch;
            var scheduled = mode === 'SCHEDULE';
            confirmation.reset();
            time.setCustomValidity('');
            time.disabled = !scheduled;
            dialog.querySelector('[data-dispatch-time]').hidden = !scheduled;
            if (scheduled) {
                policy.initialize(time, null, Date.now());
                dialog.querySelector('.campaign-schedule-timezone').textContent =
                    '按浏览器时区 ' + Intl.DateTimeFormat().resolvedOptions().timeZone + ' 选择时间。' + policy.message + '。';
            }
            dialog.querySelector('i').className = scheduled ? 'fa fa-clock-o' : 'fa fa-paper-plane';
            dialog.querySelector('h2').textContent = (scheduled ? '定时发送' : '发送') + '「' + editor.elements.name.value.trim() + '」';
            dialog.querySelector('#draft-dispatch-description').textContent = scheduled
                ? '将保存当前修改并批准活动。受众冻结完成后，按以下时间发送。'
                : '将保存当前修改并批准活动。受众冻结完成后立即发送。';
            submit.textContent = scheduled ? '确认定时发送' : '确认发送';
            dialog.showModal();
        });
    });
    confirmation.querySelector('[type="button"]').addEventListener('click', function () { dialog.close(); });
    time.addEventListener('input', function () {
        time.setCustomValidity('');
        policy.setBounds(time, Date.now());
    });

    function localMinute(date) {
        return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }

    function scheduleInstant() {
        var date = new Date(time.value);
        var now = Date.now();
        policy.setBounds(time, now);
        if (!time.value || !policy.contains(date, now)) {
            time.setCustomValidity(policy.message);
        } else {
            var shift = new Date(date.getTime() + 86400000).getTimezoneOffset() - date.getTimezoneOffset();
            if (localMinute(date) !== time.value ||
                    (shift > 0 && localMinute(new Date(date.getTime() + shift * 60000)) === time.value)) {
                time.setCustomValidity('此时间位于夏令时切换时段，请选择其他时间');
            }
        }
        return time.reportValidity() ? date.toISOString() : null;
    }

    confirmation.addEventListener('submit', function (event) {
        event.preventDefault();
        if (busy || !dialog.open || !mode) return;
        var values = new FormData(confirmation);
        values.set('draftDispatch', mode);
        if (mode === 'SCHEDULE') {
            var instant = scheduleInstant();
            if (!instant) return;
            values.set('scheduledAt', instant);
        }
        dialog.close();
        if (!validDraft()) return;

        // Keep dispatch fields out of ordinary saves, including after a cancelled submission.
        function attachDispatch(event) {
            values.forEach(function (value, key) { event.formData.set(key, value); });
        }
        editor.addEventListener('formdata', attachDispatch);
        busy = true;
        setReady(false);
        try {
            editor.requestSubmit();
        } finally {
            editor.removeEventListener('formdata', attachDispatch);
        }
    });
}());
