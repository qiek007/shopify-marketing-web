<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ page language="java" pageEncoding="UTF-8" contentType="text/html; charset=UTF-8" %>
<c:if test="${param.view eq 'mobile-quota'}"><jsp:forward page="/WEB-INF/mobile/fragments/quota-results.jsp"/></c:if>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>我的店铺 - Shopify 邮件营销</title>
    <c:set var="ctx" value="${pageContext.request.contextPath}"/>
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui/css/H-ui.min.css">
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui.admin/css/H-ui.admin.css">
    <link rel="stylesheet" href="${ctx}/baseui/lib/font-awesome-4.7.0/css/font-awesome.min.css">
    <link rel="stylesheet" href="${ctx}${uiAssetBase}/css/dashboard.css?v=20261217-store-avatar-large">
</head>
<body class="shopify-console">
<%@ include file="fragments/header.jspf" %>
<div class="console-layout">
    <%@ include file="fragments/navigation.jspf" %>
    <main class="console-main">
        <%-- Console navigation replaces .console-main without copying the document head. --%>
    <link rel="stylesheet" href="${ctx}/shopify/css/store-domain-verification.css?v=20261028-dialog-layout">
    <link rel="stylesheet" href="${ctx}/shopify/css/store-transfer-confirmation.css?v=20261225-1">
    <style>.cell-note.store-sync-note { max-width:none; white-space:nowrap; margin:10px 18px 14px; overflow-x:auto; text-overflow:clip; }
    .store-sync-timing .cell-note { max-width:none; overflow-wrap:anywhere; }</style>
