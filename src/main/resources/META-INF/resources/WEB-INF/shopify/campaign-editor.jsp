<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ page language="java" pageEncoding="UTF-8" contentType="text/html; charset=UTF-8" %>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${editorCampaign.existing ? '编辑活动' : '创建活动'} - Shopify 邮件营销</title>
    <c:set var="ctx" value="${pageContext.request.contextPath}"/>
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui/css/H-ui.min.css">
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui.admin/css/H-ui.admin.css">
    <link rel="stylesheet" href="${ctx}/baseui/lib/font-awesome-4.7.0/css/font-awesome.min.css">
    <link rel="stylesheet" href="${ctx}${uiAssetBase}/css/dashboard.css?v=20261016-campaign-editor-actions">
    <link rel="stylesheet" href="${ctx}/shopify/css/campaign-channel-weights.css?v=20261105-weights-card1">
    <link rel="stylesheet" href="${ctx}/shopify/css/campaign-search-picker.css?v=20261210-audience-exclusions">
</head>
<body class="shopify-console">
<%@ include file="fragments/header.jspf" %>
<div class="console-layout">
    <%@ include file="fragments/navigation.jspf" %>
    <main class="console-main">
        <a class="back-link" href="${ctx}/campaigns?shop=${selectedShop}"><i class="fa fa-arrow-left"></i> 返回活动列表</a>
        <section class="page-heading"><div><p class="eyebrow">营销活动</p><h1>${editorCampaign.existing ? '编辑活动' : '创建活动'}</h1><p>提交时锁定受众规则，批准后再按当时的客户资料冻结名单。</p></div><c:if test="${editorCampaign.existing}"><span class="status-pill neutral"><c:out value="${editorCampaign.status}"/></span></c:if></section>
        <c:if test="${not empty errorMessage}"><div class="flash-message danger"><i class="fa fa-exclamation-circle"></i><c:out value="${errorMessage}"/></div></c:if>
        <section class="content-section form-section">
            <c:choose>
                <c:when test="${editorCampaign.status eq 'PENDING_APPROVAL'}">
                    <div class="system-notice" role="status"><span>受众规则已锁定。如需修改，请先在活动详情撤回审批。</span>
                        <c:url var="lockedDetail" value="/campaigns/detail"><c:param name="shop" value="${selectedShop}"/><c:param name="campaignId" value="${editorCampaign.campaignId}"/></c:url>
                        <a class="action-button" href="<c:out value='${lockedDetail}'/>">返回活动详情</a>
                    </div>
                </c:when>
                <c:when test="${empty senderSettings and not shoplineDraftEditor}"><div class="empty-state compact"><i class="fa fa-envelope-o"></i><strong>尚未配置店铺发件身份</strong><span>请先到“我的店铺”配置至少一个邮件通道的发件身份。</span></div></c:when>
                <c:when test="${empty templates}"><div class="empty-state compact"><i class="fa fa-file-text-o"></i><strong>尚未发布邮件模板</strong><span>请先建立并发布一个邮件模板。</span><a class="primary-button" href="${ctx}/templates?shop=${selectedShop}">管理邮件模板</a></div></c:when>
                <c:otherwise>
                    <form class="workspace-form" data-campaign-editor-form method="post" action="${ctx}/campaigns">
                        <input type="hidden" name="shop" value="${selectedShop}">
                        <input type="hidden" name="campaignId" value="${editorCampaign.campaignId}">
                        <input id="campaign-variables" type="hidden" name="campaignVariables" value="<c:out value='${editorCampaign.campaignVariablesJson}'/>">
                        <c:set var="canDispatchDraft" value="${canManageCampaigns and editorCampaign.existing and editorCampaign.status eq 'DRAFT' and not empty draftDispatchVersion and not empty senderSettings}"/>
                        <div class="form-actions spaced-actions campaign-editor-top-actions">
                            <a class="action-button" href="${ctx}/campaigns?shop=${selectedShop}">取消</a>
                            <c:if test="${canManageCampaigns and editorCampaign.existing and editorCampaign.status eq 'DRAFT'}"><button class="action-button" type="button" data-campaign-approval-submit title="将当前已保存版本提交审批"><i class="fa fa-check"></i>提交审批</button></c:if>
                            <c:if test="${canDispatchDraft}">
                                <button class="primary-button" type="button" data-draft-dispatch="SEND" aria-haspopup="dialog" aria-controls="draft-dispatch-dialog" disabled><i class="fa fa-paper-plane" aria-hidden="true"></i>发送</button>
                                <button class="action-button" type="button" data-draft-dispatch="SCHEDULE" aria-haspopup="dialog" aria-controls="draft-dispatch-dialog" disabled><i class="fa fa-clock-o" aria-hidden="true"></i>定时发送</button>
                            </c:if>
                            <button class="primary-button" type="submit" <c:if test="${not canManageCampaigns}">disabled hidden</c:if>><i class="fa fa-save"></i>保存活动</button>
                            <c:if test="${canManageCampaigns and editorCampaign.existing and editorCampaign.status eq 'DRAFT'}"><button class="action-button danger-action" type="submit" form="campaign-draft-delete-form" formnovalidate><i class="fa fa-trash" aria-hidden="true"></i><span>删除草稿</span></button></c:if>
                        </div>
                        <div class="form-grid campaign-editor-basics">
                            <label><span>活动名称 <span class="required-marker" aria-hidden="true">*</span></span><input name="name" value="<c:out value='${editorCampaign.name}'/>" required maxlength="255"></label>
                            <div class="campaign-segment-field"><label for="campaign-template">邮件模板</label><div class="campaign-search-picker" id="campaign-template-picker"><select id="campaign-template" name="templateId" required><c:forEach items="${templates}" var="template"><option value="${template.templateId}" ${template.templateId eq editorCampaign.templateId ? 'selected' : ''}><c:out value="${template.name}"/></option></c:forEach></select><button class="campaign-picker-trigger" type="button" data-picker-trigger hidden aria-label="选择邮件模板" aria-haspopup="listbox" aria-expanded="false" aria-controls="campaign-template-options"><span data-picker-label>选择邮件模板</span><i class="fa fa-angle-down" aria-hidden="true"></i></button><div class="campaign-picker-panel" data-picker-panel hidden><input class="campaign-picker-search" type="search" data-picker-search placeholder="搜索邮件模板" aria-label="搜索邮件模板" autocomplete="off"><div class="campaign-picker-options" id="campaign-template-options" data-picker-options role="listbox" aria-label="邮件模板列表"></div><span class="campaign-picker-status" data-picker-status role="status" hidden></span></div></div></div>
                            <label><span>限制重复发送间隔（小时，0为不限制）</span><input name="repeatIntervalHours" type="number" min="0" max="8760" step="1" value="${editorCampaign.repeatIntervalHours}" required></label>
                            <label><span>活动有效天数（7-60天）</span><input name="hotRetentionDays" type="number" min="7" max="60" step="1" value="${editorCampaign.hotRetentionDays}" required></label>
                        </div>
                        <style>.form-grid.campaign-editor-basics { grid-template-columns: minmax(0, 2.55fr) repeat(3, minmax(0, 1.15fr)); } .campaign-editor-basics > label { align-content: start; } .campaign-editor-top-actions { margin-top: 0; } @media (max-width: 1100px) { .form-grid.campaign-editor-basics { grid-template-columns: repeat(2, minmax(0, 1fr)); } } @media (max-width: 620px) { .form-grid.campaign-editor-basics { grid-template-columns: 1fr; } } .campaign-content-panel { min-width: 0; margin: 12px 0 0; padding: 10px 12px; border: 1px solid #d6dee6; border-radius: 5px; background: #f8fafb; } .campaign-content-panel > legend { width: auto; margin: 0; padding: 0 4px; border: 0; color: #4e5c69; font-size: 12px; font-weight: 600; }</style>
                        <section class="campaign-audience-tags">
                            <%@ include file="/WEB-INF/shared/campaign-audience-fields.jspf" %>
                            <c:if test="${canPreviewDraftAudience and editorCampaign.status eq 'DRAFT'}"><%@ include file="/WEB-INF/shared/campaign-draft-audience-dialog.jspf" %></c:if></section>
                        <fieldset class="campaign-content-panel"><legend>活动内容</legend>
                        <div class="form-grid two campaign-message-field"><label><span>活动文案</span><input id="campaign-message" maxlength="500" placeholder="填写本次活动的邮件文案"><small class="field-note">模板中插入 {{campaignMessage}} 后显示此内容。</small></label></div>
                        <section class="campaign-personalization">
                            <div class="section-intro"><strong>活动内容参数<span class="campaign-personalization-note">（审批通过后与客户资料一起冻结，发送时提交给邮件通道动态模板）</span></strong></div>
                            <div id="campaign-custom-variables" class="form-grid two"></div>
                            <%@ include file="/WEB-INF/shared/campaign-product-compose.jspf" %>
                        </section>
                        </fieldset>
                        <%@ include file="/WEB-INF/shared/campaign-utm-settings.jspf" %>
                        <fieldset class="channel-selector">
                            <legend>发送邮件通道</legend><c:if test="${shoplineDraftEditor}"><p class="field-note">可先保存草稿。发送前需选择已配置发件身份的通道，并由平台分配邮件额度。</p></c:if>
                            <p class="field-note">可多选，拖动所选通道下方的滑块或输入权重，调整计划发送比例。</p>
                            <input type="hidden" name="channelWeightsJson" value="" data-channel-weights-json disabled>
                            <div class="channel-options-grid" data-channel-weight-editor>
                                <c:forEach items="${senderSettings}" var="setting">
                                    <div class="channel-option-card">
                                        <label class="channel-option"><input type="checkbox" name="providers" value="${setting.provider}" <c:if test="${not editorCampaign.existing or editorCampaign.providerSelections[setting.provider]}">checked</c:if>><span><strong><c:out value="${providerAliases[setting.provider]}"/></strong><small><c:out value="${setting.fromHeader}"/></small></span></label>
                                        <div class="channel-weight-row" data-channel-weight-row data-provider="<c:out value='${setting.provider}'/>" data-default-weight="<c:out value='${editorCampaign.channelWeights[setting.provider]}' default='1'/>" hidden>
                                            <div class="channel-weight-row-heading"><strong>计划发送比例</strong><output data-channel-weight-percent aria-label="<c:out value='${providerAliases[setting.provider]}'/>建议占比">—</output></div>
                                            <div class="channel-weight-controls"><input type="range" min="1" max="100" step="1" value="1" data-channel-weight-range aria-label="<c:out value='${providerAliases[setting.provider]}'/>发送权重"><label>权重<input type="number" min="1" max="100" step="1" value="1" required data-channel-weight-number aria-label="<c:out value='${providerAliases[setting.provider]}'/>发送权重数值"></label></div>
                                        </div>
                                    </div>
                                </c:forEach>
                            </div>
                            <p class="channel-weight-note">比例为计划分配目标。通道不可用或限流时，系统可使用其他已选通道，实际占比可能变化。</p>
                        </fieldset>
                    </form>
                    <%@ include file="/WEB-INF/shared/campaign-draft-dispatch.jspf" %>
                    <c:if test="${canManageCampaigns and editorCampaign.existing and editorCampaign.status eq 'DRAFT'}"><form id="campaign-draft-delete-form" method="post" action="${ctx}/campaigns/action" hidden><input type="hidden" name="shop" value="${selectedShop}"><input type="hidden" name="campaignId" value="${editorCampaign.campaignId}"><input type="hidden" name="action" value="DELETE"></form></c:if>

                    <c:if test="${canManageCampaigns and editorCampaign.existing and editorCampaign.status eq 'DRAFT'}"><form id="campaign-approval-form" method="post" action="${ctx}/campaigns/action" hidden><input type="hidden" name="shop" value="${selectedShop}"><input type="hidden" name="campaignId" value="${editorCampaign.campaignId}"><input type="hidden" name="action" value="SUBMIT"></form></c:if>
                    <c:if test="${editorCampaign.existing and (not shoplineDraftEditor or not empty senderSettings)}"><section id="campaign-test-send" class="campaign-test-send spaced-section"><fieldset class="channel-selector campaign-test-send-card"><legend>发送测试邮件</legend><p class="field-note">使用当前保存的模板与活动参数，测试状态仅供提示，不影响活动审批。</p><form class="workspace-form" method="post" action="${ctx}/campaigns/test-send"><input type="hidden" name="shop" value="${selectedShop}"><input type="hidden" name="campaignId" value="${editorCampaign.campaignId}"><input type="hidden" name="requestToken" value="${campaignTestRequestToken}"><div class="form-grid two campaign-test-compose"><label><span>测试邮箱（最多10个）</span><textarea name="recipients" rows="3" required placeholder="多个邮箱可用逗号、分号或换行分隔"></textarea></label><div class="campaign-test-route"><span>测试发送通道</span><div class="campaign-test-route-controls"><select name="provider" required><c:forEach items="${senderSettings}" var="setting"><c:if test="${editorCampaign.providerSelections[setting.provider]}"><option value="${setting.provider}"><c:out value="${providerAliases[setting.provider]}"/></option></c:if></c:forEach></select><button class="action-button" type="submit" <c:if test="${not canManageCampaigns}">disabled hidden</c:if>><i class="fa fa-paper-plane"></i>发送测试邮件</button></div></div></div></form><c:if test="${not empty campaignTestSendHistory}"><div class="campaign-test-history"><div class="campaign-test-history-heading"><strong>测试邮件明细</strong><div class="form-actions"><button class="action-button" type="button" data-campaign-test-history-refresh><i class="fa fa-refresh"></i>刷新状态</button><span class="field-note" data-campaign-test-history-refresh-status role="status" aria-live="polite"></span></div></div><div data-campaign-test-history-content><div class="campaign-test-history-scroll"><table class="status-table wide-table campaign-test-history-table"><thead><tr><th>测试时间</th><th>收件邮箱</th><th>邮件通道</th><th>发送状态</th><th>送达情况</th><th>发送/完成时间</th></tr></thead><tbody><c:forEach items="${campaignTestSendHistory}" var="testItem"><tr><td><time data-browser-time="<c:out value='${testItem.requestedAt}'/>" datetime="<c:out value='${testItem.requestedAt}'/>"><c:out value="${testItem.requestedAt}"/></time></td><td><c:out value="${testItem.recipientEmail}"/></td><td><c:out value="${providerAliases[testItem.provider]}"/></td><td><c:out value="${testItem.sendStatusDisplayName}"/><c:if test="${not empty testItem.lastErrorCode}"><small><c:out value="${testItem.lastErrorCode}"/></small></c:if></td><td><c:out value="${testItem.deliveryStatusDisplayName}"/><c:if test="${not empty testItem.deliveredAt}"><small><time data-browser-time="<c:out value='${testItem.deliveredAt}'/>" datetime="<c:out value='${testItem.deliveredAt}'/>"><c:out value="${testItem.deliveredAt}"/></time></small></c:if><c:if test="${not empty testItem.bouncedAt}"><small><time data-browser-time="<c:out value='${testItem.bouncedAt}'/>" datetime="<c:out value='${testItem.bouncedAt}'/>"><c:out value="${testItem.bouncedAt}"/></time></small></c:if></td><td><c:choose><c:when test="${not empty testItem.sentAt}"><time data-browser-time="<c:out value='${testItem.sentAt}'/>" datetime="<c:out value='${testItem.sentAt}'/>"><c:out value="${testItem.sentAt}"/></time></c:when><c:otherwise><time data-browser-time="<c:out value='${testItem.completedAt}'/>" datetime="<c:out value='${testItem.completedAt}'/>"><c:out value="${testItem.completedAt}" default="—"/></time></c:otherwise></c:choose></td></tr></c:forEach></tbody></table></div></div></div></c:if></fieldset></section></c:if>
                </c:otherwise>
            </c:choose>
        </section>
            <script data-campaign-draft-delete-script>
        (function () {
            var form = document.getElementById('campaign-draft-delete-form');
            if (!form) return;
            var button = document.querySelector('[form="campaign-draft-delete-form"]');
            form.addEventListener('submit', function (event) {
                if (form.dataset.submitting === 'true') {
                    event.preventDefault();
                    return;
                }
                if (!window.confirm('确认删除这个尚未执行的活动草稿？删除后无法恢复，客户和模板会保留。')) {
                    event.preventDefault();
                    return;
                }
                form.dataset.submitting = 'true';
                form.setAttribute('aria-busy', 'true');
                if (button) {
                    button.disabled = true;
                    button.innerHTML = '<i class="fa fa-spinner fa-spin" aria-hidden="true"></i><span>删除中…</span>';
                }
            });
        }());
        </script>
        <script src="${ctx}/shopify/js/campaign-channel-weights.js?v=20261105-range10"></script>
        <script src="${ctx}/shopify/js/campaign-search-picker.js?v=20261106-audience1"></script>
    </main>
</div>
<script src="${ctx}/shopify/js/campaign-audience-count.js?v=1"></script><script src="${ctx}/shopify/js/campaign-editor-audience.js?v=20261230-async"></script><script src="${ctx}/shopify/js/campaign-audience-search.js?v=20261107-template1"></script>
<script>
(function () {
    var campaignEditorForm = document.querySelector('[data-campaign-editor-form]');
    var campaignApprovalForm = document.getElementById('campaign-approval-form');
    var campaignApprovalSubmit = document.querySelector('[data-campaign-approval-submit]');
    var campaignEditorBaseline = null;
    function campaignEditorState() {
        if (!campaignEditorForm) return '';
        var values = [];
        new FormData(campaignEditorForm).forEach(function (value, name) {
            values.push([name, String(value)]);
        });
        return JSON.stringify(values);
    }
    function refreshCampaignApprovalState() {
        if (!campaignApprovalSubmit || campaignEditorBaseline === null) return;
        var dirty = campaignEditorState() !== campaignEditorBaseline;
        campaignApprovalSubmit.setAttribute('aria-disabled', dirty ? 'true' : 'false');
        campaignApprovalSubmit.title = dirty
            ? '活动内容已有修改，请先保存活动后再提交审批'
            : '将当前已保存版本提交审批';
    }
    if (campaignEditorForm) {
        campaignEditorForm.addEventListener('input', refreshCampaignApprovalState);
        campaignEditorForm.addEventListener('change', function () {
            window.setTimeout(refreshCampaignApprovalState, 0);
        });
    }
    if (campaignApprovalSubmit && campaignApprovalForm) {
        campaignApprovalSubmit.addEventListener('click', function () {
            if (campaignEditorBaseline === null || campaignEditorState() !== campaignEditorBaseline) {
                alert('活动内容已有修改，请先保存活动后再提交审批');
                return;
            }
            campaignApprovalSubmit.disabled = true;
            campaignApprovalSubmit.setAttribute('aria-busy', 'true');
            campaignApprovalForm.requestSubmit();
        });
    }
    var campaignTestHistoryRefresh = document.querySelector('[data-campaign-test-history-refresh]');
    var campaignTestHistoryContent = document.querySelector('[data-campaign-test-history-content]');
    var campaignTestHistoryStatus = document.querySelector('[data-campaign-test-history-refresh-status]');
    if (campaignTestHistoryRefresh && campaignTestHistoryContent && campaignTestHistoryStatus) {
        campaignTestHistoryRefresh.addEventListener('click', function () {
            campaignTestHistoryRefresh.disabled = true;
            campaignTestHistoryRefresh.setAttribute('aria-busy', 'true');
            campaignTestHistoryStatus.textContent = '正在刷新测试邮件状态…';
            fetch(window.location.href, { headers: { 'Accept': 'text/html' }, cache: 'no-store' })
                .then(function (response) {
                    if (!response.ok) throw new Error('HTTP ' + response.status);
                    return response.text();
                }).then(function (html) {
                    var documentCopy = new DOMParser().parseFromString(html, 'text/html');
                    var updated = documentCopy.querySelector('[data-campaign-test-history-content]');
                    if (!updated) throw new Error('测试邮件明细不存在');
                    campaignTestHistoryContent.innerHTML = updated.innerHTML;
                    campaignTestHistoryStatus.textContent = '测试邮件状态已更新';
                }).catch(function () {
                    campaignTestHistoryStatus.textContent = '刷新失败，请稍后重试';
                }).finally(function () {
                    campaignTestHistoryRefresh.disabled = false;
                    campaignTestHistoryRefresh.removeAttribute('aria-busy');
                });
        });
    }
    var shop = document.querySelector('[name="shop"]').value;
    var templateSelect = document.querySelector('[name="templateId"]');
    var variablesField = document.getElementById('campaign-variables');
    var variables = JSON.parse(variablesField.value || '{}');
    var campaignMessageInput = document.getElementById('campaign-message');
    campaignMessageInput.value = Object.prototype.hasOwnProperty.call(variables, 'campaignMessage')
        ? variables.campaignMessage : '';
    variables.campaignMessage = campaignMessageInput.value;
    campaignMessageInput.addEventListener('input', function () {
        variables.campaignMessage = campaignMessageInput.value;
        variablesField.value = JSON.stringify(variables);
    });
    var variableLabels = { campaignMessage: '活动文案', promoText: '促销文案' };
    var initialDiscount = '<c:out value="${editorCampaign.discountSourceId}"/>';
    function api(path, query) {
        return fetch('${ctx}' + path + '?' + new URLSearchParams(query).toString(),
            { headers: { 'Accept': 'application/json' } }).then(function (response) {
                if (!response.ok) throw new Error('数据加载失败');
                return response.json();
            });
    }
    function renderVariables(defaults) {
        var host = document.getElementById('campaign-custom-variables');
        host.innerHTML = '';
        Object.keys(defaults || {}).forEach(function (name) {
            if (name === 'campaignMessage') return;
            var label = document.createElement('label');
            var title = document.createElement('span'); title.textContent = variableLabels[name] || name;
            title.title = '{{' + name + '}}';
            var input = document.createElement('input'); input.maxLength = 500;
            input.value = Object.prototype.hasOwnProperty.call(variables, name) ? variables[name] : defaults[name];
            variables[name] = input.value;
            input.addEventListener('input', function () {
                variables[name] = input.value; variablesField.value = JSON.stringify(variables);
            });
            label.appendChild(title); label.appendChild(input); host.appendChild(label);
        });
        variables.campaignMessage = campaignMessageInput.value;
        variablesField.value = JSON.stringify(variables);
        if (!host.children.length) host.innerHTML = '<p class="field-note">当前模板没有需要人工填写的自定义变量。</p>';
    }
    var templateRequest = 0;
    function loadTemplateOptions(reset) {
        var request = ++templateRequest;
        if (window.CampaignDraftDispatch) window.CampaignDraftDispatch.setReady(false);
        return api('/campaigns/template-options', { shop: shop, templateId: templateSelect.value })
            .then(function (options) {
                if (request !== templateRequest) return;
                if (reset) variables = {};
                renderVariables(options.customVariables || {});
                return commerce.setProducts(options, reset);
            });
    }
    function prepareEditor(reset) {
        var options = loadTemplateOptions(reset);
        var request = templateRequest;
        Promise.all([discountsReady, options]).then(function () {
            if (request !== templateRequest) return;
            if (window.CampaignDraftDispatch) window.CampaignDraftDispatch.setReady(true);
            if (!reset) {
                campaignEditorBaseline = campaignEditorState();
                refreshCampaignApprovalState();
            }
        }).catch(function (error) {
            if (request === templateRequest) alert(error.message);
        });
    }
    templateSelect.addEventListener('change', function () { prepareEditor(true); });

    var commerce = createCampaignProductPicker(shop, api);
    var discountsReady = commerce.loadDiscounts(initialDiscount);
    prepareEditor(false);
})();
</script>
</body>
</html>
