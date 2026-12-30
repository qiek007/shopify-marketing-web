const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const script=readFileSync(join(__dirname,'../../main/resources/META-INF/resources/shopify/js/customer-import-suppression.js'),'utf8');
test('email and SMS import confirmations are independent and names-only clears SMS',()=>{
    const field=value=>({value,handlers:[],addEventListener(_,fn){this.handlers.push(fn)},change(){this.handlers.forEach(fn=>fn())}});
    const sms=field('KEEP'),email=field('KEEP'),only=field(false),label={},smsCheck={closest:()=>label},mailCheck={};
    const form={addEventListener(){},querySelector:()=>({}),elements:{smsSuppressionAction:sms,smsSuppressionConfirm:smsCheck,
        suppressionAction:email,namesOnly:only,suppressionReleaseReason:{},suppressionReleaseConfirm:mailCheck}};
    vm.runInNewContext(script,{document:{querySelectorAll:()=>[{closest:()=>form}]}});
    assert.equal(smsCheck.disabled,true);
    sms.value='ADD';sms.change();
    assert.equal(smsCheck.value,'SMS_ADD');assert.equal(smsCheck.required,true);assert.equal(mailCheck.required,false);
    email.value='RELEASE_ALL';email.change();
    assert.equal(mailCheck.required,true);assert.equal(sms.value,'ADD');
    smsCheck.checked=true;sms.value='RELEASE';sms.change();
    assert.equal(smsCheck.checked,false);assert.equal(smsCheck.value,'SMS_RELEASE');
    only.checked=true;only.change();
    assert.equal(sms.disabled,true);assert.equal(smsCheck.disabled,true);assert.equal(sms.value,'KEEP');
    assert.equal(mailCheck.disabled,true);
});
