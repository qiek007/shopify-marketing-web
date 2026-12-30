const consent = {SUBSCRIBED:'已订阅', UNSUBSCRIBED:'已退订', UNKNOWN:'未知', NOT_SUBSCRIBED:'未订阅'};
const reasons = {PHONE_MISSING:'缺少手机号', PHONE_RESTRICTED:'号码受限', PHONE_INVALID_OR_PENDING:'号码待核实',
    SYNC_PENDING:'同步中', IDENTITY_CONFLICT:'客户归属待复核', UNKNOWN:'缺少授权',
    UNSUBSCRIBED:'已退订', NOT_SUBSCRIBED:'未订阅', SUPPRESSED:'已抑制'};

function regionLabel(code) {
    if (!/^[A-Z]{2}$/.test(code || '')) return '未知';
    try {
        const name = new Intl.DisplayNames(['zh-CN'], {type:'region'}).of(code);
        return name && name !== code ? name+'（'+code+'）' : code;
    } catch { return code; }
}

function part(tag, className, text) {
    const el=document.createElement(tag);
    el.className=className;
    if(text!=null)el.textContent=text;
    return el;
}

function smsFact(label, value, tone='') {
    const field=part('div','ci-sms-fact');
    field.append(part('span','ci-caption-text',label),part('strong','ci-value '+tone,value));
    return field;
}

// Only masked, current contact fields belong here. Return a slot for the owning page's permitted actions.
export function renderContactSummary(el, row) {
    el.hidden=false;
    if (!row) {
        el.textContent='暂无可显示的联系方式';
        return;
    }
    const restricted=row.reason==='PHONE_RESTRICTED';
    const masked=restricted?'号码不可见':row.phoneMasked || (row.hasPhone?'号码不可见':'未填写');
    const region=restricted?'不可见':row.hasPhone?regionLabel(row.phoneRegion):'—';
    const facts=part('div','ci-contact-facts'), actions=part('div','ci-contact-actions');
    const number=part('div','ci-number');
    number.append(part('span','ci-phone-label','手机号'),part('strong','ci-value',masked),
        part('span','ci-caption-text','归属地 '+region));
    facts.append(number);
    const suppression={MANUAL:'人工抑制',IMPORT:'导入抑制',UNSUBSCRIBE:'客户退订'}[row.smsSuppressionReason];
    const eligible=row.smsEligible===true && row.smsConsent==='SUBSCRIBED' && !restricted;
    const subscribed=row.smsConsent==='SUBSCRIBED', optedOut=row.smsConsent==='UNSUBSCRIBED';
    facts.append(smsFact('短信订阅',consent[row.smsConsent]||'未知',subscribed?'ci-positive':optedOut?'ci-negative':''));
    if(typeof row.smsSuppressed==='boolean'){
        const status=!row.hasPhone?'需先补充手机号':row.smsSuppressed?'是'+(suppression?'（'+suppression+'）':''):'否';
        facts.append(smsFact('短信抑制名单',status,row.hasPhone&&row.smsSuppressed?'ci-negative':''));
    }
    facts.append(smsFact('短信营销资格',eligible?'具备资格':reasons[row.reason]||'暂不具备',
        eligible?'ci-positive':optedOut||row.smsSuppressed?'ci-negative':'ci-pending'));
    el.replaceChildren(facts,actions);
    return actions;
}

