import {appendSmsBlock} from './contact-summary.js?v=3';
import {mountContacts} from './contact-workspace.js?v=4';

const reasons={UNSUBSCRIBE:'客户退订',MANUAL:'人工抑制',PROVIDER:'通道抑制',COMPLAINT:'投诉',IMPORT:'导入抑制'};
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'medium',hour12:false});
const time=value=>value?clock.format(new Date(Number(value)*1000)):'—';
function make(tag,value,cls){
    const element=document.createElement(tag);
    if(value!=null)element.textContent=value;
    if(cls)element.className=cls;
    return element;
}
function button(text,handler){
    const b=make('button',text,'action-button');
    b.type='button';
    b.onclick=handler;
    return b;
}

export function mountSuppressionTabs(root){
    if(!root||root.dataset.bound)return;
    root.dataset.bound='true';
    const email=root.querySelector('#email-suppression-list'),sms=root.querySelector('#sms-suppression-list');
    const tabs=root.querySelectorAll('.suppression-tabs button');
    const form=sms.querySelector('[data-sms-filter]'),results=sms.querySelector('[data-sms-results]');
    const total=sms.querySelector('[data-sms-total]'),notice=sms.querySelector('[data-sms-notice]');
    const {shop,base}=sms.dataset;
    let access,applied={},request=0,current=1;
    function message(text,error=false){
        notice.textContent=text;
        notice.classList.toggle('error',error);
    }
    async function connect(){
        const url=new URL(base+'/customers/contacts/panel',location.origin);
        url.searchParams.set('shop',shop);
        const response=await fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error'});
        if(response.status===403)throw new Error('当前账号没有查看短信抑制名单的权限。');
        if(!response.ok)throw new Error('当前店铺的联系方式服务暂不可用，请稍后重试。');
        const panel=new DOMParser().parseFromString(await response.text(),'text/html').getElementById('contacts-v2');
        if(!root.isConnected||!panel||panel.dataset.shop!==shop||!panel.dataset.csrf||
                panel.dataset.base!==base+'/customers/contacts/')throw new Error('请刷新页面并重新核对当前店铺。');
        panel.classList.add('ci-folded');
        sms.querySelector('[data-sms-contacts]').replaceChildren(panel);
        const api=mountContacts(panel,true);
        panel.addEventListener('contacts-changed',()=>load(current,'短信授权记录已更新。'));
        return {api,canRestore:panel.dataset.consent==='true',canBlock:panel.dataset.smsSuppression==='true'};
    }
    function display(data,{api,canRestore,canBlock}){
        current=data.page;
        total.textContent='共 '+data.total+' 个号码';
        total.hidden=false;
        if(!data.rows.length){
            results.replaceChildren(make('div','没有符合条件的短信抑制记录','empty-state'));
            return;
        }
        const table=make('table',null,'status-table wide-table');
        const head=table.createTHead().insertRow();
        for(const title of ['客户名称','手机号码','地区','进入原因','来源活动','进入时间（北京）','状态','操作'])
            head.append(make('th',title));
        const body=table.createTBody();
        for(const row of data.rows){
            const tr=body.insertRow(),customer=tr.insertCell();
            const name=row.displayName?.trim()||(row.phoneMasked?'未命名客户':'档案不可用');
            if(row.profile){
                const params='?shop='+encodeURIComponent(shop)+'&customerId='+encodeURIComponent(row.profile);
                const link=make('a',name,'table-link');
                link.href=base+'/customers/detail'+params;
                link.dataset.suppressionCustomerDetail='';
                link.dataset.detailUrl=base+'/campaigns/detail/customer'+params;
                customer.append(link);
            }else customer.textContent=name;
            tr.insertCell().textContent=row.phoneMasked||'不可见';
            tr.insertCell().textContent=row.region||'—';
            tr.insertCell().textContent=reasons[row.reason]||row.reason;
            const origin=tr.insertCell();
            origin.textContent=row.campaign||'—';
            origin.append(make('small',row.origin,'cell-note'));
            tr.insertCell().textContent=time(row.stamp);
            const status=tr.insertCell(),action=tr.insertCell();
            status.append(make('span',row.active?'有效':'已解除','status-pill '+(row.active?'blocked':'neutral')));
            if(row.released)status.append(make('small',time(row.released),'cell-note'));
            if(canRestore&&row.active&&row.customerId&&row.reason==='UNSUBSCRIBE'){
                action.append(button('登记重新订阅',()=>api.showConsent({...row,smsConsent:'UNSUBSCRIBED'},true)));
            }else if(canBlock&&row.active&&row.customerId&&row.reason==='MANUAL'){
                appendSmsBlock(action,{...row,smsSuppressed:true,smsSuppressionReason:'MANUAL'},
                    payload=>api.call('suppression.change',payload),()=>load(current,'已解除人工短信抑制。'));
                action.querySelector('button').className='action-button';
            }else action.textContent=row.active&&row.reason==='IMPORT'?'通过客户导入解除':'—';
        }
        const wrap=make('div',null,'table-wrap'),pager=make('div',null,'pagination-bar');
        wrap.append(table);
        const pages=Math.ceil(data.total/data.size);
        if(current>1)pager.append(button('上一页',()=>load(current-1)));
        pager.append(make('span','第 '+current+' / '+pages+' 页'));
        if(current<pages)pager.append(button('下一页',()=>load(current+1)));
        results.replaceChildren(wrap,pager);
    }
    async function load(page,success=''){
        const id=++request;
        results.replaceChildren();
        total.hidden=true;
        if(!shop){message('请先选择店铺。');return;}
        message('正在读取短信抑制名单…');
        try{
            access=access||connect();
            const connection=await access;
            if(id!==request)return;
            const result=await connection.api.call('suppression.list',{...applied,page});
            if(id!==request||!root.isConnected)return;
            display(result,connection);
            message(success);
        }catch(error){
            if(id!==request)return;
            access=null;
            message(error instanceof TypeError?'暂时无法加载短信抑制名单，请稍后重试。':error.message,true);
            results.append(button('重试',()=>load(page)));
        }
    }
    function activate(showSms){
        email.hidden=showSms;
        sms.hidden=!showSms;
        for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.getAttribute('aria-controls')===(showSms?sms:email).id));
        if(showSms)load(current);
    }
    for(const tab of tabs)tab.onclick=()=>{
        const show=tab.getAttribute('aria-controls')===sms.id;
        history.replaceState(history.state,'',location.pathname+location.search+(show?'#sms':''));
        activate(show);
    };
    form.onsubmit=event=>{
        event.preventDefault();
        const fields=Object.fromEntries(new FormData(form));
        fields.q=fields.q.trim();
        if(fields.q&&!/^(?:[0-9]{1,4}|\+[0-9 ()-]{6,39})$/.test(fields.q)){
            message('请填写带 + 和国际区号的完整号码，或输入 1 至 4 位尾号。',true);return;
        }
        if(fields.fromDate&&fields.toDate&&fields.fromDate>fields.toDate){
            message('结束日期不能早于开始日期。',true);return;
        }
        applied=fields;
        load(1);
    };
    form.onreset=()=>{applied={};load(1)};
    document.getElementById('suppression-customer-dialog')?.addEventListener('sms-suppression-changed',()=>{
        if(!sms.hidden)load(current);
    });
    activate(location.hash==='#sms');
}
