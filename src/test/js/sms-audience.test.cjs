const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

function element(tag, textContent = '') {
    return {
        tag, textContent, children: [], value: '',
        append(...nodes) {
            for (const n of nodes.filter(v => typeof v === 'object')) {
                this.children.push(n);
                n.parent = this;
            }
        },
        add(option) { if (!this.children.length) this.value = option.value; this.append(option); },
        replaceChildren(...nodes) { this.children = []; this.append(...nodes); },
        remove() { this.parent.children = this.parent.children.filter(v => v !== this); },
        setAttribute(k, v) { this[k] = v; },
        isConnected:true,addEventListener(type,fn){this[type+'Handler']=fn}, focus() {},scrollIntoView(){},
        showModal(){this.open=true},close(){this.open=false;this.closeHandler?.()}
    };
}

function fixture(pageOptions={}){
    const source=readFileSync(join(__dirname,'../../main/resources/META-INF/resources/shopify/js/sms-plans.js'),'utf8');
    const mount=vm.runInNewContext(source.replace('export function mount','function mount')+'\nmount;',{
        URL,location:{origin:'https://example.test'},setTimeout,clearTimeout,confirm:()=>true,
        fetch:async()=>({ok:true,json:async()=>['会员','复购','退款']}),
        Option:function(name,value){return {...element('option',name),value}}
    });
    const pane=element('section'),requests=[],tables=[];
    const flatten=n=>[n,...n.children.flatMap(flatten)];
    const all=()=>flatten(pane);
    const button=label=>all().find(n=>n.tag==='button'&&n.textContent===label);
    const menus=()=>all().filter(n=>n.tag==='details');
    async function open(i){
        const menu=menus()[i];menu.open=true;menu.ontoggle();
        await new Promise(resolve=>setImmediate(resolve));
    }
    function select(name,value,checked=true){
        const control=all().find(n=>n.name===name&&n.value===value);
        assert.ok(control,name+' '+value);
        control.checked=checked;control.onchange();
    }
    const plans=mount({
        root:{dataset:{shop:'example.test',tags:'/tags',viewCustomers:'true',customerBase:'/app',selfActor:'web:org:me',selfName:'当前用户'}},el:()=>pane,make:element,
        time:n=>String(n),label:k=>k,money:n=>String(n),table:(_,header,rows)=>tables.push({header,rows}),data:{rates:[],templates:[]},
        home:{segments:[{id:'vip',name:'VIP'},{id:'new',name:'新客'},{id:'test',name:'测试'}],contacts:[],pages:[],plans:[],...pageOptions.home},
        tools:pageOptions.tools,random:()=>'local',run:fn=>fn(),note:()=>{},call:(op,request)=>{
            if(pageOptions.request)return pageOptions.request(request);
            assert.equal(op,'plan');assert.equal(request.action,'audiencePreview');
            return new Promise(resolve=>requests.push({...request,rules:JSON.parse(request.rules),resolve}));
        }
    });
    return {plans,all,button,open,select,requests,tables,preview:()=>button('预览受众').onclick()};
}
const batch=(n,nextCursor)=>({size:n,matched:n,eligible:0,pendingConsent:n,nextCursor,
    rows:Array.from({length:n},(_,i)=>({displayName:'示例'+i,phoneMasked:'+852****0000',phoneRegion:'HK',smsConsent:'UNKNOWN',sourceType:'STORE'}))});

test('mail-style SMS picker requires explicit full-store consent and preserves the group link', async()=>{
    const f=fixture();
    f.plans.list();
    assert.equal(f.all().some(n=>n.textContent==='管理客户分组'),false);
    await f.button('新建短信活动').onclick();
    assert.equal(f.all().some(n=>n.textContent==='管理客户分组'),false);
    assert.equal(f.button('＋ 条件组'),undefined);
    await assert.rejects(f.preview(),/全店/);
    assert.equal(f.requests.length,0);
    f.select('allCustomersConfirmed','1');
    const first=f.preview();
    assert.equal(f.requests[0].rules.all,true);
    f.requests[0].resolve(batch(0));await first;
    f.plans.create('vip');
    const second=f.preview();
    assert.deepEqual(f.requests[1].rules.groups,[{join:'ANY',rules:[{field:'emailGroup',value:'vip'}]}]);
    f.requests[1].resolve(batch(1));await second;
    assert.equal(f.tables.at(-1).rows[0][1],'+852****0000');
});

test('combines segments with tags and applies global exclusions, stale previews cannot overwrite edits',async()=>{
    const f=fixture();f.plans.create('vip');
    await f.open(0);f.select('segmentIds','new');
    await f.open(1);f.select('includeTags','会员');f.select('includeTags','复购');
    f.select('includeTagMode','ALL');f.select('segmentTagRelation','OR');
    await f.open(2);f.select('excludeSegmentIds','test');
    await f.open(3);f.select('excludeTags','退款');
    const first=f.preview();
    assert.deepEqual(f.requests[0].rules,{join:'ANY',all:false,groups:[
        {join:'ANY',rules:[{field:'emailGroup',value:'vip'},{field:'emailGroup',value:'new'}]},
        {join:'ALL',rules:[{field:'tag',value:'会员'},{field:'tag',value:'复购'}]}
    ],exclude:[{field:'emailGroup',value:'test'},{field:'tag',value:'退款'}]});
    f.select('excludeTags','会员');
    f.requests[0].resolve(batch(1));await first;
    assert.equal(f.tables.length,0);
    await assert.rejects(f.preview(),/同一标签/);
    f.select('excludeTags','会员',false);
    f.select('segmentTagRelation','AND');f.select('includeTagMode','ANY');
    const again=f.preview();
    assert.equal(f.requests[1].rules.join,'ALL');
    assert.equal(f.requests[1].rules.groups[1].join,'ANY');
    f.requests[1].resolve(batch(0));await again;
});

