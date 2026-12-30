const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

function element(fields={}) {
    const handlers={};
    return {dataset:{},querySelectorAll:()=>[],querySelector:()=>null,
        setAttribute(){},removeAttribute(){},addEventListener(k,fn){handlers[k]=fn},
        run(k,props={}){return handlers[k]({preventDefault(){},...props})},...fields};
}

for(const theme of ['shopify','shopify-theme2'])test(theme+' exports the last successful filter and keeps exact phones out of URLs',async()=>{
    const page=readFileSync(join(__dirname,'../../main/resources/META-INF/resources/WEB-INF',theme,'customers.jsp'),'utf8');
    const start=page.indexOf('(function () {',page.indexOf('<script>'));
    const script=page.slice(start,page.indexOf('</script>',start));
    const exp=element({dataset:{customerExport:'/customers/export.xlsx'},querySelector:()=>({})});
    const bulk=element();
    const tools=element({querySelectorAll:()=>[bulk,exp],querySelector:()=>[exp,bulk].find(b=>!b.hidden)});
    const form=element({action:'/customers/results',dataset:{phoneSearch:'true',initialPage:'3'},
        elements:{hasPhone:{value:'YES'},storeSource:{value:''}},reset(){},querySelector:s=>s==='[data-customer-export]'?exp:null});
    const reset=element(),requests=[];
    let q='Alice',downloaded=0;
    const host=element({querySelector:()=>({dataset:{exportReady:'true',customerTotal:'32',customerTotalExact:'true'}})});
    const document=element({documentElement:element(),body:{appendChild(){}},
        getElementById:id=>id==='customer-results'?host:null,
        querySelector:s=>({'[data-customer-results-form]':form,'[data-customer-results-reset]':reset,
            '[data-customer-bulk-actions]':tools})[s] || null,
        createElement:()=>({remove(){},click(){downloaded++}})});
    const fetch=async(url,options)=>{
        requests.push({url,options});
        return {ok:true,text:async()=>'',headers:{get:()=>'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'},
            blob:async()=>new Blob(['test'])};
    };
    vm.runInNewContext(script,{document,fetch,URL,URLSearchParams,AbortController,
        window:{history:{replaceState(){}}},location:{href:'https://demo.test/customers'},
        setTimeout:fn=>fn(),FormData:class extends URLSearchParams{constructor(){
            super([['shop','demo.test'],['tag','VIP'],['tag','Team'],['size','10'],['q',q],
              ['hasPhone',form.elements.hasPhone.value],['storeSource',form.elements.storeSource.value]]);
        }}});
    await tick();
    assert.equal(tools.hidden,false);
    await exp.run('click');
    const filters=requests.at(-1).options.body;
    assert.equal(downloaded,1);
    assert.deepEqual(filters.getAll('tag'),['VIP','Team']);
    assert.equal(filters.get('hasPhone'),'YES');
    assert.equal(filters.has('page')||filters.has('size'),false);
    q='85255550123';
    form.run('input');
    assert.equal(tools.hidden,true);
    await exp.run('click');
    assert.equal(downloaded,1);
    form.elements.storeSource.value='main';
    form.run('change',{target:{name:'storeSource'}});
    await tick();
    assert.equal(bulk.hidden,true);
    assert.equal(exp.hidden,false);
    await exp.run('click');
    assert.equal(downloaded,2);
    const exact=requests.at(-1).options.body;
    assert.equal(exact.get('phoneLookup'),'1');
    assert.equal(exact.get('q'),'+85255550123');
    assert.equal(exact.get('storeSource'),'main');
    assert.ok(requests.every(r=>!r.url.includes('85255550123')));
    reset.run('click');
    assert.equal(form.elements.hasPhone.value,'');
    assert.equal(tools.hidden,true);
});
