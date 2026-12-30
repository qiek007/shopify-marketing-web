<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<c:set var="r" value="${editor}"/><c:set var="current" value="${r.current}"/>
<c:url var="back" value="${empty current ? campaignBase : campaignBase.concat('/detail')}"><c:param name="shop" value="${selectedShop}"/><c:if test="${not empty current}"><c:param name="campaignId" value="${current.campaignId}"/></c:if></c:url>
<c:url var="root" value="${campaignBase}"/>
<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${empty current ? '创建持续发送' : '追加客户'} · 营销活动</title>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui/css/H-ui.min.css">
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui.admin/css/H-ui.admin.css">
    <link rel="stylesheet" href="${ctx}/baseui/lib/font-awesome-4.7.0/css/font-awesome.min.css">
    <link rel="stylesheet" href="${ctx}${uiAssetBase}/css/dashboard.css?v=20261016-campaign-editor-actions">
    <link rel="stylesheet" href="${ctx}/shopify/css/campaign-search-picker.css?v=20261210-audience-exclusions">

<c:set var="mobileEditor" value="${campaignBase eq '/mobile/campaigns'}"/>
<c:if test="${mobileEditor}">
    <link rel="stylesheet" href="${ctx}/shopify/mobile/mobile.css?v=20261108">
