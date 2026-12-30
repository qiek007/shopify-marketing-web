// The page is replaced by console navigation. Keep every reference local to this mount.
export function mount({root,el,make,table,call,time,money,run,note,random,data,home,label,trialRecord,tools,listState={}}){
    const pane=el('activities');
    const api=(action,params={})=>call('plan',{action,...params});
    const stateNames={DRAFT:'草稿',PENDING_APPROVAL:'待审批',FREEZING:'冻结中',FREEZE_FAILED:'冻结异常',REVIEW:'待审核',APPROVED:'已批准',
        SCHEDULED:'待发送',RUNNING:'发送中',PAUSED:'已暂停',REPRICING:'重新报价中',REQUOTED:'报价待复核',
        ARCHIVED:'已归档',DONE:'发送完成',EXPIRED:'已过期',CANCELLED:'已取消',LIVE:'已发布',OFFLINE:'已下线',WAITING:'待提交'};
    const reasons={CONFIRM_REQUIRED:'发送前需确认短信营销许可',CONSENT_PENDING:'短信授权待确认，已跳过',NOT_ELIGIBLE:'资格失效',TOO_LONG:'超出段数',NO_RATE:'地区未定价',PRICE_CHANGED:'价格已变更',
        STALE_QUOTE:'报价已过期',WINDOW_CLOSED:'超出发送时间',DUPLICATE:'重复号码',PHONE_MISSING:'缺少号码',
        BUILD_ERROR:'名单处理失败',SOURCE_CHANGED:'来源已变更',URL_NOT_ALLOWED:'目标已下线或域名已变更',PURCHASED:'冻结后已下单',
        IDENTITY_CONFLICT:'身份冲突',SYNC_PENDING:'同步中',PHONE_RESTRICTED:'受限号码',UNSUBSCRIBED:'已退订',
        PHONE_INVALID_OR_PENDING:'号码无效或待核验',ADMIN_PAUSE:'平台暂停',BASE_CHANGED:'短链域名已变更'};
    const text=v=>stateNames[v]||reasons[v]||label(v);
    const parse=s=>typeof s==='string'?JSON.parse(s):s;
    const initialRules=(segment='')=>({join:'ALL',groups:segment?[{join:'ANY',rules:[
        {field:'emailGroup',value:segment}
    ]}]:[],exclude:[]});
    const create=segment=>editor(null,initialRules(segment||''));
    const formats={EXTERNAL:'外部网址',HOSTED:'模板网页'};
    const node=(tag,cls,...items)=>{const n=make(tag);n.className=cls;n.append(...items);return n};
    const line=(...items)=>node('div','sp-actions',...items);
    const row=(...items)=>node('div','sp-grid',...items);
    const block=(title,...items)=>node('section','sp-block',make('h3',title),...items);
    const field=(name,n)=>node('label','',name,n);
    const input=(value='',placeholder='',type='text')=>{const n=make('input');n.type=type;n.value=value;n.placeholder=placeholder;return n};
    const choose=(items,value)=>{const s=make('select');for(const [id,name] of items)s.add(new Option(name,id));if(value!=null)s.value=value;return s};
    const check=(name,value=false)=>{const c=input('','','checkbox');c.checked=value;return [c,node('label','sm-check',c,name)]};
    const btn=(name,act,main=false)=>{const b=make('button',name);b.type='button';if(main)b.className='sm-main';b.onclick=()=>run(async()=>act());return b};
    const tableOf=(titles,rows)=>{const n=make('div');table(n,titles,rows);return n};
    const anchor=(url,title)=>{const n=make('a',title||url);if(/^https:\/\//i.test(url)){n.href=url;n.target='_blank';n.rel='noopener noreferrer'}return n};
    const head=(title,...buttons)=>node('header','sp-heading',make('h2',title),line(...buttons));
    const refresh=async()=>{
        const next=await api('home');
        if(!next.enabled)throw new Error('短信活动暂不可用，请刷新页面。');
        home=next;
    };
    const plans=new Map();
    async function save(action,params){
        const key=JSON.stringify([action,params]);
        if(!plans.has(key))plans.set(key,random());
        const result=await api(action,{...params,requestId:plans.get(key)});
        plans.delete(key);
        return result;
    }
    const linkNames=items=>items.map(v=>[v.id,v.name||v.label]);
    const choices=(items,tip,value)=>choose([['',tip],...items],value);
    const ruleFields={emailGroup:'客户动态分组',tag:'客户标签',hasPhone:'是否有手机号',phoneRegion:'手机号归属地',
        validPhone:'手机号有效',hasEmail:'有邮箱',smsConsent:'短信授权',smsEligible:'短信可发送',emailConsent:'邮件订阅',
        sourceType:'客户类别',contactGroup:'联系方式分组',smsSent:'已受理短信活动',smsDelivered:'已送达短信活动',
        smsEntry:'已访问短信入口',smsContent:'已点击网页内容'};
    function tagInput(value,holder){
        const list=make('datalist');
        list.id='sm-tag-'+random();
        value.setAttribute('list',list.id);holder.append(list);
        let timer,seq=0;
        async function find(){
            const n=++seq;
            const url=new URL(root.dataset.tags,location.origin);
            url.searchParams.set('shop',root.dataset.shop);
            if(value.value.trim())url.searchParams.set('q',value.value.trim());
            try{
                const res=await fetch(url,{credentials:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json'}});
                if(!res.ok)throw new Error();
                const tags=await res.json();
                if(n===seq)list.replaceChildren(...tags.filter(t=>typeof t==='string'&&t.trim()&&t!=='__UNTAGGED__')
                    .map(t=>new Option(t,t)));
            }catch(e){value.placeholder='标签列表不可用，请输入完整标签';}
        }
        value.onfocus=find;
        value.oninput=()=>{clearTimeout(timer);seq++;timer=setTimeout(find,220)};
    }
    // Preserve old custom predicates exactly. Only map expressions representable by the mail picker.
    function mailSelection(rules){
        const selected={segmentIds:[],includeTags:[],excludeSegmentIds:[],excludeTags:[],
            relation:rules.join==='ANY'?'OR':'AND',tagMode:'ANY',all:!!rules.all};
        if(rules.origin || !Array.isArray(rules.groups) || rules.groups.length>2)return null;
        // Earlier drafts sometimes combined tags with a single segment in one group.
        if(rules.groups.length===1){
            const group=rules.groups[0], segments=group.rules.filter(v=>v.field==='emailGroup');
            const tags=group.rules.filter(v=>v.field==='tag');
            if(segments.length&&tags.length&&tags.length+segments.length===group.rules.length
                    &&(group.join==='ANY'||segments.length===1)){
                selected.relation=group.join==='ANY'?'OR':'AND';
                rules={...rules,groups:[{join:'ANY',rules:segments},{join:group.join,rules:tags}]};
            }
        }
        for(const group of rules.groups){
            const items=group.rules;
            if(!items?.length)return null;
            if(items.every(v=>v.field==='emailGroup')&&!selected.segmentIds.length){
                if(items.length>1&&group.join!=='ANY')return null;
                selected.segmentIds=items.map(v=>v.value);
            }else if(items.every(v=>v.field==='tag')&&!selected.includeTags.length){
                selected.includeTags=items.map(v=>v.value);
                selected.tagMode=group.join;
            }else return null;
        }
        for(const item of rules.exclude||[]){
            if(item.field==='emailGroup')selected.excludeSegmentIds.push(item.value);
            else if(item.field==='tag')selected.excludeTags.push(item.value);
            else return null;
        }
        return selected;
    }
    function audiencePreview(read,submitted=null){
        const box=node('div','sm-preview-list'),status=make('p'),result=make('div'),nav=line();
        status.setAttribute('role','status');
        const open=btn('预览受众',start),count=make('button','计算总人数');count.type='button';
        const close=make('button','收起预览');close.type='button';
        const totals=(n,ok)=>'候选 '+n+' 位 · 已授权 '+ok+' 位 · 待确认授权 '+(n-ok)+' 位。实际发送人数以冻结去重和计价结果为准。';
        let revision=0, total=null;
        const invalidate=()=>{
            revision++;total=null;box.hidden=true;result.replaceChildren();nav.replaceChildren();
            status.textContent='';count.hidden=false;
        };
        close.onclick=invalidate;
        box.append(line(status,count,close),result,nav);invalidate();
        async function start(){
            // Pending review is resolved by the server. Never send a fresh editor selection in its place.
            const selection=submitted||{rules:read()},version=++revision;
            box.hidden=false;
            result.replaceChildren();nav.replaceChildren();total=null;
            count.hidden=true;
            status.textContent='正在加载受众…';
            const alive=()=>version===revision&&box.isConnected!==false;
            let cursor='',matched=0,eligible=0,scanned=0;
            const list=[],seen=new Set();
            let page=0;
            function draw(){
                if(!alive())return;
                const rows=list.slice(page*10,page*10+10);
                const states={SUBSCRIBED:'已订阅',UNKNOWN:'待确认授权'};
                const sources={STORE:'商城客户',IMPORTED:'文件导入',PHONE:'仅手机号'};
                table(result,['客户','手机号','归属地','短信订阅状态','来源'],rows.map(v=>[
                    v.displayName||'未命名客户',v.phoneMasked,v.phoneRegion||'—',
                    states[v.smsConsent]||'待确认授权',sources[v.sourceType]||'—']));
                status.textContent=total||('已扫描 '+scanned+' 位有手机号的客户，匹配 '+matched+' 位。');
                count.hidden=!!total;
                const prev=btn('上一页',()=>{page--;draw()});
                const next=btn('下一页',async()=>{
                    if(cursor)await load((page+2)*10+1);
                    if(list.length>(page+1)*10)page++;
                    draw();
                });
                prev.disabled=page===0;
                next.disabled=!cursor&&list.length<=(page+1)*10;
                nav.replaceChildren(prev,make('span','第 '+(page+1)+' 页'),next);
            }
            async function load(minRows){
                while(alive()&&cursor!=null&&list.length<minRows){
                    const r=await api('audiencePreview',{...selection,...(cursor?{previewCursor:cursor}:{})});
                    if(!alive())return;
                    if(!Array.isArray(r.rows))throw new Error('受众明细尚未就绪，请确认核心节点已更新。');
                    if(r.nextCursor&&seen.has(r.nextCursor))throw new Error('分页数据已变化，请重新预览。');
                    cursor=r.nextCursor||null;
                    if(cursor)seen.add(cursor);
                    scanned+=Number(r.size);matched+=Number(r.matched);eligible+=Number(r.eligible);
                    list.push(...r.rows.filter(v=>v.phoneMasked));
                    status.textContent='已扫描 '+scanned+' 位有手机号的客户，匹配 '+matched+' 位。';
                    if(!cursor)total=totals(matched,eligible);
                }
            }
            try{
                await load(11);
                if(!alive())return;
                draw();
                count.onclick=()=>run(async()=>{
                    count.hidden=true;
                    try{
                        // Count in bounded requests. Keep only the current list for paging.
                        let token=cursor,n=matched,ok=eligible;
                        const tokens=new Set();
                        while(alive()&&token){
                            if(tokens.has(token))throw new Error('分页数据已变化，请重新预览。');
                            tokens.add(token);
                            const r=await api('audiencePreview',{...selection,previewCursor:token});
                            if(!alive())return;
                            if(!Array.isArray(r.rows))throw new Error('受众服务暂未就绪，请稍后重试。');
                            n+=Number(r.matched);ok+=Number(r.eligible);token=r.nextCursor;
                            status.textContent='计算中，已匹配 '+n+' 位…';
                        }
                        if(alive()){
                            total=totals(n,ok);
                            draw();
                        }
                    }finally{if(alive()&&!total){count.hidden=false;status.textContent='计算未完成，请重试。';}}
                });
            }catch(e){if(alive()){status.textContent=e.message;throw e;}}
        }
        return {box,open,invalidate};
    }
    function audienceEditor(initial){
        const data=mailSelection(initial);
        if(!data)return legacyRuleEditor(initial);
        const box=node('div','campaign-audience-tags sm-mail-selection');
        const preview=audiencePreview(read),menus=[];
        const all=input('1','','checkbox');all.checked=data.all;all.name='allCustomersConfirmed';
        const confirmation=node('label','checkbox-row',all,make('span','我确认以全店有手机号且符合短信条件的客户为候选，再应用排除条件。'));
        function change(){
            confirmation.hidden=!!(data.segmentIds.length||data.includeTags.length);
            if(confirmation.hidden)all.checked=false;
            preview.invalidate();
        }
        all.onchange=change;
        function radios(key,name,caption,values){
            const el=node('div','sm-radios');el.setAttribute('role','radiogroup');el.setAttribute('aria-label',caption);
            for(const [id,label] of values){
                const radio=input(id,'','radio');radio.name=name;radio.checked=data[key]===id;
                radio.onchange=()=>{if(radio.checked){data[key]=id;change()}};
                el.append(node('label','',radio,make('span',label)));
            }
            return el;
        }
        function picker(key,title,tip,searchText,isTag){
            const selected=data[key],summary=make('span'),search=input('',searchText,'search');
            search.setAttribute('aria-label',searchText);search.autocomplete='off';
            const options=node('div','customer-tag-options'),list=make('div'),message=make('small');
            const menu=node('details','customer-tag-select',node('summary','',summary,node('i','fa fa-angle-down')),options);
            menus.push(menu);
            options.append(search);
            if(key==='includeTags')options.append(radios('tagMode','includeTagMode','包含标签关系',[
                ['ANY','满足任意一个'],['ALL','必须拥有全部']]));
            if(!isTag)options.append(make('small',key==='segmentIds'?'命中任一分群即可，重复客户只算一次。最多选择 20 个。':'最多选择 20 个。'));
            options.append(message,list);
            const names=new Map(isTag?[]:linkNames(home.segments));
            let timer,version=0;
            function describe(){
                const labels=selected.map(v=>names.get(v)||v);
                summary.textContent=labels.length?labels.join('、'):tip;
                summary.title=summary.textContent;
            }
            function draw(){
                describe();
                const query=search.value.trim().toLowerCase();
                list.replaceChildren();
                const items=[...new Set([...selected,...names.keys()])];
                let found=0;
                for(const value of items){
                    const label=names.get(value)||value;
                    if(!label.toLowerCase().includes(query))continue;
                    found++;
                    const check=input(value,'','checkbox');
                    check.name=key;check.checked=selected.includes(value);
                    check.onchange=()=>{
                        if(check.checked&&selected.length>=20){check.checked=false;message.textContent='最多选择 20 个';return;}
                        if(check.checked)selected.push(value);
                        else selected.splice(selected.indexOf(value),1);
                        describe();change();message.textContent='';
                    };
                    list.append(node('label','',check,make('span',label)));
                }
                message.textContent=found?'':isTag?'没有匹配标签':'没有匹配分群';
            }
            async function loadTags(){
                const request=++version;
                const url=new URL(root.dataset.tags,location.origin);
                url.searchParams.set('shop',root.dataset.shop);
                if(search.value.trim())url.searchParams.set('q',search.value.trim());
                message.textContent='正在加载标签…';
                try{
                    const res=await fetch(url,{credentials:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json'}});
                    if(!res.ok)throw new Error();
                    const tags=await res.json();
                    if(request!==version)return;
                    names.clear();
                    for(const tag of tags)if(typeof tag==='string'&&tag.trim()&&tag!=='__UNTAGGED__')names.set(tag,tag);
                    draw();
                }catch(e){if(request===version)message.textContent='标签暂时无法加载，请重新搜索';}
            }
            function dismiss(event){
                if(!menu.isConnected||!menu.contains(event.target)){
                    menu.open=false;
                    menu.ownerDocument.removeEventListener('pointerdown',dismiss,true);
                }
            }
            menu.ontoggle=()=>{
                if(!menu.open){
                    menu.ownerDocument?.removeEventListener('pointerdown',dismiss,true);
                    return;
                }
                menu.ownerDocument?.addEventListener('pointerdown',dismiss,true);
                for(const other of menus)if(other!==menu)other.open=false;
                search.value='';draw();search.focus({preventScroll:true});
                if(isTag)loadTags();
            };
            menu.addEventListener('focusout',e=>{if(e.relatedTarget&&!menu.contains(e.relatedTarget))menu.open=false});
            menu.onkeydown=e=>{if(e.key==='Escape')menu.open=false;if(e.key==='Enter'&&e.target===search)e.preventDefault()};
            search.oninput=()=>{
                draw();
                if(isTag){version++;clearTimeout(timer);timer=setTimeout(loadTags,220);}
            };
            describe();
            return node('div','customer-tag-field',make('span',title),menu);
        }
        const relation=radios('relation','segmentTagRelation','选入受众关系',[['AND','交集（同时符合）'],['OR','并集（任一符合）']]);
        const includes=node('fieldset','campaign-audience-relation',make('legend','选入受众'),
            line(relation,preview.open,make('small','先组合基础客户分群与包含标签，再应用排除条件。')),
            node('div','form-grid campaign-audience-fields',
                picker('segmentIds','基础客户分群（可多选）','选择客户分群','搜索客户分群',false),
                picker('includeTags','包含标签（可选）','包含标签（多选）','搜索包含标签',true)));
        const excludes=node('fieldset','campaign-audience-relation',make('legend','排除受众'),
            make('small','候选客户命中任一排除标签或排除分群时，会从最终名单移除。'),
            node('div','form-grid campaign-audience-fields',
                picker('excludeSegmentIds','排除分群（可选）','排除分群（多选）','搜索排除分群',false),
                picker('excludeTags','排除标签（可选）','排除标签（多选）','搜索排除标签',true)));
        box.append(includes,confirmation,excludes,preview.box);
        change();
        function read(){
            const {segmentIds,includeTags,excludeSegmentIds,excludeTags}=data;
            if(!segmentIds.length&&!includeTags.length&&!all.checked)throw new Error('请选择分群或标签，或确认使用全店客户。');
            if(segmentIds.some(v=>excludeSegmentIds.includes(v)))throw new Error('同一分群不能同时选入和排除。');
            if(includeTags.some(v=>excludeTags.some(x=>x.toLowerCase()===v.toLowerCase())))throw new Error('同一标签不能同时包含和排除。');
            const rules=(field,items)=>items.map(value=>({field,value}));
            const groups=[];
            if(segmentIds.length)groups.push({join:'ANY',rules:rules('emailGroup',segmentIds)});
            if(includeTags.length)groups.push({join:data.tagMode,rules:rules('tag',includeTags)});
            return JSON.stringify({join:data.relation==='OR'?'ANY':'ALL',all:!groups.length&&all.checked,groups,
                exclude:[...rules('emailGroup',excludeSegmentIds),...rules('tag',excludeTags)]});
        }
        return {box,read};
    }
    function legacyRuleEditor(initial){
        const box=make('div'),groupsBox=make('div'),except=make('div');
        const preview=audiencePreview(()=>read()),invalidate=preview.invalidate;
        const mode=v=>choose([['ALL','全部满足（且）'],['ANY','任一满足（或）']],v);
        const origin=choices(linkNames(home.origins||[]),'全部网店',initial.origin||'');
        const relation=mode(initial.join||'ALL');
        const [all,allLabel]=check('全部客户（仍需通过短信资格检查）',!!initial.all);
        const rule=(dest,r={field:'tag',value:''})=>{
            const select=choose(Object.entries(ruleFields),r.field);
            const holder=node('div','sp-value'),container=line(select,holder,btn('移除',()=>{container.remove();invalidate()}));
            function render(v){
                const field=select.value;
                let value;
                if(field==='phoneRegion'||field==='tag')value=input(v,field==='tag'?'搜索或输入完整标签':'归属地代码，如 HK,US');
                else {
                    const options=field==='emailGroup'?linkNames(home.segments):field==='contactGroup'?linkNames(home.contacts):
                        ['smsSent','smsDelivered','smsEntry','smsContent'].includes(field)?linkNames(home.plans):
                        field==='sourceType'?[['STORE','商城客户'],['IMPORTED','导入客户'],['PHONE','仅手机号']]:
                        field==='smsConsent'||field==='emailConsent'?[['SUBSCRIBED','已订阅'],['UNSUBSCRIBED','已退订'],['UNKNOWN','未知'],...(field==='emailConsent'?[['NOT_SUBSCRIBED','未订阅']]:[])]:
                        [['true','是'],['false','否']];
                    if(['emailGroup','contactGroup','smsSent','smsDelivered','smsEntry','smsContent'].includes(field)){
                        if(v&&!options.some(([id])=>id===v))options.unshift([v,'原选择 · '+v+'（请核对）']);
                        value=choices(options,options.length?'请选择':'暂无可选项',v||'');
                    }else value=choose(options,v);
                }
                value.setAttribute('aria-label','条件值');select.setAttribute('aria-label','筛选字段');
                holder.replaceChildren(value);
                if(field==='tag')tagInput(value,holder);
                container.read=()=>({field:select.value,value:field==='phoneRegion'?value.value.trim().toUpperCase().replace(/\s+/g,''):value.value.trim()});
            }
            select.onchange=()=>render(undefined);render(r.value);dest.append(container);invalidate();
        };
        function addGroup(g={join:'ALL',rules:[undefined]}){
            const combine=mode(g.join),rules=make('div');
            const group=node('div','sp-rule',line(make('strong','组内条件'),combine,btn('删除组',()=>{group.remove();invalidate()})),rules,btn('＋ 条件',()=>rule(rules)));
            g.rules.forEach(r=>rule(rules,r));
            group.read=()=>({join:combine.value,rules:Array.from(rules.children,x=>x.read())});
            groupsBox.append(group);
        }
        (initial.groups||[]).forEach(addGroup);
        (initial.exclude||[]).forEach(r=>rule(except,r));
        const groupsArea=node('div','',field('组间关系',relation),groupsBox,btn('＋ 条件组',()=>addGroup()));
        all.onchange=()=>groupsArea.hidden=all.checked;all.onchange();
        const read=()=>{
            const result={origin:origin.value,all:all.checked,join:relation.value,
                groups:all.checked?[]:Array.from(groupsBox.children,x=>x.read()),exclude:Array.from(except.children,x=>x.read())};
            if((initial.origin&&!origin.value&&origin.selectedIndex===-1)||!relation.value||(!result.all&&!result.groups.length)||
                result.groups.some(g=>!g.rules.length||!g.join)||[...result.groups.flatMap(g=>g.rules),...result.exclude].some(r=>!r.field||!r.value))
                throw new Error('请补齐条件，或明确勾选全部客户。');
            return JSON.stringify(result);
        };
        box.oninput=box.onchange=invalidate;
        box.append(make('p','此活动包含自定义受众条件，已保留原规则。'),field('客户归属',origin),allLabel,groupsArea,
            make('h4','全局排除 · 任一匹配即排除'),except,line(btn('＋ 排除条件',()=>rule(except)),preview.open),preview.box);
        return {box,read};
    }
    const previewPage=async id=>{
        const v=await api('preview',{mode:'HOSTED',pageId:id,body:'{{link}}'});
        return anchor(v.entry,'查看预览页');
    };
    const summary=info=>'保留图片 '+info.images+' 张、营销链接 '+info.links+' 个，移除图片 '+info.removed+' 张，移除链接 '+info.unlinked+' 个，替换 '+info.replaced+' 个。';
    function mailFields(initial,changed=()=>{},ui=null){
        let selection=null;
        const template=choices(linkNames(home.templates||[]),'选择已发布邮件模板',initial?.template||'');
        const notice=make('p'),fields=make('div'),inputs=new Map();
        const names={couponTitle:'优惠标题',campaignMessage:'活动文案',promoText:'促销文案',productTitle:'商品名称',productImageUrl:'商品图片',productUrl:'商品网址',productPrice:'商品价格'};
        let sequence=0,checked=null;
        notice.setAttribute('role','status');
        const retry=btn('重新检查模板',()=>inspect());
        retry.hidden=true;
        function read(){
            if(!checked||checked.id!==template.value)throw new Error('请选择已发布邮件模板并等待参数加载完成。');
            const params={};
            selection?.apply(params);
            for(const [key,f] of inputs){
                if(selection?.managed(key))continue;
                const value=f.value.trim();
                if(f.required&&!value){
                    f.focus();
                    throw new Error(ui&&/^product/.test(key)
                        ?'请先关联店铺商品，或手动填写标有 * 的必填商品参数。'
                        :'请补齐模板中的必填参数。');
                }
                params[key]=value;
            }
            const values=JSON.stringify(params);
            if(values.length>24000)throw new Error('参数过长，请精简内容。');
            return {template:checked.id,hash:checked.digest,values};
        }
        async function inspect(){
            const current=++sequence;
            checked=selection=null;inputs.clear();fields.replaceChildren();notice.textContent='';retry.hidden=true;
            changed();
            const selected=home.templates?.find(t=>t.id===template.value);
            if(!selected){
                if(initial)notice.textContent='原邮件模板不可用，请选择新的模板或已有落地页。';
                return;
            }
            notice.textContent='正在读取模板参数、图片和链接…';
            try{
                const info=await api('inspect',{template:selected.id,hash:selected.digest});
                if(current!==sequence)return;
                const restore=initial?.template===selected.id&&initial.hash===selected.digest;
                const saved=restore&&initial.values?parse(initial.values):{};
                const grid=node('div','sp-grid');
                function parameter(key,caption,fallback,placeholder,required=false){
                    const f=input(saved[key]??fallback,placeholder);
                    f.maxLength=1800;f.required=required;
                    f.oninput=changed;
                    inputs.set(key,f);
                    return field(caption+(required?' *':''),f);
                }
                let campaignMessage;
                for(const [key,def] of Object.entries(info.fields||{})){
                    const product=/^product(\d+)(Title|Url|Price|ImageUrl)$/.exec(key);
                    const caption=product?'商品 '+product[1]+' · '+names['product'+product[2]]:(names[key]||key);
                    const hint=key==='campaignMessage'?'请输入活动文案':key.endsWith('Url')?'https://…':key;
                    const control=parameter(key,caption,def??'',hint,info.missing.includes(key));
                    if(ui&&key==='campaignMessage')campaignMessage=control;
                    else grid.append(control);
                }
                if(ui){
                    selection=ui.compose(info,saved,inputs,changed,campaignMessage);
                    fields.append(selection.element);
                    changed();
                }
                if(grid.children.length)fields.append(ui?grid:block('网页参数 · * 为必填',grid));
                const entries=Object.entries(info.overrides||{});
                if(entries.length){
                    const individual=make('details'),overrides=node('div','sp-grid');
                    for(const [key,caption] of entries)overrides.append(parameter(key,caption,'','留空使用统一替代网址'));
                    individual.append(make('summary','逐项替换链接（'+entries.length+'）'),overrides);
                    fields.append(parameter('_replacement','未获准链接的统一替代网址（可选）','','留空移除不受信的跳转'),individual);
                }
                fields.append(parameter('_cta','在页面末尾追加“前往店铺”按钮（可选网址）','','留空不追加，示例 /collections/all'));
                notice.textContent=summary(info)+(ui&&info.multiStoreProducts?' 可混选已授权网店的商品。手填网址仅允许 ':' 网址仅允许 ')
                    +info.host+'，可使用 /products/… 相对路径。';
                if(initial?.template===selected.id&&!restore)notice.textContent='原邮件模板已更新，已读取新版默认值，请重新核对参数。'+notice.textContent;
                checked=selected;
                changed();
            }catch(e){
                if(current===sequence){notice.textContent=e.message||'读取模板失败。';retry.hidden=false;changed();}
            }
        }
        template.onchange=inspect;
        if(initial)inspect();
        return {template,notice,fields,retry,read,ready:()=>!!checked&&template.value===checked.id,hasDiscount:()=>!!selection?.discount};
    }
    function pages(last){
        const {template,notice,fields,retry,read}=mailFields();
        const title=input('','网页标题');
        const generate=btn('生成网页草稿',async()=>{
            const params=read();
            const result=await save('page',{...params,name:title.value.trim()||home.templates.find(t=>t.id===params.template).name});
            await refresh();pages(result);note('网页草稿已生成，请核对预览后再发布。');
        },true);
        el('landing').replaceChildren(head('营销落地页'),make('p','从已发布邮件生成独立网页。保留允许的图文与商品链接，移除邮件追踪、脚本及退订页脚。请先预览手机效果再发布。'),
            row(field('邮件模板',template),field('页面名称',title)),
            make('p','可填写商品、优惠及自定义文案。网页不会显示客户邮箱或手机号。支持店铺图片、已核准图床和内嵌图片。'),
            last?.id?make('p','刚生成的版本 '+last.id.slice(0,8)+' · '+summary(last)):make('span'),
            notice,fields,line(retry,generate),
            tableOf(['页面','版本','状态','公开地址','操作'],home.pages.map(p=>{
                const actions=line();
                if(home.pageLifecycle){
                    const preview=btn('预览',async()=>{
                        const dialog=mobilePreview(p.title,el('landing'));
                        await dialog.load(api('pagePreview',{pageId:p.id}),
                            '仅预览当前保存的版本，使用示例数据，不改变发布状态或营销统计。');
                    });
                    preview.setAttribute('aria-haspopup','dialog');
                    actions.append(preview);
                }else if(p.state!=='OFFLINE'){
                    actions.append(btn('生成预览',async()=>actions.append(await previewPage(p.id))));
                }
                const transition=(label,action,question,success)=>{
                    if(!home.canApprove)return;
                    actions.append(btn(label,async()=>{
                        if(!confirm('「'+p.title+'」'+question))return;
                        const result=await save(action,{id:p.id});
                        await refresh();pages();
                        note(success+(result.paused?' 已暂停 '+result.paused+' 个关联活动。':''));
                    }));
                };
                if(p.state==='DRAFT')transition('发布','publish','确认发布此落地页？请先核对预览内容。','落地页已发布。');
                if(p.state==='LIVE')transition('下线','withdraw',
                    '确认下线？公开地址和已发短信中的页面链接将暂时无法访问，相关发送任务会暂停。历史数据会保留。',
                    '落地页已下线，原地址和历史统计已保留。');
                if(p.state==='OFFLINE'&&home.pageLifecycle)transition('重新上线','republish',
                    '确认重新上线？原公开地址和尚在有效期内的短信链接将恢复访问。已暂停的活动不会自动恢复发送。',
                    '落地页已重新上线，关联活动仍需在活动详情中手动恢复发送。');
                return [p.title,p.id.slice(0,8),text(p.state),p.url?anchor(p.url):'—',actions];
            })));
    }
    function intervalLabel(spec){
        if(spec.repeatIntervalHours==null)return '沿用账户设置';
        return spec.repeatIntervalHours===0?'不限制':spec.repeatIntervalHours+' 小时';
    }
    function editor(plan=null,initial=initialRules(),copy=false){
        const existing=plan&&!copy,config=plan?parse(plan.spec):{};
        if(plan)initial=parse(config.rules);
        const name=input((copy?'副本 · ':'')+(plan?.name||''),'例如 香港会员专享'),memo=input(config.memo||'','仅内部可见');
        const region=choices(data.rates.map(r=>[r.region,r.region]),'不估价'),sample=input('小林');
        const sms=choices(data.templates.map(t=>[t.template_id,t.name+' · v'+t.revision]),'手动编辑');
        const body=make('textarea');body.rows=5;body.maxLength=1600;body.value=plan?.body||'您好，{{firstName}}！查看本期优惠 {{link}}';
        const url=input(plan?.destination||'','https://'+(data.account?.allowed_host||root.dataset.shop)+'/products/…','url');
        const live=home.pages.filter(p=>p.state==='LIVE').map(p=>[p.id,p.title+' · '+p.id.slice(0,8)]);
        const page=choices(live,'请选择已发布网页',plan?.page_id||'');
        const ext=node('div','',field('外部 HTTPS 长网址',url),
            make('p','允许的域名为 '+(data.account?.allowed_host||root.dataset.shop)+'。发送时系统自动生成专属短链。'));
        const host=field('已发布落地页',page);
        const ui=tools?.mailTools({root,home,make,node,input,field,row,line,choices,btn,random});
        const previousDiscount=config.mailPage?.values&&parse(config.mailPage.values)._discountId;
        const legacyCode=config.mailPage&&!previousDiscount?config.coupon||'':'';
        const legacy=input(legacyCode),legacyField=field('原草稿优惠码（可清空或改选店铺优惠券）',legacy);
        const coupon=input(!config.mailPage&&plan?.mode==='HOSTED'?config.coupon||'':'','仅用于网页的公共优惠码');
        const manual=field('网页优惠码（可选，仅用于含优惠码变量的已发布落地页）',coupon);
        const currentCode=()=>!manual.hidden?coupon.value:!legacyField.hidden?legacy.value:'';
        const utm=input(config.utm||'','留空保留原始网址');
        let previewDialog;
        const reuse=make('p','直接使用本店已发布的网页版本，沿用其中的商品、文案和链接。修改内容请改选“邮件模板”生成新版本。撤回共享网页将影响引用它的活动。');
        const box=make('div');box.className='sm-screen';
        const rules=audienceEditor(initial);
        const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
        const dt=seconds=>{
            const date=new Date(seconds*1000);
            return input(seconds?new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16):'','','datetime-local');
        };
        const now=Math.floor(Date.now()/1000);
        const due=dt(existing&&plan.due>now?plan.due:0),cutoff=dt(existing?plan.cutoff:now+86400),
            ends=dt(existing?plan.ends:now+7*86400),expires=dt(existing?plan.expires:now+14*86400);
        const days=input(plan?.daysAfter||7,'','number'),budget=input(plan?plan.budget/1e6:'','例如 20.00','number');
        days.min=1;days.max=30;budget.step='0.000001';budget.min='0.000001';
        const modern=home.activityVersion===217,prepay=modern&&home.wholeHold===true;
        const approvalFirst=prepay&&home.approvalFirst===true;
        const validity=input(config.validDays||7,'7～60','number');
        validity.min=7;validity.max=60;validity.step=1;
        const intervalEnabled=modern&&home.repeatIntervalSupported===true;
        const inherited=existing&&config.repeatIntervalHours==null;
        const minutes=data.account?.cooldown_minutes;
        const accountInterval=minutes==null?'':Number(minutes)===0?'不限制':minutes%60===0?minutes/60+' 小时':minutes+' 分钟';
        const interval=input(inherited?'':config.repeatIntervalHours??24,
            inherited?'留空沿用账户设置'+(accountInterval?'（'+accountInterval+'）':''):'0 为不限制','number');
        interval.name='repeatIntervalHours';
        interval.min=0;interval.max=8760;interval.step=1;interval.required=!inherited;
        const [dual,dualBox]=check('要求另一位店铺管理员审核',config.dual);
        const number=n=>n.value?Math.floor(new Date(n.value).getTime()/1000):0;
        let version=0;
        const pageResult=make('div'),feedback=make('span'),saveError=make('span');
        saveError.setAttribute('role','status');saveError.className='bad';
        feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
        let mode=config.mailPage?'MAIL':plan?.mode||'EXTERNAL',mail;
        const demo=btn('预览并估价',()=>showPreview(()=>preview(false)));
        const pagePreview=btn('预览页面',()=>showPreview(()=>preview(true)));
        const contentButton=btn('内容预览',()=>showPreview(inlinePreview));
        const reset=()=>{
            version++;
            pageResult.replaceChildren();saveError.textContent='';
            if(previewDialog?.open)previewDialog.close();
            manual.hidden=mode!=='HOSTED';
            legacyField.hidden=mode!=='MAIL'||!!mail?.hasDiscount()
                ||(!!ui&&(!legacyCode||mail?.template.value!==config.mailPage?.template));
            const waiting=mode==='MAIL'&&!mail?.ready();
            contentButton.disabled=pagePreview.disabled=demo.disabled=waiting;
            feedback.textContent=!waiting?'':!mail?.template.value?'请选择一份已发布邮件模板后再预览。'
                :mail.retry.hidden?'正在加载模板参数…':'模板加载失败，请重新检查模板。';
            feedback.className='';
            box.replaceChildren(make('span',waiting?'请先在“04 页面地址”选择邮件模板并等待参数加载完成。'
                :'点击“预览并估价”查看短信内容和分段费用。'));
        };
        mail=mailFields(config.mailPage,reset,ui);
        const tracking=ui?.utmFields(config,!!plan,reset);
        async function showPreview(action){
            const before=version;
            note('');
            feedback.className='';feedback.textContent='正在准备预览…';
            try{
                await action();
                if(before===version)feedback.textContent='';
            }catch(error){
                if(before!==version)return;
                feedback.className='bad';
                feedback.textContent=error instanceof TypeError?'预览请求失败，请检查连接后重试。':error.message;
                throw error;
            }
        }
        async function inlinePreview(){
            const params={...mail.read(),sample:sample.value,coupon:currentCode()};
            previewDialog=mobilePreview('内容预览');
            const dialog=previewDialog;
            try{
                await dialog.load(api('contentPreview',params),'使用当前商品、优惠码和示例姓名，不保存或发布页面。');
            }catch(error){
                dialog.close();
                throw error;
            }
        }
        const templateField=ui?ui.templatePicker(mail.template):field('邮件模板',mail.template);
        const mailBox=node('div','sp-mail-fields',templateField,mail.notice,mail.retry,mail.fields,
            make('p',ui?'内容预览直接显示所选商品、优惠码和示例姓名。生成预览链接会保留网页草稿，链接中的优惠码使用 DEMO 演示，不会自动发布。':'预览会生成独立网页草稿，保存活动后可在详情中确认发布。'));
        const source=node('div','sp-page-source');
        source.setAttribute('role','radiogroup');source.setAttribute('aria-label','页面来源');
        const cached=new Map();
        function keyOf(p){
            const values=p.values?parse(p.values):{};
            return JSON.stringify([p.template,p.hash,Object.keys(values).sort().map(k=>[k,values[k]])]);
        }
        if(config.mailPage&&plan.page_id&&plan.page_state!=='OFFLINE')cached.set(keyOf(config.mailPage),plan.page_id);
        function targetMode(){
            ext.hidden=mode!=='EXTERNAL';
            host.hidden=reuse.hidden=mode!=='HOSTED';
            contentButton.hidden=!ui||mode!=='MAIL';
            mailBox.hidden=mode!=='MAIL';
            pagePreview.textContent=ui&&mode==='MAIL'?'生成预览链接':'预览页面';
            tracking?.setSource(mode);
            reset();
        }
        for(const [id,title] of [['EXTERNAL','外部网址'],['MAIL','邮件模板'],['HOSTED','已发布落地页']]){
            const radio=input(id,'','radio');radio.name='smsPageSource';radio.checked=mode===id;
            radio.onchange=()=>{if(radio.checked){mode=id;targetMode()}};
            source.append(node('label','sm-check',radio,make('span',title)));
        }
        targetMode();
        function target(){
            if(mode==='EXTERNAL'){
                if(!url.value.trim()||!/^https:\/\//i.test(url.value.trim()))throw new Error('请在“04 页面地址”填写外部 HTTPS 长网址。');
                return {mode,destination:url.value.trim()};
            }
            if(mode==='HOSTED'){
                if(!page.value)throw new Error('请在“04 页面地址”选择已发布落地页。');
                return {mode,pageId:page.value};
            }
            if(!home.mailPageDraft)throw new Error('核心服务尚未支持在活动内使用邮件模板，请先完成更新。');
            const params=mail.read();
            return {mode,...params,pageId:cached.get(keyOf(params))||''};
        }
        async function previewTarget(){
            const selected=target();
            if(selected.mode!=='MAIL')return selected;
            let id=selected.pageId;
            if(!id){
                const title=name.value.trim()||home.templates.find(t=>t.id===selected.template).name;
                const created=await save('page',{template:selected.template,hash:selected.hash,values:selected.values,name:title.slice(0,100)});
                id=created.id;
                cached.set(keyOf(selected),id);
            }
            return {mode:'HOSTED',pageId:id};
        }
        for(const n of [body,page,url,sample,region,utm,coupon,legacy])n.addEventListener('input',reset);
        sms.onchange=()=>{
            const t=data.templates.find(t=>t.template_id===sms.value);
            if(t){body.value=t.body;if(mode==='EXTERNAL'&&t.destination&&!url.value.trim())url.value=t.destination;reset()}
        };
        async function preview(pageOnly){
            const before=version;
            if(!pageOnly&&!body.value.includes('{{link}}'))throw new Error('短信正文需要一个营销链接。');
            const selected=await previewTarget();
            if(before!==version)return;
            const r=await api('preview',{...selected,body:pageOnly?'{{link}}':body.value,sample:sample.value,region:region.value});
            if(before!==version)return;
            note('');
            const link=()=>anchor(r.entry,'打开页面预览 ↗');
            pageResult.replaceChildren(line(link(),make('span',mode==='MAIL'?'预览有效 24 小时，不会自动发布。':'预览有效 24 小时。')));
            if(pageOnly)return;
            const message=node('div','sp-copy',r.rendered);
            box.replaceChildren(message,line(link(),anchor(r.stop,'退订示例 ↗')),
                make('p',r.encoding+' · '+r.units+' 个单位 · '+r.parts+' 段 · '+(r.micros!=null?money(r.micros):region.value?'未定价或超过段数上限':'未选择地区')+'。含退订，有效 24 小时。'));
        }
        const slots=line(...[['姓名','name'],['名','firstName'],['店铺','shop'],['营销链接','link'],['退订链接','unsubscribe']].map(([title,key])=>btn(title,()=>{
            const tag='{{'+key+'}}';
            if(!['link','unsubscribe'].includes(key)||!body.value.includes(tag))body.setRangeText(tag,body.selectionStart,body.selectionEnd,'end');
            body.focus();reset();
        })));
        const basic=block('01　基本信息',row(field('活动名称',name),field('活动备注',memo)));
        if(modern){
            basic.append(
                row(field('活动有效天数（7～60 天）',validity),
                    ...(intervalEnabled?[field('限制重复发送间隔（小时，0 为不限制）',interval)]:[]),
                    ...(prepay?[]:[field('总预算上限 · '+(data.account?.currency||''),budget)])),
                ...(intervalEnabled?[make('p','发送前按本店同一手机号检查。设置 0 不限制间隔，仍会去重并排除退订或抑制的号码。')]:[]),
                make('p','从首次发送起计算。到期后停止发送和营销跳转，停止新增营销事件，按有效期内付款归因并自动归档。退订链接持续有效。'));
        }
        basic.append(make('p',prepay?'冻结受众后自动计算费用，确认发送时一次性预扣，未使用的金额自动退回。':'仅面向当前店铺。保存草稿不会冻结名单、占用余额或发送。'));
        const steps=[
            basic,
            block('02　选择受众',rules.box,
                make('p',approvalFirst?'批准后冻结受众。未退订且未被抑制的有效号码可纳入报价，订阅状态未知的号码需在发送前确认营销许可。':
                    '预览和冻结仅列出手机号有效且未退订的客户。授权待确认的号码不发送、不计费。')),
            block('03　短信内容',row(
                node('div','',field('使用短信模板',sms),field('短信正文',body),slots,
                    make('p','请保留一个营销链接。未填写退订变量时系统会自动追加。')),
                node('div','',row(field('示例姓名',sample),field('报价地区',region)),box,demo,
                    make('p','预览使用演示字段，不发送短信、不计费。')))),
            block('04　页面地址',source,ext,host,reuse,mailBox,
                manual,legacyField,line(contentButton,pagePreview,feedback,pageResult),
                tracking?tracking.element:field('UTM 活动名（可选）',utm),
                make('p','外部网址统计入口访问。模板落地页还可统计页面访问、商品曝光和内容点击。'))
        ];
        if(!modern)steps.push(
            block('05　排期与预算',make('p','当前时区 '+zone+'。开始时间留空表示确认启动后尽快发送。报价有效期为冻结完成后 24 小时。'),
                row(field('开始时间',due),field('停止发送时间',cutoff),field('优惠结束',ends),field('营销链接到期',expires),
                    field('点击归因窗口（1～30 天）',days),field('总预算上限 · '+(data.account?.currency||''),budget)),
                dualBox,make('p','未到开始时间不会提交。到截止时间停止领取，退订链接不随活动到期。'))
        );

        const controls=line();
        function action(title,intent,primary=false){
            controls.append(btn(title,async()=>{
                saveError.textContent='';
                try{await saveDraft(intent);}
                catch(error){
                    saveError.textContent=error instanceof TypeError?'请求中断，请先核对草稿状态。':error.message;
                    throw error;
                }
            },primary));
        }
        action('保存草稿','draft',!modern);
        if(modern&&home.canFreeze){
            action('提交审批','submit',!home.canApprove);
            if(home.canApprove&&home.canDispatch!==false){
                action('立即发送','sendNow',true);
                action('定时发送','schedule');
            }
        }
        async function saveDraft(intent){
            if(!name.value.trim())throw new Error('请填写活动名称。');
            if(!prepay&&(!budget.value||Number(budget.value)<=0))throw new Error('请填写有效的预算上限。');
            const validDays=Number(validity.value);
            if(modern&&(!Number.isInteger(validDays)||validDays<7||validDays>60))throw new Error('活动有效天数须为 7～60 的整数。');
            if(!modern&&(!cutoff.value||!ends.value||!expires.value))throw new Error('请填写排期时间。');
            const hours=String(interval.value).trim();
            const setIntervalHours=intervalEnabled&&!(inherited&&hours===''&&!interval.validity?.badInput);
            if(setIntervalHours&&(!/^[0-9]{1,4}$/.test(hours)||Number(hours)>8760))
                throw new Error('重复发送间隔须为 0～8760 的整数，0 为不限制。');
            const timing=modern?{validDays}:{dual:dual.checked,daysAfter:Number(days.value),due:number(due),
                cutoff:number(cutoff),ends:number(ends),expires:number(expires)};
            const r=await save('draft',{...(existing?{id:plan.id,revision:plan.revision}:{}),name:name.value,memo:memo.value,
                rules:rules.read(),body:body.value,...target(),...(tracking?tracking.read():{utm:utm.value}),coupon:currentCode(),zone,
                ...timing,...(setIntervalHours?{repeatIntervalHours:Number(hours)}:{}),
                ...(prepay?{prepay:true,approvalFirst}:{budget:budget.value})});
            if(intent!=='draft'){
                const operation=approvalFirst?(intent==='submit'?'submit':'approveFreeze'):'freeze';
                try{await save(operation,{id:r.id,revision:r.revision});}
                catch(e){await refresh();await detail(r.id);throw e;}
            }
            await refresh();
            await detail(r.id,intent==='draft'?null:intent);
            note(intent==='draft'?'草稿已保存。':intent==='submit'?(approvalFirst?'已提交审批，批准后才会冻结受众。':'已提交审批，冻结完成后可审核。'):'核对冻结人数和费用后再确认发送。');
        }
        controls.append(saveError);
        pane.replaceChildren(head(existing?'编辑活动':'新建短信活动',btn('返回活动',list)),...steps,controls);
    }
    let initialList=true;
    const defaults={q:'',status:'',fromDate:'',toDate:'',page:1,size:10};
    if(!listState.size)Object.assign(listState,defaults);

    function activityButton(title,handler,icon,primary=false){
        const button=btn(title,handler,primary);
        button.setAttribute('aria-label',title);
        button.className='action-button sp-icon-'+icon+(primary?' sm-main primary-button compact':'');
        return button;
    }

    function listTime(stamp){
        if(!stamp)return '—';
        const [date,clock]=time(stamp).split(' ');
        return node('div','sp-list-time',make('span',date),node('small','cell-note',make('span',clock||'')));
    }

    function listRow(plan){
        const {id,state,revision}=plan,archived=state==='ARCHIVED',draft=state==='DRAFT';
        const manager=home.canApprove===true,owner=!!Number(plan.ownDraft);
        const canEdit=draft&&(manager||owner&&plan.validDays);
        const pending=state==='PENDING_APPROVAL'||(state==='REVIEW'&&home.approvalFirst&&plan.validDays);
        const view=()=>detail(id);
        const name=btn(plan.name,view);
        name.className='table-primary-link sp-name';
        const badge=node('span','status-pill campaign-status',make('span',text(state)));
        badge.setAttribute('data-campaign-status',state);
        const stateCell=node('div','sp-state',badge);
        const info=message=>stateCell.append(node('span','cell-note',make('span',message)));
        if(archived&&plan.final_state)info('归档前：'+text(plan.final_state));
        if(state==='FREEZE_FAILED'&&plan.reason)info(text(plan.reason));

        const actions=node('div','table-actions',activityButton(pending&&manager?'查看并审批':'查看明细',view,'view'));
        const loadPlan=async()=> (await api('report',{id})).plan;
        if(canEdit)actions.append(activityButton('编辑',async()=>{
            const current=await loadPlan();
            if(current.state!=='DRAFT'||current.revision!==revision)throw new Error('活动已变更，请刷新列表。');
            editor(current);
        },'edit'));
        const transition=(action,title,icon,warning)=>activityButton(title,async()=>{
            if(!confirm('「'+plan.name+'」'+warning))return;
            await save(action,{id,revision});
            await refresh();
            await list();
            note(action==='submit'?'已提交审批。':'已撤回至草稿。');
        },icon);
        if(canEdit&&plan.validDays&&home.approvalFirst&&home.canFreeze)
            actions.append(transition('submit','提交审批','submit','确认提交审批？批准后才会冻结受众和核价。'));
        if(state==='PENDING_APPROVAL'&&(owner||manager))
            actions.append(transition('reject','撤回审批','withdraw','确认撤回审批并退回草稿？修改后需重新提交。'));
        actions.append(activityButton('复制',async()=>editor(await loadPlan(),null,true),'copy'));
        const scheduled=state==='SCHEDULED'&&plan.due;
        const executed=plan.activeAt||scheduled||(!plan.validDays&&['RUNNING','DONE','PAUSED','EXPIRED'].includes(state)?plan.due:null);
        const timing=listTime(executed);
        if(scheduled&&!plan.activeAt)timing.prepend(node('small','cell-note campaign-scheduled-time',make('span','定时发送')));
        const deadline=archived?listTime(plan.archived):plan.activeAt?listTime(plan.ends):'—';
        if(archived&&plan.ends&&plan.archived)deadline.title='到期时间 '+time(plan.ends);
        return [name,stateCell,formats[plan.mode]||plan.mode||'—',
            state==='FREEZING'?'冻结中':plan.selected??'—',
            plan.quoted==null?'—':money(plan.quoted,plan.currency),money(plan.committed,plan.currency),
            timing,deadline,listTime(plan.updated),actions];
    }

    async function list(){
        if(!initialList)note('');
        initialList=false;
        const server=!!home.activityList,withArchive=home.hasArchive&&home.canReport;
        const q=input(listState.q,'支持模糊查询','search');
        q.maxLength=100;
        const states=Object.entries(stateNames).filter(([k])=>!['LIVE','OFFLINE','WAITING'].includes(k)&&(k!=='ARCHIVED'||withArchive));
        const filter=choices(states,'全部状态',listState.status);
        const from=input(listState.fromDate,'','date'),to=input(listState.toDate,'','date');
        const control=(label,name,element)=>{
            element.name=name;
            element.setAttribute('aria-label',label);
            return node('label','',make('span',label),element);
        };
        const count=make('span');
        count.className='section-count';count.hidden=true;
        const header=node('div','section-heading',node('div','',make('h2','活动列表')),
            node('div','section-heading-actions',count,activityButton('新建短信活动',()=>create(),'plus',true)));
        const submit=make('button','查询');submit.type='submit';submit.setAttribute('aria-label','查询');submit.className='action-button sp-icon-search';
        const clear=activityButton('清空条件',()=>{q.value=filter.value=from.value=to.value='';return search()},'clear');
        const form=node('form','workspace-form list-filter-form campaign-list-filter',
            control('活动名称','q',q),control('活动状态','status',filter),
            control('更新开始日期','fromDate',from),control('更新结束日期','toDate',to),
            node('div','form-actions filter-actions',submit,clear));
        const status=make('div'),results=make('div');
        status.setAttribute('role','status');status.className='sp-list-status';
        const panel=node('section','content-section sp-campaign-list',header,form,status,results);
        pane.replaceChildren(panel);
        const search=()=>{
            if(from.value&&to.value&&from.value>to.value){
                status.textContent='更新结束日期不能早于开始日期。';return;
            }
            Object.assign(listState,{q:q.value.trim(),status:filter.value,fromDate:from.value,toDate:to.value,page:1});
            return load();
        };
        form.onsubmit=e=>{e.preventDefault();return run(search)};
        const go=page=>{listState.page=page;return load()};
        function draw(data){
            const {page,size,total,rows}=data;
            listState.page=page;
            count.hidden=false;count.textContent='共 '+total+' 个';
            status.textContent=server?'':legacyWarning;
            if(!rows.length){
                results.replaceChildren(node('div','empty-state compact',make('strong',
                    listState.q||listState.status||listState.fromDate||listState.toDate?'没有符合条件的短信活动':'还没有短信活动')));
                return;
            }
            const grid=tableOf(['活动','状态','目标','冻结号码','预估费用','已用及占款','执行时间','到期 / 归档时间','更新时间','操作'],rows.map(listRow));
            grid.className='campaign-list-table-wrap';
            grid.querySelector?.('table')?.classList.add('status-table');
            const pages=Math.ceil(total/size);
            const sizes=choose([10,20,30].map(n=>[String(n),n+' 行']),String(size));
            sizes.setAttribute('aria-label','每页显示行数');
            sizes.onchange=()=>run(()=>{listState.size=Number(sizes.value);return go(1)});
            const pager=node('nav','pagination-actions');
            pager.setAttribute('aria-label','短信活动列表分页');
            if(page>1)pager.append(btn('上一页',()=>go(page-1)));
            pager.append(make('span','第 '+page+' / '+pages+' 页'));
            if(page<pages)pager.append(btn('下一页',()=>go(page+1)));
            results.replaceChildren(grid,node('div','pagination-bar',node('label','sp-size',make('span','每页'),sizes),pager));
        }
        // Older nodes provide the active picker and the archive as two separate, read-only feeds.
        let legacy=home.plans,legacyWarning='';
        async function load(){
            submit.disabled=true;clear.disabled=true;
            status.textContent='正在读取活动…';
            try{
                if(server){
                    const page=await api('activityList',{...listState});
                    if(panel.isConnected)draw(page);
                    return;
                }
                from.disabled=to.disabled=true;
                if(withArchive&&legacy===home.plans){
                    const all=new Map(home.plans.map(p=>[p.id,p]));
                    for(let page=1;panel.isConnected;page++){
                        const batch=await api('archives',{name:'',page});
                        batch.rows.forEach(p=>all.set(p.id,{...p,state:'ARCHIVED'}));
                        if(!batch.more||!batch.rows.length)break;
                    }
                    legacy=[...all.values()];
                }
                legacyWarning=home.plans.length>=300?'当前节点仅返回最近 300 个未归档活动，升级后可查询全部活动。':'';
                const items=legacy.filter(p=>(!listState.status||p.state===listState.status)&&p.name.toLowerCase().includes(listState.q.toLowerCase()));
                const size=listState.size,page=Math.min(listState.page,Math.max(1,Math.ceil(items.length/size)));
                draw({size,page,total:items.length,rows:items.slice((page-1)*size,page*size)});
            }catch(error){
                count.hidden=true;results.replaceChildren();
                status.textContent=error instanceof TypeError?'活动列表加载失败，请重新查询。':error.message;
            }finally{submit.disabled=clear.disabled=false;}
        }
        await load();
    }
    // Prepaid campaigns separate settled charges from holds. Older runs only have regional totals.
    function chargedCost(report){
        return report.reserve?.charged!=null ? Number(report.reserve.charged)
            : report.regions.reduce((total,region)=>total+Number(region.charged),0);
    }
    function landingInteractions(report){
        if(report.plan.mode!=='HOSTED')return null;
        const labels={VIEW:'页面访问',IMPRESSION:'版位曝光',CONTENT:'内容点击'};
        const rows=(report.events||[]).filter(e=>labels[e.event_type]&&Number(e.hits)>0);
        if(!rows.length)return null;
        const panel=block('落地页互动',tableOf(['行为','有效次数','独立号码'],
            rows.map(e=>[labels[e.event_type],e.hits,e.people])));
        if(report.byProduct?.length){
            panel.append(node('details','',make('summary','查看商品明细'),
                tableOf(['商品','曝光人数','点击人数','点击次数','曝光后点击占比'],report.byProduct.map(r=>
                    [r.product_key,r.impressions,r.people,r.hits,Number(r.impressions)?(100*r.overlap/r.impressions).toFixed(2)+'%':'—']))));
        }
        return panel;
    }
    function exportRows(titles,records){
        const csv=[titles,...records].map(row=>row.map(v=>{
            let x=String(v??'');if(/^\s*[=+@-]/.test(x))x="'"+x;
            return '"'+x.replaceAll('"','""')+'"';
        }).join(',')).join('\r\n');
        const a=make('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
        a.download='sms-report.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    }
    function confirmDelivery(p,b,spec,key,waitingPage,report){
        const scheduled=key==='schedule',supplement=key==='confirmPrice';
        const title=supplement?'确认新报价并恢复':scheduled?'定时发送':'立即发送';
        const dialog=node('dialog','sp-send-dialog');
        dialog.setAttribute('aria-label',title);
        const close=()=>dialog.close();
        dialog.addEventListener('close',()=>{if(dialog.isConnected)note('');dialog.remove();},{once:true});
        const when=input('','','datetime-local'),warning=make('p');
        warning.setAttribute('role','alert');
        dialog.append(make('h2',title+'「'+p.name+'」'));
        const dueAmount=supplement?Number(report.waitingCost)-Number(report.reserve?.remaining):Number(b.quoted);
        let blocked=false;
        if(spec.prepay){
            const available=Number(report.available),cost=n=>money(n,p.currency);
            const metrics=node('dl','sp-hold-summary');
            const item=(caption,value)=>metrics.append(make('dt',caption),make('dd',value));
            item(supplement?'原冻结可发送号码':'冻结可发送号码',b.selected+' 个');
            item('重复发送间隔',intervalLabel(spec));
            item('短信总段数',report.totalParts+' 段');
            item('预计总费用',cost(b.quoted));
            if(supplement){
                item('剩余发送费用',cost(report.waitingCost));
                item('未使用预扣款',cost(report.reserve?.remaining));
            }
            item(supplement?'本次补扣':'本次预扣',cost(dueAmount));
            item('当前可用余额',cost(available));
            blocked=!Number.isSafeInteger(available)||!Number.isSafeInteger(dueAmount)||dueAmount<0||available<dueAmount;
            if(!blocked)item('预扣后可用余额',cost(available-dueAmount));
            else warning.textContent=available<dueAmount?'余额不足，尚差 '+cost(dueAmount-available)+'。请充值后刷新详情。':'请刷新后重新核对报价和余额。';
            dialog.append(metrics,make('p','确认后立即冻结款项，通道受理后扣费。跳过、拒绝和未使用的金额自动退回，结果未知的金额继续冻结。'));
            if(scheduled)dialog.append(make('p','定时发送前重新核价，涨价需要补扣时暂停等待确认。'));
        }else{
            dialog.append(make('p','冻结 '+b.selected+' 个号码 · 预计 '+money(b.quoted,p.currency)+' · 预算上限 '+money(p.budget,p.currency)),
                make('p','有效期 '+spec.validDays+' 天，重复发送间隔'+intervalLabel(spec)+'。发送时按实际费率核价，预算内自动执行，超出预算暂停。通道受理后扣费。'));
        }
        if(waitingPage)dialog.append(make('p','确认后将同时发布此活动的落地页，持有公开地址的人可以访问。'));
        if(scheduled)dialog.append(field('发送时间 · '+Intl.DateTimeFormat().resolvedOptions().timeZone,when),
            make('p','请选择 10 分钟后至 30 天内的时间。'));
        const unknownCount=supplement?0:Number(b.confirmRequired||0);
        const consent=input('confirmed','','checkbox');
        consent.checked=false;
        if(unknownCount>0){
            dialog.append(node('label','sm-check sp-confirm-unknown',consent,
                make('span','本批有 '+unknownCount+' 个号码未记录短信订阅状态。我确认已取得这些客户的短信营销许可，同意本次发送。')));
        }
        const submit=btn(supplement?title:'确认'+title,async()=>{
            if(blocked||(unknownCount>0&&!consent.checked))return;
            const due=scheduled?Math.floor(new Date(when.value).getTime()/1000):0;
            const seconds=due-Math.floor(Date.now()/1000);
            if(scheduled&&(!due||seconds<600||seconds>2592000)){
                warning.textContent='请选择 10 分钟后至 30 天内的发送时间。';when.focus();return;
            }
            submit.disabled=true;
            try{
                await save(key,{id:p.id,revision:p.revision,run:b.id,quoted:b.quoted,due,publishPage:waitingPage,
                    ...(spec.prepay?{prepay:true}:{}),...(supplement?{delta:dueAmount}:{}),
                    ...(unknownCount>0?{confirmUnknown:consent.checked,unknownCount}:{})});
            }catch(e){warning.textContent=e.message;syncConfirm();throw e;}
            close();await refresh();await detail(p.id);
            note(scheduled?'已安排定时发送。':'活动已启动，发送结果请查看报告。');
        },true);
        const syncConfirm=()=>{submit.disabled=blocked||(unknownCount>0&&!consent.checked);};
        consent.onchange=syncConfirm;
        syncConfirm();
        dialog.append(warning,line(btn('取消',close),submit));
        pane.append(dialog);dialog.showModal();
        if(scheduled)when.focus();
    }
    const fundingFields=[['funded','累计预扣'],['charged','已扣费'],['held','仍冻结'],['returned','已退回']];
    function exportReport(r){
        const rows=[];
        const add=(item,type,value,unit)=>rows.push([r.plan.name,item,type,value,unit]);
        if(r.reserve)for(const [k,title] of fundingFields)add('活动资金',title,Number(r.reserve[k])/1e6,r.plan.currency);
        for(const x of r.summary)add('投递',text(x.status),x.recipients,'号码');
        for(const x of r.events){
            add('有效事件',x.event_type,x.hits,'次');add('独立号码',x.event_type,x.people,'号码');
        }
        for(const x of r.regions)add('已扣费用',x.region,Number(x.charged)/1e6,r.plan.currency);
        for(const x of r.orders){add('订单',x.winner,x.orders,'单');add('净收入',x.winner,x.net,x.currency);}
        exportRows(['活动名称','项目','分类','数值','单位'],rows);
    }
    function recordDialog(title,subtitle,label=title){
        const dialog=node('dialog','sm-result-dialog sp-record-dialog');
        dialog.setAttribute('aria-label',label);
        const close=make('button','关闭');
        close.type='button';
        close.onclick=()=>dialog.close();
        dialog.addEventListener('close',()=>dialog.remove(),{once:true});
        dialog.append(head(title,close),make('p',subtitle));
        pane.append(dialog);
        dialog.showModal();
        return dialog;
    }
    function activityHistory(r){
        const actionsText={submit:'提交审批',approveFreeze:'批准并冻结',confirmPrice:'确认新报价并恢复',archive:'到期归档',sendNow:'立即发送',schedule:'定时发送',trial:'单条付费试发',draft:'保存草稿',freeze:'冻结受众',approve:'批准报价',reject:'撤回至草稿',start:'启动',resume:'恢复',pause:'暂停',cancel:'取消',reprice:'重新报价'};
        const audit=r.audit||[],p=r.plan;
        const created=r.creator||audit.find(a=>a.action_name==='draft'&&Number(a.revision)===1);
        function operator(actor){
            if(!actor)return '';
            if(actor==='system')return '系统';
            const own=actor===root.dataset.selfActor?root.dataset.selfName:'';
            const name=String(r.actorNames?.[actor]||own||'').trim();
            return name&&!/^web:|^[a-f0-9]{32}$/i.test(name)?name:'姓名未记录';
        }
        // The API returns the latest 50 actions, newest first. Never borrow timestamps
        // from a rejected or superseded version of the activity.
        const reset=audit.findIndex(a=>['draft','reject','freeze'].includes(a.action_name));
        const current=reset<0?audit:audit.slice(0,reset);
        const execution=current.find(a=>['start','sendNow','schedule','confirmPrice','resume'].includes(a.action_name));
        const approval=p.approver&&(current.find(a=>a.actor===p.approver&&['approve','approveFreeze','confirmPrice'].includes(a.action_name))||
            current.find(a=>a.actor===p.approver&&['sendNow','schedule'].includes(a.action_name)));
        const person=(role,by,stamp,empty)=>node('div','',make('span',role),make('strong',by||empty),
            make('small',stamp?time(stamp):by?'时间未记录':'—'));
        const history=make('button','操作明细（'+audit.length+'）');
        history.type='button';
        history.className='action-button sp-audit-open';
        history.setAttribute('aria-haspopup','dialog');
        history.onclick=()=>{
            const dialog=recordDialog('操作明细',p.name+' · '+(audit.length===50?'最近 50 条':'共 '+audit.length+' 条'),'活动操作明细');
            if(r.run?.confirmedCount)dialog.append(make('p',time(r.run.confirmedAt)+' · '+operator(r.run.confirmationActor)+
                ' 已确认本批 '+r.run.confirmedCount+' 个订阅状态未知号码的营销许可。'));
            dialog.append(tableOf(['时间','操作人','动作','修订'],audit.map(v=>
                [time(v.stamp),operator(v.actor),actionsText[v.action_name]||v.action_name,v.revision])));
        };
        return node('section','content-section sp-history',make('h3','活动操作记录'),
            node('div','sp-actors',person('创建人',operator(created?.actor),created?.stamp,'未记录'),
                person('审批人',operator(p.approver),approval?.stamp,'未审批'),
                person('执行人',operator(execution?.actor),execution?.stamp,audit.length>=50?'未记录':'未执行')),history);
    }
    function activityKpis(r,sent){
        const grid=node('section','campaign-kpi-grid');
        grid.setAttribute('aria-label','短信活动关键指标');
        const count=(...statuses)=>r.summary.reduce((n,row)=>n+(statuses.includes(row.status)?Number(row.recipients):0),0);
        const accepted=count('ACCEPTED','DELIVERED','FAILED'),delivered=count('DELIVERED');
        const opens=Number(r.events?.find(e=>e.event_type==='ENTRY')?.people||0);
        const orders=(r.orders||[]).reduce((n,row)=>n+(row.winner==='SMS'?Number(row.orders):0),0);
        const rate=n=>accepted?(100*n/accepted).toFixed(2)+'%':'—';
        const card=(title,value,hint,description)=>{
            const item=node('article','',make('span',title),make('strong',value),make('small',hint));
            if(description)item.title=description;
            grid.append(item);
        };
        card('冻结受众',r.run?.selected??'—',r.run?'已扫描 '+(r.run.scanned??0)+' 人':'尚未冻结');
        card('通道受理',sent?accepted:'—',sent?'待核对 '+count('UNKNOWN')+' 条':'尚未发送');
        card('确认送达',sent?delivered:'—',sent?'送达率 '+rate(delivered)+' · 待回执 '+count('ACCEPTED'):'等待通道回执');
        card('短信打开（推算）',sent?opens:'—',sent?'打开率 '+rate(opens):'按有效短链访问统计',
            '按有效短链访问的独立号码推算，无法确认短信是否已读。');
        card('归因订单',sent?orders:'—','仅统计短信主归因');
        card('短信退订',sent?(r.stops??'—'):'—',
            !sent?'尚未发送':r.stops==null?'暂无退订数据':'退订率 '+rate(r.stops),
            '仅统计通过本活动正式退订链接确认的退订。退订率按通道受理数计算。');
        return grid;
    }
    function activityPolicy(items){
        const strip=node('section','campaign-policy-strip');
        strip.setAttribute('aria-label','当前活动发送设置');
        for(const [icon,title,value] of items){
            const glyph=node('i','fa fa-'+icon);
            glyph.setAttribute('aria-hidden','true');
            const v=make('strong',value);v.title=String(value);
            strip.append(node('div','',glyph,make('span',title),v));
        }
        return strip;
    }
    function smsCopy(body){
        const copy=node('div','sp-copy');
        for(const chunk of String(body||'').split(/(\{\{[^{}]+\}\})/g)){
            if(chunk)copy.append(chunk.startsWith('{{')?make('mark',chunk):make('span',chunk));
        }
        return copy;
    }
    function mobilePreview(title,parent=pane){
        const dialog=node('dialog','sp-saved-preview');
        dialog.setAttribute('aria-label','落地页手机预览');
        const close=make('button','关闭'),status=make('p','正在加载手机预览…'),content=node('div','sp-content-preview');
        close.type='button';
        close.onclick=()=>dialog.close();
        dialog.addEventListener('close',()=>dialog.remove(),{once:true});
        status.setAttribute('role','status');
        dialog.append(head(title+' · 手机预览',close),status,content);
        parent.append(dialog);
        dialog.showModal();
        return {
            get open(){return dialog.open;},
            close:()=>dialog.close(),
            async load(request,hint){
                try{
                    const result=await request;
                    if(!dialog.open||!dialog.isConnected)return;
                    if(!result.contentHtml||!tools)throw new Error('暂时无法预览，请刷新后重试。');
                    tools.mailTools({make,node,line,btn}).showContent(content,result.contentHtml);
                    status.textContent=hint;
                }catch(error){
                    if(!dialog.open||!dialog.isConnected)return;
                    status.className='bad';
                    status.textContent=error instanceof TypeError?'预览请求失败，请检查连接后重试。':error.message;
                    throw error;
                }
            }
        };
    }
    async function savedPagePreview(plan,title){
        const dialog=mobilePreview(title||'落地页');
        await dialog.load(api('savedPreview',{id:plan.id,revision:plan.revision,pageId:plan.page_id}),
            '当前活动保存的落地页 · 使用示例姓名，不计入营销统计。');
    }
    async function detail(id,intent=null){
        const r=await api('report',{id}),p=r.plan,b=r.run,spec=parse(p.spec),actions=line();
        const fee=money(b?.quoted,p.currency);
        const change=(key,name,confirmText,main=false)=>{
            const btt=btn(name,async()=>{
                if(confirmText&&!confirm(confirmText))return;
                await save(key,{id,revision:p.revision,...(key==='approve'?{run:b.id,quoted:b.quoted}:{})});
                await refresh();await detail(id);note('状态已更新。');
            },main);
            actions.append(btt);return btt;
        };
        const edit=()=>editor(p);
        const pageState=p.page_state||home.pages.find(item=>item.id===p.page_id)?.state;
        const offline=pageState==='OFFLINE';
        const waitingPage=!!spec.mailPage&&pageState!=='LIVE';
        const modern=!!spec.validDays,admin=home.canApprove!==false;
        const editable=admin||modern&&r.ownDraft&&['DRAFT','FREEZE_FAILED'].includes(p.state);
        const priced=Number(b?.selected)>0&&Number(b?.quoted)<=Number(p.budget);
        const approvalFirst=modern&&(home.approvalFirst||spec.approvalFirst);
        const pending=p.state==='PENDING_APPROVAL'||(approvalFirst&&p.state==='REVIEW');
        const locked=p.state==='PENDING_APPROVAL'&&r.approvalAudience==='LOCKED';
        const resubmit=p.state==='PENDING_APPROVAL'&&r.approvalAudience==='RESUBMIT';
        const canSend=p.state==='APPROVED'||(!approvalFirst&&p.state==='REVIEW');
        const ready=modern&&admin&&home.canDispatch&&priced&&canSend&&!offline;
        if(editable&&['DRAFT','REVIEW','APPROVED','FREEZE_FAILED'].includes(p.state))actions.append(btn('编辑草稿',edit));
        if(approvalFirst){
            if(editable&&['DRAFT','FREEZE_FAILED'].includes(p.state))
                change('submit','提交审批','提交后等待审批，暂不冻结受众或预扣费用。',true);
            if(admin&&pending&&home.canFreeze&&!resubmit&&!offline)
                change('approveFreeze','批准',locked?'按提交时锁定的受众规则冻结当前符合条件的号码并核价。不会发送或预扣费用。':
                    '批准后按当前分组和标签冻结名单并核价。不会发送或预扣费用。',true);
        }else if(editable&&['DRAFT','REVIEW','APPROVED','FREEZE_FAILED'].includes(p.state)&&home.canFreeze&&!offline&&(!waitingPage||modern))
            change('freeze',b?'重新冻结':modern?'提交审批':'冻结受众','根据当前规则重新生成名单并清除旧审批？不会发送或扣费。',true);
        if(admin&&spec.prepay&&p.state==='REQUOTED'){
            const retry=btn('核对新报价',()=>confirmDelivery(p,b,spec,'confirmPrice',false,r),true);
            retry.disabled=offline||!home.canDispatch;actions.append(retry);
            if(!offline)change('reprice','重新核价','按当前可发送的剩余号码重新核价？不会追加预扣。');
        }else if(admin&&!pending&&['REVIEW','REQUOTED'].includes(p.state))change('approve',modern?'批准':'批准报价','确认审核 '+p.name+' 的受众和报价 '+fee+'？批准后需另行启动。',true).disabled=!Number(b.selected)||Number(b.quoted)>Number(p.budget);
        if((admin&&(pending||canSend))||(modern&&r.ownDraft&&(pending||p.state==='REVIEW')))
            change('reject',admin&&(pending||p.state==='REVIEW')?'驳回至草稿':'撤回至草稿','确认退回草稿？');
        if(modern&&admin&&canSend){
            for(const [mode,name] of [['sendNow','立即发送'],['schedule','定时发送']]){
                const button=btn(name,()=>confirmDelivery(p,b,spec,mode,waitingPage,r),mode==='sendNow');
                button.disabled=!ready;actions.append(button);
            }
            if(!priced)actions.append(make('span',spec.prepay?'当前没有可发送号码，请核对冻结结果。':'无可发送号码或报价超预算，请修改草稿后重新提交。'));
            else if(!home.canDispatch)actions.append(make('span','批量发送未就绪，请核对发送开关和节点状态。'));
        }
        if(admin&&((!modern&&p.state==='APPROVED')||p.state==='PAUSED')){
            const command=p.state==='APPROVED'?'start':'resume';
            change(command,command==='start'?'确认启动':'恢复发送',spec.prepay?'恢复发送后继续使用已预扣的款项，余额不足以覆盖新报价时将再次等待确认。':'将向真实客户发送短信并扣款。活动「'+p.name+'」 · 已冻结 '+b.selected+' 个号码 · 报价 '+fee+' · 预算上限 '+money(p.budget,p.currency)+'。确认继续？',true).disabled=offline||!home.canDispatch;
            if(command==='resume'&&home.canFreeze&&!offline)change('reprice','重新报价','仅重算未提交名单，清除原报价批准。确认继续？');
        }
        if(admin&&['SCHEDULED','RUNNING'].includes(p.state))change('pause','暂停活动',spec.prepay?'暂停期间保留未使用预扣款，在途请求继续结算。':'停止新提交，在途请求继续。');
        if(admin&&!['ARCHIVED','CANCELLED','DONE','EXPIRED'].includes(p.state))change('cancel','取消活动',(spec.prepay?'未使用预扣款将退回，已提交的短信继续按结果结算。':'')+'不可撤销。将停止后续发送和该活动营销链接，已发退订入口继续有效。');
        const box=node('article','sp-activity-detail');
        if(p.state==='ARCHIVED'){
            if(r.summary)actions.append(btn('导出报告',()=>exportReport(r)));
            actions.append(btn('复制活动',()=>editor(p,null,true)));
        }
        const ruleText=parse(spec.rules);
        const describe=rule=>[ruleFields[rule.field]||rule.field,rule.field==='tag'?rule.value:[...home.segments,...home.contacts,...home.plans].find(x=>x.id===rule.value)?.name||
            ({true:'是',false:'否',SUBSCRIBED:'已授权',UNSUBSCRIBED:'已退订',UNKNOWN:'未知',STORE:'商城客户',IMPORTED:'导入客户',PHONE:'仅手机号'})[rule.value]||rule.value].join(' = ');
        const audience=ruleText.all?'全部客户':ruleText.groups.map(g=>'（'+g.rules.map(describe).join(g.join==='ALL'?' 且 ':' 或 ')+'）').join(ruleText.join==='ALL'?' 且 ':' 或 ');
        const scope=(home.origins||[]).find(v=>v.id===ruleText.origin)?.label||ruleText.origin||'全部网店';
        const original=spec.mailPage&&home.templates?.find(v=>v.id===spec.mailPage.template);
        const pageTitle=original?.name||p.page_title||home.pages.find(t=>t.id===p.page_id)?.title;
        const sent=!!spec.activeAt||!!r.summary?.some(v=>['SENDING','ACCEPTED','DELIVERED','FAILED','REJECTED','UNKNOWN'].includes(v.status));
        const frozen=p.state==='FREEZING'?'冻结中':p.state==='FREEZE_FAILED'?'冻结异常':b?.frozen?'已冻结':'未冻结';
        const back=btn('返回活动列表',async()=>{await refresh();await list()});
        back.setAttribute('aria-label','返回活动列表');
        back.className='sp-back';
        const badge=make('span',text(p.state));
        badge.className='status-pill '+(['CANCELLED','FREEZE_FAILED'].includes(p.state)?'blocked':
            ['DRAFT','ARCHIVED','EXPIRED'].includes(p.state)?'neutral':'');
        const title=node('div','sp-title',make('h2',p.name),badge);
        const heading=node('header','page-heading campaign-detail-heading',title,btn('刷新详情',async()=>{await refresh();await detail(id)}));
        const hints={
            PENDING_APPROVAL:resubmit?'这条历史申请未保存分组条件。请先退回草稿，核对受众后重新提交。':
                locked?'已锁定提交时的受众规则。批准后冻结实际名单并核价。如需使用最新分组条件，请先退回草稿。':
                '等待审批，批准后才会冻结受众并核价。',
            DRAFT:approvalFirst?'提交后等待审批，批准后冻结受众并核价。':modern?'提交审批后冻结受众并计算费用，确认发送前不会扣费。':'请先冻结受众，核对报价后再审批和发送。',
            FREEZING:'正在生成本次活动的受众名单和报价。',
            REVIEW:approvalFirst?'旧版批次已冻结。批准时将重新计算受众及费用，不会直接发送。':'请核对冻结名单、短信内容和费用，再决定是否批准。',
            APPROVED:'活动已批准，等待确认发送。',SCHEDULED:'计划发送时间 '+time(p.due)+'，开始前可暂停。',
            RUNNING:'正在发送，暂停或取消仅影响尚未提交的短信。',
            PAUSED:'活动已暂停，请核对任务状态后再恢复。',REPRICING:'正在核算未提交号码的费用。',
            REQUOTED:'新报价已生成，请核对后再恢复发送。',
            CANCELLED:'已取消后续发送，已提交的短信继续结算。',DONE:'本次发送已完成，回执和归因结果可继续更新。',
            EXPIRED:'活动已到期，营销链接已失效。',ARCHIVED:'活动已归档，可查看报告或复制为新活动。'
        };
        const desc=node('div','sp-command-text',make('strong','审批与执行'),make('span',hints[p.state]||text(p.state)));
        if(offline)desc.append(make('span','落地页已下线，请在「营销落地页」重新上线。'));
        else if(p.reason==='PAGE_OFFLINE')desc.append(make('span','落地页已重新上线，活动仍处于暂停状态。'));
        else if(p.reason)desc.append(make('span',text(p.reason)));
        const finished=['DONE','ARCHIVED','EXPIRED','CANCELLED'].includes(p.state);
        const exclusions=(ruleText.exclude||[]).map(describe);
        if(!modern&&spec.skipPaid)exclusions.push('冻结后新增付款的商城客户');
        const policy=activityPolicy([
            ['users','目标受众',exclusions.length?audience+' · 排除 '+exclusions.join(' 或 '):audience],['shopping-bag','来源网店',scope],
            ['file-text-o','落地页',p.mode==='EXTERNAL'?'外部网址':pageTitle||'模板网页'],
            ['calendar','活动有效期',modern?spec.validDays+' 天':time(p.ends)],
            ...(spec.repeatIntervalHours!=null?[['clock-o','重复发送间隔',intervalLabel(spec)]]:[]),
            ['lock','冻结状态',frozen],
            finished?['calculator','实际费用',money(chargedCost(r),p.currency)]
                :['calculator','预计费用',b?.frozen?fee:'待核价']
        ]);
        box.append(back,heading,activityHistory(r),node('section','campaign-command-bar',desc,actions));
        if(locked){
            const audienceCheck=audiencePreview(null,{id,revision:p.revision});
            actions.append(audienceCheck.open);
            box.append(audienceCheck.box);
        }
        box.append(policy);
        if(r.summary)box.append(activityKpis(r,sent));
        const message=node('section','content-section sp-sms-preview',make('h3','短信正文'),smsCopy(p.body));
        if(spec.memo)message.append(make('p','活动备注 · '+spec.memo));
        const external=p.mode==='EXTERNAL';
        if(external||p.page_id){
            const preview=node('section','content-section sp-landing-preview',make('h3','连接页面'),
                make('p',external?'页面类型 · 手动输入的网址':'页面类型 · 邮件落地页'));
            if(external){
                const link=anchor(p.destination,'预览页面');
                link.className='action-button';
                link.title='在新标签页打开保存的网址';
                preview.append(link.href?line(link):make('p','缺少有效的 HTTPS 地址，暂时无法预览。'));
            }else if(pageState==='DRAFT'||pageState==='LIVE'||(offline&&home.pageLifecycle)){
                if(offline)preview.append(make('p','当前页面已下线，仅可预览。'));
                preview.append(line(btn('预览页面',()=>savedPagePreview(p,pageTitle))));
                if(pageState==='DRAFT'&&(!modern||admin&&home.canTrial)){
                    preview.append(make('p',modern?'确认发送时可一并发布。如需单条试发，请先在「营销落地页」发布。':'请先在「营销落地页」发布，再冻结受众或试发。'));
                }
            }else{
                preview.append(make('p',pageState==='OFFLINE'?'页面已下线，请重新核对活动。':'暂时无法预览，请刷新详情后重试。'));
            }
            box.append(node('div','campaign-detail-grid',message,preview));
        }else box.append(message);
        if(b){
            const excluded=Object.entries(parse(b.exclusions)).map(([k,n])=>text(k)+' '+n);
            box.append(block('冻结批次 · '+b.id.slice(0,8),
                make('p','已扫描 '+b.scanned+' 人　匹配 '+b.matched+' 人　'+
                    (spec.approvalFirst?(b.confirmedCount?'已确认营销许可 '+b.confirmedCount+' 个号码':'发送前需确认营销许可 '+(b.confirmRequired||0)+' 个号码'):
                        '待确认授权 '+(b.pendingConsent??'—')+' 人（不计费）')+'　去重后纳入报价 '+b.selected+' 个号码　总报价 '+fee),
                make('p','未纳入 '+(excluded.join(' · ')||'无')+(spec.prepay?'。短信总段数 '+r.totalParts+' 段。':modern?'。发送前核价，费用不超过批准预算。':'。报价有效至 '+time(b.untilTime))),
                tableOf(['地区','每条段数','号码数','单价','系数','预估','已扣'],r.regions.map(v=>[v.region,v.parts,v.recipients,money(v.unit_micros,p.currency),v.discount,money(v.estimated,p.currency),money(v.charged,p.currency)]))));
        }
        if(admin&&!offline&&!waitingPage&&home.canTrial&&['DRAFT','REVIEW','APPROVED'].includes(p.state)){
            const phone=input('','带地区码，例如 +852…','tel'),budget=input('','本次最高扣费','number'),status=make('p');
            budget.min=0.000001;budget.step='0.000001';phone.autocomplete='off';
            status.setAttribute('role','status');
            phone.oninput=()=>status.textContent='';
            async function checkTrial(){
                const number=phone.value.trim();
                if(!number)throw new Error('请先填写带地区码的白名单号码。');
                try{
                    const quote=await api('trialCheck',{id,revision:p.revision,phone:number});
                    if(number!==phone.value.trim())throw new Error('号码已变更，请重新检查。');
                    status.textContent='当前符合试发条件 · '+quote.region+' · '+quote.parts+' 段 · 预计 '+money(quote.micros,quote.currency);
                    return quote;
                }catch(e){status.textContent=e.message;throw e;}
            }
            const test=btn('单条付费试发',async()=>{
                if(!phone.value.trim()||!(Number(budget.value)>0))throw new Error('请填写白名单号码和本次预算。');
                const target=phone.value.trim();
                const q=await checkTrial();
                if(Number(budget.value)*1e6<q.micros)throw new Error('试发预算低于本条报价。');
                if(!confirm('将向 '+target+' 发送 1 条真实短信，预计 '+q.parts+' 段、'+money(q.micros,q.currency)+'，预算上限 '+q.currency+' '+budget.value+'。不会启动群发。确认试发？'))return;
                const job=await save('trial',{id,revision:p.revision,phone:target,budget:budget.value});
                test.disabled=true;phone.value='';
                status.textContent='已提交试发任务 '+job.trialId+'，请勿重复提交。';
                status.append(btn('查看试发报告',()=>trialRecord(job.trialId)));
            });
            box.append(block('真实试发 · 仅一个收件人',make('p','使用当前保存的正文和已发布页面。仅限本店短信已授权的白名单号码，按实际段数计费。试发链接有效 24 小时，不计入正式活动。'),
                row(field('已授权测试号码',phone),field('试发预算上限 · '+p.currency,budget)),line(btn('检查资格与报价',checkTrial),test),status));
        }
        if(r.summary&&(b||sent))appendReport(r,box,sent);
        pane.replaceChildren(box);
        pane.scrollIntoView({block:'start'});
        if(modern&&p.state==='FREEZING'){
            const wait=make('p','正在冻结受众并核价，完成后自动刷新。冻结期间不会发送或占用余额。');
            actions.append(wait);
            setTimeout(()=>{
                if(wait.isConnected&&!pane.hidden&&root.isConnected)run(()=>detail(id,intent));
            },3000);
        }else if(ready&&['sendNow','schedule'].includes(intent)){
            confirmDelivery(p,b,spec,intent,waitingPage,r);
        }
    }
    let customerRequest=0;
    async function customer(id,row){
        const dialog=el('customer'),summary=el('contact'),events=el('contact-events'),request=++customerRequest;
        events.replaceChildren();
        el('customer-title').textContent=row.customerName?.trim()||'客户详情';
        el('frozen-phone').textContent='冻结时号码　'+(row.phone||'不可见')+'　·　归属地　'+(row.region||'未知');
        summary.textContent='正在加载当前联系方式…';
        dialog.showModal();
        try {
            const [{renderContactSummary},response]=await Promise.all([
                import('./contact-summary.js?v=4'),api('contact',{id,dispatchId:String(row.contactRef)})
            ]);
            if(!dialog.isConnected||!dialog.open||customerRequest!==request)return;
            renderContactSummary(summary,response.contact);
            if(response.timeline)events.append(make('h3','客户行为时间线'),make('p','近一年内最近 100 条短信活动记录'),
                tableOf(['时间','事件','活动'],response.timeline.map(x=>[time(x.stamp),x.title,x.name])));
        }catch{
            if(customerRequest===request)summary.textContent='联系方式暂时无法加载，请重新打开详情';
        }
    }
    function appendReport(r,box,sent){
        const p=r.plan,id=p.id;
        const interactions=sent&&landingInteractions(r);
        if(interactions)box.append(interactions);
        if(r.pendingPayments?.length){
            const reasons={NO_TIME:'缺少支付时间',NO_TEST_FLAG:'缺少真实订单标记',NO_REFUND:'退款信息待核实'};
            box.append(block('付款待核验',make('p','以下为有短信触点的候选订单，不计入已归因收入。'),
                tableOf(['原因','候选订单','等待补查'],r.pendingPayments.map(x=>[reasons[x.state]||x.state,x.orders,x.retrying]))));
        }
        const target=make('div'),count=node('span','section-count'),status=make('div');
        status.setAttribute('role','status');
        const q=input('','号码尾号或消息编号','search');
        q.maxLength=64;q.setAttribute('aria-label','号码尾号或消息编号');
        const regions=[...new Set((r.regions||[]).map(x=>x.region).filter(Boolean))];
        const region=choices(regions.map(x=>[x,x]),'全部地区');
        region.setAttribute('aria-label','号码地区');
        const states=[...new Set(r.summary.map(x=>x.status).filter(Boolean))].map(x=>[x,text(x)]);
        if(sent)states.push(['ENTRY','访问短信链接'],['VIEW','浏览落地页'],['CONTENT','点击内容'],['CONVERTED','短信归因下单'],['UNSUBSCRIBED','确认退订']);
        const lifecycle=choices(states,'全部状态');
        lifecycle.setAttribute('aria-label','执行状态');
        const search=make('button','查询');search.type='submit';
        const download=btn('导出本页 CSV',()=>exportRows(columns,records));
        const form=node('form','campaign-filter-form',q,region,lifecycle,search,download);
        const title=make('h3',sent?'收件人执行明细':'冻结名单');
        const hint=make('p',sent?'按冻结号码归并展示。链接访问仅统计有效访问，无法确认短信已读。':'每个号码仅列一次，金额为冻结报价。');
        const switchView=btn('归因订单',()=>read(!orders,1));
        const panel=node('section','content-section sp-recipients',
            node('div','section-heading',node('div','',title,hint),line(count,switchView)),form,status,target);
        box.append(panel);
        let orders=false,request=0,columns=[],records=[],filters={};
        function query(){
            filters={q:q.value.trim(),region:region.value,lifecycle:lifecycle.value};
            return read(false,1);
        }
        form.onsubmit=e=>{e.preventDefault();return query()};
        region.onchange=lifecycle.onchange=query;
        const cell=(primary,secondary)=>node('div','sp-recipient-cell',
            typeof primary==='object'?primary:make('strong',primary),make('small',secondary||''));
        function customerCell(v){
            const name=v.customerName?.trim()||v.phone||'客户';
            let link=name;
            if(v.customerId&&root.dataset.viewCustomers==='true'){
                const path=root.dataset.customerBase,params='?shop='+encodeURIComponent(root.dataset.shop)+'&customerId='+encodeURIComponent(v.customerId);
                link=make('a',name);link.className='table-link';
                link.href=path+'/customers/detail'+params;
                link.setAttribute('data-customer-detail-url',path+'/campaigns/detail/customer'+params);
                link.setAttribute('data-customer-name',name+' · 客户详情');
            }else if(home.canApprove!==false&&v.contactRef&&el('customer')&&el('contact-events')){
                link=btn(name,()=>customer(id,v));link.className='sp-detail-link';
            }else if(!v.phone&&!v.customerName)link='客户不可见';
            return cell(link,[v.phone!==name?v.phone:null,v.region].filter(Boolean).join(' · '));
        }
        async function history(message,phone){
            const dialog=recordDialog('消息记录',[phone,'消息编号 '+message].filter(Boolean).join(' · '));
            const progress=make('p','正在加载消息记录…');
            progress.setAttribute('role','status');
            dialog.append(progress);
            try{
                const v=await api('journey',{id,message}),m=v.message;
                if(!dialog.open||!dialog.isConnected)return;
                if(v.batch){
                    const b=v.batch;
                    const receipt=m.reported?text(m.status):m.status==='ACCEPTED'?'待回执':text(m.status);
                    dialog.append(make('p','发送批次 '+(b.provider_batch||b.id)+' · 共 '+b.recipients+' 个号码 · 本号码'+receipt));
                    if(b.remote_message)dialog.append(make('p','通道消息编号 '+b.remote_message));
                }
                const names={ENTRY:'入口访问',IMPRESSION:'商品曝光',VIEW:'页面访问',CONTENT:'内容点击'};
                const events=[[m.attempted,'提交',m.reason||''],[m.accepted,'受理',''],[m.reported,text(m.status),''],[v.optOut,'确认退订',''],
                    ...v.journey.map(x=>[x.stamp,names[x.event_type],(x.product_key||'')+' '+x.link_id+(x.quality==='AUTOMATED'?' · 自动访问':'')]),
                    ...v.conversions.map(x=>[x.stamp,'支付 · '+x.winner,x.order_id+' · '+x.currency+' '+x.net])]
                    .filter(e=>e[0]).sort((a,b)=>a[0]-b[0]);
                dialog.append(tableOf(['时间','客户行为','说明'],events.map(e=>[time(e[0]),e[1],e[2]])));
                progress.remove();
            }catch{
                if(dialog.open&&dialog.isConnected)progress.textContent='消息记录加载失败，请重试。';
            }
        }
        function recipient(v){
            const message=v.message_id;
            const fee=cell(v.parts+' 段',money(v.amount,p.currency));
            const state=cell(text(v.status),v.reason?text(v.reason):'');
            if(!sent)return [customerCell(v),state,fee];
            const hits=(n,stamp,unit='次')=>n?cell(n+' '+unit,time(stamp)):'—';
            const link=message&&home.canApprove!==false?btn('消息记录',()=>history(message,v.phone)):null;
            if(link){link.className='sp-detail-link';link.title=message;link.setAttribute('aria-haspopup','dialog');}
            return [customerCell(v),state,cell(v.accepted?'已受理':v.attempted?'已提交':'—',time(v.accepted||v.attempted)),
                v.reported?cell(text(v.status),time(v.reported)):'—',hits(v.entry,v.entryAt),hits(v.view,v.viewAt),
                hits(v.content,v.contentAt),hits(v.orders,v.paidAt,'单'),v.stopped?time(v.stopped):'—',fee,link||'—'];
        }
        async function read(showOrders,page){
            const token=++request;
            orders=showOrders;
            form.hidden=orders;
            switchView.textContent=orders?(sent?'返回发送明细':'返回冻结名单'):'归因订单';
            title.textContent=orders?'归因订单':sent?'收件人执行明细':'冻结名单';
            hint.hidden=orders;
            download.disabled=true;
            count.textContent='';target.replaceChildren();
            status.replaceChildren(make('p',orders?'正在加载归因订单…':'正在加载执行明细…'));
            try{
                const result=await api(orders?'orders':'detail',orders?{id,page}:{id,page,size:10,...filters});
                if(request!==token)return;
                const size=result.size||50,total=result.total;
                // Older reporting nodes return 50 rows without aggregate or filter support.
                if(!orders){
                    const legacy=total==null||result.legacyDetail;
                    if(legacy&&Object.values(filters).some(Boolean)){
                        status.replaceChildren(line(make('span','当前节点暂不支持筛选。'),btn('查看全部',()=>{
                            q.value=region.value=lifecycle.value='';
                            return query();
                        })));
                        return;
                    }
                    for(const control of [q,region,lifecycle,search])control.disabled=legacy;
                    count.textContent=legacy?'当前节点仅支持查看全部号码':total+' 个号码';
                }
                columns=orders?['订单','主归因','证据','点击时间','支付时间','付款依据','币种','净额']:
                    ['消息','号码','地区','段数','报价','状态','原因','提交时间','受理时间','回执时间','链接访问','页面访问','内容点击','短信归因订单','退订时间'];
                records=result.rows.map(v=>orders?[v.order_id,v.winner,v.evidence==='CLICK_AND_PROFILE'?'点击与档案':'商城档案',time(v.clicked),time(v.paid),v.clock_kind||'订单支付记录',v.currency,v.net]:
                    [v.message_id,v.phone,v.region,v.parts,money(v.amount,p.currency),text(v.status),text(v.reason),time(v.attempted),
                     time(v.accepted),time(v.reported),v.entry||0,v.view||0,v.content||0,v.orders||0,time(v.stopped)]);
                const headers=orders?columns:sent?['客户','状态 / 原因','发送','回执','链接访问','页面访问','内容点击','归因订单','退订','段数 / 报价','操作']:['客户','状态 / 原因','段数 / 报价'];
                const grid=tableOf(headers,orders?records:result.rows.map(recipient));
                const pager=node('div','sp-actions sp-recipient-pager');
                if(page>1)pager.append(btn('上一页',()=>read(orders,page-1)));
                pager.append(make('span','第 '+page+(total==null?'':' / '+Math.max(1,Math.ceil(total/size)))+' 页'));
                if(total==null?records.length===size:page*size<total)pager.append(btn('下一页',()=>read(orders,page+1)));
                if(orders)pager.append(btn('导出本页 CSV',()=>exportRows(columns,records)));
                download.disabled=!records.length;
                status.replaceChildren();
                target.replaceChildren(grid,pager);
            }catch{
                if(request===token)status.replaceChildren(line(make('span','明细加载失败'),btn('重试',()=>read(orders,page))));
            }
        }
        read(false,1);
    }
    return {list,create,pages};
}
