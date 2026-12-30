import {renderContactSummary,appendSmsBlock} from './contact-summary.js?v=4';
import {mountContacts} from './contact-workspace.js?v=4';

// The console replaces the main element on navigation. Modules are cached, DOM nodes are not.
export function mountContactHub(hub) {
    if (!hub || hub.dataset.bound) return;
    hub.dataset.bound='true';
    const source=document.querySelector('select[name="storeSource"]');
    function start() {
        if (!hub.isConnected || source?.value || hub.dataset.started) return;
        hub.dataset.started='true';
        initialize(hub).catch(() => {
            // Keep the mail workspace usable when the contact service is unavailable.
            hub.hidden=true;
        });
    }
    source?.addEventListener('change',start);
    source?.form?.addEventListener('reset',()=>queueMicrotask(start));
    start();
}

function action(label,run) {
    const b=document.createElement('button');
    b.type='button';
    b.textContent=label;
    b.addEventListener('click',run);
    return b;
}

async function initialize(hub) {
    function message(text) {
        const box=hub.querySelector('[data-ci-status]');
        box.hidden=!text;
        box.textContent=text;
    }
    const url=new URL(hub.dataset.panel,location.href);
    if (url.origin!==location.origin) return;
    const response=await fetch(url,{cache:'no-store',redirect:'error',credentials:'same-origin'});
    if (!response.ok) return;
    const html=new DOMParser().parseFromString(await response.text(),'text/html');
    const root=html.getElementById('contacts-v2');
    if (!hub.isConnected || !root || root.dataset.shop!==url.searchParams.get('shop') || !root.dataset.csrf) return;
    root.classList.add('ci-folded');
    hub.append(root);
    const api=mountContacts(root,true);
    const view=hub.dataset.view;
    const groups=hub.querySelector('[data-ci-groups]');
    const collapse=hub.querySelector('[data-ci-collapse]');
    const button=id=>root.querySelector('#cv-'+id);
    const resume=hub.querySelector('[data-ci-action=resume]');
    function updateJob(){resume.hidden=view==='detail' || button('resume').hidden;}
    root.addEventListener('contact-job',updateJob);
    updateJob();
    const heading=root.querySelector('h1');
    heading.textContent=view==='groups'?'联系方式分组':'按联系方式筛选客户';
    const info=document.createElement('p');
    info.className='ci-info';
    info.textContent='按当前店铺的联系方式筛选，可包含仅有手机号的客户。邮件列表的标签、行为和订单条件不参与本次筛选。';
    root.querySelector('.cv2-panel').before(info);
    let loadedGroups=false;
    async function loadGroups(){
        if (loadedGroups) return;
        await api.segments();
        loadedGroups=true;
    }
    async function open(filters,focusExport=false) {
        message('');
        hub.classList.add('ci-expanded');
        root.classList.remove('ci-folded');
        collapse.hidden=false;
        loadGroups().catch(()=>message('分组暂未加载，请稍后再试。'));
        if (filters) await api.filter(filters);
        if (focusExport) {
            button('export').focus();
            message('核对下方筛选范围和人数后，点击「导出名单」。未设置条件时范围为全店。');
        }
    }
    const failed=err=>message(err.message || '联系方式暂不可用，请稍后再试。');
    hub.querySelector('[data-ci-open]')?.addEventListener('click',()=>open({}).catch(failed));
    for (const el of hub.querySelectorAll('[data-ci-filter]')) {
        const key=el.dataset.ciFilter;
        el.onclick=()=>open(key==='noPhone'?{hasPhone:false}:{[key]:true}).catch(failed);
    }
    for (const el of hub.querySelectorAll('[data-ci-action]')) {
        const id=el.dataset.ciAction;
        if (!button(id)) el.remove();
        else el.onclick=()=>{
            if (id==='export') open(root.classList.contains('ci-folded')?{}:null,true).catch(failed);
            else button(id).click();
        };
    }
    collapse.onclick=()=>{
        hub.classList.remove('ci-expanded');
        root.classList.add('ci-folded');
        collapse.hidden=true;
        message('');
    };
    if (view==='groups') {
        root.addEventListener('contact-groups',()=>{
            groups.replaceChildren();
            for (const option of button('segments').options) {
                if (!option.value) continue;
                groups.append(action(option.text,()=>{
                    open().then(()=>{
                        button('segments').value=option.value;
                        button('segments').dispatchEvent(new Event('change'));
                    }).catch(failed);
                }));
            }
            if (!groups.childElementCount) groups.textContent='尚未保存联系方式分组。筛选后可另存分组。';
            groups.hidden=false;
        });
        loadGroups().catch(failed);
    }
    if (view==='list' || view==='detail') {
        if (root.dataset.profileLookup==='true') bindProfiles(root,api,message);
    }
    const source=document.querySelector('select[name="storeSource"]');
    function checkSource() {
        hub.hidden=!!source?.value;
        const entry=document.getElementById('contact-v2-entry');
        if (entry) {
            entry.hidden=hub.hidden;
            if (hub.hidden) entry.style.display='none';
            else entry.style.removeProperty('display');
        }
        if (hub.hidden) collapse.click();
    }
    if (source) {
        source.addEventListener('change',checkSource);
        source.form?.addEventListener('reset',()=>queueMicrotask(checkSource));
    }
    checkSource();
}

