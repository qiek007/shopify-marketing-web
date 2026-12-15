const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const theme of ['shopify','shopify-theme2']) {
    const root = path.resolve(__dirname, '../../main/resources/META-INF/resources');
    const template = fs.readFileSync(path.join(root,'WEB-INF',theme,'campaign-detail.jsp'),'utf8');
    const scheduleWindow = require(path.join(root,'shopify/js/campaign-schedule-window.js'));
    function start(approval) {
        const elements = {};
        function get(id) {
            if (!approval && id==='campaign-approve-schedule-open') return null;
            return elements[id] ||= {
                id, dataset:{}, value:'', open:false,
                addEventListener(type,fn){this[type]=fn;},
                setCustomValidity(msg){this.message=msg;}, reportValidity(){},
                showModal(){this.open=true;}, close(){this.open=false;}
            };
        }
        const context={
            document:{getElementById:get,querySelector:()=>({checked:true}),querySelectorAll:()=>[]},
            window:{CampaignScheduleWindow:scheduleWindow},setText:(id,v)=>{get(id).textContent=v;}
        };
        const script = template.slice(template.indexOf('var scheduleDialog ='),template.indexOf('var previewFrame ='))
            + template.slice(template.indexOf('function applyScheduleGate('),template.indexOf('function renderJobs('));
        vm.runInNewContext(script,context);
        return {get,context};
    }
    test(theme+' approval requires time, preserves the action on refresh and sends UTC with explicit confirmation',()=>{
        const {get,context} = start(true);
        const local=get('campaign-schedule-local'),instant=get('campaign-schedule-instant');
        const action=get('campaign-schedule-action'), dialog=get('campaign-schedule-dialog');
        action.value='APPROVE_AND_SCHEDULE';
        get('campaign-approve-schedule-open').click();
        assert.equal(dialog.open,true);
        assert.equal(local.value,'');
        assert.equal(get('campaign-approval-confirmation').checked,true);
        context.applyScheduleGate({status:'PENDING_APPROVAL',sendable:false});
        assert.equal(action.value,'APPROVE_AND_SCHEDULE');
        assert.equal(dialog.open,true);
        for(const invalid of ['', '2000-01-01T00:01','2099-01-01T00:01']){
            local.value=invalid;
            let prevented=false;
            get('campaign-schedule-form').submit({preventDefault(){prevented=true;}});
            assert.equal(prevented,true);
            assert.equal(instant.value,'');
        }
        scheduleWindow.initialize(local,null,Date.now());
        local.input();
        get('campaign-schedule-form').submit({preventDefault(){assert.fail('valid time rejected');}});
        assert.equal(instant.value,new Date(local.value).toISOString());
        get('campaign-schedule-close').click();
        assert.equal(dialog.open,false);
        get('campaign-approve-schedule-open').click();
        assert.equal(instant.value,'');
        assert.equal(local.value,'');
    });
    test(theme+' standard scheduling retains its original actions',()=>{
        const {get,context}=start(false);
        context.applyScheduleGate({status:'APPROVED',sendable:true});
        assert.equal(get('campaign-schedule-action').value,'SCHEDULE');
        context.applyScheduleGate({status:'SCHEDULED',scheduledAt:new Date(Date.now()+7200000).toISOString()});
        get('campaign-schedule-open').click();
        assert.equal(get('campaign-schedule-action').value,'RESCHEDULE');
        assert.ok(get('campaign-schedule-local').value);
    });
}
