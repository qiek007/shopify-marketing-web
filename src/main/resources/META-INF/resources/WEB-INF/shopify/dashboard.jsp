<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ page language="java" pageEncoding="UTF-8" contentType="text/html; charset=UTF-8" %>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Shopify 邮件营销</title>
    <c:set var="ctx" value="${pageContext.request.contextPath}"/>
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui/css/H-ui.min.css">
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui.admin/css/H-ui.admin.css">
    <link rel="stylesheet" href="${ctx}/baseui/lib/font-awesome-4.7.0/css/font-awesome.min.css">
    <link rel="stylesheet" href="${ctx}${uiAssetBase}/css/dashboard.css?v=20260927-dashboard-heading">
</head>
<body class="shopify-console">
<%@ include file="fragments/header.jspf" %>

<div class="console-layout">
    <%@ include file="fragments/navigation.jspf" %>

    <main class="console-main">
        <link rel="stylesheet" href="${ctx}${uiAssetBase}/css/dashboard-trend.css?v=20260927-trend-details&amp;r=20261204-send-delivery">
        <section class="page-heading dashboard-page-heading">
            <p class="eyebrow">数据总览</p>
            <h1><c:if test="${not empty selectedShopDisplayName}"><c:out value="${selectedShopDisplayName}"/></c:if></h1>
            <p class="dashboard-page-subtitle"><c:choose><c:when test="${not empty selectedShop}"><c:out value="${selectedShop}"/></c:when><c:otherwise>请先连接店铺或获取店铺授权</c:otherwise></c:choose></p>
        </section>

        <c:if test="${not empty shoplineSync}">
            <p class="dashboard-page-subtitle">SHOPLINE 同步数据 · <c:out value="${shoplineSync.statusLabel}"/>
                <c:if test="${not empty shoplineSync.sourceWatermark}"> · 增量数据截至 <time data-browser-time="<c:out value='${shoplineSync.sourceWatermark}'/>" datetime="<c:out value='${shoplineSync.sourceWatermark}'/>" ><c:out value="${shoplineSync.sourceWatermark}"/></time></c:if>
            </p>
        </c:if>

        <c:choose>
            <c:when test="${!overview.available}">
                <section class="system-notice danger" role="alert">
                    <i class="fa fa-exclamation-circle" aria-hidden="true"></i>
                    <div><strong>数据暂不可用</strong><span>请检查数据库迁移和服务连接状态。</span></div>
                </section>

            </c:when>
            <c:otherwise>
                <c:if test="${not empty sourceFilter.choices}">
                    <form class="storefront-bar" action="${ctx}/dashboard" method="get" data-dashboard-source onchange="this.requestSubmit()">
                        <input type="hidden" name="shop" value="${selectedShop}">
                        <%@ include file="/WEB-INF/shared/storefront-selector.jspf" %>
                        <input type="hidden" name="trendPeriod" disabled>
                        <input type="hidden" name="trendFrom" disabled>
                        <input type="hidden" name="trendTo" disabled>
                        <span class="storefront-note">${sourceFilter.filtered ? '仅统计所选网店，客户按来源匹配。' : '汇总已同步数据。总用户数含未关联网店的导入客户。'}</span>
                    </form>
                </c:if>
                <section class="metric-grid" aria-label="关键指标">
                    <a class="metric-card metric-link accent-blue" href="${ctx}/products?shop=${selectedShop}${storeSourceQuery}">
                        <span class="metric-icon"><i class="fa fa-tags" aria-hidden="true"></i></span>
                        <div><span><c:out value="${empty shoplineSync or sourceFilter.multiple or sourceFilter.filtered ? '商品数' : 'SHOPLINE 商品'}"/></span><strong><c:choose><c:when test="${empty shoplineSync or sourceFilter.multiple or sourceFilter.filtered}"><c:out value="${overview.products}"/></c:when><c:when test="${shoplineSync.productsCountAvailable}"><c:out value="${shoplineSync.products}"/></c:when><c:otherwise>—</c:otherwise></c:choose></strong></div>
                    </a>
                    <a class="metric-card metric-link accent-teal" id="customers" href="${ctx}/customers?shop=${selectedShop}${storeSourceQuery}">
                        <span class="metric-icon"><i class="fa fa-users" aria-hidden="true"></i></span>
                        <div><span><c:out value="${empty shoplineSync or sourceFilter.multiple or sourceFilter.filtered ? (sourceFilter.filtered ? '网店客户' : '总用户数') : 'SHOPLINE 客户'}"/></span><strong><c:choose><c:when test="${empty shoplineSync or sourceFilter.multiple or sourceFilter.filtered}"><c:out value="${overview.customers}"/></c:when><c:when test="${shoplineSync.customersCountAvailable}"><c:out value="${shoplineSync.customers}"/></c:when><c:otherwise>—</c:otherwise></c:choose></strong></div>
                    </a>
                    <a class="metric-card metric-link accent-amber" href="${ctx}/orders?shop=${selectedShop}${storeSourceQuery}">
                        <span class="metric-icon"><i class="fa fa-file-text-o" aria-hidden="true"></i></span>
                        <div><span><c:out value="${empty shoplineSync or sourceFilter.multiple or sourceFilter.filtered ? '平台订单' : 'SHOPLINE 订单'}"/></span><strong><c:choose><c:when test="${empty shoplineSync or sourceFilter.multiple or sourceFilter.filtered}"><c:out value="${overview.orders}"/></c:when><c:when test="${shoplineSync.ordersCountAvailable}"><c:out value="${shoplineSync.orders}"/></c:when><c:otherwise>—</c:otherwise></c:choose></strong></div>
                    </a>
                    <a class="metric-card metric-link accent-violet" href="${ctx}/discounts?shop=${selectedShop}${storeSourceQuery}">
                        <span class="metric-icon"><i class="fa fa-ticket" aria-hidden="true"></i></span>
                        <div><span>${sourceFilter.multiple ? '优惠活动 · 主连接' : '优惠活动'}</span><strong><c:out value="${sourceFilter.filtered and not sourceFilter.primary ? '未同步' : overview.activeDiscounts}"/></strong></div>
                    </a>
                </section>
                <div class="storefront-shared">营销店铺合计</div>
                <section class="metric-grid" aria-label="营销店铺合计">
                    <a class="metric-card metric-link accent-green" href="${ctx}/templates?shop=${selectedShop}">
                        <span class="metric-icon"><i class="fa fa-file-code-o" aria-hidden="true"></i></span>
                        <div><span>邮件模板</span><strong><c:out value="${overview.activeTemplates}"/></strong></div>
                    </a>
                    <a class="metric-card metric-link accent-cyan" id="campaigns" href="${ctx}/campaigns?shop=${selectedShop}">
                        <span class="metric-icon"><i class="fa fa-paper-plane-o" aria-hidden="true"></i></span>
                        <div><span>营销活动</span><strong><c:out value="${overview.activeCampaigns}"/></strong></div>
                    </a>
                    <a class="metric-card metric-link accent-amber" href="${ctx}/automations?shop=${selectedShop}">
                        <span class="metric-icon"><i class="fa fa-magic" aria-hidden="true"></i></span>
                        <div><span>自动营销</span><strong><c:out value="${overview.activeAutomations}"/></strong></div>
                    </a>
                    <a class="metric-card metric-link accent-red" href="${ctx}/issues?shop=${selectedShop}">
                        <span class="metric-icon"><i class="fa fa-warning" aria-hidden="true"></i></span>
                        <div><span>待处理异常</span><strong><c:out value="${overview.openDeadLetters}"/></strong></div>
                    </a>
                </section>

                <c:if test="${not empty selectedShop}">
                <c:url var="trendExportUrl" value="/dashboard/trends/export.xlsx"><c:if test="${sourceFilter.filtered}"><c:param name="storeSource" value="${sourceFilter.key}"/></c:if><c:param name="shop" value="${selectedShop}"/></c:url>
                <section id="daily-trend" class="content-section dashboard-trend"
                         data-dashboard-trend data-shop="<c:out value='${selectedShop}'/>"
                         data-trend-url="${ctx}/dashboard/trends" data-store-source="<c:out value='${sourceFilter.key}'/>">
                    <details class="dashboard-trend-details" open>
                    <summary class="section-heading trend-heading">
                        <div><h2>店铺趋势</h2><p><c:choose><c:when test="${ga4Scoped}">邮件 · 营销店铺合计　归因订单与 GA4 · </c:when><c:otherwise>邮件与 GA4 · 营销店铺合计　归因订单 · </c:otherwise></c:choose><c:out value="${sourceFilter.label}" default="全部网店"/></p></div>
                        <div class="trend-heading-actions"><span class="trend-updated" data-trend-updated>等待后台汇总</span><span class="trend-section-toggle" aria-hidden="true"><i class="fa fa-chevron-down"></i></span></div>
                    </summary>
                    <div class="trend-body">
                        <%@ include file="/WEB-INF/shared/dashboard-trend-periods.jspf" %>
                        <div class="trend-legend" aria-label="趋势图图例">
                            <span><i class="trend-key sent"></i>邮件发送数</span>
                            <span><i class="trend-key delivered"></i>邮件送达数</span>
                            <span><i class="trend-key opened"></i>邮件打开人数</span>
                            <span><i class="trend-key clicked"></i>邮件点击人数</span>
                            <span><i class="trend-key unsubscribed"></i>邮件退订数</span>
                            <span><i class="trend-key orders"></i>归因订单数</span>
                            <span><i class="trend-key shopify-money"></i>归因订单金额</span>
                            <span><i class="trend-key ga4-money"></i>GA4 邮件购买收入</span>
                        </div>
                        <div class="trend-state" data-trend-state role="status">正在读取趋势…</div>
                        <div class="trend-visual" data-trend-visual hidden>
                            <svg class="trend-svg" viewBox="0 0 1600 350" role="img"
                                 aria-label="所选周期的邮件、订单和购买收入趋势图" data-trend-svg></svg>
                            <div class="trend-tooltip" data-trend-tooltip hidden></div>
                        </div>
                        <p class="trend-context" data-trend-context></p>
                        <div class="trend-detail-toolbar">
                        <details class="trend-details" data-trend-details data-trend-default-collapsed hidden>
                            <summary><span data-trend-detail-label>查看每日明细</span> <i class="fa fa-chevron-down" aria-hidden="true"></i></summary>
                            <div class="table-wrap"><table class="status-table">
                                <thead><tr><th>日期</th><th>邮件发送数</th><th>归因订单数</th><th>归因订单金额</th><th>GA4 邮件购买收入</th><th>邮件送达数</th><th>邮件打开人数</th><th>邮件点击人数</th><th>邮件退订数</th></tr></thead>
                                <tbody data-trend-rows></tbody>
                            </table></div>
                        </details>
                        <a class="action-button trend-export-button" href="${trendExportUrl}"
                           data-trend-export hidden><i class="fa fa-file-excel-o" aria-hidden="true"></i>导出 Excel</a>
                        </div>
                    </div>
                    </details>
                </section>
                </c:if>

            </c:otherwise>
        </c:choose>
        <script src="${ctx}/shopify/js/dashboard-trend.js?v=20261226-ga4"></script>
    </main>
</div>
</body>
