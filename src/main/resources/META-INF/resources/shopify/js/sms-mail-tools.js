// Share the email campaign search control. Each draft owns its selections and lookup state.
export function mailTools({root,home,make,node,input,field,line,choices,btn,random}){
    function picker(label,select,hint,config){
        const host=node('div','campaign-search-picker'),id='sm-picker-'+random();
        const trigger=make('button'),caption=make('span'),arrow=node('i','fa fa-angle-down');
        const panel=node('div','campaign-picker-panel'),search=input('',hint,'search');
        const items=node('div','campaign-picker-options'),status=node('span','campaign-picker-status');
        for(const [el,attr] of [[trigger,'trigger'],[caption,'label'],[panel,'panel'],[search,'search'],[items,'options'],[status,'status']])
            el.setAttribute('data-picker-'+attr,'');
        select.setAttribute('aria-label',label);
        trigger.type='button';trigger.hidden=panel.hidden=status.hidden=true;
        trigger.className='campaign-picker-trigger';
        trigger.setAttribute('aria-label',label);trigger.setAttribute('aria-controls',id);
        trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-haspopup','listbox');
        search.setAttribute('aria-label',hint);search.autocomplete='off';search.className='campaign-picker-search';
        items.id=id;items.setAttribute('role','listbox');items.setAttribute('aria-label',label);
        status.setAttribute('role','status');arrow.setAttribute('aria-hidden','true');
        trigger.append(caption,arrow);panel.append(search,items,status);host.append(select,trigger,panel);
        const control=window.CampaignSearchPicker.create(host,select,{...config,localDismiss:true});
        return {element:node('div','sp-choice',make('strong',label),host),refresh:control.refresh,search};
    }
    function templatePicker(select){
        return picker('邮件模板',select,'搜索邮件模板',{
            placeholder:'选择已发布邮件模板',includeEmpty:true,delay:80,load:()=>{},
            match:(item,q)=>!q||item.textContent.toLowerCase().includes(q.toLowerCase())
        }).element;
    }
    async function lookup(path,q,storeSource){
        const url=new URL(root.dataset.base+'../templates/'+path,location.origin);
        url.searchParams.set('shop',root.dataset.shop);
        if(q)url.searchParams.set('q',q);
        if(storeSource)url.searchParams.set('storeSource',storeSource);
        const response=await fetch(url,{credentials:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json'}});
        if(!response.ok)throw new Error('查询失败');
        const items=await response.json();
        if(!Array.isArray(items))throw new Error('查询失败');
        return items;
    }
    function compose(info,saved,inputs,changed,campaignMessage){
        const slots=Number(info.productSlotCount)||0;
        const productFields=[...inputs.keys()].filter(k=>/^product\d*(Title|ImageUrl|Url|Price|SourceId|Display)$/.test(k));
        const hasManual=productFields.some(k=>Object.hasOwn(saved,k));
        const selected=Array.isArray(saved._productIds)?saved._productIds.slice():
            (!hasManual&&slots&&info.productSourceId?[info.productSourceId]:[]);
        const titles=new Map(selected.map((id,i)=>[id,saved._productLabels?.[i]||id]));
        const discounts=new Map(),catalog=new Map();
        let discount=saved._discountId||'',discountLabel=saved._discountLabel||discount;
        const products=choices([],'选择商品后加入'),coupons=choices([],'不使用优惠券');
        const origin=choices((home.origins||[]).map(v=>[v.id,v.label||v.name]),'全部网店');
        origin.setAttribute('aria-label','商品来源网店');
        const count=make('span'),list=node('div','selected-products-list'),error=make('small');
        const productLabel=item=>[item.title||item.sourceId,item.originLabel,
            item.price!=null?String(item.price)+' '+(item.currency||''):''].filter(Boolean).join(' · ');
        function managed(key){
            return (selected.length>0&&productFields.includes(key))||!!(discount&&key==='couponTitle');
        }
        function sync(){
            for(const key of [...productFields,'couponTitle']){
                const control=inputs.get(key);
                if(control)control.closest('label').hidden=managed(key);
            }
            changed();
        }
        function draw(){
            list.replaceChildren();count.textContent=selected.length+' / '+slots;
            if(!selected.length)list.append(make('p','可选择商品自动填入模板，也可在下方填写商品参数。'));
            selected.forEach((id,index)=>{
                const controls=node('div','selected-product-actions');
                for(const [label,step] of [['上移',-1],['下移',1],['移除',0]]){
                    const b=make('button',label);b.type='button';b.disabled=index+step<0||index+step>=selected.length;
                    b.setAttribute('aria-label',label+'商品 '+(index+1));
                    b.onclick=()=>{
                        if(step)[selected[index],selected[index+step]]=[selected[index+step],id];
                        else selected.splice(index,1);
                        error.textContent='';draw();sync();populateProducts();
                    };
                    controls.append(b);
                }
                list.append(node('div','campaign-selected-product',make('strong',String(index+1).padStart(2,'0')),
                    make('span',titles.get(id)||id),controls));
            });
        }
        let productSeq=0,discountSeq=0;
        const populateProducts=()=>{
            products.replaceChildren(new Option('选择商品后加入',''));
            for(const [id,label] of catalog)if(!selected.includes(id))products.add(new Option(label,id));
            productPicker.refresh();
        };
        async function loadProducts(q){
            const version=++productSeq,items=await lookup('products',q,origin.value);
            if(version!==productSeq)return;
            catalog.clear();
            for(const item of items){
                const label=productLabel(item);
                catalog.set(item.sourceId,label);titles.set(item.sourceId,label);
            }
            draw();populateProducts();
        }
        async function loadDiscounts(q){
            const version=++discountSeq,items=await lookup('discounts',q);
            if(version!==discountSeq)return;
            discounts.clear();coupons.replaceChildren(new Option('不使用优惠券',''));
            for(const item of items){
                const label=[item.title===item.code?'':item.title,item.code,item.summary].filter(Boolean).join(' · ');
                discounts.set(item.sourceId,label);coupons.add(new Option(label,item.sourceId));
            }
            if(discount&&!discounts.has(discount))coupons.add(new Option(discountLabel,discount));
            coupons.value=discount;discountPicker.refresh();
        }
        const productPicker=picker('关联商品',products,'搜索当前店铺商品',{
            placeholder:'选择商品后加入',includeEmpty:false,load:loadProducts,invalidate:()=>productSeq++
        });
        const discountPicker=picker('优惠券',coupons,'搜索有效优惠码',{
            placeholder:'不使用优惠券',includeEmpty:true,load:loadDiscounts,invalidate:()=>discountSeq++
        });
        products.onchange=()=>{
            const id=products.value;products.value='';
            if(!id||selected.includes(id))return;
            if(selected.length>=slots){error.textContent='该模板最多关联 '+slots+' 个商品。';return;}
            selected.push(id);draw();sync();populateProducts();
        };
        coupons.onchange=()=>{
            discount=coupons.value;discountLabel=discounts.get(discount)||'';sync();
        };
        function loadError(){error.textContent='商品或优惠码暂时无法读取，请重新搜索。'}
        origin.onchange=()=>{
            productPicker.search.value='';catalog.clear();populateProducts();
            loadProducts('').catch(loadError);
        };
        const canChoose=info.usesCoupon!==false||inputs.has('couponTitle')||!!discount;
        if(!canChoose){
            discountPicker.element.replaceChildren(make('strong','优惠券'),make('p','此模板未使用优惠码或优惠标题，无需选择。'));
        }else if(info.usesCoupon===false){
            discountPicker.element.append(make('small','此模板没有优惠码变量，页面不会显示优惠码。'));
        }else{
            discountPicker.element.append(make('small','从店铺同步的有效优惠券中选择，页面将自动填入优惠码。'));
        }
        const chooseProducts=productPicker.element;
        if(origin.options.length>2)chooseProducts.insertBefore(origin,chooseProducts.lastChild);
        if(!slots)chooseProducts.replaceChildren(make('strong','关联商品'),make('p','此模板没有商品位。'));
        if(discount){
            coupons.add(new Option(discountLabel,discount));coupons.value=discount;discountPicker.refresh();
        }
        const picked=node('div','sp-products',line(make('strong','已选商品'),count),list);
        picked.hidden=!slots;
        const controls=node('div','sp-commerce-controls',chooseProducts,discountPicker.element,error);
        if(campaignMessage)controls.append(campaignMessage);
        const element=node('div','sp-commerce',controls,picked);
        draw();sync();
        if(slots)loadProducts('').catch(loadError);
        if(canChoose)loadDiscounts('').catch(loadError);
        return {element,managed,get discount(){return discount;},apply(params){
            if(slots)params._productIds=selected.slice();
            if(selected.length){
                params._productLabels=selected.map(id=>titles.get(id)||id);
            }
            if(discount){params._discountId=discount;params._discountLabel=discountLabel;}
        }};
    }
    function utmFields(config,existing,changed){
        const legacy=existing&&config.utmEnabled==null;
        const enabled=input('true','','radio'),disabled=input('false','','radio');
        enabled.name=disabled.name='smsUtmEnabled';
        enabled.checked=legacy?!!config.utm:config.utmEnabled!==false;disabled.checked=!enabled.checked;
        const fields={},grid=node('div','sp-grid');
        for(const [key,title,def,max,placeholder] of [
            ['utmSource','UTM 来源（utm_source）','dida',128,'例如 dida'],
            ['utmMedium','UTM 媒介（utm_medium）','sms',128,'例如 sms'],
            ['utmCampaign','UTM 活动（utm_campaign）',config.utm||'',255,'留空使用活动名称'],
            ['utmContent','UTM 内容（utm_content）','',255,'留空按入口或链接编号自动生成']
        ]){
            const control=input(config[key]??def,placeholder);
            control.maxLength=max;control.oninput=changed;
            fields[key]=control;grid.append(field(title,control));
        }
        const update=()=>{grid.hidden=!enabled.checked;changed()};
        enabled.onchange=disabled.onchange=update;grid.hidden=!enabled.checked;
        const hint=make('p');
        const element=node('fieldset','sp-utm',make('legend','UTM 参数'),hint,line(
            node('label','sm-check',enabled,'开启'),node('label','sm-check',disabled,'关闭')),
            grid,make('p','仅对正式跳转添加参数。已含 UTM、点击标识或签名的网址保持原样。'));
        return {element,setSource(mode){
            hint.textContent=mode==='EXTERNAL'
                ?'可选。用于统计短信带来的访问。开启后在跳转到外部网址时添加，关闭则保留原网址。'
                :'可选。开启后在访客点击落地页里的商品或其他链接时添加，便于区分短信来源。';
        },read(){
            const params={utmEnabled:enabled.checked};
            for(const [k,f] of Object.entries(fields))params[k]=f.value.trim();
            if(enabled.checked&&(!params.utmSource||!params.utmMedium))throw new Error('请填写 UTM 来源和媒介。');
            return params;
        }};
    }
    function showContent(host,html){
        const frame=make('iframe');
        frame.title='短信落地页内容预览';frame.setAttribute('sandbox','');frame.referrerPolicy='no-referrer';
        frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https: data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><style>a{pointer-events:none}</style>'+html;
        frame.style.width='414px';
        frame.style.maxWidth='100%';
        host.replaceChildren(frame);
    }
    return {templatePicker,compose,utmFields,showContent};
}
