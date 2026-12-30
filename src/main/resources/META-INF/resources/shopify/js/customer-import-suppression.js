(function () {
    'use strict';

    document.querySelectorAll('[data-import-release-all]').forEach(function (panel) {
        const form = panel.closest('form');
        const action = form.elements.suppressionAction;
        const namesOnly = form.elements.namesOnly;
        const reason = form.elements.suppressionReleaseReason;
        const confirmation = form.elements.suppressionReleaseConfirm;

        const sms=form.elements.smsSuppressionAction;
        const smsConfirm=form.elements.smsSuppressionConfirm;
        function updateSms(){
            if(!sms||!smsConfirm)return;
            if(namesOnly.checked)sms.value='KEEP';
            sms.disabled=namesOnly.checked;
            const active=sms.value!=='KEEP';
            smsConfirm.checked=false;
            smsConfirm.disabled=!active;
            smsConfirm.required=active;
            smsConfirm.value='SMS_'+sms.value;
            smsConfirm.closest('label').hidden=!active;
            form.querySelector('[data-sms-import-confirm]').textContent=sms.value==='ADD'
                ?'确认暂停向本批号码发送营销短信':'确认仅解除本批号码的短信导入抑制';
        }
        sms?.addEventListener('change',updateSms);
        namesOnly.addEventListener('change',updateSms);
        form.addEventListener('reset',()=>setTimeout(updateSms,0));
        updateSms();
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
