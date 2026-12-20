<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<c:set var="r" value="${liveTest}"/>
<c:set var="active" value="${not empty r.runId}"/>
<c:set var="writable" value="${not active or r.state eq 'OPEN' or r.state eq 'RESERVED'}"/>

<c:set var="stateNames" value="${{'OPEN':'接收中','RESERVED':'等待首批','DRAINING':'已停止接收，正在处理','PAUSED':'已暂停','CLOSED':'已结束','CANCELLED':'已取消','BLOCKED':'待核对'}}"/>
<c:url var="listUrl" value="${campaignBase}"><c:param name="shop" value="${selectedShop}"/></c:url>
<c:url var="runsUrl" value="${campaignBase}"><c:param name="shop" value="${selectedShop}"/><c:param name="view" value="continuous"/></c:url>
<c:url var="testUrl" value="${campaignBase}/continuous-test"><c:param name="shop" value="${selectedShop}"/></c:url>
<c:url var="reload" value="${campaignBase}/continuous-test"><c:param name="shop" value="${selectedShop}"/><c:param name="runId" value="${r.runId}"/></c:url>
<c:url var="submitUrl" value="${campaignBase}/continuous-test/submit"/>

<c:url var="finishUrl" value="${campaignBase}/continuous-test/finish"/>
<c:url var="detailUrl" value="${campaignBase}/detail"><c:param name="shop" value="${selectedShop}"/><c:param name="campaignId" value="${r.campaignId}"/></c:url>
<!DOCTYPE html><html lang="zh-CN"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="referrer" content="same-origin"><title>持续发送测试 · 营销活动</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f0f5f8;color:#142c40;font:15px/1.7 "Microsoft YaHei UI",sans-serif}
main{width:min(840px,94%);margin:26px auto;overflow-wrap:anywhere}nav,header,.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
a{color:#046d55;text-decoration:none;font-weight:600}a:hover{text-decoration:underline}
h1{font-size:26px;line-height:1.3;margin:8px 0}h2{font-size:17px;margin:0 0 10px}
header{margin:22px 0 12px}p{margin:6px 0}small,.hint{font-size:13px;color:#506777}
section{background:white;border:1px solid #d4e1e9;border-radius:10px;padding:22px;margin:16px 0}
pre{background:#eff5f7;padding:16px;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}
.notice{padding:12px 16px;background:#e3f3ee;color:#0e503f;border-left:4px solid #078064;margin-top:15px}
.alert{background:#fff4df;border-color:#b5630b;color:#713903}.status{font-weight:600;color:#156650}
label.field{display:block;font-weight:600;margin:15px 0 5px}
input[type=email],select{width:100%;font:inherit;min-height:44px;padding:7px 12px;border:1px solid #b7cbd7;border-radius:6px;background:#fff;color:inherit}
.confirm{display:flex;align-items:start;gap:10px;margin:18px 0;font-size:14px;cursor:pointer}.confirm input{flex:none;width:17px;height:17px;accent-color:#087156}
button{border:1px solid #06775c;font:inherit;font-weight:600;color:white;background:#06775c;border-radius:6px;padding:8px 15px;cursor:pointer}
button.end{background:white;color:#963e19;border-color:#bf8168}button:disabled{opacity:.6;cursor:wait}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #2997d7;outline-offset:3px}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(115px,1fr));gap:12px;margin:18px 0}.metrics strong{display:block;font-size:25px;font-variant-numeric:tabular-nums;line-height:1.25}.metrics span{font-size:13px;color:#526b7e}
@media(max-width:600px){main{margin:14px auto}h1{font-size:22px}section{padding:16px}.metrics{grid-template-columns:repeat(2,1fr)}}
</style></head><body><main>
<nav><a href="<c:out value='${listUrl}'/>">← 营销活动</a><a href="<c:out value='${runsUrl}'/>">持续发送记录 →</a></nav>
<header><div><small>店铺　<c:out value="${selectedShop}"/></small><h1>持续发送测试</h1></div>
<c:if test="${active}"><a href="<c:out value='${reload}'/>">刷新进度</a></c:if></header>
<c:if test="${not empty liveNotice}"><div class="notice" role="status"><c:out value="${liveNotice}"/></div></c:if>
<c:if test="${not empty liveError}"><div class="notice alert" role="alert"><c:out value="${liveError}"/></div></c:if>
<c:if test="${not empty r}">
<c:if test="${not active}">
<section>
<h2>OpenAPI 持续发送</h2>
<p>应用开通持续发送和客户写入权限后，可直接调用接口。无需在本页审批或选择通道。</p>
<p>externalCampaignId 填对方的任务号，同一任务按模板分别归入活动。每批使用新的批次号和请求键，重试时保持原值及正文不变。</p>
<pre>POST /openapi/v1/marketing/send
Authorization: Bearer &lt;access_token&gt;
Idempotency-Key: task-001-batch-001

{
  "externalCampaignId": "task-001",
  "templateId": "&lt;本店已发布的模板编号&gt;",
  "externalBatchId": "batch-001",
  "customers": [{"email": "your-test@example.org"}]
}</pre>
<p>首批可选传 provider。省略时系统选择可用通道，同一轮后续批次沿用该通道。连续 60 分钟没有新增有效收件人时停止接收，下一批新数据自动开启新一轮。已受理的批次仍会继续处理。</p>
<p>每次 API 请求最多提交 500 人，可连续追加。新活动满 500 人或最早一名待处理客户等满 60 秒后开始冻结。接口会真实发送并占用额度。</p>
<p>默认仅发送给已订阅客户。若确认本批也向未订阅且未明确拒绝的客户发送，在请求正文顶层传入 <code>"confirmNotSubscribed": true</code>。仅对当前批次生效，不改变客户订阅状态。明确退订、投诉、退信及抑制规则仍会拦截。</p>
<details><summary>查看本店已发布模板的 templateId</summary>
<ul><c:forEach var="item" items="${r.templates}"><li><c:out value="${item.name}"/> · <code><c:out value="${item.id}"/></code></li></c:forEach></ul>
</details>
</section>
</c:if>
<c:if test="${active}">
<section id="run">
<div class="row"><h2>当前运行</h2><span class="status"><c:out value="${stateNames[r.state]}" default="${r.state}"/></span></div>
<p class="hint">运行编号　<c:out value="${r.runId}"/></p>
<p class="hint">活动编号　<c:out value="${r.campaignId}"/></p>
<div class="metrics">
<div><strong><c:out value="${r.queued}" default="0"/></strong><span>已受理人数</span></div>
<div><strong><c:out value="${r.accepted}" default="0"/></strong><span>通道接受</span></div>
<div><strong><c:out value="${r.unknown}" default="0"/></strong><span>结果未知</span></div>
<div><strong><c:out value="${r.held}" default="0"/></strong><span>额度占用</span></div>
<div><strong><c:out value="${r.consumed}" default="0"/></strong><span>已核销</span></div>
</div>
<c:if test="${not empty r.campaignId}"><a href="<c:out value='${detailUrl}'/>">查看任务与额度明细 →</a></c:if>
<p class="hint">通道接受不代表已经送达。结果未知时请先核对任务，避免重复发送。</p>
</section>
</c:if>
<c:choose>
<c:when test="${writable and (active or (not empty r.templates and not empty r.providers))}">
<section>
<h2>${active ? '追加一名收件人' : '商户端直接发送测试'}</h2>
<div class="notice alert"><strong>真实发送 · 将占用邮件额度</strong>
<p>每次提交一个测试邮箱，同一运行内邮箱去重。退订、投诉、退信及抑制规则继续生效。</p>
<p>涉及商品的模板会复用本店最近一次使用相同模板版本且发送成功的普通活动中的商品和文案。请确认内容仍适用后再提交。</p></div>
<form id="submit-form" method="post" action="<c:out value='${submitUrl}'/>" autocomplete="off">
<input type="hidden" name="shop" value="<c:out value='${selectedShop}'/>">
<input type="hidden" name="csrf" value="<c:out value='${liveCsrf}'/>">
<input type="hidden" name="requestId" value="<c:out value='${liveKey}'/>">
<c:choose><c:when test="${active}">
<input type="hidden" name="runId" value="<c:out value='${r.runId}'/>">
<input type="hidden" name="templateId" value="<c:out value='${r.templateId}'/>">
<input type="hidden" name="provider" value="<c:out value='${r.provider}'/>">
<p>已锁定通道　<strong><c:out value="${r.provider}"/></strong></p>
<p>已锁定模板　<strong><c:out value="${r.templateId}"/></strong>
<c:forEach var="tpl" items="${r.templates}"><c:if test="${tpl.id eq r.templateId}"> · <c:out value="${tpl.name}"/></c:if></c:forEach></p>
</c:when><c:otherwise>
<label class="field" for="template">已发布模板</label>
<select required name="templateId" id="template"><option value="">请选择本次运行的模板</option>
<c:forEach var="tpl" items="${r.templates}"><option value="<c:out value='${tpl.id}'/>"><c:out value="${tpl.name}"/><c:if test="${not empty tpl.provider}"> · <c:out value="${tpl.provider}"/></c:if> · <c:out value="${tpl.id}"/></option></c:forEach>
</select>
<label class="field" for="provider">真实邮件通道</label>
<select required name="provider" id="provider"><option value="">请选择本次运行的通道</option>
<c:forEach var="channel" items="${r.providers}"><option value="<c:out value='${channel}'/>"><c:out value="${channel}"/></option></c:forEach>
</select>
</c:otherwise></c:choose>
<label class="field" for="email">测试邮箱</label>
<input type="email" name="email" id="email" placeholder="填写一个本人可控的测试邮箱" maxlength="254" required autocomplete="off">
<label class="confirm"><input type="checkbox" name="confirmed" value="yes" required><span>本人确认该地址为自有或已获测试授权，即使未明确订阅也同意本次测试发送，不改变订阅状态。</span></label>
<div class="row"><button type="submit">${active ? '确认追加并发送 1 封' : '确认创建并发送 1 封'}</button><small>使用店铺已授权的真实邮件通道<c:if test="${not empty r.provider}"> · <c:out value="${r.provider}"/></c:if></small></div>
</form>
</section></c:when>
<c:when test="${!active}"><section>暂不可直接发送，请检查模板发布状态和真实邮件通道授权。</section></c:when>
<c:otherwise><section>当前运行已停止接收新的测试批次。<p><a href="<c:out value='${testUrl}'/>">开始新的测试</a></p></section></c:otherwise>
</c:choose>
<c:if test="${active and writable}">
<section class="row"><div><h2>结束本次运行</h2><small>结束后停止接收新批次。已经受理的任务继续处理。</small></div>
<form id="finish-form" action="<c:out value='${finishUrl}'/>" method="post">
<input type="hidden" name="shop" value="<c:out value='${selectedShop}'/>">
<input type="hidden" name="runId" value="<c:out value='${r.runId}'/>">
<input type="hidden" name="csrf" value="<c:out value='${liveCsrf}'/>">
<input type="hidden" name="requestId" value="<c:out value='${liveKey}'/>">
<button class="end" type="submit">结束接收</button>
</form></section>
</c:if>
<p class="hint">连续 60 分钟没有新增有效收件人时自动结束接收。实际发送仍需通过授权、额度及通道校验。</p>
</c:if>
</main>
<script>
document.addEventListener('submit',function(e){
  if(e.target.id!=='submit-form' && e.target.id!=='finish-form' && e.target.id!=='authorize-form')return;
  if(document.body.dataset.submitting){e.preventDefault();return;}
  document.body.dataset.submitting='1';
  document.querySelectorAll('button[type="submit"]').forEach(function(b){b.disabled=true;});
});
</script>
</body></html>