// Only manual blocks can be reversed here. A recipient opt-out requires renewed consent.
export function appendSmsBlock(el,row,change,refresh){
    if(!row?.phoneMasked || !row.customerId || !row.version || typeof row.smsSuppressed!=='boolean' ||
            ['PHONE_RESTRICTED','PHONE_MISSING'].includes(row.reason))return;
    if(row.smsSuppressed && row.smsSuppressionReason!=='MANUAL')return;
    if(row.smsConsent==='UNSUBSCRIBED')return;
    const add=!row.smsSuppressed,action=add?'ADD':'RELEASE';
    const button=document.createElement('button'),feedback=document.createElement('span');
    button.type='button';
    button.textContent=add?'加入短信抑制名单':'解除人工抑制';
    feedback.setAttribute('role','status');
    feedback.hidden=true;
    button.onclick=async()=>{
        if(button.disabled || !confirm('确认将 '+row.phoneMasked+(add?' 加入短信抑制名单？':' 的人工短信抑制解除？')+
                (add?'该号码将停止接收本店营销短信。':'此操作不会授予短信订阅许可。')+'邮件营销状态保持不变。'))return;
        button.disabled=true;
        try{
            const result=await change({customerId:row.customerId,expectedVersion:row.version,action,confirm:'SMS_'+action,
                idempotencyKey:Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')});
            if(result?.action!=='UPDATED')throw new Error('changed');
            await refresh();
        }catch{
            feedback.hidden=false;
            feedback.textContent='状态可能已变化，请刷新并重新核对该号码的短信抑制状态。';
        }
    };
    el.append(button,feedback);
}

async function reader(url,signal) {
    const panel=new URL(url,location.href);
    const shop=panel.searchParams.get('shop');
    if (!shop || panel.origin!==location.origin) return null;
    const opts={credentials:'same-origin',cache:'no-store',redirect:'error',signal};
    const response=await fetch(panel,opts);
    if ([403,404].includes(response.status)) return null;
    if (!response.ok) throw new Error('panel unavailable');
    const cfg=new DOMParser().parseFromString(await response.text(),'text/html').getElementById('contacts-v2')?.dataset;
    if (cfg?.shop!==shop || cfg.profileLookup!=='true' || !cfg.csrf) return null;
    const endpoint=new URL(cfg.base+'profile.list',location.origin);
    if (endpoint.origin!==location.origin) return null;
    endpoint.searchParams.set('shop',shop);
    return {endpoint,csrf:cfg.csrf,canBlock:cfg.smsSuppression==='true'};
}

// Detail fragments are inserted repeatedly. Fetch only after a visible customer is selected.
export function mountContactDialog(marker) {
    const dialog=marker.closest('dialog');
    if (!dialog || marker.dataset.bound) return;
    marker.dataset.bound='true';
    let pending, current, access;
    function cancel() {
        pending?.abort();
        pending=current=null;
    }
    async function refresh() {
        const el=dialog.querySelector('[data-ci-detail]');
        if (!el || !dialog.open) { cancel(); return; }
        if (el===current) return;
        cancel();
        current=el;
        pending=new AbortController();
        const {signal}=pending;
        const profile=el.dataset.ciDetail;
        try {
            access=access || await reader(marker.dataset.ciReader,signal);
            if (!access || signal.aborted || !el.isConnected) return;
            const response=await fetch(access.endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',
                redirect:'error',signal,headers:{'X-Contact-CSRF':access.csrf,'Content-Type':'application/json'},
                body:JSON.stringify({profileIds:[profile]})});
            if (!response.ok) { access=null; throw new Error('contact unavailable'); }
            const data=await response.json();
            if (signal.aborted || !el.isConnected || el.dataset.ciDetail!==profile) return;
            const row=data.rows.find(row=>row.profile===profile);
            const actions=renderContactSummary(el,row);
            if(access.canBlock&&actions)appendSmsBlock(actions,row,async payload=>{
                const endpoint=new URL(access.endpoint);
                endpoint.pathname=endpoint.pathname.replace(/profile[.]list$/,'suppression.change');
                const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
                    headers:{'X-Contact-CSRF':access.csrf,'Content-Type':'application/json'},body:JSON.stringify(payload)});
                if(!response.ok)throw new Error('update failed');
                return response.json();
            },()=>{
                if(!signal.aborted&&el.isConnected&&dialog.open){
                    current=null;
                    dialog.dispatchEvent(new CustomEvent('sms-suppression-changed',{bubbles:true}));
                    return refresh();
                }
            });
        } catch {
            if (!signal.aborted && el.isConnected) {
                el.textContent='联系方式暂时无法加载，请重新打开详情';
                el.hidden=false;
            }
        }
    }
    new MutationObserver(refresh).observe(dialog,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
    dialog.addEventListener('close',cancel);
    refresh();
}
