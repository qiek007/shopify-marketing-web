// Keep the list, dialog and pending requests scoped to this shop and this page mount.
export async function mountTemplates({root,el,fields,values,make,table,options,call,run,note,random,money,trialRecord}) {
    const dialog=el('template-dialog'),editor=el('editor'),form=el('test'),find=el('find');
    const size=10;
    let data, page=1, current=null, baseline='', saving=false;
    const snapshot=()=>JSON.stringify(values(editor));
    function draw(){
        const query=find.value.trim().toLowerCase();
        const items=data.templates.filter(t=>!query||[t.name,t.body].some(v=>v.toLowerCase().includes(query)));
        const pages=Math.max(1,Math.ceil(items.length/size));
        page=Math.max(1,Math.min(page,pages));
        el('template-count').textContent='共 '+items.length+' 个模板'+(data.templates.length>=200?'（最近 200 个内）':'');
        const rows=items.slice((page-1)*size,page*size).map(t=>{
            const name=make('button',t.name),edit=make('button','编辑');
            name.className='sm-template-name';
            edit.setAttribute('aria-label','编辑 '+t.name);
            name.type=edit.type='button';
            name.onclick=edit.onclick=()=>open(t);
            const excerpt=make('span',t.body);
            excerpt.className='sm-template-excerpt';
            return [name,excerpt,'v'+t.revision,edit];
        });
        table(el('template-rows'),['模板名称','短信内容','版本','操作'],rows);
        if(!items.length)el('template-rows').querySelector('td').textContent=query?'没有匹配的模板':'暂无短信模板';
        else el('template-rows').querySelectorAll('tbody tr').forEach((row,index)=>{
            row.className='sm-template-row';
            row.onclick=e=>{
                if(!e.target.closest('button') && !window.getSelection()?.toString())open(items[(page-1)*size+index]);
            };
        });
        el('template-pages').hidden=pages===1;
        el('prev').disabled=page===1;
        el('next').disabled=page===pages;
        el('page').textContent='第 '+page+' / '+pages+' 页';
    }
    async function refresh(){
        const next=await call('dashboard');
        if(!root.isConnected)return;
        data=next;
        el('ready').hidden=false;
        el('note').textContent='';
        el('host').textContent='地址随模板保存，预览和试发共用。使用专属短链时，请填写 '+(data.account?.allowed_host||root.dataset.shop)+' 下的 HTTPS 地址。';
        options(el('region'),data.rates.map(x=>[x.region,x.region]),'不估价');
        draw();
    }
    function fill(tpl){
        current=tpl;
        editor.reset();
        if(tpl)for(const key of ['name','body','destination'])fields(editor)[key].value=tpl[key]??'';
        el('dialog-title').textContent=tpl?'编辑短信模板 · v'+tpl.revision:'新建短信模板';
        baseline=snapshot();
        clearPreview();
    }
    function open(tpl){
        if(dialog.open||saving||root.hasAttribute('aria-busy'))return;
        form.reset();
        el('example').value=el('example').defaultValue;
        el('region').value='';
        el('dialog-note').textContent='';
        fill(tpl);
        dialog.showModal();
        dialog.scrollTop=0;
        fields(editor).name.focus({preventScroll:true});
    }
    function close(){
        if(!saving && (snapshot()===baseline||confirm('模板尚未保存，确定放弃修改并关闭？')))dialog.close();
    }
    el('new').onclick=()=>open(null);
    el('close').onclick=close;
    dialog.oncancel=e=>{e.preventDefault();close()};
    dialog.onclose=()=>{previewRevision++;form.reset()};
    find.oninput=()=>{page=1;draw()};
    el('prev').onclick=()=>{page--;draw()};
    el('next').onclick=()=>{page++;draw()};
    el('refresh').onclick=()=>run(refresh);
    function trialTemplate(){
        let message='';
        if(!current)message='请先保存模板，再进行试发。';
        else if(current.unverified)message='请刷新列表后重新打开模板。';
        else if(snapshot()!==baseline)message='当前模板有未保存的修改，请保存后再试发。';
        const live=!!(data.live&&data.account?.enabled);
        el('test-template').textContent=message||('当前模板 · '+current.name+' · v'+current.revision+(live?'':' · 当前不可试发'));
        el('test-submit').disabled=!!message||!live;
        return !message&&live?current:null;
    }
    let previewRevision=0;
    function clearPreview(){
        previewRevision++;
        trialTemplate();
        el('bubble').textContent='点击「预览」查看包含退订链接的完整短信。';
        el('parts').textContent='实际分段以每位客户收到的内容为准。';
        el('preview-info').hidden=true;
    }
    editor.addEventListener('input',clearPreview);
    // The destination belongs to the editor form but its DOM parent is the preview column.
    el('destination').oninput=clearPreview;
    el('example').oninput=el('region').onchange=clearPreview;
    function renderPreview(v){
        const bubble=el('bubble'), info=el('preview-info');
        const links=[v.previewClick,v.previewStop].filter(Boolean);
        const active=v.previewActive===true && !!v.previewStop && links.every(url=>/^https:\/\//i.test(url));
        info.hidden=false;
        if(!active){
            // Older cores only generate placeholders. Never offer those as clickable URLs.
            bubble.textContent=v.rendered.replace(/https:\/\/[^\s]*?\/([psuv])\/[A-Za-z0-9_-]{22}/g,
                (_,type)=>'ps'.includes(type)?'〔营销短链〕':'〔退订链接〕');
            info.textContent='当前仅可估算分段，预览链接尚未启用。请在升级完成并配置账户和短链后重新计算。';
            return;
        }
        bubble.replaceChildren();
        let rest=v.rendered;
        while(rest){
            const next=links.map(url=>({url,at:rest.indexOf(url)})).filter(x=>x.at>=0).sort((a,b)=>a.at-b.at)[0];
            if(!next){bubble.append(rest);break;}
            const a=make('a',next.url);
            a.href=next.url;a.target='_blank';a.rel='noopener noreferrer';
            a.title=next.url===v.previewStop?'查看退订示例':'打开落地页';
            bubble.append(rest.slice(0,next.at),a);
            rest=rest.slice(next.at+next.url.length);
        }
        info.textContent='点击链接可预览，有效期 24 小时。预览不扣费、不计入营销点击，也不会退订客户。';
    }
    el('preview').onclick=()=>run(async()=>{
        clearPreview();
        if(!el('destination').reportValidity())return;
        const revision=previewRevision,region=el('region').value;
        const v=await call('preview',{...values(editor),region,sample:el('example').value});
        if(revision!==previewRevision)return;
        renderPreview(v);
        const rate=data.rates.find(x=>x.region===region);
        const cost=!region?'未选择计费地区':rate && v.parts>rate.max_parts?'超出该地区 '+rate.max_parts+' 段上限，无法发送':
            v.micros!=null?'预计每条 '+money(v.micros,data.account?.currency||''):'暂无可用报价';
        el('parts').textContent=v.encoding+' · '+v.units+' 个编码单位 · '+v.parts+' 段（含退订） · '+cost+'。实际费用按每位客户计算。';
    });
    editor.onsubmit=e=>{
        e.preventDefault();
        run(async()=>{
            const payload={...values(editor),id:current?.template_id||'',revision:Number(current?.revision||0)};
            saving=true;
            dialog.querySelector('.sm-template-body').inert=true;
            try{
                const saved=await call('template',payload);
                if(!root.isConnected)return;
                // A retry after a failed list refresh must not insert a second template.
                current={...payload,template_id:saved.id,revision:payload.revision+1};
                current.unverified=true;
                baseline=snapshot();
                clearPreview();
                try{await refresh()}catch{
                    note('模板已保存，但列表刷新失败。请关闭窗口并刷新列表后再试发。',true);
                    return;
                }
                if(!root.isConnected)return;
                const latest=data.templates.find(v=>v.template_id===saved.id);
                if(!latest || Number(latest.revision)!==current.revision){
                    note('模板版本已变化，请关闭窗口并刷新列表后重新打开。',true);
                    el('test-submit').disabled=true;
                    return;
                }
                fill(latest);
                const query=find.value.trim().toLowerCase();
                if(query && ![latest.name,latest.body].some(v=>v.toLowerCase().includes(query)))find.value='';
                page=1;
                draw();
                note('模板已保存，已有活动继续使用原版本。');
            }finally{
                saving=false;
                dialog.querySelector('.sm-template-body').inert=false;
            }
        });
    };
    form.onsubmit=e=>{
        e.preventDefault();
        run(async()=>{
            const d=values(form);
            const tpl=trialTemplate();
            if(!tpl)return;
            d.template=tpl.template_id;
            d.revision=tpl.revision;
            d.name='试发 · '+tpl.name.slice(0,85);
            const quote=await call('test-quote',{template:d.template,revision:d.revision,phone:d.phone});
            if(!root.isConnected || !dialog.open || trialTemplate()!==tpl || fields(form).phone.value!==d.phone){
                note('模板或号码已变化，请重新核价。',true);
                return;
            }
            if(!/^[0-9]{1,10}\.[0-9]{6}$/.test(quote.budget) || !(Number(quote.budget)>0)
                    || !Number.isInteger(quote.parts) || quote.parts<1 || !quote.currency || !quote.region){
                throw new Error('未取得有效的试发报价，请重试。');
            }
            d.budget=quote.budget;
            const cost=quote.currency+' '+quote.budget.replace(/0{1,4}$/,'');
            if(!confirm('确认使用「'+tpl.name+'」v'+tpl.revision+' 向 '+d.phone+' 发送一条真实短信？\n'
                    +'计费地区 '+quote.region+' · '+quote.parts+' 段 · 本次费用上限 '+cost+'。\n通道受理后扣费。'))return;

            const request=JSON.stringify({...d,budget:undefined});
            if(form.pending?.request!==request)form.pending={request,key:random()};
            saving=true;
            try{
                const job=await call('test',{...d,requestId:form.pending.key});
                form.pending=null;
                form.reset();
                note('试发任务已提交，请勿重复提交。');
                const report=make('button','查看试发报告');
                report.type='button';
                report.onclick=()=>run(()=>trialRecord(job.id,data.account?.currency));
                el('dialog-note').append(' ',report);
            }finally{saving=false;}
        });
    };
    root.querySelectorAll('[data-var]').forEach(b=>b.onclick=()=>{
        const field=fields(editor).body;
        if(b.dataset.var==='unsubscribe' && field.value.includes('{{unsubscribe}}')){
            const at=field.value.indexOf('{{unsubscribe}}');
            field.focus();field.setSelectionRange(at,at+'{{unsubscribe}}'.length);return;
        }
        field.setRangeText('{{'+b.dataset.var+'}}',field.selectionStart,field.selectionEnd,'end');field.focus();
        clearPreview();
    });
    await refresh();
}