</c:if>
<style>
.continuous-editor, .continuous-editor #editor > * { min-width: 0; }
.continuous-editor #editor [hidden] { display: none !important; }
.continuous-editor .form-section { overflow: visible; }
.continuous-editor .note { margin: 6px 0 0; color: #687d89; font-size: 12px; line-height: 1.6; }
.continuous-editor .campaign-content-panel { min-width: 0; margin: 0; padding: 10px 12px; border: 1px solid #d6dee6; border-radius: 5px; background: #f8fafb; }
.continuous-editor .campaign-content-panel legend { width: auto; margin: 0; padding: 0 4px; border: 0; color: #4e5c69; font-size: 12px; font-weight: 600; }
.continuous-editor #content .campaign-personalization { margin-top: 10px; }
.continuous-editor #content .campaign-product-compose.no-products { display: block; }
.continuous-editor #content .campaign-discount-field { display: grid; gap: 6px; }
.continuous-editor #content .campaign-discount-field > label { color: #4e5c69; font-size: 12px; font-weight: 600; }
.continuous-editor #send:disabled { opacity: .55; cursor: not-allowed; }
.continuous-editor .form-actions { flex-wrap: wrap; }
.continuous-editor #review { border-left: 3px solid #16865a; scroll-margin-top: 80px; }
.continuous-editor #count { overflow-wrap: anywhere; }
.continuous-editor #message { color: #a43d18; }
@media (max-width: 620px) {
    .continuous-editor .form-grid { grid-template-columns: minmax(0, 1fr); }
    .continuous-editor .workspace-form { padding: 12px; }
}
</style>
</head>
<body class="${mobileEditor ? '' : 'shopify-console'}">
<c:choose>
    <c:when test="${mobileEditor}">
        <c:set var="mobilePage" value="campaigns"/>
        <%@ include file="/WEB-INF/mobile/fragments/header.jspf" %>
    </c:when>
    <c:otherwise>
        <c:choose>
    <c:when test="${uiTheme eq 'theme2'}"><%@ include file="/WEB-INF/shopify-theme2/fragments/header.jspf" %></c:when>
    <c:otherwise><%@ include file="/WEB-INF/shopify/fragments/header.jspf" %></c:otherwise>
</c:choose>
    </c:otherwise>
</c:choose>
<div class="${mobileEditor ? '' : 'console-layout'}">
<c:if test="${not mobileEditor}">
    <c:choose>
    <c:when test="${uiTheme eq 'theme2'}"><%@ include file="/WEB-INF/shopify-theme2/fragments/navigation.jspf" %></c:when>
    <c:otherwise><%@ include file="/WEB-INF/shopify/fragments/navigation.jspf" %></c:otherwise>
</c:choose>
</c:if>
<main class="${mobileEditor ? 'mobile-main' : 'console-main'} continuous-editor">
<a class="back-link" href="<c:out value='${back}'/>"><i class="fa fa-arrow-left"></i> ${empty current ? '返回活动列表' : '返回活动详情'}</a>
<section class="page-heading"><div>
    <p class="eyebrow">营销活动</p>
    <h1>${empty current ? '创建持续发送' : '追加客户'}</h1>
    <p>页面与 API 共用同一轮活动，已入队的邮箱会自动去重。连续 60 分钟无新增有效客户将停止接收。</p>
    <c:if test="${empty current}"><p>累计 500 名待处理客户或首名客户等待 60 秒后开始冻结，结束接收时处理剩余客户。页面可一次选择超过 500 人。</p></c:if>
</div></section>
<section class="content-section form-section">
<c:choose><c:when test="${not empty editorError}"><section class="flash-message danger" role="alert"><c:out value="${editorError}"/></section></c:when>
<c:when test="${empty current and empty r.applications}"><section class="empty-state compact">当前店铺没有可用于持续发送的 API 应用。请先为店铺应用开通持续发送的提交、查询、结束及客户写入权限。</section></c:when>
<c:otherwise>
<form class="workspace-form" id="editor" data-context="<c:out value='${pageContext.request.contextPath}'/>" action="<c:out value='${root}'/>/continuous-editor" method="post">
<input type="hidden" name="shop" value="<c:out value='${selectedShop}'/>">
<input type="hidden" name="csrf" value="<c:out value='${editorToken}'/>">
<c:choose><c:when test="${empty current}">
<div class="form-grid">
<label><span>活动名称</span><input name="name" maxlength="255" placeholder="留空按任务号和模板自动命名"></label>
<label><span>外部活动号</span><input name="externalCampaignId" required maxlength="64" pattern="[A-Za-z0-9_.\-]{1,64}" placeholder="例如 summer-2026"></label>
<label><span>店铺 API 应用</span><select name="applicationId" required><c:if test="${r.applications.size() gt 1}"><option value="">请选择</option></c:if><c:forEach var="a" items="${r.applications}"><option value="<c:out value='${a.id}'/>"><c:out value="${a.name}"/></option></c:forEach></select></label>
<label><span>邮件模板</span><select name="templateId" required><option value="">请选择已发布模板</option><c:forEach var="t" items="${r.templates}"><option value="<c:out value='${t.id}'/>"><c:out value="${t.name}"/> · <c:out value="${t.id}"/></option></c:forEach></select></label>
<label><span>发送通道</span><select name="provider"><option value="">系统自动选择</option><c:forEach var="p" items="${r.providers}"><option><c:out value="${p}"/></option></c:forEach></select></label>
<label><span>热数据保留天数（7 至 60 天）</span><input type="number" min="7" max="60" name="hotRetentionDays" value="14" required></label>
</div><p class="note">首次提交后锁定应用、模板与通道。外部系统使用同一应用、外部活动号和模板即可继续追加。</p>
</c:when><c:otherwise>
<c:forEach var="field" items="applicationId,externalCampaignId,templateId,provider,runId"><input type="hidden" name="${field}" value="<c:out value='${current[field]}'/>"></c:forEach>
<strong><c:out value="${current.name}"/></strong><p><c:out value="${current.applicationName}"/> · <c:out value="${current.externalCampaignId}"/> · <c:out value="${current.provider}"/></p>
<p class="note">只会追加到当前活动。若本轮已结束，请返回列表新建。</p>
</c:otherwise></c:choose>
<%-- Each continuous batch starts with a fresh audience, including when appending. --%>
<c:set var="editorCampaign" value="${ {'segmentTagRelation':'AND', 'includeTagMode':'ANY',
    'utmEnabled':true, 'utmSource':'auw', 'utmMedium':'email',
    'segmentIds':[], 'excludeSegmentIds':[], 'includeTags':[], 'excludeTags':[]} }"/>
<c:set var="customerTags" value="${r.tags}"/>
<c:set var="segments" value="${r.segments.stream().map(s -> {'segmentId':s.id, 'name':s.name, 'ruleSummary':s.ruleSummary}).toList()}"/>
<section class="campaign-audience-tags">
    <%@ include file="/WEB-INF/shared/campaign-audience-fields.jspf" %>
    <label class="checkbox-row"><input type="checkbox" name="confirmNotSubscribed" value="yes"><span>本批允许向未订阅且未明确拒绝的客户发送，仍排除退订和抑制名单。</span></label>
    <p class="note">分群与标签每类最多选择 20 项。</p>
</section>
<c:choose><c:when test="${empty current}">
<fieldset class="campaign-content-panel" id="content">
<legend>活动内容</legend>
<div id="copyFields" class="form-grid two campaign-message-field"></div>
<section class="campaign-personalization">
    <div class="section-intro"><strong>活动内容参数<span class="campaign-personalization-note">（首批确认后锁定，页面和 API 追加共用）</span></strong></div>
    <p class="note" id="contentStatus" role="status">选择邮件模板后加载活动变量、商品和优惠码。</p>
    <div id="campaign-custom-variables" class="form-grid two"></div>
    <div id="campaignSelections" hidden>
        <%@ include file="/WEB-INF/shared/campaign-product-compose.jspf" %>
    </div>
</section>
</fieldset>
<%@ include file="/WEB-INF/shared/campaign-utm-settings.jspf" %>
</c:when><c:otherwise><p class="note">本轮沿用首批已冻结的活动文案、商品、优惠及 UTM 配置。只需选择本次追加客户。</p></c:otherwise></c:choose>
<fieldset class="campaign-content-panel" id="review" data-continuous-preview hidden><legend>客户范围预览</legend><strong id="count"></strong>
<p>预览包含需确认的未订阅客户，未扣除本轮重复。提交时保存规则，后台分批读取最新客户并复核资格，实际入队人数以详情页为准。</p>
<c:choose>
    <c:when test="${canViewCustomers and canManageCampaigns}">
        <input type="hidden" name="repeatIntervalHours" value="0">
        <%@ include file="/WEB-INF/shared/campaign-draft-audience-preview.jspf" %>
    </c:when>
    <c:otherwise><p class="note">当前账号无权查看客户明细，仅显示匹配人数。</p></c:otherwise>
</c:choose>
</fieldset>
<div role="status" id="message"></div>
<div class="form-actions spaced-actions">
    <a class="action-button" href="<c:out value='${back}'/>">取消</a>
    <button class="action-button" id="preview" type="submit">预览客户范围</button>
    <button class="primary-button" type="button" id="send">确认并提交</button>
</div>
</form>
<script src="${ctx}/shopify/js/campaign-search-picker.js?v=20261106-audience1"></script>
<script src="${ctx}/shopify/js/campaign-audience-count.js?v=1"></script><script src="${ctx}/shopify/js/campaign-editor-audience.js?v=20261230-async"></script>
<script src="${ctx}/shopify/js/campaign-audience-search.js?v=20261107-template1"></script>
<script>
(function(){
 const form=document.getElementById('editor'), find=id=>document.getElementById(id);
 const review=find('review'),submit=find('send'),preview=find('preview');
 let proof='',busy=false,revision=0,contentReady=!find('content');
 let prepareDiscount=()=>{};
 function reset(){
   revision++; proof=''; review.hidden=true;
   find('message').textContent='';
   form.dispatchEvent(new Event('continuous-reset'));
 }
 form.addEventListener('input',e=>{if(e.target.name)reset()});

 if(find('content')){
   const template=form.elements.namedItem('templateId'),shop=form.elements.namedItem('shop').value;
   const note=find('contentStatus'),coupon=find('campaign-discount'),compose=form.querySelector('.campaign-product-compose');
   const couponField=compose.querySelector('.campaign-discount-field');
   const couponHint=document.createElement('small');
   couponHint.className='field-note';
   couponField.append(couponHint);
   let epoch=0,requiresCoupon=false,copyTarget=null;
   async function lookup(path,values){
     const res=await fetch(form.dataset.context+path+'?'+new URLSearchParams({shop,...values}),{headers:{Accept:'application/json'}});
     if(!res.ok)throw Error();
     return res.json();
   }
   const commerce=createCampaignProductPicker(shop,lookup,reset);
   function discountHint(){
     const code=coupon.selectedOptions[0]?.dataset.code;
     couponHint.textContent=requiresCoupon?'模板使用优惠券变量，请选择本店有效的优惠码。'
       :!copyTarget?'此模板没有优惠码或可编辑文案位置。'
       :code?'将“优惠码：'+code+'”附在'+copyTarget.title+'末尾。':'可选，选中后将在'+copyTarget.title+'末尾显示优惠码。';
   }
   coupon.addEventListener('change',()=>{reset();discountHint()});
   prepareDiscount=async body=>{
     if(requiresCoupon){
       if(!coupon.value)throw Error('请为带券模板选择有效优惠码。');
       return;
     }
     // Plain copy templates have no coupon slot. Include the selected code in the proof-bound text.
     body.delete('discountSourceId');
     if(!coupon.value)return;
     const id=coupon.value,code=coupon.selectedOptions[0]?.dataset.code;
     if(!code||!copyTarget)throw Error('请重新选择有效优惠码。');
     const active=await lookup('/templates/discounts',{q:code});
     if(!active.some(row=>row.sourceId===id&&row.code===code))throw Error('优惠码已失效或变更，请重新选择。');
     const copy=[body.get(copyTarget.name),'优惠码：'+code].filter(Boolean).join(' ');
     if(copy.length>500)throw Error('文案与优惠码合计不能超过 500 个字符。');
     body.set(copyTarget.name,copy);
   };
   template.onchange=async()=>{
     const version=++epoch;
     contentReady=false; reset(); commerce.reset(); copyTarget=null; requiresCoupon=false;
     find('copyFields').replaceChildren(); find('campaign-custom-variables').replaceChildren();
     find('campaignSelections').hidden=true;
     note.textContent=template.value?'正在加载模板内容…':'请先选择模板。';
     if(!template.value)return;
     try{
       const options=await lookup('/campaigns/template-options',{templateId:template.value});
       if(version!==epoch)return;
       if(options.templateId!==template.value||!Array.isArray(options.referencedVariables))throw Error();
       const names=new Set(options.referencedVariables);
       Object.entries(options.customVariables||{}).forEach(([name,value])=>{
         if(!names.has(name)||name==='campaignName')return;
         const label=document.createElement('label'),input=document.createElement('input'),title=document.createElement('span');
         title.textContent=({campaignMessage:'活动文案',promoText:'促销文案'})[name]||name;
         input.name='variable.'+name; input.maxLength=500; input.value=value||'';
         label.append(title,input);
         if(name==='campaignMessage'||(name==='promoText'&&!copyTarget))copyTarget={name:input.name,title:title.textContent};
         if(name==='campaignMessage'){
           input.id='campaign-message'; input.placeholder='填写本次活动的邮件文案';
           find('copyFields').append(label);
         }else find('campaign-custom-variables').append(label);
       });
       const hasProducts=Array.from(names).some(name=>/^product/i.test(name));
       const slots=Math.min(12,Math.max(1,Number(options.productSlotCount)||1));
       compose.classList.toggle('no-products',!hasProducts);
       compose.querySelector('.campaign-product-picker').hidden=compose.querySelector('.campaign-selected-products').hidden=!hasProducts;
       compose.querySelector('label[for="campaign-product"]').textContent='关联商品（最多 '+slots+' 个）';
       requiresCoupon=['couponCode','couponTitle','couponUrl','couponSummary'].some(name=>names.has(name));
       couponField.querySelector('label').textContent=requiresCoupon?'优惠活动码（必选）':'优惠活动码（可选）';
       coupon.disabled=couponField.querySelector('[data-picker-trigger]').disabled=!requiresCoupon&&!copyTarget;
       discountHint();
       find('campaignSelections').hidden=false;
       note.textContent=hasProducts?'按右侧顺序填入模板商品位置，留空时使用模板默认商品或同版历史配置。':'';
       const requests=[];
       if(hasProducts)requests.push(commerce.setProducts(options,true,slots));
       if(!coupon.disabled)requests.push(commerce.loadDiscounts(''));
       contentReady=true;
       await Promise.all(requests);
     }catch(e){
       if(version===epoch)note.textContent=contentReady?'商品或优惠码加载失败，请在下拉框中重新搜索。':'模板参数加载失败，请重新选择模板。';
     }
   };
   if(template.value)template.onchange();
 }
 async function apply(send){
   if(busy||!form.reportValidity())return;
   const msg=find('message');
   if(!contentReady){msg.textContent='请先核对模板内容和变量。';return;}
   if(!send)reset();
   const rev=revision, body=new URLSearchParams(new FormData(form));
   // Map the shared draft controls to the continuous batch API.
   body.set('relation',body.get('segmentTagRelation'));
   body.set('tagMode',body.get('includeTagMode'));
   if(body.has('allCustomersConfirmed'))body.set('allCustomers','yes');
   for(const key of ['segmentTagRelation','includeTagMode','allCustomersConfirmed','audienceRuleVersion'])body.delete(key);
   body.delete('repeatIntervalHours');
   busy=true;preview.disabled=submit.disabled=true;
   let submitting=false,redirecting=false;
   function changed(){
     if(rev===revision)return false;
     if(send)msg.textContent='内容已修改，本次未提交。请重新点击「确认并提交」。';
     return true;
   }
   msg.textContent=send?'正在校验提交内容…':'正在计算客户范围…';
   try{
     try{await prepareDiscount(body)}
     catch(error){if(!changed())msg.textContent=error.message||'优惠码校验失败，请重试。';return;}
     if(changed())return;
     // A direct click obtains the same proof as a manual preview, without opening the customer list.
     if(!send||!proof){
       const res=await fetch(form.action+'/preview',{method:'POST',body:new URLSearchParams(body)});
       const data=await res.json();
       if(changed())return;
       if(!res.ok){msg.textContent=data.message||'校验失败，请核对活动内容和客户范围。';return;}
       const customUtm=body.has('utmEnabled')&&(body.get('utmEnabled')!=='true'
         ||(body.get('utmSource').trim()||'auw')!=='auw'||(body.get('utmMedium').trim()||'email')!=='email'
         ||body.get('utmCampaign').trim()||body.get('utmContent').trim());
       if(customUtm&&!data.utmApplied){
         msg.textContent='当前服务尚未支持持续发送自定义 UTM，未提交。请更新服务后重试。';
         return;
       }
       if(!data.previewProof)throw Error();
       proof=data.previewProof;
       if(!send){
         find('count').textContent=['预计匹配 '+Number(data.count).toLocaleString()+' 人',data.template,data.provider,data.copy].filter(Boolean).join(' · ');
         review.hidden=false;msg.textContent='';
         form.dispatchEvent(new Event('continuous-preview'));
         review.scrollIntoView({block:'start'});
         return;
       }
     }
     body.set('confirmed','yes');
     body.set('previewProof',proof);
     msg.textContent='正在提交，请勿重复操作…';
     submitting=true;
     const res=await fetch(form.action+'/submit',{method:'POST',body});
     const data=await res.json();
     if(!res.ok){
       reset();
       msg.textContent=data.message||'提交失败，请核对活动内容和客户范围。';
       return;
     }
     if(!data.campaignId)throw Error();
     const url=new URL(form.action.replace(/\/continuous-editor$/,'/detail'));
     url.searchParams.set('shop',body.get('shop')); url.searchParams.set('campaignId',data.campaignId);
     location.assign(url.href);
     redirecting=true;
   }catch(e){
     if(submitting)msg.textContent='未能确认提交结果，请先查看活动记录。';
     else if(!changed())msg.textContent=send?'校验失败，未提交，请重试。':'预览失败，请重试。';
   }finally{
     if(!redirecting)busy=preview.disabled=submit.disabled=false;
   }
 }
 form.onsubmit=e=>{e.preventDefault();apply(false)};
 submit.onclick=()=>apply(true);
})();
</script>
</c:otherwise></c:choose>
</section>
</main>
</div>
<c:if test="${mobileEditor}"><%@ include file="/WEB-INF/mobile/fragments/footer.jspf" %></c:if>
</body></html>
