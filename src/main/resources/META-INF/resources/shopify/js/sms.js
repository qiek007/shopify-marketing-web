(() => {
    'use strict';
    const root=document.getElementById('sms-workspace');
    if(!root)return;
    const el=k=>document.getElementById('sm-'+k);
    const fields=f=>f.elements;
    const auto=el('automation');
    let data, sources, busy=false, plans, active='plans', initial=true;
    const listState={};
    const labels={PLAN:'短信活动',TEST:'单条试发',BULK:'历史群发',AUTO:'自动化',RUNNING:'已启动',PAUSED:'暂停',READY:'待确认',BUILDING:'生成名单中',
        V2_DISABLED:'新版活动暂未开放',NODES_NOT_READY:'节点尚未就绪，请等待升级完成',FREEZE_DISABLED:'请先在后台开放名单冻结',
        V2_SEND_DISABLED:'新版实发未开启，请核对节点、店铺及平台开关',STALE_PLAN:'活动已变更，请重新打开活动',
        MISSING_SMS_SEGMENT:'客户动态分组不存在或已停用，请重新选择并预览。',MISSING_CONTACT_GROUP:'联系方式分组已失效，请重新选择并预览。',
        AUDIENCE_RESUBMIT_REQUIRED:'历史申请没有可用的分组快照，请先退回草稿，核对受众后重新提交。',
        AUDIENCE_LOCK_UNAVAILABLE:'当前节点尚不支持待审批受众预览，请稍后刷新。',
        SMS_TAG_CHANGED:'冻结期间受众标签已失效，请重新预览并核对选入和排除条件，再提交审批。',
        INVALID_LIST_DATES:'更新结束日期不能早于开始日期。',
        INVALID_AUDIENCE:'请检查受众范围和条件，不能使用空规则或不存在的分组',UNSUPPORTED_METRIC:'客户行为统计服务暂不可用，无法计算该分组',
        UNSUPPORTED_VARIABLE:'请先补齐模板变量',INVALID_PAGE_LINK:'请核对商品网址，最多允许 100 个链接',
        PAGE_FIELDS_REQUIRED:'请补齐模板中的必填参数。',INVALID_PAGE_FIELD:'模板参数不能嵌套变量或超过 1800 字符。',
        TOO_MANY_FIELDS:'模板参数过多，请精简后重试。',PAGE_TOO_LARGE:'转换后的网页超过 12 MiB，请压缩图片。',
        EMPTY_PAGE:'未找到可发布的网页内容，请核对模板。',INVALID_BUDGET:'请填写大于零的试发预算。',
        UNAPPROVED_IMAGE:'请使用已核准的图片地址或有效的内嵌图片',INVALID_WINDOW:'请检查预算、发送截止、优惠结束、链接到期和归因窗口',
        STALE_PAGE:'网页内容或状态已变化，请重新检查并预览。',TEMPLATE_MISSING:'邮件模板不可用，请选择其他已发布模板。',EXCLUSIVE_TARGET:'请选择外部网址或网页版本',SECOND_REVIEWER:'需由另一位店铺管理员审批',QUOTE_CHANGED:'报价发生变化，请刷新复核',
        STALE_QUOTE:'报价无效、已过期或没有可发送号码，请重新冻结或重新报价',PAGE_OFFLINE:'落地页尚未发布或已下线，请在营销落地页中核对状态。',
        DUPLICATE_LINK:'正文只能各包含一个营销链接和退订链接',REPORT_DISABLED:'数据报告尚未开放',
        CANCELLED:'已取消',DONE:'已完成',SENDING:'提交中',ACCEPTED:'通道受理',DELIVERED:'送达',FAILED:'投递失败',REJECTED:'通道拒绝',
        SKIPPED:'已跳过',QUEUED:'排队',UNKNOWN:'待核对',HOLD:'冻结',RELEASE:'解冻',CHARGE:'扣款',CREDIT:'充值',
        launch:'启动',pause:'暂停',resume:'恢复',cancel:'取消',report:'报告',BUDGET_LIMIT:'达到预算上限',
        BATCH_THROTTLED:'通道限流，已暂停后续批次，请核对发送频率后再恢复',
        BATCH_REJECTED:'批量请求未受理，已暂停后续批次，请核对通道权限和请求内容',
        BATCH_PREPARE_FAILED:'批量请求准备失败，请检查通道配置和授权',
        DAILY_LIMIT:'达到每日上限',INSUFFICIENT_FUNDS:'余额不足',SMS_DISABLED:'核对开关、通道及可用余额后重试',
        EMPTY_AUDIENCE:'没有可发送的客户',ACCOUNT_REQUIRED:'尚未开通短信账户',STALE_TEMPLATE:'模板已更新，请刷新',
        CHECK_LINK_AND_UNSUBSCRIBE:'请检查变量格式，落地页与短链变量需同时填写或同时移除',
        BODY_WITH_OPT_OUT_TOO_LONG:'加上退订信息后模板超过 1600 个字符，请缩短正文。',
        INVALID_BODY:'短信正文不能直接包含网址，请使用短链变量',NOT_ELIGIBLE:'不再满足短信授权条件',
        NO_RATE_OR_TOO_LONG:'地区未定价或超出段数限制',IDENTITY_CHANGED:'客户或号码已变化',FREQUENCY_LIMIT:'触发频率限制',
        AUTOMATION_EXIT:'已付款或已退出流程',TEST_CONTACT_REQUIRED:'该号码还没有本店短信授权。请取得同意后在客户详情登记短信订阅。',TEST_NOT_ALLOWED:'号码不在测试白名单',
        TRIAL_MISSING:'本店没有该号码，请先在客户管理补充号码。',TRIAL_WITHDRAWN:'该号码已退订，不能发送。',TRIAL_CONFLICT:'号码重复、受限或正在同步，请在客户联系方式中核对。',
        INVALID_DISCOUNT:'优惠码不可用或已过期，请重新选择。',INVALID_PRODUCTS:'所选商品不可用或超出模板商品位，请重新选择。',
        INVALID_REPEAT_INTERVAL:'重复发送间隔须为 0～8760 的整数，0 为不限制。',
        INVALID_VALIDITY:'活动有效期须为 7～60 天。',INVALID_SCHEDULE:'请选择 10 分钟后至 30 天内的发送时间。',
        APPROVAL_NODES_PENDING:'短信审批功能正在更新，请稍后刷新。',
        UNKNOWN_CONFIRM_REQUIRED:'请核对本批订阅状态未知的号码，并确认短信营销许可。',
        RESERVE_NODES_PENDING:'整场预扣尚未就绪，请确认 V218 已执行且两个核心节点均完成升级。',
        ACTIVITY_NODES_PENDING:'活动设置尚未就绪，请确认已执行 V217，且两个核心节点均完成升级。',
        PRODUCT_NODES_PENDING:'多网店商品功能尚未就绪，请确认已执行 V216 且所有核心节点已更新。当前可继续使用主网店商品。',
        INVALID_UTM:'请填写 UTM 来源和媒介。',INLINE_PREVIEW_LARGE:'页面超出内嵌预览大小，请使用“预览页面”打开完整预览。',
        INVALID_DESTINATION:'落地页须使用本店允许的 HTTPS 域名',INELIGIBLE_GROUP:'所选分组与短信授权条件冲突'};
    const label=x=>labels[x]||x||'—';
    const note=(text,error=false)=>{
        const target=el('template-dialog')?.open?el('dialog-note'):el('note');
        target.textContent=text;
        target.classList.toggle('bad',error);
    };
    const money=(n,unit=data?.account?.currency||'')=>unit+' '+(Number(n||0)/1e6).toFixed(6).replace(/0{1,4}$/,'');
    const time=n=>n?new Date(Number(n)*1000).toLocaleString('zh-CN',{hour12:false}):'—';
    const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
    const values=form=>Object.fromEntries(new FormData(form));
    const make=(tag,v)=>{const n=document.createElement(tag);if(v!=null)n.textContent=String(v);return n;};
    async function call(op,body={}) {
        const url=new URL(root.dataset.base+op,location.origin);
        url.searchParams.set('shop',root.dataset.shop);
        const response=await fetch(url,{method:'POST',redirect:'error',cache:'no-store',credentials:'same-origin',
            headers:{'Content-Type':'application/json','X-SMS-CSRF':root.dataset.token},body:JSON.stringify(body)});
        const json=await response.json().catch(()=>null);
        if(response.status===422&&op==='plan'&&['SMS_PRODUCT','SMS_TAG'].includes(json?.error)&&typeof json.message==='string'){
            throw new Error(json.message);
        }
        if(['savedPreview','pagePreview'].includes(body.action)&&json?.message==='INLINE_PREVIEW_LARGE')
            throw new Error('此页面超过 2 MiB 的预览上限，请减少内嵌图片后重试。');
        // A rolling Web update may hit a node whose field allowlist predates recipient filters.
        if(response.status===400 && op==='plan' && body.action==='detail' && body.size===10){
            const legacy=await call('plan',{action:'detail',id:body.id,page:body.page});
            return {...legacy,legacyDetail:true};
        }
        if(!response.ok || !json || json.error)throw new Error(labels[json?.message] ||
            (response.status===422&&['inspect','contentPreview','page'].includes(body.action)
                ?'模板转换失败，请核对必填参数、商品、优惠券和链接域名。':'') ||
            (response.status===403?'请核对店铺管理员权限及短信开关。':response.status===422?'请核对模板、号码、预算或任务状态。':'请求未完成，请刷新核对任务状态。'));
        return json;
    }
    async function run(task){
        if(busy)return;
        busy=true;root.setAttribute('aria-busy','true');
        try{await task();}
        catch(error){note(error instanceof TypeError?'连接中断，请先确认任务状态，避免重复操作。':error.message,true);}
        finally{busy=false;root.removeAttribute('aria-busy');}
    }
    function table(place,head,rows){
        const div=make('div'), t=make('table');div.className='sm-scroll';
        const tr=t.createTHead().insertRow();
        head.forEach(h=>tr.append(make('th',h)));
        const body=t.createTBody();
        rows.forEach(row=>{
            const r=body.insertRow();
            row.forEach(v=>{const cell=r.insertCell();if(v instanceof Node)cell.append(v);else cell.textContent=v??'—';});
        });
        if(!rows.length){const c=body.insertRow().insertCell();c.colSpan=head.length;c.textContent='暂无记录';}
        div.append(t);place.replaceChildren(div);
    }
    function options(control,rows,placeholder){
        const old=control.value;
        control.replaceChildren(new Option(placeholder,''));
        for(const [id,name] of rows)control.add(new Option(name,id));
        if([...control.options].some(o=>o.value===old))control.value=old;
    }
    if(el('template-dialog')){
        const load=()=>run(async()=>{
            const mod=await import('./sms-templates.js?v=2');
            if(root.isConnected)await mod.mountTemplates({root,el,fields,values,make,table,options,call,run,note,random,money,trialRecord});
        });
        el('refresh').onclick=load;
        load();
        return;
    }
    async function show(page){
        active=page;
        root.querySelectorAll('[data-page]').forEach(n=>n.hidden=n.dataset.page!==page);
        root.querySelectorAll('[data-sms-view]').forEach(b=>{
            const target=b.dataset.smsView;
            b.hidden=target===page || (data.draftOnly&&target!=='plans') || (!plans&&target==='landing');
        });
        if(page==='plans')await plans?.list();
        if(page==='landing')plans?.pages();
    }
    async function navigate(page){
        await show(page);
        if(page==='auto'){
            sources=await call('sources');
            sourceList();
        }
    }
    function sourceList(){
        const flow=fields(auto).trigger.value==='WORKFLOW';
        const list=flow?sources?.workflows:sources?.mail;
        options(fields(auto).source,(list||[]).map(x=>[flow?x.workflow_id:x.campaign_id,x.name+' · '+(flow?'版本 '+x.published_revision:x.status)]),'请选择来源');
        el('step').hidden=!flow;
        fields(auto).step.required=flow;
        steps();
    }
    function steps(){
        const flow=sources?.workflows?.find(x=>x.workflow_id===fields(auto).source.value);
        options(fields(auto).step,(flow?.steps||[]).map(id=>[id,id]),'选择邮件步骤');
        fields(auto).step.dataset.revision=flow?.published_revision||'';
    }
    fields(auto).source.onchange=steps;
    fields(auto).trigger.onchange=sourceList;
    const usage=c=>money(c.committed,c.currency)+' / '+money(c.budget,c.currency);
    function trialRecord(id,currency=data?.account?.currency){
        return report({kind:'TEST',id,name:'单条试发',currency});
    }
    function controls(c){
        const line=make('div');line.className='sm-flex';
        const actions={READY:['launch','cancel'],RUNNING:['pause','cancel'],PAUSED:['resume','cancel']};
        for(const op of ['report',...actions[c.status]||[]]){
            const b=make('button',label(op));b.type='button';
            if(['launch','resume'].includes(op))b.disabled=!data.live || !data.account?.enabled;
            b.onclick=()=>run(async()=>{
                if(op==='report')return report(c);
                const extra=op==='launch'||op==='resume'?'\n将跟进后续邮件事件，累计预算 '+money(c.budget,c.currency)+'。短信受理后实际扣费。':'';
                if(!confirm('确认'+label(op)+'「'+c.name+'」？'+extra))return;
                await call(op,{id:c.id});await refresh();note('自动化节点状态已更新。');
            });
            line.append(b);
        }
        return line;
    }
    async function report(c){
        const dialog=make('dialog'),bar=make('div'),body=make('div'),status=make('p');
        const title=c.name+' · 发送报告';
        dialog.setAttribute('aria-label',title);
        dialog.className='sm-result-dialog';
        bar.className='sm-flex';
        const reload=make('button','刷新报告'),close=make('button','关闭');
        reload.type=close.type='button';
        status.setAttribute('role','status');
        bar.append(make('h2',title),reload,close);
        dialog.append(bar,make('p','业务编号 '+c.id),status,body);
        dialog.addEventListener('close',()=>dialog.remove(),{once:true});
        close.onclick=()=>dialog.close();
        async function update(){
            reload.disabled=true;status.textContent='正在读取报告…';
            try{
                const result=await call('report',{id:c.id});
                if(!dialog.open)return;
                body.replaceChildren();
                renderReport(c,result,body);
                status.textContent='';
            }catch(error){
                status.textContent=error instanceof TypeError?'报告读取失败，请稍后刷新。':error.message;
            }finally{reload.disabled=false;}
        }
        reload.onclick=update;
        root.append(dialog);dialog.showModal();
        await update();
    }
    function renderReport(c,v,body){
        const a=make('div'),b=make('div'),regions=make('div');
        if(c.kind==='AUTO')body.append(make('p','来源 '+c.source_id+' '+(c.step_id||'')+' · 延时 '+c.delay_minutes+' 分钟 · '+(c.skip_paid?'付款后跳过':'不检查付款')));
        body.append(a,regions);
        if(c.kind!=='TEST')body.append(make('p','订单按下单前 7 天内最后一次短信链接访问归属，仅统计可关联的已付款商城订单。'),b);
        table(regions,['号码地区','名单人数','待发','当前单段试算','最多段数','实际扣费'],(v.regions||[]).map(x=>
            [x.region,x.recipients,x.waiting,x.one_part?money(x.one_part,c.currency):'未开价',x.max_parts,money(x.charged,c.currency)]));
        table(a,['状态','原因','人数','段数','计价金额','点击次数','点击链接数'],v.summary.map(x=>[label(x.status),label(x.reason),x.recipients,x.parts,money(x.micros,c.currency),x.clicks,x.unique_clicks]));
        table(b,['币种','订单数','订单金额'],v.orders.map(o=>[o.currency,o.orders,o.revenue]));
        if(v.unknown.length){
            const u=make('div');body.append(make('p','下列记录仍冻结金额，请先核对通道记录，切勿重复提交。'),u);
            table(u,['待核对消息','地区','冻结金额','请求时间'],v.unknown.map(x=>[x.id,x.region,money(x.cost,c.currency),time(x.attempted)]));
        }
    }
    async function refresh(page=active){
        data=await call('dashboard');
        if(data.draftOnly)page='plans';
        const a=data.account,live=!!(data.live&&a?.enabled);
        el('status').textContent=live?'已开启真实发送':'真实发送关闭';
        el('status').classList.toggle('live',live);
        el('ready').hidden=false;
        note(!a?'此店铺尚未开户，可先编辑模板。':!data.consistent?'短信集群暂停或节点尚未就绪。':!live?'请核对发送、计费、店铺开关及通道配置。':'');
        table(el('nodes'),['节点名称','触发来源','延时','状态','已用及冻结 / 上限','操作'],
            data.campaigns.filter(c=>c.kind==='AUTO').map(c=>[c.name,c.trigger_type==='WORKFLOW'?'工作流':'邮件活动',
                c.delay_minutes+' 分钟',label(c.status),usage(c),controls(c)]));
        const choices=data.templates.map(x=>[x.template_id,x.name+' · v'+x.revision]);
        root.querySelectorAll('select[name=template]').forEach(select=>options(select,choices,'选择已保存模板'));
        plans=null;
        try{
            const home=await call('plan',{action:'home'});
            if(home.enabled){
                const mod=await import('./sms-plans.js?v=247');
                const tools=home.mailCommerce?await import('./sms-mail-tools.js?v=5'):null;
                if(!root.isConnected)return;
                plans=mod.mount({root,el,make,table,call,time,money,run,note,random,data,home,label,trialRecord,tools,listState});
            }
        }catch(e){
            note('短信活动加载失败，请刷新重试。其他短信功能仍可使用。',true);
        }
        if(!plans){
            for(const id of ['activities','landing'])el(id).replaceChildren(make('p','短信活动和营销落地页暂不可用，请刷新或检查店铺权限与节点配置。'));
        }
        const query=new URL(location.href).searchParams;
        await show(page);
        if(initial&&plans&&['groups','create'].includes(query.get('view'))){
            plans.create(query.get('segment'));
        }
        if(!data.draftOnly&&initial&&query.get('view')==='records'){
            const trial=query.get('trial');
            initial=false;
            if(trial&&/^[a-zA-Z0-9_-]{1,64}$/.test(trial))await trialRecord(trial);
        }
        initial=false;
    }
    auto.onsubmit=e=>{
        e.preventDefault();
        run(async()=>{
            const d=values(auto);
            d.revision=data.templates.find(t=>t.template_id===d.template).revision;
            d.skipPaid=fields(auto).skipPaid.checked;
            d.flowRevision=Number(fields(auto).step.dataset.revision||0);
            const request=JSON.stringify(d);
            if(auto.pending?.request!==request)auto.pending={request,key:random()};
            await call('automation',{...d,requestId:auto.pending.key});
            auto.pending=null;
            auto.reset();
            sourceList();
            await refresh();
            note('节点已保存，请核对后手动启动。');
        });
    };
    root.querySelectorAll('[data-sms-view]').forEach(b=>b.onclick=()=>run(()=>navigate(b.dataset.smsView)));
    el('refresh').onclick=()=>run(refresh);
    run(refresh);
})();
