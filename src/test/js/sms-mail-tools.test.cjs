const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

function element(tag,textContent=''){
    return {tag,textContent,children:[],style:{},value:'',options:[],
        add(item){this.options.push(item)},
        setAttribute(name,value){this[name]=value},
        append(...items){this.children.push(...items.filter(i=>typeof i==='object'))},
        replaceChildren(...items){this.children=[];this.options=[];this.append(...items)},
        insertBefore(item){this.children.unshift(item)}
    };
}
const nodes=el=>[el,...el.children.flatMap(nodes)];
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
    const controls={},urls=[];
    const source=readFileSync(join(__dirname,'../../main/resources/META-INF/resources/shopify/js/sms-mail-tools.js'),'utf8');
    const tools=vm.runInNewContext(source.replace('export function mailTools','function mailTools')+'\nmailTools',{
        URL, location:{origin:'https://demo.test'},
        Option:function(label,value){return Object.assign(element("option",label),{value})},
        window:{CampaignSearchPicker:{create:(el,select,config)=>{
            controls[select['aria-label']]={select,config};
            return {refresh(){}};
        }}},
        fetch:async url=>{
            urls.push(url);
            return {ok:true,json:async()=>url.pathname.endsWith('/products')
                ?[{sourceId:'p1',title:'A'},{sourceId:'p2',title:'B'}]
                :[{sourceId:'d',code:'WINTER',title:'冬日'}]};
        }
    });
    const node=(tag,cls,...children)=>{const n=element(tag);n.className=cls;n.append(...children);return n};
    const inputs=value=>Object.assign(element('input'),{value});
    const line=(...items)=>node('div','',...items);
    return {controls,urls,ui:tools({root:{dataset:{shop:'demo.test',base:'/web/sms/'}},home:{origins:[]},
        make:element,node,input:inputs,field:(label,n)=>node('label','',n),row:line,line,random:()=>42,
        btn:(text,onclick)=>Object.assign(element('button',text),{onclick}),choices:()=>element('select')})};
}
test('SMS catalog selection is scoped, ordered, reversible and restored independently',async()=>{
    const {ui,controls,urls}=fixture();
    const message=element('label','活动文案');
    const panel=ui.compose({productSlotCount:2},{},new Map(),()=>{},message);
    const [choices,picked]=panel.element.children;
    assert.equal(choices.className,'sp-commerce-controls');
    assert.deepEqual(nodes(choices).filter(n=>n.tag==='strong').map(n=>n.textContent),['关联商品','优惠券']);
    assert.equal(choices.children.filter(n=>n.tag!=='small')[2],message);
    assert.equal(picked.className,'sp-products');
    await flush();
    assert.deepEqual(urls.map(v=>v.pathname),['/web/templates/products','/web/templates/discounts']);
    assert.ok(urls.every(v=>v.searchParams.get('shop')==='demo.test'));
    const choose=(name,id)=>{const s=controls[name].select;s.value=id;s.onchange()};
    choose('关联商品','p1');choose('关联商品','p2');choose('关联商品','p1');
    choose('优惠券','d');
    nodes(panel.element).find(n=>n['aria-label']==='上移商品 2').onclick();
    const params={};panel.apply(params);
    assert.deepEqual([...params._productIds],['p2','p1']);
    assert.equal(params._discountId,'d');
    const restored=ui.compose({productSlotCount:2},params,new Map(),()=>{});
    await flush();
    const copy={};restored.apply(copy);assert.deepEqual(copy,params);
    choose('优惠券','');
    nodes(restored.element).find(n=>n['aria-label']==='移除商品 1').onclick();
    const changed={};restored.apply(changed);
    assert.deepEqual([...changed._productIds],['p1']);
    assert.equal(changed._discountId,undefined);
    assert.equal(changed._discountLabel,undefined);
});
test('templates without coupon slots skip discount lookups, saved selections remain editable',async()=>{
    const {ui,urls}=fixture();
    const info={usesCoupon:false};
    const panel=ui.compose(info,{},new Map(),()=>{});
    await flush();
    assert.equal(urls.length,0);
    assert.ok(!nodes(panel.element).some(n=>n['aria-label']==='优惠券'));
    const restored=ui.compose(info,{_discountId:'d'},new Map(),()=>{});
    await flush();
    const params={};restored.apply(params);
    assert.equal(params._discountId,'d');
    assert.ok(nodes(restored.element).some(n=>n['aria-label']==='优惠券'));
});
test('UTM defaults, disabled legacy campaigns and saved custom fields',()=>{
    const {ui}=fixture();
    const tracking=ui.utmFields({},false,()=>{});
    tracking.setSource('EXTERNAL');
    assert.ok(nodes(tracking.element).some(n=>n.textContent.includes('跳转到外部网址')));
    tracking.setSource('MAIL');
    assert.ok(nodes(tracking.element).some(n=>n.textContent.includes('落地页里的商品')));
    const fresh=tracking.read();
    assert.equal(fresh.utmEnabled,true);assert.equal(fresh.utmMedium,'sms');
    assert.equal(ui.utmFields({},true,()=>{}).read().utmEnabled,false);
    const config={utmEnabled:true,utmSource:'social',utmMedium:'mobile',utmCampaign:'winter',utmContent:'hero'};
    const editor=ui.utmFields(config,true,()=>{});
    assert.deepEqual({...editor.read()},config);
    const toggle=nodes(editor.element).filter(n=>n.name==='smsUtmEnabled');
    toggle[0].checked=false;toggle[1].checked=true;toggle[1].onchange();
    assert.equal(editor.read().utmEnabled,false);
    assert.equal(editor.read().utmContent,'hero');
});
test('preview has no script or same-origin sandbox privileges',()=>{
    const {ui}=fixture(),host=element('div');
    ui.showContent(host,'<p>demo</p>');
    const frame=nodes(host).find(n=>n.tag==='iframe');
    assert.equal(frame.sandbox,'');
    assert.equal(frame.referrerPolicy,'no-referrer');
    assert.match(frame.srcdoc,/default-src 'none'/);
    assert.equal(frame.style.width,'414px');
    assert.equal(frame.style.maxWidth,'100%');
    assert.match(frame.srcdoc,/^<!doctype html>/i);
    assert.equal(nodes(host).filter(n=>n.tag==='button').length,0);
});
