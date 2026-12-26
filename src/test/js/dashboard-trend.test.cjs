const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../main/resources/META-INF/resources');
const tick=()=>new Promise(setImmediate);
function harness(query=''){
 class E{
  constructor(name){this.name=name;this.children=[];this.attributes={};this.listeners={};this.dataset={};this.style={};this.hidden=false;this.textContent='';this.clientWidth=1200;this.clientHeight=500;this.offsetHeight=220;}
  append(...children){children.forEach(child=>this.appendChild(child));} appendChild(child){this.children.push(child);return child;}
  append(...children){this.children.push(...children);}
  replaceChildren(){this.children=[];}
  setAttribute(key,value){this.attributes[key]=value;}
  hasAttribute(key){return key==='data-trend-default-collapsed';}
  addEventListener(key,fn){this.listeners[key]=fn;}
  getBoundingClientRect(){return {left:0,top:0,width:1600};}
 }
 const nodes=new Map(),get=s=>{if(!nodes.has(s))nodes.set(s,new E(s));return nodes.get(s);};
 const panel=new E('root');panel.dataset={shop:'shop.example',trendUrl:'/dashboard/trends'};panel.querySelector=get;panel.querySelectorAll=()=>[];
 const requests=[],fields={trendPeriod:{},trendFrom:{},trendTo:{}};
 panel.dataset.storeSource=new URLSearchParams(query).get('storeSource')||'';
 get('[data-trend-custom-form]').elements={fromDate:{},toDate:{}};
 get('[data-trend-export]').href='https://workspace.example/dashboard/trends/export';
 const days=Array.from({length:30},(_,i)=>({date:'2026-10-'+String(i+1).padStart(2,'0'),emailSentCount:20,emailDeliveredCount:15,emailOpenedCount:8,emailClickedCount:3,emailUnsubscribedCount:i===0?null:1,shopifyOrderCount:2,shopifyOrderAmount:10,ga4PurchaseRevenue:6}));
 vm.runInNewContext(fs.readFileSync(path.join(root,'shopify/js/dashboard-trend.js'),'utf8'),{
  document:{querySelector:s=>s==='form[data-dashboard-source]'?{elements:fields}:panel,createElement:name=>new E(name),createElementNS:(_,name)=>new E(name)},window:{location:{href:'https://workspace.example/dashboard'+query}},URL,
  fetch:async url=>(requests.push(new URL(url)),{ok:true,headers:{get:()=> 'application/json'},json:async()=>({period:'month',ready:true,timeZone:'Asia/Shanghai',shopifyOrdersAvailable:true,shopifyCurrency:'USD',ga4Currency:'USD',ga4Connected:true,days})}),Intl,Number,String,Date,Math,encodeURIComponent
 });
 return {get,days,requests,fields};
}
test('dashboard keeps the applied range and shop for a source change',()=>{
 const h=harness('?storeSource=platform-SHOPLINE&trendPeriod=custom&trendFrom=2026-12-02&trendTo=2026-12-18');
 assert.equal(h.requests.length,1);
 assert.deepEqual(Object.fromEntries(h.requests[0].searchParams),{shop:'shop.example',storeSource:'platform-SHOPLINE',period:'custom',fromDate:'2026-12-02',toDate:'2026-12-18'});
 assert.equal(h.fields.trendPeriod.value,'custom');
 assert.equal(h.fields.trendFrom.value,'2026-12-02');
 assert.equal(h.fields.trendTo.value,'2026-12-18');
 assert.equal(h.fields.trendTo.disabled,false);
 const form=h.get('[data-trend-custom-form]');
 form.elements.fromDate.value='2026-12-05';
 assert.equal(h.fields.trendFrom.value,'2026-12-02');
 form.listeners.submit({preventDefault(){}});
 assert.equal(h.fields.trendFrom.value,'2026-12-05');
 for(const period of ['day','week','month','year','custom','invalid']){
  const test=harness('?storeSource=&trendPeriod='+period);
  assert.equal(test.requests[0].searchParams.has('storeSource'),false);
  assert.equal(test.requests[0].searchParams.get('period'),['custom','invalid'].includes(period)?'month':period);
  assert.equal(test.fields.trendFrom.disabled,true);
 }
});
test(`public: renders engagement curves, matching daily values and unknown coverage`,async()=>{
 const h=harness();await tick();await tick();
 const svg=h.get('[data-trend-svg]'),paths=svg.children.filter(n=>n.name==='path');
 assert.equal(paths.length,8);
 assert.deepEqual(paths.slice(0,2).map(node=>node.attributes.stroke),['#1d4ed8','#b45309']);
 assert.equal(paths[1].attributes['stroke-dasharray'],'7 5');
 const rows=h.get('[data-trend-rows]').children;
 assert.equal(rows[0].children.length,9);
 assert.deepEqual(rows[0].children.slice(5).map(c=>c.textContent),['15','8','3','1']);
 assert.equal(rows[29].children[8].textContent,'待汇总');
 svg.onpointermove({clientX:1475,clientY:40});
 const tooltip=h.get('[data-trend-tooltip]').textContent;
 assert.ok(tooltip.includes('邮件送达 15'));assert.ok(tooltip.includes('邮件打开人数 8'));assert.ok(tooltip.includes('邮件点击人数 3'));assert.ok(tooltip.includes('邮件退订 1'));
 assert.ok(h.get('[data-trend-context]').textContent.includes('待汇总'));
});