test('preview follows sparse cursors, pages masked rows and counts independently',async()=>{
    const f=fixture();f.plans.create('vip');
    const first=f.preview();
    f.requests[0].resolve(batch(0,'next'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(f.requests[1].previewCursor,'next');
    f.requests[1].resolve(batch(13,'more'));await first;
    assert.equal(f.tables.at(-1).rows.length,10);
    const count=f.button('计算总人数').onclick();
    assert.equal(f.requests[2].previewCursor,'more');
    f.requests[2].resolve(batch(2));await count;
    assert.ok(f.all().some(n=>String(n.textContent).includes('候选 15 位')));
    const next=f.button('下一页').onclick();
    assert.equal(f.requests[3].previewCursor,'more');
    f.requests[3].resolve(batch(2));await next;
    assert.equal(f.tables.at(-1).rows.length,5);
    await f.button('上一页').onclick();
    assert.equal(f.tables.at(-1).rows.length,10);
});


test('campaign previews show local guidance, isolate manual codes and ignore stale results',async()=>{
    const requests=[];
    let resolvePreview,rejectPreview;
    const home={mailPageDraft:true,templates:[{id:'t',name:'商品快报',digest:'h'}],pages:[{id:'live',title:'活动页',state:'LIVE'}]};
    const tools={mailTools:()=>({
        templatePicker:t=>t,utmFields:()=>null,
        compose:(_info,_saved,_inputs,_changed,message)=>{
            const controls=element('div');
            if(message)controls.append(message);
            return {element:controls,apply(){},managed:()=>false};
        },
        showContent:(host,html)=>host.replaceChildren(element('iframe',html))
    })};
    const f=fixture({home,tools,request:async r=>{
        requests.push(r);
        if(r.action==='inspect')return {fields:{campaignMessage:'活动默认文案',promoText:'促销文案'},missing:[],host:'demo.test',multiStoreProducts:true};
        if(r.action==='contentPreview')return new Promise((resolve,reject)=>{resolvePreview=resolve;rejectPreview=reject});
        throw new Error('unexpected '+r.action);
    }});
    f.plans.create('vip');
    const manual=()=>f.all().find(n=>n.placeholder==='仅用于网页的公共优惠码');
    assert.equal(manual().parent.hidden,true);
    f.select('smsPageSource','HOSTED');
    manual().value='OLD';
    f.select('smsPageSource','MAIL');
    assert.equal(manual().parent.hidden,true);
    assert.ok(f.button('内容预览').disabled);
    assert.ok(f.button('生成预览链接').disabled);
    assert.ok(f.all().some(n=>n.role==='status'&&n.textContent.includes('请选择')));
    const picker=f.all().find(n=>n.tag==='select'&&n.children.some(x=>x.value==='t'));
    picker.value='t';await picker.onchange();
    assert.equal(f.button('内容预览').disabled,false);
    assert.ok(!f.all().some(n=>n.tag==='h3'&&n.textContent.includes('网页参数')));
    const messages=f.all().filter(n=>n.value==='活动默认文案');
    assert.equal(messages.length,1);
    assert.notEqual(messages[0].parent.parent.className,'sp-grid');
    assert.ok(f.all().some(n=>n.value==='促销文案'));
    messages[0].value='本周新品上线';messages[0].oninput();
    const preview=()=>f.all().find(n=>n.className==='sp-content-preview');
    assert.equal(preview(),undefined);
    assert.ok(f.all().some(n=>n.role==='status'&&n.textContent.includes('可混选已授权网店')&&n.textContent.includes('手填网址仅允许 demo.test')));
    const problem='第 2 件商品「滑雪板」（second.example）：来源网店已暂停，请恢复网店或移除此商品。';
    const invalid=f.button('内容预览').onclick();
    rejectPreview(new Error(problem));
    await assert.rejects(invalid,/second.example/);
    const feedback=f.all().find(n=>n.role==='status'&&n.textContent===problem);
    assert.equal(feedback.className,'bad');
    messages[0].oninput();
    assert.equal(feedback.textContent,'');
    const first=f.button('内容预览').onclick();
    assert.equal(requests.at(-1).action,'contentPreview');
    assert.equal(requests.at(-1).coupon,'');
    assert.equal(JSON.parse(requests.at(-1).values).campaignMessage,'本周新品上线');
    resolvePreview({contentHtml:'fresh'});await first;
    assert.equal(preview().children[0].textContent,'fresh');
    assert.equal(f.all().find(n=>n.tag==='dialog').open,true);
    f.button('关闭').onclick();
    assert.equal(preview(),undefined);
    const pending=f.button('内容预览').onclick();
    f.select('smsPageSource','EXTERNAL');
    resolvePreview({contentHtml:'outdated'});await pending;
    assert.ok(!f.all().some(n=>n.tag==='iframe'));
    assert.equal(manual().parent.hidden,true);
    assert.equal(f.button('预览页面').disabled,false);
});

test('inline landing sources stay exclusive and a changed parameter invalidates the preview',async()=>{
    const events=[];
    const home={mailPageDraft:true,templates:[{id:'t',name:'商品快报',digest:'h'}],pages:[{id:'live',title:'活动页',state:'LIVE'}]};
    const f=fixture({home,request:async request=>{
        events.push(request);
        switch(request.action){
            case 'inspect':return {host:'demo.test',fields:{campaignMessage:'本周优惠',product1Url:''},missing:['product1Url']};
            case 'page':return {id:'prepared'};
            case 'preview':return {entry:'https://demo.test/preview',stop:'https://demo.test/stop',rendered:'demo'};
            case 'draft':throw new Error('mock draft received');
            default:throw new Error('unexpected '+request.action);
        }
    }});
    f.plans.create('vip');
    const fields=()=>f.all().filter(n=>n.tag==='input');
    const hasPreview=()=>f.all().some(n=>n.href==='https://demo.test/preview');
    const selectList=id=>f.all().find(n=>n.tag==='select'&&n.children.some(x=>x.value===id));
    assert.deepEqual(f.all().filter(n=>n.tag==='h3').map(n=>n.textContent).slice(2),['03　短信内容','04　页面地址','05　排期与预算']);
    fields().find(n=>n.type==='url').value='https://demo.test/item';
    await f.button('预览页面').onclick();
    assert.equal(events.at(-1).destination,'https://demo.test/item');
    assert.equal(hasPreview(),true);
    f.select('smsPageSource','HOSTED');
    assert.equal(hasPreview(),false);
    selectList('live').value='live';
    await f.button('预览页面').onclick();
    assert.equal(events.at(-1).pageId,'live');
    assert.equal(events.at(-1).destination,undefined);
    f.select('smsPageSource','MAIL');
    const picker=selectList('t');
    picker.value='t';await picker.onchange();
    assert.ok(fields().some(n=>n.value==='本周优惠'));
    await assert.rejects(f.button('预览页面').onclick(),/必填/);
    assert.ok(f.all().some(n=>n.role==='status'&&n.textContent.includes('必填')));
    const product=fields().find(n=>n.required);
    product.value='/products/p1';product.oninput();
    await f.button('预览页面').onclick();
    await f.button('预览并估价').onclick();
    assert.equal(events.filter(r=>r.action==='page').length,1);
    assert.equal(events.at(-1).pageId,'prepared');
    assert.ok(hasPreview());
    fields().find(n=>n.placeholder==='例如 香港会员专享').value='模拟活动';
    fields().find(n=>n.placeholder==='例如 20.00').value='10';
    await assert.rejects(f.button('保存草稿').onclick(),/mock draft received/);
    assert.ok(f.all().some(n=>n.role==='status'&&n.textContent==='mock draft received'));
    assert.equal(events.at(-1).pageId,'prepared');
    assert.equal(events.at(-1).mode,'MAIL');
    assert.equal(JSON.parse(events.at(-1).values).product1Url,'/products/p1');
    product.value='/products/p2';product.oninput();
    assert.equal(hasPreview(),false);
    await assert.rejects(f.button('保存草稿').onclick(),/mock draft received/);
    assert.equal(events.at(-1).pageId,'');
    assert.equal(JSON.parse(events.at(-1).values).product1Url,'/products/p2');
    assert.equal(events.some(r=>r.action==='publish'),false);
});

test('new SMS activities have one validity period, role limited actions and no paid-customer switch',async()=>{
    for(const admin of [true,false]){
        const calls=[];
        const f=fixture({home:{activityVersion:217,canApprove:admin,canFreeze:true},request:async r=>{
            calls.push(r);throw new Error('draft observed');
        }});
        f.plans.create('vip');
        assert.ok(f.button('提交审批'));
        assert.equal(!!f.button('立即发送'),admin);
        assert.equal(!!f.button('定时发送'),admin);
        const headings=f.all().filter(n=>n.tag==='h3');
        assert.deepEqual(headings.map(n=>n.textContent),['01　基本信息','02　选择受众','03　短信内容','04　页面地址']);
        const basic=headings[0].parent;
        const row=basic.children[2];
        assert.equal(row.className,'sp-grid');
        assert.deepEqual(row.children.map(label=>label.children[0].placeholder),['7～60','例如 20.00']);
        assert.ok(basic.children.some(n=>n.tag==='p'&&n.textContent.includes('退订链接持续有效')));
        assert.ok(!f.all().some(n=>n.type==='datetime-local'));
        const inputs=f.all().filter(n=>n.tag==='input');
        inputs.find(n=>n.type==='url').value='https://demo.test/item';
        inputs.find(n=>n.placeholder==='例如 香港会员专享').value='示例';
        inputs.find(n=>n.placeholder==='例如 20.00').value='20';
        const validity=inputs.find(n=>n.placeholder==='7～60');
        validity.value='61';
        await assert.rejects(f.button('保存草稿').onclick(),/7～60/);
        assert.equal(calls.length,0);
        validity.value='30';
        await assert.rejects(f.button('提交审批').onclick(),/draft observed/);
        assert.equal(calls[0].validDays,30);
        for(const k of ['skipPaid','dual','cutoff','due','ends','expires','daysAfter'])assert.ok(!(k in calls[0]));
    }
});
test('SMS repeat interval defaults to 24 hours, persists zero and rejects invalid hours before saving',async()=>{
    const calls=[];
    const f=fixture({home:{activityVersion:217,wholeHold:true,approvalFirst:true,repeatIntervalSupported:true,
        canApprove:true,canDispatch:true,canFreeze:true},request:async r=>{calls.push(r);throw new Error('draft observed');}});
    f.plans.create('vip');
    const inputs=f.all().filter(n=>n.tag==='input');
    inputs.find(n=>n.type==='url').value='https://demo.test/item';
    inputs.find(n=>n.placeholder==='例如 香港会员专享').value='活动';
    const hours=inputs.find(n=>n.name==='repeatIntervalHours');
    assert.equal(String(hours.value),'24');
    assert.equal(hours.parent.parent.parent.children[0].textContent,'01　基本信息');
    for(const v of ['','-1','1.2','8761','bad']){
        hours.value=v;
        await assert.rejects(f.button('提交审批').onclick(),/重复发送间隔/);
    }
    assert.equal(calls.length,0);
    for(const [label,v] of [['保存草稿','24'],['提交审批','0'],['定时发送','8760'],['立即发送','0']]){
        hours.value=v;
        await assert.rejects(f.button(label).onclick(),/draft observed/);
        assert.equal(calls.at(-1).repeatIntervalHours,Number(v));
    }
});

test('editing and copying preserve zero hours and older drafts can retain the account interval',async()=>{
    for(const [hours,copy,expected] of [[0,false,'0'],[0,true,'0'],[12,true,'12'],[undefined,false,''],[undefined,true,'24']]){
        const plan={id:'repeat',name:'活动',revision:1,validDays:7,state:'DRAFT',mode:'EXTERNAL',destination:'https://demo.test/item',
            body:'Hi {{link}}',spec:{validDays:7,repeatIntervalHours:hours,rules:{all:true,groups:[],exclude:[]}}};
        const calls=[];
        const f=fixture({home:{activityVersion:217,canApprove:true,wholeHold:true,repeatIntervalSupported:true,plans:[plan]},
            request:async r=>{
                if(r.action==='report')return {plan};
                calls.push(r);throw new Error('observed');
            }});
        await f.plans.list();
        const actions=f.tables[0].rows[0].at(-1).children;
        await (copy?actions.at(-1):actions[1]).onclick();
        const input=f.all().find(n=>n.name==='repeatIntervalHours');
        assert.equal(String(input.value),expected);
        await assert.rejects(f.button('保存草稿').onclick(),/observed/);
        if(expected==='')assert.ok(!('repeatIntervalHours' in calls[0]));
        else assert.equal(calls[0].repeatIntervalHours,Number(expected));
    }
});

test('direct and timed sending freeze first and require confirmation of the quoted revision',async()=>{
    for(const [caption,action] of [['立即发送','sendNow'],['定时发送','schedule']]){
        const calls=[];
        const home={enabled:true,activityVersion:217,canApprove:true,canDispatch:true,canFreeze:true,
            pages:[],plans:[],contacts:[],segments:[],templates:[]};
        const f=fixture({home,request:async r=>{
            calls.push(r);
            if(r.action==='draft')return {id:'id',revision:1};
            if(r.action==='freeze')return {revision:2};
            if(r.action==='home')return home;
            if(r.action==='report')return {plan:{id:'id',mode:'EXTERNAL',state:'REVIEW',name:'Test',body:'Hello',
                revision:3,budget:1000,spec:{validDays:7,rules:{all:true,exclude:[]}}},
                run:{id:'batch',quoted:123,selected:2,exclusions:{}},audit:[],regions:[]};
            throw new Error('confirmed');
        }});
        f.plans.create('vip');
        const inputs=f.all().filter(n=>n.tag==='input');
        inputs.find(n=>n.type==='url').value='https://demo.test/item';
        inputs.find(n=>n.placeholder==='例如 香港会员专享').value='示例';
        inputs.find(n=>n.placeholder==='例如 20.00').value='20';
        await f.button(caption).onclick();
        assert.deepEqual(calls.map(x=>x.action),['draft','freeze','home','report']);
        const confirm=f.button('确认'+caption);
        if(action==='schedule'){
            await confirm.onclick();assert.equal(calls.length,4);
            f.all().find(n=>n.type==='datetime-local').value=new Date(Date.now()+3600000).toISOString();
        }
        await assert.rejects(confirm.onclick(),/confirmed/);
        const send=calls.at(-1);
        assert.equal(send.action,action);assert.equal(send.revision,3);assert.equal(send.quoted,123);
        assert.equal(send.run,'batch');assert.equal(send.due>0,action==='schedule');
    }
});

test('whole activity funding removes the budget and confirms exact hold and resulting balance',async()=>{
    for(const balance of [400000,500000]){
        const calls=[];
        const home={enabled:true,activityVersion:217,wholeHold:true,canApprove:true,canDispatch:true,canFreeze:true,
            pages:[],plans:[],contacts:[],segments:[],templates:[]};
        const f=fixture({home,request:async r=>{
            calls.push(r);
            if(r.action==='draft')return {id:'id',revision:1};
            if(r.action==='freeze')return {revision:2};
            if(r.action==='home')return home;
            if(r.action==='report')return {plan:{id:'id',mode:'EXTERNAL',state:'REVIEW',name:'活动',body:'Hi',
                revision:3,budget:415800,spec:{prepay:true,validDays:7,repeatIntervalHours:0,rules:{all:true,exclude:[]}}},
                run:{id:'batch',quoted:415800,selected:2,frozen:100,exclusions:{}},
                totalParts:6,available:balance,waitingCost:415800,audit:[],regions:[]};
            throw new Error('confirmed');
        }});
        f.plans.create('vip');
        const inputs=f.all().filter(n=>n.tag==='input');
        assert.ok(!inputs.some(n=>n.placeholder==='例如 20.00'));
        inputs.find(n=>n.type==='url').value='https://demo.test/item';
        inputs.find(n=>n.placeholder==='例如 香港会员专享').value='活动';
        await f.button('立即发送').onclick();
        assert.equal(calls[0].prepay,true);
        assert.ok(!('budget' in calls[0]));
        assert.equal(calls.length,4);
        const confirm=f.button('确认立即发送');
        assert.equal(confirm.disabled,balance<415800);
        assert.ok(f.all().some(n=>n.textContent==='6 段'));
        assert.ok(f.all().some(n=>n.tag==='dd'&&n.textContent==='不限制'));
        assert.ok(f.all().some(n=>n.tag==='strong'&&n.textContent==='不限制'));
        if(balance<415800){
            assert.ok(f.all().some(n=>String(n.textContent).includes('尚差 15800')));
            await confirm.onclick();assert.equal(calls.length,4);
        }else{
            assert.ok(f.all().some(n=>n.textContent==='84200'));
            await assert.rejects(confirm.onclick(),/confirmed/);
            assert.equal(calls.at(-1).prepay,true);
            assert.equal(calls.at(-1).quoted,415800);
        }
    }
});

test('a higher price requires an explicit confirmation of only the uncovered difference',async()=>{
    const calls=[];
    const f=fixture({home:{wholeHold:true,activityVersion:217,canApprove:true,canDispatch:true,
        plans:[{id:'id',name:'Test',mode:'EXTERNAL',state:'REQUOTED'}]},request:async r=>{
        calls.push(r);
        if(r.action==='report')return {plan:{id:'id',mode:'EXTERNAL',state:'REQUOTED',name:'Test',body:'Hi',
            revision:7,budget:8000,spec:{prepay:true,validDays:7,rules:{all:true,exclude:[]}}},
            run:{id:'batch',quoted:12000,selected:2,frozen:100,exclusions:{}},reserve:{funded:8000,held:4000,
                remaining:4000,returned:0,unsettled:0,charged:4000},waitingCost:8000,totalParts:2,available:5000,audit:[],regions:[]};
        throw new Error('confirmed difference');
    }});
    f.plans.list();
    await f.tables[0].rows[0].at(-1).children[0].onclick();
    assert.equal(f.button('批准'),undefined);
    assert.equal(f.button('恢复发送'),undefined);
    for(const title of ['活动资金','累计预扣','已扣费','仍冻结','已退回'])assert.ok(!f.all().some(n=>n.textContent===title));
    await f.button('核对新报价').onclick();
    assert.equal(calls.length,1);
    assert.ok(f.all().some(n=>n.textContent==='1000'));
    await assert.rejects(f.button('确认新报价并恢复').onclick(),/confirmed difference/);
    assert.equal(calls.at(-1).action,'confirmPrice');
    assert.equal(calls.at(-1).delta,4000);
    assert.equal(calls.at(-1).quoted,12000);
});

test('SMS detail follows campaign sections, shows the draft only once and keeps preview actions local',async()=>{
    const requests=[];
    const p={id:'ad',name:'限时礼遇',state:'DRAFT',body:'Hi {{name}} {{link}}',mode:'HOSTED',
        spec:{memo:'春季',validDays:7,prepay:true,mailPage:{template:'t'},rules:{all:true,exclude:[]}},
        page_id:'page',page_state:'DRAFT',page_title:'活动网页',revision:1};
    const f=fixture({tools:{mailTools:()=>({showContent:(el,html)=>el.replaceChildren(element('iframe',html))})},
        home:{plans:[p],templates:[{id:'t',name:'新品精选'}],canApprove:true,canFreeze:true},
        request:async q=>{
            requests.push(q.action);
            if(q.action==='report')return {plan:p,summary:[],actorNames:{'web:d:owner':'林青'},
                audit:[{action_name:'draft',revision:1,actor:'web:d:owner',stamp:10}]};
            if(q.action==='savedPreview'){
                assert.equal(q.id,p.id);assert.equal(q.pageId,'page');assert.equal(q.revision,1);
                return {contentHtml:'saved'};
            }
            throw new Error(q.action);
        }});
    f.plans.list();
    await f.tables[0].rows[0].at(-1).children[0].onclick();
    const section=cls=>f.all().find(n=>n.className?.split(' ').includes(cls));
    assert.ok(section('campaign-detail-heading'));
    assert.ok(section('campaign-command-bar'));
    assert.equal(section('campaign-policy-strip').children.length,6);
    const cards=section('campaign-kpi-grid').children;
    assert.equal(cards.length,6);
    assert.deepEqual(cards.at(-1).children.map(n=>n.textContent),['短信退订','—','尚未发送']);
    assert.equal(section('campaign-detail-grid').children.length,2);
    assert.ok(f.all().some(n=>n.textContent==='草稿'));
    assert.ok(!section('sp-delivery-task'));
    assert.equal(section('campaign-detail-grid').children[1],section('sp-landing-preview'));
    for(const title of ['活动操作记录','短信正文','活动备注 · 春季','新品精选','林青'])assert.ok(f.all().some(n=>n.textContent===title),title);
    for(const title of ['返回活动列表','刷新详情','提交审批','编辑草稿','预览页面'])assert.ok(f.button(title),title);
    assert.ok(!f.button('立即发送'));
    assert.ok(!f.all().some(n=>n.textContent==='两级追踪'));
    assert.deepEqual(requests,['report']);
    assert.ok(!f.button('发布落地页'));
    await f.button('预览页面').onclick();
    assert.deepEqual(requests,['report','savedPreview']);
    assert.equal(f.all().find(n=>n.tag==='dialog').open,true);
    assert.equal(f.all().find(n=>n.tag==='iframe').textContent,'saved');
    assert.ok(!f.all().some(n=>n.textContent==='查看预览页'));
    f.button('关闭').onclick();
    assert.ok(!f.all().some(n=>n.tag==='dialog'));
});
test('SMS detail keeps results, archive actions and delivery controls separate',async()=>{
    const p={id:'ad',name:'春季',state:'ARCHIVED',approver:'web:org:me',body:'Hi',mode:'EXTERNAL',destination:'https://example.test',
        spec:{validDays:7,activeAt:10,archivedAt:90,rules:{all:true,exclude:[]}},ends:80,revision:5};
    const requests=[];
    const f=fixture({home:{plans:[p],canApprove:true},request:async request=>{
        requests.push(request);
        if(request.action==='orders')return {rows:[]};
        if(request.action==='detail'&&request.lifecycle==='VIEW')return {rows:[]};
        if(request.action==='detail')return {size:10,total:11,rows:[{customerId:'abc&9',customerName:'林青',phone:'+852****2222',
            region:'HK',parts:3,amount:12,status:'DELIVERED',accepted:5,reported:10,entry:2,entryAt:30,orders:1,paidAt:50}]};
        return {plan:p,run:{id:'x',selected:9,quoted:40,exclusions:{}},
        regions:[],summary:[{status:'DELIVERED',recipients:7}],events:[{event_type:'ENTRY',people:4}],
        orders:[{winner:'SMS',orders:2},{winner:'EMAIL',orders:7}],trend:[],stops:1,
        creator:{actor:'web:org:absent',stamp:1},actorNames:{'web:org:u':'执行同事'},
        audit:[{action_name:'archive',actor:'system',stamp:90},{action_name:'schedule',actor:'web:org:u',stamp:20},
            {action_name:'approve',actor:'web:org:me',stamp:15}]}}});
    f.plans.list();
    await f.tables[0].rows[0].at(-1).children[0].onclick();
    const actors=f.all().find(n=>n.className==='sp-actors').children;
    assert.deepEqual(actors.map(a=>a.children[1].textContent),['姓名未记录','当前用户','执行同事']);
    assert.ok(!f.tables.some(t=>t.header.includes('操作人')));
    const history=f.button('操作明细（3）');
    assert.equal(history['aria-haspopup'],'dialog');
    history.onclick();
    const dialog=f.all().find(n=>n.tag==='dialog');
    assert.equal(dialog.open,true);
    assert.equal(dialog['aria-label'],'活动操作明细');
    const log=f.tables.find(t=>t.header.includes('操作人'));
    assert.deepEqual(Array.from(log.rows,row=>row[1]),['系统','执行同事','当前用户']);
    assert.deepEqual(Array.from(log.rows,row=>row[2]),['到期归档','定时发送','批准报价']);
    f.button('关闭').onclick();
    assert.ok(!f.all().includes(dialog));
    history.onclick();
    assert.equal(f.all().filter(n=>n.tag==='dialog').length,1);
    f.button('关闭').onclick();
    assert.equal(actors[1].children[2].textContent,'15');
    assert.equal(actors[2].children[2].textContent,'20');
    assert.ok(!f.tables.some(t=>t.header.includes('短信 ROAS')));
    const kpi=f.all().find(n=>n.className==='campaign-kpi-grid');
    assert.deepEqual(kpi.children.map(n=>String(n.children[1].textContent)),['9','7','7','4','2','1']);
    assert.equal(kpi.children.at(-1).children[2].textContent,'退订率 14.29%');
    assert.ok(!f.all().some(n=>n.textContent==='确认退订'&&n.tag==='small'));
    for(const label of ['导出报告','复制活动','查询','归因订单'])assert.ok(f.button(label),label);
    assert.deepEqual(requests.map(x=>x.action),['report','detail']);
    const grid=f.tables.find(t=>t.header.includes('链接访问'));
    const link=grid.rows[0][0].children[0];
    assert.equal(link['data-customer-detail-url'],'/app/campaigns/detail/customer?shop=example.test&customerId=abc%269');
    assert.equal(link.textContent,'林青');
    assert.equal(grid.rows[0][4].children[0].textContent,'2 次');
    assert.equal(grid.rows[0][7].children[0].textContent,'1 单');
    await f.button('下一页').onclick();
    assert.equal(requests.at(-1).page,2);
    assert.equal(requests.at(-1).size,10);
    const state=f.all().find(n=>n['aria-label']==='执行状态');
    state.value='ENTRY';await state.onchange();
    assert.equal(requests.at(-1).lifecycle,'ENTRY');
    assert.equal(requests.at(-1).page,1);
    await f.button('归因订单').onclick();
    assert.equal(requests.at(-1).action,'orders');
    await f.button('返回发送明细').onclick();
    assert.equal(requests.at(-1).lifecycle,'ENTRY');
    state.value='VIEW';await state.onchange();
    assert.ok(f.button('查看全部'));
    await f.button('查看全部').onclick();
    assert.equal(requests.at(-1).lifecycle,'');
    for(const label of ['恢复发送','取消活动','提交审批','立即发送'])assert.ok(!f.button(label),label);
});

test('approval-first submission never freezes and an old zero quote does not disable approval',async()=>{
    for(const legacy of [false,true]){
        const p={id:'p',state:legacy?'REVIEW':'PENDING_APPROVAL',name:'HK',mode:'EXTERNAL',revision:2,
            spec:{validDays:7,prepay:true,approvalFirst:!legacy,rules:{all:true,exclude:[]}}};
        const home={plans:[p],enabled:true,activityVersion:217,wholeHold:true,approvalFirst:true,canApprove:true,
            pages:[],canFreeze:true,canDispatch:true,origins:[],contacts:[],segments:[]};
        const calls=[];
        const f=fixture({home,request:async r=>{
            calls.push(r.action);
            if(r.action==='draft')return {id:p.id,revision:1};
            if(r.action==='submit')return {id:p.id,revision:2};
            if(r.action==='home')return home;
            if(r.action==='report')return {plan:p,run:legacy?{id:'old',selected:0,quoted:0,pendingConsent:1,exclusions:{}}:null,regions:[]};
            throw new Error(r.action);
        }});
        if(legacy){
            f.plans.list();await f.tables[0].rows[0].at(-1).children[0].onclick();
        }else{
            f.plans.create('vip');
            f.all().find(n=>n.type==='url').value='https://demo.test/item';
            f.all().find(n=>n.placeholder==='例如 香港会员专享').value='示例';
            await f.button('提交审批').onclick();
            assert.deepEqual(calls,['draft','submit','home','report']);
        }
        assert.ok(!f.button('重新冻结')&&!f.button('立即发送'));
        assert.ok(!f.button('批准').disabled);
        await assert.rejects(f.button('批准').onclick(),/approveFreeze/);
    }
});
test('confirmation is required for a quoted unknown number on immediate and scheduled sends',async()=>{
    for(const action of ['立即发送','定时发送']){
        const p={id:'p',state:'APPROVED',name:'HK',mode:'EXTERNAL',revision:4,budget:69300,
            spec:{validDays:7,prepay:true,approvalFirst:true,rules:{all:true,exclude:[]}}};
        const calls=[];
        const f=fixture({home:{plans:[p],canApprove:true,approvalFirst:true,canDispatch:true},request:async r=>{
            calls.push(r);
            if(r.action==='report')return {plan:p,available:1000000,regions:[],run:{id:'new',selected:1,
                quoted:69300,confirmRequired:1,exclusions:{}}};
            throw new Error('confirmed');
        }});
        f.plans.list();await f.tables[0].rows[0].at(-1).children[0].onclick();
        await f.button(action).onclick();
        const submit=f.button('确认'+action);
        const permit=f.all().find(n=>n.type==='checkbox');
        assert.ok(!permit.checked&&submit.disabled);
        await submit.onclick();assert.equal(calls.length,1);
        permit.checked=true;permit.onchange();
        assert.equal(submit.disabled,false);
        if(action==='定时发送')f.all().find(n=>n.type==='datetime-local').value=new Date(Date.now()+3600000).toISOString();
        await assert.rejects(submit.onclick(),/confirmed/);
        assert.equal(calls.at(-1).confirmUnknown,true);
        assert.equal(calls.at(-1).unknownCount,1);
        assert.equal(calls.at(-1).run,'new');
    }
});

test('pending SMS preview, continuation and count use only the submitted plan revision',async()=>{
    for(const state of ['LOCKED','RESUBMIT']){
        const p={id:'pending',name:'锁定受众',state:'PENDING_APPROVAL',mode:'EXTERNAL',revision:8,
            spec:{validDays:7,prepay:true,approvalFirst:true,rules:{all:true,exclude:[]}}};
        const reads=[];
        const f=fixture({home:{plans:[p],approvalFirst:true,canApprove:true,canFreeze:true},request:async r=>{
            if(r.action==='report')return {plan:p,regions:[],approvalAudience:state};
            assert.equal(r.action,'audiencePreview');
            assert.equal(r.id,p.id);assert.equal(r.revision,p.revision);assert.ok(!('rules' in r));
            reads.push(r.previewCursor||'first');
            return r.previewCursor?batch(2,null):batch(11,'continue');
        }});
        f.plans.list();
        await f.tables[0].rows[0].at(-1).children[0].onclick();
        assert.ok(f.button('驳回至草稿'));
        if(state==='RESUBMIT'){
            assert.ok(!f.button('批准')&&!f.button('预览受众'));
        }else{
            assert.ok(f.button('批准'));
            await f.preview();
            await f.button('计算总人数').onclick();
            await f.button('下一页').onclick();
            assert.deepEqual(reads,['first','continue','continue']);
        }
    }
});

test('all SMS states share a single searchable list with the email-style controls',async()=>{
    const home={activityList:true,hasArchive:true,canReport:true,canApprove:true,canFreeze:true,approvalFirst:true,plans:[]};
    const calls=[];
    const rows=['DRAFT','PENDING_APPROVAL','ARCHIVED'].map((state,i)=>({id:'id'+i,state,name:'冬季'+i,validDays:7,revision:3,
        updated:20,archived:10,final_state:'DONE',committed:10,currency:'USD',mode:'EXTERNAL'}));
    const f=fixture({home,request:async r=>{
        calls.push(r);
        if(r.action==='activityList')return {rows:r.status?[rows[2]]:rows,page:r.page,total:31,size:r.size};
        if(r.action==='home')return {enabled:true,...home};
        if(r.action==='report')return {plan:{...rows[2],body:'Hi',spec:{rules:{groups:[],exclude:[]},validDays:7}},regions:[]};
        throw new Error(r.action);
    }});
    await f.plans.list();
    assert.equal(calls[0].status,'');
    assert.equal(f.button('已归档活动'),undefined);
    const actions=f.tables[0].rows.map(row=>row.at(-1).children.map(b=>b.textContent));
    assert.deepEqual(Array.from(actions),[['查看明细','编辑','提交审批','复制'],['查看并审批','撤回审批','复制'],['查看明细','复制']]);
    const field=name=>f.all().find(n=>n.name===name);
    field('q').value=' 冬季 ';field('status').value='ARCHIVED';
    field('fromDate').value='2026-12-01';field('toDate').value='2026-12-31';
    await f.all().find(n=>n.tag==='form').onsubmit({preventDefault(){}});
    assert.equal(calls.at(-1).q,'冬季');
    assert.equal(calls.at(-1).status,'ARCHIVED');
    assert.equal(calls.at(-1).fromDate,'2026-12-01');
    await f.button('下一页').onclick();
    assert.equal(calls.at(-1).page,2);
    await f.tables.at(-1).rows[0][0].onclick();
    await f.button('返回活动列表').onclick();
    assert.equal(calls.at(-1).page,2);
    assert.equal(field('status').value,'ARCHIVED');
    await f.button('清空条件').onclick();
    assert.equal(calls.at(-1).page,1);
    assert.equal(calls.at(-1).status,'');
    assert.equal(calls.at(-1).fromDate,'');
});
test('legacy SMS nodes merge archives without a separate tab or duplicated plans',async()=>{
    const home={hasArchive:true,canReport:true,plans:[{id:'a',name:'活动',state:'DONE'}]};
    const f=fixture({home,request:async r=>{
        assert.equal(r.action,'archives');
        return {rows:[{id:'b',name:'归档一'},{id:'a',name:'归档二'}],more:false};
    }});
    await f.plans.list();
    assert.equal(f.tables[0].rows.length,2);
    assert.equal(f.button('已归档活动'),undefined);
});

test('SMS message history opens immediately in a dialog, ignores closed responses and isolates errors',async()=>{
    const plan={id:'sms',name:'活动',state:'DONE',mode:'EXTERNAL',body:'Hi',spec:{activeAt:1,rules:{all:true}}};
    const requests=[];
    const f=fixture({home:{plans:[plan],canApprove:true},request:async q=>{
        if(q.action==='report')return {plan,regions:[],summary:[],events:[],orders:[]};
        if(q.action==='detail')return {rows:[{message_id:'m1',phone:'+852****2222',status:'ACCEPTED'}],total:1,size:10};
        assert.equal(q.action,'journey');
        assert.equal(q.message,'m1');
        return new Promise((resolve,reject)=>requests.push({resolve,reject}));
    }});
    await f.plans.list();
    await f.tables[0].rows[0][0].onclick();
    const button=f.tables.find(t=>t.header.includes('链接访问')).rows[0].at(-1);
    assert.equal(button['aria-haspopup'],'dialog');
    const first=button.onclick();
    assert.equal(f.all().find(n=>n.tag==='dialog').open,true);
    f.button('关闭').onclick();
    const second=button.onclick();
    const data={message:{accepted:3,attempted:1},journey:[{event_type:'ENTRY',stamp:4,link_id:''}],conversions:[]};
    requests[0].resolve(data);
    await first;
    assert.equal(f.tables.filter(t=>t.header.includes('客户行为')).length,0);
    requests[1].resolve({...data,message:{...data.message,status:'ACCEPTED'},batch:{provider_batch:'batch-1',recipients:21}});
    await second;
    assert.ok(f.all().some(n=>n.textContent==='发送批次 batch-1 · 共 21 个号码 · 本号码待回执'));
    assert.deepEqual(Array.from(f.tables.find(t=>t.header.includes('客户行为')).rows,r=>r[1]),['提交','受理','入口访问']);
    f.button('关闭').onclick();
    const third=button.onclick();
    requests[2].reject(new Error('offline'));
    await third;
    assert.ok(f.all().some(n=>n.textContent==='消息记录加载失败，请重试。'));
    f.button('关闭').onclick();
    assert.ok(!f.all().some(n=>n.tag==='dialog'||n.textContent==='消息记录加载失败，请重试。'));
});

test('SMS details only show valid hosted interactions and omit duplicate delivery and empty tracking tables',async()=>{
    const entry={event_type:'ENTRY',hits:2,people:1};
    const view={event_type:'VIEW',hits:3,people:2};
    const ignored={event_type:'CONTENT',raw_hits:4,hits:0,people:0};
    for(const [mode,events,expected,byProduct=[]] of [
        ['EXTERNAL',[entry],false],['HOSTED',[],false],['HOSTED',[entry,ignored],false],
        ['HOSTED',[entry,view,ignored],true],
        ['HOSTED',[{event_type:'CONTENT',hits:2,people:1}],true,
            [{product_key:'A',impressions:0,people:1,hits:2,overlap:0}]]
    ]){
        const plan={id:'stats',name:'活动',state:'DONE',mode,body:'Hi',spec:{activeAt:1,rules:{all:true}}};
        const f=fixture({home:{plans:[plan]},request:async q=>q.action==='detail'?{rows:[],total:0,size:10}:{
            plan,regions:[],summary:[{status:'ACCEPTED',recipients:2}],events,orders:[],byProduct
        }});
        await f.plans.list();
        await f.tables[0].rows[0][0].onclick();
        const titles=f.all().map(n=>n.textContent);
        for(const title of ['投递及营销表现','两级追踪','商品排行 · 跨版位去重','成交归因 · 影子核算'])assert.ok(!titles.includes(title));
        assert.equal(titles.includes('落地页互动'),expected);
        assert.ok(!f.tables.some(t=>t.header.includes('报价金额')||t.header.includes('原始次数')||t.header.includes('版位')));
        assert.ok(titles.includes('收件人执行明细'));
        assert.equal(titles.includes('查看商品明细'),!!byProduct.length);
        if(byProduct.length){
            const product=f.tables.find(t=>t.header.includes('商品')).rows[0];
            assert.deepEqual(Array.from(product),['A',0,1,2,'—']);
        }else if(expected){
            const rows=f.tables.find(t=>t.header.includes('有效次数')).rows;
            assert.deepEqual(Array.from(rows,r=>Array.from(r)),[['页面访问',3,2]]);
        }
    }
});

test('SMS unsubscribe KPI distinguishes zero, missing data and no accepted messages',async()=>{
    for(const [stops,accepted,value,hint] of [[0,5,'0','退订率 0.00%'],[0,0,'0','退订率 —'],[undefined,5,'—','暂无退订数据'],[1,5,'1','退订率 20.00%']]){
        const p={id:'stop',name:'测试',state:'DONE',mode:'EXTERNAL',body:'Hi',spec:{activeAt:1,rules:{all:true}}};
        const f=fixture({home:{plans:[p]},request:async q=>q.action==='detail'?{rows:[],total:0,size:10}:{
            plan:p,regions:[],summary:[{status:'ACCEPTED',recipients:accepted}],stops,events:[],orders:[],trend:[]
        }});
        await f.plans.list();
        await f.tables[0].rows[0][0].onclick();
        const card=f.all().find(n=>n.className==='campaign-kpi-grid').children.at(-1);
        assert.deepEqual(card.children.map(n=>String(n.textContent)),['短信退订',value,hint]);
    }
});

test('SMS detail shows the frozen quote before completion and settled charges afterwards',async()=>{
    for(const [state,charged,expected] of [
        ['DRAFT',null,'待核价'],['SCHEDULED',0,'500000'],['RUNNING',100000,'500000'],
        ['DONE',207900,'207900'],['DONE',0,'0'],['ARCHIVED',null,'207900'],
        ['EXPIRED',120000,'120000'],['CANCELLED',0,'0']
    ]){
        const p={id:'cost',name:'测试',state,mode:'EXTERNAL',currency:'USD',committed:400000,body:'Hi',
            spec:{rules:{all:true,exclude:[]},validDays:7,prepay:charged!=null}};
        const f=fixture({home:{plans:[p],canApprove:false},request:async()=>({
            plan:p,run:state==='DRAFT'?null:{id:'batch',frozen:1,quoted:500000,selected:2,exclusions:{}},
            reserve:charged==null?null:{charged,funded:500000,remaining:0,unsettled:100000,held:100000,returned:400000-charged},
            regions:[{charged:69300},{charged:138600}]
        })});
        await f.plans.list();
        await f.tables[0].rows[0][0].onclick();
        assert.ok(!f.all().some(n=>['活动资金','发送任务','受众与资格'].includes(n.textContent)));
        assert.ok(f.all().some(n=>n.textContent==='页面类型 · 手动输入的网址'));
        const fee=f.all().find(n=>n.className==='campaign-policy-strip').children.at(-1);
        assert.equal(fee.children[1].textContent,['DRAFT','SCHEDULED','RUNNING'].includes(state)?'预计费用':'实际费用',state);
        assert.equal(fee.children[2].textContent,expected,state);
    }
});

test('external detail offers a single safe direct preview only for a saved HTTPS address',async()=>{
    for(const destination of ['https://example.test/sale?ref=sms','http://example.test','']){
        const plan={id:'external',name:'活动',state:'DONE',body:'Hi',mode:'EXTERNAL',destination,spec:{rules:{all:true}}};
        const f=fixture({home:{plans:[plan]},request:async q=>{
            assert.equal(q.action,'report');
            return {plan,regions:[]};
        }});
        await f.plans.list();
        await f.tables[0].rows[0][0].onclick();
        const panel=f.all().find(n=>n.className?.includes('sp-landing-preview'));
        assert.deepEqual(panel.children.slice(0,2).map(n=>n.textContent),['连接页面','页面类型 · 手动输入的网址']);
        const link=panel.children[2].children[0];
        if(destination.startsWith('https://')){
            assert.equal(link.textContent,'预览页面');
            assert.equal(link.href,destination);
            assert.equal(link.target,'_blank');
            assert.equal(link.rel,'noopener noreferrer');
        }else assert.ok(!link?.href);
    }
});

test('landing page actions preview saved versions without publishing and require explicit reactivation',async()=>{
    const calls=[];
    const home={enabled:true,pageLifecycle:true,canApprove:true,templates:[],pages:[
        {id:'a',title:'版本一',state:'DRAFT'},{id:'b',title:'版本二',state:'LIVE',url:'https://demo.test/promo/old'},
        {id:'c',title:'版本三',state:'OFFLINE'}
    ]};
    const f=fixture({home,tools:{mailTools:()=>({showContent:(el,html)=>el.replaceChildren(element('iframe',html))})},
        request:async req=>{
            calls.push(req);
            if(req.action==='pagePreview')return {contentHtml:'saved-'+req.pageId};
            if(req.action==='home')return home;
            if(req.action==='republish'||req.action==='withdraw')return {id:req.id,paused:1};
            throw new Error(req.action);
        }});
    f.plans.pages();
    const rows=f.tables[0].rows;
    const actions=i=>rows[i].at(-1).children;
    assert.deepEqual(actions(0).map(x=>x.textContent),['预览','发布']);
    assert.deepEqual(actions(1).map(x=>x.textContent),['预览','下线']);
    assert.deepEqual(actions(2).map(x=>x.textContent),['预览','重新上线']);
    for(const [i,id] of ['a','b','c'].entries()){
        await actions(i)[0].onclick();
        assert.equal(f.all().find(n=>n.tag==='iframe').textContent,'saved-'+id);
        assert.equal(calls.at(-1).action,'pagePreview');
        f.button('关闭').onclick();
    }
    await actions(2)[1].onclick();
    assert.equal(calls.at(-2).id,'c');
    await actions(1)[1].onclick();
    assert.deepEqual(calls.slice(3).map(x=>x.action),['republish','home','withdraw','home']);
    assert.equal(calls.at(-2).id,'b');
});

test('offline landing page allows a private preview but keeps resume disabled',async()=>{
    const p={id:'p',name:'春季',state:'PAUSED',page_id:'a',page_state:'OFFLINE',mode:'HOSTED',
        body:'Hi',revision:8,spec:{validDays:7,prepay:true,rules:{all:true}}};
    const f=fixture({home:{pageLifecycle:true,canApprove:true,canDispatch:true,plans:[p]},
        tools:{mailTools:()=>({showContent:(el,html)=>el.replaceChildren(element('iframe',html))})},
        request:async req=>{
            if(req.action==='report')return {plan:p,run:{id:'b',selected:1,exclusions:{},quoted:5000},regions:[]};
            assert.equal(req.action,'savedPreview');
            return {contentHtml:'offline'};
        }});
    await f.plans.list();
    await f.tables[0].rows[0][0].onclick();
    assert.equal(f.button('恢复发送').disabled,true);
    await f.button('预览页面').onclick();
    assert.equal(f.all().find(n=>n.tag==='iframe').textContent,'offline');
    assert.ok(!f.button('重新上线'));
});

test('live landing pages in SMS details only open the activity-specific phone preview',async()=>{
    const p={id:'live-campaign',name:'冬季活动',state:'DONE',revision:5,body:'Hi',mode:'HOSTED',
        page_id:'landing',page_state:'LIVE',page_title:'冬季精选',
        spec:{rules:{all:true,exclude:[]},validDays:7,activeAt:10,mailPage:{template:'t'}}};
    const calls=[];
    const f=fixture({home:{plans:[p],pages:[{id:p.page_id,state:'LIVE',url:'https://example.test/promo/test'}]},
        tools:{mailTools:()=>({showContent:(el,html)=>el.replaceChildren(element('iframe',html))})},
        request:async q=>{
            calls.push(q.action);
            if(q.action==='report')return {plan:p,regions:[{charged:207900}]};
            assert.equal(q.action,'savedPreview');
            assert.equal(q.pageId,p.page_id);
            assert.equal(q.id,p.id);
            return {contentHtml:'本场活动内容'};
        }});
    await f.plans.list();
    await f.tables[0].rows[0][0].onclick();
    const panel=f.all().find(n=>n.className?.includes('sp-landing-preview'));
    assert.deepEqual(panel.children.map(n=>n.textContent),['连接页面','页面类型 · 邮件落地页','']);
    assert.equal(panel.children[2].children[0],f.button('预览页面'));
    assert.equal(f.all().filter(el=>el.textContent==='预览页面').length,1);
    assert.ok(!f.all().some(el=>el.href==='https://example.test/promo/test'));
    await f.button('预览页面').onclick();
    assert.equal(f.all().find(el=>el.tag==='iframe').textContent,'本场活动内容');
    assert.deepEqual(calls,['report','savedPreview']);
});
