(() => {
    'use strict';
    const context = 'http://schema.org/';
    const type = 'application/ld+json';
    const offerKeys = ['description','discountCode','availabilityStarts','availabilityEnds','offerPageUrl','merchantHomepageUrl','freeShippingDescription'];
    const cardKeys = ['image','url','headline','price','priceCurrency','discountValue','position'];
    const numeric = new Set(['price','discountValue','position']);
    const keys = { Organization:['logo'], DiscountOffer:offerKeys, PromotionCard:cardKeys };
    const ensure = (valid,message) => { if (!valid) throw new Error(message); };
    const list = obj => Array.isArray(obj) ? obj : [obj];
    function decode(source) {
        if (!/application\/ld\+json/i.test(source)) return {body:source, items:[]};
        // A detached template keeps pasted resources inert. Never attach its nodes to the page.
        const fragment=document.createElement('template');
        fragment.innerHTML=source;
        const items=[];
        let found=false;
        for (const node of fragment.content.querySelectorAll('script[type]')) {
            if (node.type.trim().toLowerCase()!==type) continue;
            ensure(node.attributes.length===1,'注释标签只允许 type 属性');
            found=true;
            const parsed=list(JSON.parse(node.textContent));
            ensure(parsed.length>0 && parsed.length<=12,'请提供有效的促销注释');
            items.push(...parsed);
            node.remove();
        }
        if (!found) return {body:source,items};
        const original=source.match(/^<!DOCTYPE html><html><head><meta charset="UTF-8"><script type="application\/ld\+json">[^<]*<\/script><\/head><body>([\s\S]*)<\/body><\/html>$/);
        if (!original) fragment.content.querySelectorAll('script,title,base,meta,link').forEach(node=>node.remove());
        return {body:original ? original[1] : fragment.innerHTML,items};
    }

    function encode(body,items) {
        if (!items.length) return body;
        if (/<(?:body|html)[\s>]/i.test(body)) {
            const fragment=document.createElement('template');
            fragment.innerHTML=body;
            fragment.content.querySelectorAll('script,title,base,meta,link').forEach(node=>node.remove());
            body=fragment.innerHTML;
        }
        const json=JSON.stringify(items).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
        return '<!DOCTYPE html><html><head><meta charset="UTF-8"><script type="'+type+'">'+json+'</script></head><body>'+body+'</body></html>';
    }
    function validate(items) {
        ensure(items.length && items.length<=12,'请填写品牌、优惠或商品信息');
        ensure(new Blob([JSON.stringify(items)]).size<=65536,'注释超过 64 KiB');
        let logo=false,deal=false;
        const cards=[];
        for (const item of items) {
            const kind=item?.['@type'];
            ensure(typeof kind==='string' && Object.hasOwn(keys,kind),'只支持 Organization、DiscountOffer 和 PromotionCard');
            ensure(/^https?:\/\/schema\.org\/?$/.test(item['@context']),'请检查 @context');
            for(const [key,v] of Object.entries(item)){
                if(key==='@context'||key==='@type')continue;
                ensure(keys[kind].includes(key),'不支持的字段：'+key);
                if(numeric.has(key)){
                    ensure(Number.isFinite(v)&&v>0,'位置、价格和减免金额须为正数');
                    continue;
                }
                ensure(typeof v==='string' && v.trim() && !/[<>{}\x00-\x1f]/.test(v),'请检查 '+key+'，不支持 HTML 或变量');
                if(['image','logo','url','offerPageUrl','merchantHomepageUrl'].includes(key)){
                    let url;
                    try{url=new URL(v);}catch{}
                    ensure(url && url.protocol==='https:' && !url.username && !url.password,'请填写有效的 HTTPS 图片或落地页地址');
                    ensure(v.length<=2048,'地址过长');
                }else ensure([...v].length<=(key==='headline'?150:45),key+' 内容过长');
            }
            if(kind==='Organization'){ensure(!logo && item.logo,'请提供唯一的品牌 Logo');logo=true;}
            if(kind==='DiscountOffer'){
                ensure(!deal && Object.keys(item).length>2,'请提供一组有效的优惠信息');deal=true;
                if(item.discountCode)ensure(/^[A-Z0-9]{4,20}$/.test(item.discountCode),'优惠码需要 4 至 20 位大写字母或数字');
                if(item.offerPageUrl||item.merchantHomepageUrl)ensure(item.description,'请填写优惠描述');
                for(const date of [item.availabilityStarts,item.availabilityEnds])if(date)
                    ensure(/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(date)&&Number.isFinite(Date.parse(date)),'时间示例 2026-12-21T00:00:00+08:00');
                if(item.availabilityStarts&&item.availabilityEnds)ensure(Date.parse(item.availabilityEnds)>Date.parse(item.availabilityStarts),'结束时间必须晚于开始时间');
            }
            if(kind==='PromotionCard'){
                ensure(item.image && item.url,'每张商品卡片都需要图片和商品链接');
                if(item.position)ensure(Number.isSafeInteger(item.position),'位置必须为正整数');
                ensure(Boolean(item.price)===Boolean(item.priceCurrency),'原价和币种需要一起填写');
                if(item.priceCurrency)ensure(/^[A-Z]{3}$/.test(item.priceCurrency),'请输入三位大写币种');
                if(item.discountValue)ensure(item.discountValue<=item.price,'减免金额不能超过原价');
                cards.push(item);
            }
        }
        ensure(cards.length<=10,'最多 10 张商品卡片');
        for(const key of ['price','headline','position'])ensure(!cards.some(x=>x[key])||cards.every(x=>x[key]),'轮播中每张卡片的标题、价格和位置需分别全部填写或全部留空');
        for(const key of ['image','position'])if(cards[0]?.[key])
            ensure(new Set(cards.map(x=>x[key])).size===cards.length,'图片地址和卡片位置不能重复');
        return items;
    }

    function init(shop) {
        const $=id=>document.getElementById('gp-'+id);
        const dialog=document.getElementById('gmail-promo');
        const fields=$('fields'), code=$('code'), json=$('json'), cards=$('cards'), enabled=$('enabled');
        const announce=(text,bad=false)=>{ $('message').textContent=text; $('message').classList.toggle('gp-error',bad); };
        const report=e=>announce(e instanceof SyntaxError?'JSON 格式有误，请检查括号、引号和逗号':e.message,true);
        const keyInput=key=>fields.querySelector('[data-key="'+key+'"]');
        const itemInput=(row,key)=>row.querySelector('[data-item="'+key+'"]');
        const object=kind=>({'@context':context,'@type':kind});
        let active=[],editing,renderTimer,session=0,uploading=false;
        const button=$('open');
        function accept(html){
            const split=decode(html);
            active=split.items.length?validate(split.items):[];
            button.classList.toggle('gp-on',active.length>0);
            button.setAttribute('aria-label',active.length?'Gmail 促销展示，已启用':'Gmail 促销展示');
            return split.body;
        }
        function numbers(reindex){
            const rows=Array.from(cards.children);
            $('count').textContent=rows.length+' / 10';
            $('add').disabled=rows.length>=10;
            rows.forEach((row,i)=>{
                row.querySelector('strong').textContent='商品 '+(i+1);
                if(reindex)itemInput(row,'position').value=i+1;
                row.querySelector('[data-move="-1"]').disabled=i===0;
                row.querySelector('[data-move="1"]').disabled=i===rows.length-1;
            });
        }
        function add(item={},fromData=false) {
            ensure(cards.children.length<10,'最多 10 张商品卡片');
            const row=$('card-template').content.firstElementChild.cloneNode(true);
            for(const k of cardKeys)itemInput(row,k).value=item[k]??'';
            cards.append(row);numbers(!fromData);
            return row;
        }
        function fill(items) {
            fields.querySelectorAll('[data-key]').forEach(el=>el.value='');
            cards.replaceChildren();
            for(const item of items){
                if(item['@type']==='PromotionCard')continue;
                for(const key of keys[item['@type']])keyInput(key).value=item[key]??'';
            }
            items.filter(x=>x['@type']==='PromotionCard').sort((a,b)=>(a.position||0)-(b.position||0)).forEach(item=>add(item,true));
            numbers(false);
        }
        function read(){
            if(!code.hidden){
                const value=json.value.trim();
                if(!value)return [];
                return value.startsWith('<')?decode(value).items:list(JSON.parse(value));
            }
            const items=[];
            if(keyInput('logo').value.trim())items.push({...object('Organization'),logo:keyInput('logo').value.trim()});
            const offer=object('DiscountOffer');
            for(const key of offerKeys){
                const v=keyInput(key).value.trim();
                if(v)offer[key]=v;
            }
            if(Object.keys(offer).length>2)items.push(offer);
            for(const row of cards.children){
                const item=object('PromotionCard');
                for(const k of cardKeys){
                    const value=itemInput(row,k).value.trim();
                    if(value)item[k]=numeric.has(k)?Number(value):value;
                }
                items.push(item);
            }
            return items;
        }
        function mode(asCode){
            fields.hidden=asCode;code.hidden=!asCode;
            $('fields-tab').setAttribute('aria-pressed',String(!asCode));
            $('code-tab').setAttribute('aria-pressed',String(asCode));
        }
        function node(parent,tag,text){
            const child=document.createElement(tag);
            if(text!=null)child.textContent=text;
            parent.append(child);return child;
        }
        function image(parent,url){
            if(!/^https:\/\/[^/]+\//i.test(url||''))return;
            const img=node(parent,'img');
            img.onerror=()=>{
                if(!img.isConnected)return;
                img.remove();
                if(parent.classList.contains('gp-avatar'))parent.textContent=shop.slice(0,1).toUpperCase();
                else parent.prepend(Object.assign(document.createElement('span'),{textContent:'图片未加载，请核对图片地址'}));
            };
            img.alt='';img.referrerPolicy='no-referrer';img.src=url;
        }
        function preview(items){
            const logo=items.find(x=>x?.['@type']==='Organization');
            const offer=items.find(x=>x?.['@type']==='DiscountOffer');
            const avatar=dialog.querySelector('.gp-avatar');
            avatar.replaceChildren();
            if(logo?.logo)image(avatar,logo.logo);else avatar.textContent=shop.slice(0,1).toUpperCase();
            $('brand').textContent=shop;
            $('subject').textContent=document.querySelector('#template-form [name=subject]')?.value||'邮件主题';
            const badges=$('badges'),rail=$('carousel');
            badges.replaceChildren();rail.replaceChildren();
            if(!enabled.checked){node(rail,'p','当前未启用促销展示');return;}
            for(const text of [offer?.description,offer?.discountCode,offer?.freeShippingDescription])if(text)node(badges,'span',text);
            if(offer?.availabilityEnds)node(badges,'small','截至 '+offer.availabilityEnds);
            const list=items.filter(x=>x?.['@type']==='PromotionCard').sort((a,b)=>(a.position||0)-(b.position||0));
            for(const item of list.slice(0,10)){
                const card=node(rail,'div');
                if(item.image)image(card,item.image);else node(card,'span','商品图片');
                if(item.headline)node(card,'strong',item.headline);
                if(item.price){
                    const money=amount=>{try{return new Intl.NumberFormat('zh-CN',{style:'currency',currency:item.priceCurrency}).format(amount);}catch{return String(amount);}};
                    node(card,'b',money(item.price-(item.discountValue||0)));
                    if(item.discountValue)node(card,'del',money(item.price));
                }
            }
        }
        function refresh(){
            clearTimeout(renderTimer);
            renderTimer=setTimeout(()=>{if(dialog.open)try{preview(read());}catch(e){report(e);}},300);
        }
        function verify(){
            const data=validate(read());preview(data);
            const end=data.find(x=>x.availabilityEnds)?.availabilityEnds;
            if(end&&Date.parse(end)<Date.now())announce('优惠已过期，请检查有效期。',true);
            else announce('格式检查通过，图片比例和链接可用性请另行核对。');
            return data;
        }
        $('code-tab').onclick=()=>{
            if(!code.hidden)return;
            json.value=JSON.stringify(read(),null,2);mode(true);announce('');
        };
        $('fields-tab').onclick=()=>{
            if(!fields.hidden)return;
            try{const data=read();if(data.length)validate(data);fill(data);mode(false);preview(data);announce('');}catch(e){report(e);}
        };
        $('check').onclick=()=>{try{verify();}catch(e){report(e);}};
        $('apply').onclick=()=>{
            try{
                ensure(!uploading,'请等待图片上传完成');
                if(!enabled.checked && active.length && !window.confirm('关闭后将移除此模板的 Gmail 促销注释，确认继续？'))return;
                const data=enabled.checked?verify():[];
                active=data;
                button.classList.toggle('gp-on',!!data.length);
                button.setAttribute('aria-label',data.length?'Gmail 促销展示，已启用':'Gmail 促销展示');
                editing();
                const state=document.getElementById('editor-state');
                if(state)state.textContent='有未保存修改';
                dialog.close();
            }catch(e){report(e);}
        };
        $('close').onclick=$('cancel').onclick=()=>dialog.close();
        dialog.addEventListener('close',()=>{session++;clearTimeout(renderTimer);});
        dialog.addEventListener('input',e=>{
            if(e.target.matches('[data-key],[data-item],#gp-json'))enabled.checked=true;
            announce('');refresh();
        });
        $('add').onclick=()=>{enabled.checked=true;const row=add();itemInput(row,'image').focus();refresh();};
        cards.addEventListener('click',e=>{
            const row=e.target.closest('.gp-card');if(!row)return;
            if(e.target.hasAttribute('data-remove'))row.remove();
            else if(e.target.dataset.move==='-1' && row.previousElementSibling)cards.insertBefore(row,row.previousElementSibling);
            else if(e.target.dataset.move==='1' && row.nextElementSibling)cards.insertBefore(row.nextElementSibling,row);
            else return;
            numbers(true);refresh();
        });
        fields.addEventListener('click',event=>{
            const upload=event.target.closest('[data-upload]');
            if(!upload||uploading)return;
            const input=document.createElement('input');
            input.type='file';input.accept='image/png,image/jpeg';
            const current=session;
            input.onchange=async()=>{
                if(!input.files.length||current!==session)return;
                try{
                    ensure(/^image\/(png|jpeg)$/.test(input.files[0].type),'请上传 PNG 或 JPEG');
                    uploading=true;upload.disabled=true;announce('正在上传图片…');
                    const url=await window.TemplateImages.upload(input.files[0]);
                    if(current!==session||!upload.isConnected)return;
                    upload.previousElementSibling.value=url;
                    enabled.checked=true;refresh();announce('已上传图片');
                }catch(e){if(current===session)report(e);}
                finally{uploading=false;upload.disabled=false;}
            };
            input.click();
        });
        async function search(discounts) {
            const results=$(discounts?'discounts':'products');
            const query=$(discounts?'discount-query':'query');
            const url=new URL(discounts?dialog.dataset.discounts:dialog.dataset.products,location.href);
            url.searchParams.set('shop',shop);url.searchParams.set('q',query.value.trim());
            if(!discounts&&$('source')?.value)url.searchParams.set('storeSource',$('source').value);
            const seq=String(Number(results.dataset.seq||0)+1);
            results.dataset.seq=seq;
            const current=session;
            results.textContent='查询中…';
            try{
                const options={credentials:'same-origin',headers:{Accept:'application/json'}};
                const res=window.ShopifyEmbeddedRequests?await window.ShopifyEmbeddedRequests.fetch(url.href,options):await fetch(url.href,options);
                if(!res.ok||res.redirected)throw new Error();
                const data=await res.json();
                if(current!==session||seq!==results.dataset.seq)return;
                const rows=Array.isArray(data)?data:data.items;
                results.replaceChildren();
                if(!rows.length)results.textContent='未找到匹配项';
                for(const row of rows){
                    const pick=node(results,'button',[row.title,discounts?row.code:row.originLabel].filter(Boolean).join(' · '));
                    pick.type='button';
                    pick.onclick=()=>{
                        try{
                            if(discounts){
                                ensure(row.code,'此优惠没有可用的优惠码');
                                keyInput('discountCode').value=row.code;
                                if(!keyInput('description').value)keyInput('description').value=(row.summary||row.title||'').slice(0,45);
                            }else{
                                const card=add({image:row.imageUrl,url:row.productUrl,headline:row.title,
                                    price:row.price>0?row.price:'',priceCurrency:row.price>0?row.currency:''});
                                itemInput(card,'headline').focus();
                            }
                            enabled.checked=true;results.replaceChildren();refresh();announce('已添加，请核对信息。');
                        }catch(e){report(e);}
                    };
                }
            }catch{if(current===session&&results.dataset.seq===seq)results.textContent='暂时无法读取，请稍后重试或手动填写。';}
        }
        for(const discounts of [false,true]){
            const query=$(discounts?'discount-query':'query');
            $(discounts?'discount-search':'search').onclick=()=>search(discounts);
            query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search(discounts);}};
        }
        if($('source'))$('source').onchange=()=>search(false);
        return {accept,encode:body=>encode(body,active),open(callback){
            editing=callback;
            mode(false);fill(active);
            enabled.checked=active.length>0;
            $('discounts').replaceChildren();$('products').replaceChildren();
            $('query').value='';$('discount-query').value='';
            announce('应用后请保存草稿或发布模板。');
            preview(active);dialog.showModal();
            dialog.querySelector('.gp-edit').scrollTop=0;
            dialog.querySelector('.gp-content').scrollTop=0;
        }};
    }
    window.GmailPromotions={init,decode,encode,validate};
})();
