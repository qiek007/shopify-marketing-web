<%@ page pageEncoding="UTF-8" contentType="text/html; charset=UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<c:set var="cc" value="${continuousCampaign}"/>
<c:set var="taskPath" value="/campaigns/detail"/>
<c:set var="backTitle" value="活动列表"/>
<c:set var="mobilePage" value="campaigns"/>
<c:url var="backUrl" value="/campaigns">
    <c:param name="shop" value="${empty runs ? cc.shop : runs.shop}"/>
    <c:param name="page" value="${empty param.listPage ? 1 : param.listPage}"/>
    <c:param name="size" value="${empty param.listSize ? 10 : param.listSize}"/>
    <c:param name="q" value="${param.listQ}"/><c:param name="status" value="${param.listStatus}"/>
    <c:param name="fromDate" value="${param.listFromDate}"/><c:param name="toDate" value="${param.listToDate}"/>
</c:url>
<!DOCTYPE html><html lang="zh-CN"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>持续发送 · 营销活动</title>
<link rel="stylesheet" href="${ctx}/baseui/static/h-ui/css/H-ui.min.css">
<link rel="stylesheet" href="${ctx}/baseui/static/h-ui.admin/css/H-ui.admin.css">
<link rel="stylesheet" href="${ctx}/baseui/lib/font-awesome-4.7.0/css/font-awesome.min.css">
<link rel="stylesheet" href="${ctx}${uiAssetBase}/css/dashboard.css?v=20261127-preview-stretch">
<link rel="stylesheet" href="${ctx}/shopify/css/campaign-link-clicks.css?v=20261127-link-dialog-icon">
</head><body class="shopify-console">
<%@ include file="fragments/header.jspf" %>
<div class="console-layout"><%@ include file="fragments/navigation.jspf" %>
<main class="console-main" style="min-width:0">
<c:set var="runPath" value="/campaigns"/>
<c:choose><c:when test="${not empty runs}">
    <%@ include file="/WEB-INF/shared/continuous-runs.jspf" %>
</c:when><c:otherwise>
    <c:if test="${param.fromRuns eq '1'}"><c:set var="backTitle" value="持续发送记录"/>
      <c:url var="backUrl" value="${runPath}"><c:param name="view" value="continuous"/><c:param name="shop" value="${cc.shop}"/>
        <c:param name="q" value="${param.runQ}"/><c:param name="page" value="${param.runPage}"/></c:url>
    </c:if>
    <%@ include file="/WEB-INF/shared/continuous-detail.jspf" %>
</c:otherwise></c:choose>
</main>
</div>
</body></html>
