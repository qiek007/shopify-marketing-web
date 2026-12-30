const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const code = readFileSync(join(__dirname,'../../main/resources/META-INF/resources/shopify/js/contact-summary.js'),'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
function element(tag) {
    return {tag,children:[],append(...nodes){this.children.push(...nodes);},
        setAttribute(name,value){this[name]=value;},
        get textContent(){return this.children.map(n=>n.textContent??n).join(' ');},
        set textContent(value){this.children=[value];}};
}
function box(profile='A') {
    return {hidden:true,isConnected:true,dataset:{ciDetail:profile},replaceChildren(...nodes){
        this.children=nodes;
        this.textContent=nodes.map(n=>n.textContent).join(' ');
    }};
}
function setup(overrides={}) {
    return vm.runInNewContext(code.replaceAll('export function','function')+'\n({renderContactSummary,mountContactDialog,appendSmsBlock})',{
        document:{createElement:element},URL,AbortController,location:{origin:'https://shop.test',href:'https://shop.test/segments'},
        ...overrides
    });
}
const customer={phoneMasked:'+86****0712',hasPhone:true,phoneRegion:'CN',smsConsent:'SUBSCRIBED',smsEligible:true};
test('contact details show only masked numbers, region, consent and eligibility',()=>{
    const el=box();
    const {renderContactSummary:render}=setup();
    const actions=render(el,{...customer,phone:'+8611111111111'});
    const [facts,buttons]=el.children;
    assert.equal(actions,buttons);
    assert.equal(facts.className,'ci-contact-facts');
    assert.equal(facts.children[0].className,'ci-number');
    assert.equal(facts.children.length,3);
    assert.doesNotMatch(el.textContent,/短信抑制名单/);
    assert.match(el.textContent,/\+86\*{4}0712.*归属地.*CN.*短信订阅.*已订阅.*短信营销资格.*具备资格/);
    assert.doesNotMatch(el.textContent,/111111/);
    render(el,{...customer,smsConsent:'UNKNOWN',reason:'UNKNOWN',smsEligible:false});
    assert.match(el.textContent,/未知.*缺少授权/);
    render(el,{...customer,smsConsent:'UNSUBSCRIBED',smsEligible:false,reason:'UNSUBSCRIBED'});
    assert.match(el.textContent,/已退订.*已退订/);
    render(el,{...customer,smsConsent:'UNSUBSCRIBED',smsEligible:false,reason:'UNSUBSCRIBED',smsSuppressed:true});
    assert.match(el.textContent,/短信抑制名单.*是/);
    render(el,{...customer,smsSuppressed:false});
    assert.match(el.textContent,/短信抑制名单.*否/);
    assert.equal(el.children[0].children.length,4);
    render(el,{...customer,smsSuppressed:true,smsSuppressionReason:'MANUAL',smsEligible:false,reason:'SUPPRESSED'});
    assert.match(el.textContent,/人工抑制.*已抑制/);
    render(el,{...customer,reason:'PHONE_RESTRICTED'});
    assert.doesNotMatch(el.textContent,/0712|CN|具备资格/);
    render(el,{hasPhone:false,smsConsent:'UNKNOWN',reason:'PHONE_MISSING'});
    assert.match(el.textContent,/未填写.*缺少手机号/);
    render(el,null);
    assert.match(el.textContent,/暂无可显示/);
});
function popup(allowed=true) {
    let observe,close,active=null;
    const requests=[];
    const dialog={open:true,querySelector:()=>active,addEventListener:(_,fn)=>{close=fn}};
    const marker={dataset:{ciReader:'/panel?shop=shop.test'},closest:()=>dialog};
    const view=setup({
        MutationObserver:class {constructor(fn){observe=fn} observe(){}},
        DOMParser:class {parseFromString(){return {getElementById:()=>({dataset:{
            shop:'shop.test',csrf:'fixture',profileLookup:String(allowed),base:'/contacts/'
        }})}}},
        fetch:async (url,options)=>{
            assert.equal(url.searchParams.get('shop'),'shop.test');
            if(url.pathname==='/panel')return {ok:true,text:async()=>''};
            assert.equal(url.pathname,'/contacts/profile.list');
            assert.equal(options.headers['X-Contact-CSRF'],'fixture');
            return new Promise(resolve=>requests.push({
                ...JSON.parse(options.body),signal:options.signal,
                reply:rows=>resolve({ok:true,json:async()=>({rows})})
            }));
        }
    });
    view.mountContactDialog(marker);
    return {requests,open(el){active=el;observe()},close(){dialog.open=false;close()}};
}
test('group and campaign dialogs ignore obsolete results and abort on close',async()=>{
    const p=popup(),first=box('first'),second=box('second');
    p.open(first);await tick();
    p.open(second);await tick();
    assert.equal(p.requests.length,2);
    assert.equal(p.requests[0].signal.aborted,true);
    assert.deepEqual(p.requests[1].profileIds,['second']);
    p.requests[1].reply([{...customer,profile:'second'}]);await tick();
    p.requests[0].reply([{...customer,profile:'first'}]);await tick();
    assert.equal(first.hidden,true);
    assert.match(second.textContent,/0712/);
    const third=box('third');
    p.open(third);await tick();p.close();
    p.requests[2].reply([{...customer,profile:'third'}]);await tick();
    assert.equal(third.hidden,true);
});
test('profile lookup is never requested when contact access is unavailable',async()=>{
    const p=popup(false),el=box();
    p.open(el);await tick();
    assert.equal(p.requests.length,0);
    assert.equal(el.hidden,true);
});

test('only manual SMS blocks are reversible from the customer card',async()=>{
    const actions=[],sent=[];
    const {appendSmsBlock}=setup({document:{createElement:()=>({setAttribute(){}})},confirm:()=>true,
        crypto:require('node:crypto').webcrypto});
    const el={append:button=>actions.push(button)};
    const row={...customer,customerId:'C1',version:3,smsSuppressed:true};
    const change=async d=>{sent.push(d);return {action:'UPDATED'}};
    for(const reason of ['UNSUBSCRIBE','IMPORT','PROVIDER'])
        appendSmsBlock(el,{...row,smsSuppressionReason:reason},change,()=>{});
    appendSmsBlock(el,{...row,phoneMasked:null,smsSuppressed:false},change,()=>{});
    assert.equal(actions.length,0);
    appendSmsBlock(el,{...row,smsSuppressed:false},change,()=>{});
    appendSmsBlock(el,{...row,smsSuppressionReason:'MANUAL'},change,()=>{});
    assert.deepEqual(actions.map(x=>x.textContent),['加入短信抑制名单','解除人工抑制']);
    for(const button of actions)await button.onclick();
    assert.deepEqual(sent.map(r=>r.confirm),['SMS_ADD','SMS_RELEASE']);
    assert.ok(sent.every(r=>r.expectedVersion===3 && !r.smsConsent && !r.phone && !r.email));
});