<style data-store-panel-fold-styles>
<%@ include file="/shopify/css/linked-stores.css" %>
.store-panel-details > summary { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; list-style:none; cursor:pointer; }
.store-panel-details > summary::-webkit-details-marker { display:none; }
.store-panel-details > summary:focus-visible { outline:2px solid var(--green,#16845a); outline-offset:-2px; }
.store-panel-details:not([open]) > summary, .store-quota-details > summary { border-bottom:0; }
.store-panel-details > summary .ga4-heading-actions { margin-left:auto; }
.store-panel-toggle { display:inline-flex; align-items:center; gap:8px; color:#526574; font-size:12px; font-weight:600; white-space:nowrap; }
.store-panel-toggle::before { content:"展开"; }
.store-panel-toggle i { font-size:11px; transition:transform 160ms ease; }
.store-panel-details[open] > summary .store-panel-toggle::before { content:"收起"; }
.store-panel-details[open] > summary .store-panel-toggle i { transform:rotate(180deg); }
.store-panel-content { min-width:0; }
</style>
        <section class="page-heading">
            <div><p class="eyebrow">我的店铺</p></div>
        </section>
        <c:if test="${not empty successMessage}"><div class="flash-message success"><i class="fa fa-check-circle"></i><c:out value="${successMessage}"/></div></c:if>
        <%@ include file="../shared/installed-transfer.jspf" %>
        <%@ include file="../shared/market-invitation.jspf" %>
        <c:if test="${not empty errorMessage}"><div class="flash-message danger"><i class="fa fa-exclamation-circle"></i><c:out value="${errorMessage}"/></div></c:if>
        <section class="content-section">
            <c:choose>
                <c:when test="${empty currentStore}">
                    <div class="empty-state"><i class="fa fa-chain-broken"></i><strong>尚未获得店铺授权</strong><span>请联系平台管理员完成店铺连接和成员授权。</span></div>
                </c:when>
                <c:otherwise>
                    <c:set var="auwStore" value="${sourceProfile.connectorKey eq 'AUW_V2'}"/>
                    <c:set var="lastStoreSync" value="${currentStore.lastSyncedAt}"/>
                    <c:if test="${auwStore}"><c:set var="lastStoreSync" value="${customSync.syncState eq 'COMPLETED' and not empty customSync.lastCompletedAt ? customSync.lastCompletedAt : customAutomation.lastSuccessAt}"/></c:if>
                    <c:if test="${not empty shoplineSync}"><c:set var="lastStoreSync" value="${shoplineSync.lastSyncedAt}"/></c:if>
                    <div class="table-wrap"><table class="status-table wide-table"><thead><tr><th>${sourceFilter.multiple ? '营销店铺与来源网店' : '店铺'}</th><th>连接</th><th>商品</th><th>客户</th><th>订单</th><th>${sourceFilter.multiple ? '安装 / 接入时间' : '安装时间'}</th><th>最近同步</th></tr></thead><tbody><tr>
                        <td>
                            <c:set var="storeCardName" value="${selectedShopDisplayName}"/>
                            <c:if test="${empty storeCardName or storeCardName eq currentStore.shopDomain}">
                                <c:forEach items="${accessibleShops}" var="identityShop">
                                    <c:if test="${identityShop.shopDomain eq selectedShop and not empty identityShop.displayName}">
                                        <c:set var="storeCardName" value="${identityShop.displayName}"/>
                                    </c:if>
                                </c:forEach>
                            </c:if>
                            <c:set var="storeCardLabel" value="${empty storeCardName ? currentStore.shopDomain : storeCardName.trim()}"/>
                            <c:set var="storeNameSymbols">[^\p{L}\p{N}]</c:set>
                            <c:set var="storeCardInitials" value="${storeCardLabel.replaceAll(storeNameSymbols, '').replaceFirst('^(.{2}).+$', '$1')}"/>
                            <div class="store-identity">
                                <span class="store-avatar" aria-hidden="true"><c:out value="${empty storeCardInitials ? '店' : storeCardInitials}"/></span>
                                <div>
                                    <strong><c:out value="${empty storeCardLabel ? currentStore.shopDomain : storeCardLabel}"/></strong>
                                    <c:if test="${not empty storeCardLabel and storeCardLabel ne currentStore.shopDomain}"><span class="cell-note"><c:out value="${currentStore.shopDomain}"/></span></c:if>
                                    <c:choose>
                                        <c:when test="${sourceFilter.multiple}">
                                            <span class="store-main-label"><c:out value="${sourceFilter.primaryLabel}" default="主连接"/></span>
                                            <span class="cell-note"><c:out value="${empty shoplineSync ? sourceProfile.connectorLabel : 'Shopline 连接器'}" default="未确认"/></span>
                                        </c:when>
                                        <c:otherwise>
                                    <span class="cell-note">来源类型：<c:out value="${empty shoplineSync ? sourceProfile.sourceLabel : 'SHOPLINE'}" default="暂不可用"/> · 连接器：<c:out value="${empty shoplineSync ? sourceProfile.connectorLabel : 'SHOPLINE 连接器'}" default="未确认"/></span>
                                        </c:otherwise>
                                    </c:choose>
                                </div>
                            </div>
                        </td>
                        <td><span class="status-pill"><c:out value="${empty shoplineSync ? currentStore.status : shoplineSync.statusLabel}"/></span><c:if test="${not empty shoplineSync.grantedScopes}"><span class="cell-note"><c:out value="${shoplineSync.grantedScopes}"/></span></c:if></td>
                        <c:choose><c:when test="${not empty shoplineSync}">
                            <td><span class="sync-state"><c:out value="${shoplineSync.productsStatus}"/><c:if test="${shoplineSync.productsCountAvailable}"> · <c:out value="${shoplineSync.products}"/></c:if></span></td>
                            <td><span class="sync-state"><c:out value="${shoplineSync.customersStatus}"/><c:if test="${shoplineSync.customersCountAvailable}"> · <c:out value="${shoplineSync.customers}"/></c:if></span></td>
                            <td><span class="sync-state"><c:out value="${shoplineSync.ordersStatus}"/><c:if test="${shoplineSync.ordersCountAvailable}"> · <c:out value="${shoplineSync.orders}"/></c:if></span></td>
                        </c:when><c:when test="${auwStore}">
                            <c:forTokens items="PRODUCT,CUSTOMER,ORDER" delims="," var="type">
                                <c:set var="resourceState" value=""/>
                                <c:forEach items="${customSync.resources}" var="resource"><c:if test="${resource.resource eq type}"><c:set var="resourceState" value="${resource.status}"/></c:if></c:forEach>
                                <td><span class="sync-state"><c:choose>
                                    <c:when test="${not customSync.available}">状态暂不可用</c:when>
                                    <c:when test="${resourceState eq 'FAILED' or resourceState eq 'DEGRADED'}">同步异常</c:when>
                                    <c:when test="${resourceState eq 'ACTIVE' or resourceState eq 'RUNNING'}">同步中</c:when>
                                    <c:when test="${resourceState eq 'COMPLETED' or resourceState eq 'READY' or customAutomation.baselineReady}">已同步</c:when>
                                    <c:otherwise>尚未完成首次同步</c:otherwise>
                                </c:choose></span></td>
                            </c:forTokens>
                        </c:when><c:otherwise>
                            <td><span class="sync-state"><c:out value="${currentStore.productsStatus}" default="未同步"/></span></td>
                            <td><span class="sync-state"><c:out value="${currentStore.customersStatus}" default="未同步"/></span></td>
                            <td><span class="sync-state"><c:out value="${currentStore.ordersStatus}" default="未同步"/></span></td>
                        </c:otherwise></c:choose>
                        <c:set var="storeInstalledAt" value="${empty shoplineSync ? currentStore.installedAt : shoplineSync.authorizedAt}"/>
                        <td><time data-browser-time="<c:out value='${storeInstalledAt}'/>" datetime="<c:out value='${storeInstalledAt}'/>"><c:out value="${storeInstalledAt}" default="-"/></time></td>
                        <td><div class="store-sync-cell">
                            <div class="store-sync-timing"><time data-browser-time="<c:out value='${lastStoreSync}'/>" datetime="<c:out value='${lastStoreSync}'/>"><c:out value="${lastStoreSync}" default="${auwStore and not customSync.available ? '状态暂不可用' : '尚未同步'}"/></time>
                                <c:if test="${auwStore and customAutomation.available and customAutomation.featureEnabled}"><span class="cell-note"><c:choose><c:when test="${customAutomation.awaitingBaseline}">自动增量已配置，等待首次同步完成。</c:when><c:when test="${customAutomation.pollEnabled}">自动增量同步已开启，每 <c:out value="${customAutomation.pollIntervalSeconds}"/> 秒查询一次。</c:when><c:otherwise>自动增量同步未开启。</c:otherwise></c:choose></span></c:if>
                            </div>
                            <c:if test="${canConfigureSender and (shopifyStore or manualConnectorSync.supported)}">
                                <form method="post" action="${ctx}/stores/sync"
                                      onsubmit="var button=this.querySelector('button');button.disabled=true;button.querySelector('span').textContent='同步中';">
                                    <input type="hidden" name="shop" value="<c:out value='${selectedShop}'/>">
                                    <c:if test="${not shopifyStore}">
                                        <input type="hidden" name="_connectorSyncCsrf" value="<c:out value='${connectorSyncCsrf}'/>">
                                    </c:if>
                                    <button class="action-button" type="submit" ${not shopifyStore and not manualConnectorSync.ready ? 'disabled="disabled"' : ''}>
                                        <i class="fa fa-refresh" aria-hidden="true"></i><span>${sourceFilter.multiple ? '同步主网店' : '立即同步'}</span>
                                    </button>
                                </form>
                                <c:if test="${not shopifyStore and not manualConnectorSync.ready}">
                                    <span class="cell-note"><c:out value="${manualConnectorSync.reason}"/></span>
                                </c:if>
                            </c:if>
                            <c:if test="${empty manualConnectorSync and auwStore and customSync.canStartIncremental}">
                                <form method="post" action="${ctx}/stores/custom-connection/sync-incremental"
                                      onsubmit="var b=this.querySelector('button');b.disabled=true;b.innerHTML='<i class=&quot;fa fa-spinner fa-spin&quot;></i><span>提交中</span>';">
                                    <input type="hidden" name="shop" value="<c:out value='${selectedShop}'/>">
                                    <input type="hidden" name="expectedVersion" value="<c:out value='${customSync.configVersion}'/>">
                                    <input type="hidden" name="expectedBatchId" value="<c:out value='${customSync.batchId}'/>">
                                    <input type="hidden" name="_connectionCsrf" value="<c:out value='${customConnectionCsrf}'/>">
                                    <button class="action-button" type="submit"><i class="fa fa-refresh"></i><span>${sourceFilter.multiple ? '同步主网店' : '立即同步'}</span></button>
                                </form>
                            </c:if>
                            <c:if test="${auwStore and customSync.syncState eq 'ACTIVE'}"><span class="cell-note" role="status">同步中</span></c:if>
                        </div></td>
                    </tr>
                    <%@ include file="../shared/store-sources-status.jspf" %>
                    </tbody>
                    <c:if test="${sourceFilter.multiple or (shopifyStore and currentStore.status eq 'ACTIVE')}">
                        <tfoot><tr><td colspan="7" class="store-sync-note">
                            <c:choose>
                                <c:when test="${sourceFilter.multiple}">
                                    <c:if test="${shopifyStore and currentStore.status eq 'ACTIVE'}">主网店距上次成功同步满 24 小时后自动同步。</c:if>
                                    新增网店独立同步，商品、客户和订单显示整轮同步状态。同步按钮仅操作所在行的网店。
                                </c:when>
                                <c:otherwise>每日自动同步（距上次成功同步满 24 小时），无需保持页面打开；也可点击“立即同步”提前执行。</c:otherwise>
                            </c:choose>
                        </td></tr></tfoot>
                    </c:if>
                    </table></div>
                    <c:if test="${not empty shoplineSync and (shoplineSync.automaticSync or not empty shoplineSync.sourceWatermark or not empty shoplineSync.syncStatus)}">
                        <p class="cell-note store-sync-note">
                            <c:if test="${shoplineSync.authorizationStatus eq 'AUTHORIZED' and shoplineSync.automaticSync}">SHOPLINE 自动同步已配置，无需保持页面打开。</c:if>
                            <c:if test="${not empty shoplineSync.syncStatus}"><c:out value="${shoplineSync.syncStatus}"/>。</c:if>
                            <c:if test="${not empty shoplineSync.pixelSetupStatus}">Pixel <c:out value="${shoplineSync.pixelSetupStatus}"/>。</c:if>
                            <c:if test="${not empty shoplineSync.webhooksReady}">已配置 <c:out value="${shoplineSync.webhooksReady}"/> 项 Webhook。<c:if test="${shoplineSync.provisionRetrying}">部分配置正在重试。</c:if></c:if>
                            <c:if test="${not empty shoplineSync.sourceWatermark}">增量数据截至 <time data-browser-time="<c:out value='${shoplineSync.sourceWatermark}'/>" datetime="<c:out value='${shoplineSync.sourceWatermark}'/>"><c:out value="${shoplineSync.sourceWatermark}"/></time>。</c:if>
                        </p>
                    </c:if>
                    <c:if test="${not shopifyStore}"><%@ include file="fragments/store-connection-readonly.jspf" %></c:if>
                    <c:if test="${not empty currentStore.lastError}"><div class="system-notice danger" role="alert"><i class="fa fa-exclamation-circle"></i><div><strong>最近同步异常</strong><span><c:out value="${currentStore.lastError}"/></span></div></div></c:if>
                </c:otherwise>
            </c:choose>
        </section>
        <c:if test="${not empty selectedShop}">
            <c:url var="quotaHistoryUrl" value="/stores/quota/history"><c:param name="shop" value="${selectedShop}"/></c:url>
            <section class="content-section spaced-section store-overview-panel store-quota-section">
<details class="store-panel-details store-quota-details" data-store-panel="quota">
                <summary class="store-panel-heading" id="store-quota-summary">
                    <div class="store-panel-title">
                        <span class="store-panel-icon"><i class="fa fa-pie-chart" aria-hidden="true"></i></span>
                        <div><h2>邮件发送额度</h2><p>发送前预扣，按既有发送计费口径核销；到期回收和释放均留有记录</p></div>
                    </div>
                    <div class="store-panel-actions">
                        <c:choose><c:when test="${storeEmailQuotaAvailable}"><span class="store-panel-badge${storeEmailQuota.availableCount gt 0 ? '' : ' pending'}"><i class="fa fa-envelope-o" aria-hidden="true"></i>可用 <c:out value="${storeEmailQuota.availableCount}"/> 条</span></c:when><c:otherwise><span class="store-panel-badge pending"><i class="fa fa-info-circle" aria-hidden="true"></i>暂不可读</span></c:otherwise></c:choose>
                        <c:if test="${storeEmailQuota.expiryEnabled}"><c:url var="quotaLotsUrl" value="/stores/quota/lots"><c:param name="shop" value="${selectedShop}"/></c:url><a class="primary-button" href="${quotaLotsUrl}"><i class="fa fa-calendar" aria-hidden="true"></i><span>查看期限批次</span></a></c:if>
                        <a class="primary-button" href="${quotaHistoryUrl}"><i class="fa fa-history" aria-hidden="true"></i><span>查看变更记录</span></a>
                        <span class="store-panel-toggle" aria-hidden="true"><i class="fa fa-chevron-down"></i></span>
                    </div>
                </summary>
<div class="store-panel-content">
                <c:choose><c:when test="${!storeEmailQuotaAvailable}"><div class="empty-state compact"><i class="fa fa-clock-o"></i><strong>暂时无法读取邮件额度</strong><span>请稍后刷新页面，其他店铺功能不受影响。</span></div></c:when><c:otherwise>
                    <div class="store-quota-grid" aria-label="邮件发送额度概览">
                        <article class="store-quota-metric available"><span>可发送数量</span><strong><c:out value="${storeEmailQuota.availableCount}"/></strong><small>可用于营销活动、自动营销和事务邮件</small></article>
                        <article class="store-quota-metric balance"><span>额度总量</span><strong><c:out value="${storeEmailQuota.balanceCount}"/></strong><small>当前剩余余额，含预扣和待核销占用</small></article>
                        <article class="store-quota-metric reserved"><span>发送占用</span><strong><c:out value="${storeEmailQuota.reservedCount}"/></strong><small>已进入发送流程、尚未完成核销</small></article>
                        <article class="store-quota-metric consumed"><span>累计已核销</span><strong><c:out value="${storeEmailQuota.consumedCount}"/></strong><small>活动按提交量、自动营销按通道接受量核销</small></article>
                        <c:if test="${storeEmailQuota.expiryEnabled}"><article class="store-quota-metric reserved"><span>未提交预扣</span><strong><c:out value="${storeEmailQuota.unsubmittedReservedCount}"/></strong><small>尚未提交，不能延长原额度有效期</small></article><article class="store-quota-metric balance"><span>已提交待核销</span><strong><c:out value="${storeEmailQuota.pendingCount}"/></strong><small>沿用提交时的原额度批次</small></article><article class="store-quota-metric consumed"><span>累计到期回收</span><strong><c:out value="${storeEmailQuota.expiredCount}"/></strong><small>包含到期回收及过期预扣释放</small></article><article class="store-quota-metric reserved"><span>已过期待回收</span><strong><c:out value="${storeEmailQuota.pendingExpiryCount}"/></strong><small>已经失效，等待后台逐笔记账回收</small></article></c:if>
                    </div>
                </c:otherwise></c:choose>
            </div>
</details>
</section>
            <%@ include file="/WEB-INF/shared/store-sms-account.jspf" %>
            <c:url var="transactionalEmailUrl" value="/stores/transactional-email"><c:param name="shop" value="${selectedShop}"/></c:url>
            <section class="content-section spaced-section store-overview-panel store-transactional-section" aria-labelledby="store-transactional-heading">
                <div class="store-panel-heading">
                    <div class="store-panel-title">
                        <span class="store-panel-icon"><i class="fa fa-envelope-o" aria-hidden="true"></i></span>
                        <div><h2 id="store-transactional-heading">事务邮件</h2><p>配置邮箱验证码和验证链接邮件，查看发送记录、送达状态与用量。</p></div>
                    </div>
                    <a class="primary-button" data-transactional-email-entry href="<c:out value='${transactionalEmailUrl}'/>"><i class="fa fa-envelope-o" aria-hidden="true"></i><span>事务邮件设置与用量</span><i class="fa fa-angle-right" aria-hidden="true"></i></a>
                </div>
            </section>
        </c:if>
        <c:if test="${not empty selectedShop}">
            <section class="content-section spaced-section store-overview-panel">
                <details class="store-sender-details">
                <summary class="store-panel-heading">
                    <div class="store-panel-title">
                        <span class="store-panel-icon"><i class="fa fa-paper-plane-o" aria-hidden="true"></i></span>
                        <div><h2>店铺发件设置</h2><p>每个邮件通道独立使用当前店铺自己的发件域、发件邮箱和回复邮箱</p></div>
                    </div>
                    <div class="store-panel-actions">
                        <span class="store-panel-badge${empty emailProviders ? ' pending' : ''}"><i class="fa ${empty emailProviders ? 'fa-info-circle' : 'fa-check-circle'}" aria-hidden="true"></i>已启用 <c:out value="${emailProviders.size()}"/> 个通道</span>
                        <span class="store-sender-toggle" aria-hidden="true"><i class="fa fa-chevron-down"></i></span>
                    </div>
                </summary>
                <div class="sender-profile-grid">
                    <c:if test="${empty emailProviders}"><div class="empty-state compact sender-profile-empty"><i class="fa fa-envelope-o"></i><strong>当前店铺尚未启用邮件通道</strong><span>请联系平台管理员为该店铺授权邮件通道后再配置发件信息。</span></div></c:if>
                    <c:forEach items="${emailProviders}" var="providerOption"><c:set var="provider" value="${providerOption.provider}"/>
                        <c:remove var="channelSetting"/>
                        <c:forEach items="${senderSettings}" var="setting"><c:if test="${setting.provider eq provider}"><c:set var="channelSetting" value="${setting}"/></c:if></c:forEach>
                        <article class="sender-profile" data-sender-provider="${provider}">
                            <div class="sender-profile-heading"><div><span>邮件通道</span><strong><c:out value="${providerOption.displayAlias}"/></strong></div><span class="status-pill ${empty channelSetting ? 'neutral' : ''}">${empty channelSetting ? '待配置' : '已配置'}</span></div>
                            <c:choose><c:when test="${canConfigureSender}">
                                <form class="workspace-form" method="post" action="${ctx}/stores/sender-settings" data-sender-settings-form>
                                    <input type="hidden" name="shop" value="${selectedShop}"><input type="hidden" name="provider" value="${provider}">
                                    <div class="form-grid"><label><span>发件域（由平台管理员配置）</span><input value="<c:out value='${channelSetting.sendingDomain}'/>" placeholder="尚未配置" data-sending-domain readonly></label><label><span>发件名称</span><input name="fromName" value="<c:out value='${channelSetting.fromName}'/>" placeholder="品牌名称" required></label></div>
                                    <div class="form-grid"><label><span>发件邮箱</span><input name="fromEmail" type="email" data-from-email value="<c:out value='${channelSetting.fromEmail}'/>" placeholder="marketing@example.com" required></label><label><span>回复邮箱</span><input name="replyToEmail" type="email" value="<c:out value='${channelSetting.replyToEmail}'/>" placeholder="support@example.com" required></label></div>
                                    <div class="form-actions"><button class="action-button" type="button" data-store-domain-open ${empty channelSetting.sendingDomain ? 'disabled' : ''}><i class="fa fa-check-circle-o" aria-hidden="true"></i><span>发件域验证</span></button><button class="primary-button" type="submit"><i class="fa fa-save"></i><span>保存 <c:out value="${providerOption.displayAlias}"/> 设置</span></button></div>
                                    <%@ include file="fragments/sender-domain-verification.jspf" %>
                                </form>
                            </c:when><c:when test="${not empty channelSetting}">
                                <div class="detail-grid"><div><span>发件域</span><strong><c:out value="${channelSetting.sendingDomain}"/></strong></div><div><span>发件身份</span><strong><c:out value="${channelSetting.fromHeader}"/></strong></div><div><span>回复邮箱</span><strong><c:out value="${channelSetting.replyToEmail}"/></strong></div></div>
                            </c:when><c:otherwise><div class="empty-state compact"><i class="fa fa-envelope-o"></i><strong>尚未配置</strong><span>请联系店铺 Owner 或 Admin 完成该通道设置。</span></div></c:otherwise></c:choose>
                        </article>
                    </c:forEach>
                </div>
                </details>
            </section>
            <c:if test="${shopifyStore or not empty shoplineSync or auwStore or sourceFilter.multiple}">
                <c:url var="pixelStatusUrl" value="/stores/web-pixel/status"><c:param name="shop" value="${selectedShop}"/></c:url>
                <c:url var="reauthorizeUrl" value="/shopify/install"><c:param name="shop" value="${selectedShop}"/></c:url>
                <section class="content-section spaced-section store-overview-panel"
                         ${shopifyStore ? 'data-store-pixel-status' : ''}
                         data-status-url="${pixelStatusUrl}" data-can-configure="${canConfigureSender}"
                         data-can-reauthorize="${canManageStoreLifecycle}">
                    <%@ include file="../shared/store-live-panel.jspf" %>
                </section>
            </c:if>
            <c:if test="${canConfigureStore}">
                <c:choose>
                    <c:when test="${not empty ga4Stores}"><%@ include file="../shared/ga4-storefronts.jspf" %></c:when>
                    <c:otherwise><%@ include file="fragments/store-ga4-connection.jspf" %></c:otherwise>
                </c:choose>
            </c:if>
            <section class="content-section spaced-section store-overview-panel">
                <details class="store-member-details" data-management-department-bound="${managementDepartmentBound}">
                <summary class="store-panel-heading">
                    <div class="store-panel-title">
                        <span class="store-panel-icon"><i class="fa fa-users" aria-hidden="true"></i></span>
                        <div><h2>店铺成员</h2><p><c:out value="${selectedShop}"/> · 管理机构 <c:out value="${managementDepartmentName}" default="未绑定"/> · 我的角色 <span class="shop-role"><c:out value="${currentShopRole}"/></span></p></div>
                    </div>
                    <div class="store-panel-actions">
                        <span class="store-panel-badge${shopMembersUnbound ? ' pending' : ''}"><i class="fa ${shopMembersUnbound ? 'fa-info-circle' : 'fa-user'}" aria-hidden="true"></i><c:choose><c:when test="${shopMembersUnbound}">待绑定管理域</c:when><c:otherwise><c:out value="${shopUsers.size()}"/> 人</c:otherwise></c:choose></span>
                        <span class="store-member-toggle" aria-hidden="true"><i class="fa fa-chevron-down"></i></span>
                    </div>
                </summary>
                <c:if test="${canManageAccess}">
                    <c:choose><c:when test="${not managementDepartmentBound}"><div class="system-notice"><i class="fa fa-sitemap"></i><div><strong>尚未绑定管理机构</strong><p>请联系平台管理员绑定管理机构后再添加成员。</p></div></div></c:when><c:otherwise>
                    <form class="workspace-form store-member-grant-form" method="post" action="${ctx}/stores/members/grant" data-store-member-grant>
                        <input type="hidden" name="shop" value="${selectedShop}">
                        <input type="hidden" name="targetUserId" data-center-user-id required>
                        <input type="hidden" name="targetUserName" data-center-user-name>
                        <div class="form-grid store-member-grant-grid">
                            <div class="store-member-picker-field"><span>中心组织成员</span><button class="secondary-button" type="button" data-center-user-picker><i class="fa fa-sitemap"></i><span>从组织机构选择</span></button><small data-center-user-selection>尚未选择成员</small></div>
                            <label><span>店铺角色</span><select name="role" required><c:if test="${canManageOwners}"><option value="OWNER">OWNER</option></c:if><option value="ADMIN">ADMIN</option><option value="MARKETER" selected>MARKETER</option><option value="ANALYST">ANALYST</option></select></label>
                            <div class="form-actions"><button class="primary-button" type="submit"><i class="fa fa-user-plus"></i><span>添加成员</span></button></div>
                        </div>
                    </form>
                    </c:otherwise></c:choose>
                </c:if>
                <c:choose><c:when test="${shopMembersUnbound}"><div class="system-notice" role="status"><i class="fa fa-sitemap" aria-hidden="true"></i><div><strong>店铺尚未绑定管理域</strong><p>店铺已接入，请联系平台管理员完成管理域绑定后再查看或管理成员。</p></div></div></c:when><c:when test="${empty shopUsers}"><div class="empty-state"><i class="fa fa-users"></i><strong>暂无成员信息</strong><span>请由 Owner 或 Admin 添加店铺成员。</span></div></c:when><c:otherwise>
                    <div class="table-wrap"><table class="status-table"><thead><tr><th>用户</th><th>中心用户 ID</th><th>角色</th><th>授权时间</th><c:if test="${canManageAccess}"><th>操作</th></c:if></tr></thead><tbody>
                    <c:forEach items="${shopUsers}" var="member"><tr><td><strong><c:out value="${member.platformUserName}" default="未设置名称"/></strong></td><td><c:out value="${member.platformUserId}"/></td><td><span class="status-pill neutral"><c:out value="${member.role}"/></span></td><td><time data-browser-time="<c:out value='${member.grantedAt}'/>" datetime="<c:out value='${member.grantedAt}'/>"><c:out value="${member.grantedAt}"/></time></td><c:if test="${canManageAccess}"><td><c:choose><c:when test="${member.platformUserId eq logineduser.id}"><span class="cell-note">当前用户</span></c:when><c:when test="${member.role eq 'OWNER' and not canManageOwners}"><span class="cell-note">仅 OWNER 可管理</span></c:when><c:otherwise><div class="table-actions"><button class="action-button" type="button" data-member-role-open data-user-id="<c:out value='${member.platformUserId}'/>" data-user-name="<c:out value='${member.platformUserName}'/>" data-role="<c:out value='${member.role}'/>"><i class="fa fa-pencil"></i><span>修改角色</span></button><form method="post" action="${ctx}/stores/members/revoke" onsubmit="return confirm('确认移除该店铺成员？')"><input type="hidden" name="shop" value="${selectedShop}"><input type="hidden" name="targetUserId" value="${member.platformUserId}"><button class="action-button danger-action" type="submit"><i class="fa fa-user-times"></i><span>移除成员</span></button></form></div></c:otherwise></c:choose></td></c:if></tr></c:forEach>
                    </tbody></table></div>
                </c:otherwise></c:choose>
                </details>
            </section>
            <c:url var="centerUserPickerUrl" value="/org/selectorgs"><c:param name="type" value="s"/><c:param name="appid" value="${logineduser.applicationid}"/><c:param name="department" value="${managementDepartmentId}"/><c:param name="sysgroup" value="0"/><c:param name="aclgroup" value="0"/></c:url>
            <span hidden data-center-user-picker-config data-url="<c:out value='${centerUserPickerUrl}'/>"></span>
            <dialog id="store-member-role-dialog" class="campaign-send-dialog store-member-role-dialog" aria-labelledby="store-member-role-title">
                <div class="campaign-send-dialog-icon"><i class="fa fa-user"></i></div>
                <div><h2 id="store-member-role-title">修改成员角色</h2><p>为 <strong data-member-role-user-name></strong> 选择新的店铺角色。</p></div>
                <form method="post" action="${ctx}/stores/members/grant" data-member-role-form>
                    <input type="hidden" name="shop" value="${selectedShop}">
                    <input type="hidden" name="targetUserId" data-member-role-user-id>
                    <input type="hidden" name="targetUserName" data-member-role-user-name-input>
                    <label><span>店铺角色</span><select name="role" required data-member-role-select><c:if test="${canManageOwners}"><option value="OWNER">OWNER</option></c:if><option value="ADMIN">ADMIN</option><option value="MARKETER">MARKETER</option><option value="ANALYST">ANALYST</option></select></label>
                    <div class="campaign-send-dialog-actions"><button class="action-button" type="button" data-member-role-close>取消</button><button class="primary-button" type="submit" data-member-role-confirm><i class="fa fa-check"></i><span>确定</span></button></div>
                </form>
            </dialog>
        </c:if>
<script src="${ctx}/baseui/lib/jquery/3.6.1/jquery.min.js"></script>
<script src="${ctx}/baseui/lib/layer/2.4/layer.js"></script>
<script src="${ctx}/shopify/js/store-members.js?v=20261001-role-dialog"></script>
<script src="${ctx}/shopify/js/store-domain-verification.js?v=20261027-domain-registration" defer></script>
<script>
    (function () {
        var panel = document.querySelector('[data-store-pixel-status]');
        if (!panel) return;
        var state = panel.querySelector('[data-pixel-state]');
        var notice = panel.querySelector('[data-pixel-notice]');
        var icon = panel.querySelector('[data-pixel-icon]');
        var message = panel.querySelector('[data-pixel-message]');
        var pixelId = panel.querySelector('[data-pixel-id]');
        var actions = panel.querySelector('[data-pixel-actions]');
        var reauthorize = panel.querySelector('[data-pixel-reauthorize]');
        var enable = panel.querySelector('[data-pixel-enable]');
        var submitLabel = panel.querySelector('[data-pixel-submit-label]');
        var canReauthorize = panel.dataset.canReauthorize === 'true';
        var pixelStatusCacheTtlMs = 60 * 60 * 1000;
        var pixelStatusCacheKey = 'shopify-web-pixel-status:' + panel.dataset.statusUrl;

        function readPixelStatusCache() {
            try {
                var raw = window.localStorage.getItem(pixelStatusCacheKey);
                if (!raw) return null;
                var entry = JSON.parse(raw);
                if (!entry || typeof entry.savedAt !== 'number'
                        || Date.now() - entry.savedAt > pixelStatusCacheTtlMs
                        || !entry.status) {
                    window.localStorage.removeItem(pixelStatusCacheKey);
                    return null;
                }
                return entry.status;
            } catch (ignored) {
                return null;
            }
        }

        function writePixelStatusCache(result) {
            if (!result || !result.state || result.state === 'UNAVAILABLE') return;
            try {
                window.localStorage.setItem(pixelStatusCacheKey, JSON.stringify({
                    savedAt: Date.now(),
                    status: {
                        state: result.state,
                        message: result.message || '',
                        pixelId: result.pixelId || ''
                    }
                }));
            } catch (ignored) {
                // Storage can be unavailable in private or restricted browser contexts.
            }
        }

        function clearPixelStatusCache() {
            try {
                window.localStorage.removeItem(pixelStatusCacheKey);
            } catch (ignored) {
                // A storage failure must not block enabling or reauthorizing the pixel.
            }
        }

        function renderPixelBadge(current) {
            var labels = {
                ENABLED: '${primaryPaused ? "采集已停用" : "采集已开启"}', PENDING: '等待自动配置', RETRYING: '等待自动重试',
                DISABLED: '未配置', REAUTHORIZATION_REQUIRED: '需要重新授权', UNAVAILABLE: '状态暂不可用'
            };
            var enabled = current === 'ENABLED' && ${primaryPaused ? 'false' : 'true'};
            state.classList.toggle('pending', !enabled);
            state.querySelector('i').className = enabled ? 'fa fa-check-circle' : 'fa fa-info-circle';
            state.querySelector('span').textContent = labels[current] || labels.UNAVAILABLE;
        }

        function renderPixelStatus(result) {
            var current = result.state || 'UNAVAILABLE';
            renderPixelBadge(current);
            var trigger = panel.querySelector('[data-primary-trigger]');
            if (trigger && ${liveControlsAvailable and liveWorkflowEnabled and not primaryPaused ? 'true' : 'false'}) {
                trigger.textContent = current === 'ENABLED' ? '实时触发已开启' : '请核对平台像素配置';
            }
            notice.classList.toggle('danger', current === 'UNAVAILABLE');
            icon.className = current === 'ENABLED' ? 'fa fa-line-chart' : 'fa fa-info-circle';
            message.textContent = current === 'ENABLED' && result.pixelId ? '像素 ID' : (result.message || '客户行为采集状态暂不可用');
            pixelId.textContent = result.pixelId || '';
            pixelId.hidden = !result.pixelId;
            if (panel.dataset.canConfigure === 'true') {
                actions.hidden = false;
                reauthorize.hidden = !canReauthorize || current !== 'REAUTHORIZATION_REQUIRED';
                enable.hidden = current === 'REAUTHORIZATION_REQUIRED';
                if (submitLabel) submitLabel.textContent = current === 'ENABLED'
                        ? '更新采集配置' : '${sourceFilter.multiple ? "启用主网店采集" : "启用客户行为采集"}';
            }
        }

        function renderPixelStatusUnavailable() {
            renderPixelBadge('UNAVAILABLE');
            message.textContent = '客户行为采集状态读取失败，请稍后刷新';
            notice.classList.add('danger');
            icon.className = 'fa fa-exclamation-circle';
        }

        var cachedStatus = readPixelStatusCache();
        if (cachedStatus) renderPixelStatus(cachedStatus);
        if (enable) enable.addEventListener('submit', clearPixelStatusCache);
        if (reauthorize) reauthorize.addEventListener('click', clearPixelStatusCache);

        fetch(panel.dataset.statusUrl, {
            credentials: 'same-origin', cache: 'no-store',
            headers: { Accept: 'application/json' }
        }).then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
        }).then(function (result) {
            writePixelStatusCache(result);
            renderPixelStatus(result);
        }).catch(function () {
            if (!cachedStatus) renderPixelStatusUnavailable();
        });
    }());
</script>
<script>
(function () {
    document.querySelectorAll('[data-sender-settings-form]').forEach(function (form) {
        var domainInput = form.querySelector('[data-sending-domain]');
        var emailInput = form.querySelector('[data-from-email]');
        if (!domainInput || !emailInput) return;

        function validateSenderDomain() {
            var sendingDomain = String(domainInput.value || '').trim().toLowerCase();
            var email = String(emailInput.value || '').trim().toLowerCase();
            var at = email.lastIndexOf('@');
            var emailDomain = at >= 0 ? email.slice(at + 1) : '';
            var message = '';
            if (!sendingDomain) {
                message = '当前通道尚未配置发件域，请联系平台管理员';
            } else if (email && emailDomain !== sendingDomain) {
                message = '发件邮箱必须使用当前通道的发件域 @' + sendingDomain;
            }
            emailInput.setCustomValidity(message);
            return !message;
        }

        emailInput.addEventListener('input', validateSenderDomain);
        form.addEventListener('submit', function (event) {
            if (validateSenderDomain()) return;
            event.preventDefault();
            emailInput.reportValidity();
            emailInput.focus();
        });
    });
}());
</script>
    </main>
</div>
</body></html>