function bindProfiles(root,api,message) {
    const cfg=root.dataset;
    let revision=0;
    const selector='[data-ci-phone],[data-ci-detail]';
    const profile=el=>el.dataset.ciPhone || el.dataset.ciDetail;
    function render(el,row) {
        el.replaceChildren();
        const masked=row.phoneMasked || (row.hasPhone?'号码不可见':'未填写');
        if (el.hasAttribute('data-ci-phone')) {
            el.textContent=masked;
            el.hidden=false;
            const th=el.closest('table')?.querySelector('[data-ci-phone-heading]');
            if (th) th.hidden=false;
            return;
        }
        const actions=renderContactSummary(el,row);
        if (row.hasPhone ? cfg.review==='true' && row.reason!=='PHONE_RESTRICTED' : cfg.write==='true') {
            actions.append(action(row.hasPhone?'修改号码':'补充号码',()=>api.showEdit(row)));
        }
        if (cfg.smsSuppression==='true')appendSmsBlock(actions,row,payload=>api.call('suppression.change',payload),refresh);
        if (cfg.consent==='true' && row.phoneMasked){
            const renew=row.smsSuppressionReason==='UNSUBSCRIBE';
            actions.append(action(renew?'登记重新订阅':'短信授权与退订',()=>api.showConsent(row,renew)));
        }
        el.hidden=false;
    }
    async function sync() {
        const current=++revision;
        const elements=Array.from(document.querySelectorAll(selector)).filter(el=>profile(el));
        const ids=Array.from(new Set(elements.map(profile)));
        for (let i=0;i<ids.length;i+=100) {
            const batch=ids.slice(i,i+100);
            const result=await api.call('profile.list',{profileIds:batch});
            if (current!==revision || !root.isConnected) return;
            const byId=new Map(result.rows.map(item=>[item.profile,item]));
            for (const el of elements) {
                if (!el.isConnected || !batch.includes(profile(el))) continue;
                if (byId.has(profile(el))) render(el,byId.get(profile(el)));
                else if (el.hasAttribute('data-ci-detail')) {
                    renderContactSummary(el,null);
                }
            }
        }
    }
    function refresh(){
        if (!root.isConnected) return;
        const filtered=document.querySelector('select[name="storeSource"]')?.value;
        for (const el of document.querySelectorAll(selector+', [data-ci-phone-heading]')) el.hidden=true;
        if (filtered) { revision++; return; }
        for (const cell of document.querySelectorAll('[data-ci-phone]')) {
            cell.textContent='—';
            if (cell.tagName==='TD') cell.hidden=false;
        }
        for (const el of document.querySelectorAll('[data-ci-phone-heading]')) el.hidden=false;
        sync().catch(()=>message('手机号信息暂时无法加载，原客户功能仍可使用。'));
    }
    const observer=new MutationObserver(records=>{
        if (records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeType===1 && (n.matches(selector)||n.querySelector(selector))))) refresh();
    });
    for (const id of ['customer-results','customer-list-dialog-body']) {
        const region=document.getElementById(id);
        if (region) observer.observe(region,{subtree:true,childList:true});
    }
    root.addEventListener('contacts-changed',refresh);
    const source=document.querySelector('select[name="storeSource"]');
    source?.addEventListener('change',refresh);
    source?.form?.addEventListener('reset',()=>queueMicrotask(refresh));
    refresh();
}
