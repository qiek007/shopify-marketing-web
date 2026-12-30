<%@ page pageEncoding="UTF-8" contentType="text/html; charset=UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<!doctype html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${smsBillingPage ? '短信费率与流水' : (smsTemplatePage ? '短信模板' : '短信营销')} · 滴答营销</title>
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui/css/H-ui.min.css">
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui.admin/css/H-ui.admin.css">
    <link rel="stylesheet" href="${ctx}/baseui/lib/font-awesome-4.7.0/css/font-awesome.min.css">
    <link rel="stylesheet" href="${ctx}${uiAssetBase}/css/dashboard.css?v=20261127-customer-tag-clear-padding">
</head>
<body class="shopify-console">
<%@ include file="fragments/header.jspf" %>
<div class="console-layout">
    <%@ include file="fragments/navigation.jspf" %>
    <main class="console-main">
        <c:choose>
            <c:when test="${smsBillingPage}"><%@ include file="/WEB-INF/shared/sms-billing.jspf" %></c:when>
            <c:when test="${smsTemplatePage}"><%@ include file="/WEB-INF/shared/sms-template-list.jspf" %></c:when>
            <c:otherwise><%@ include file="/WEB-INF/shared/sms.jspf" %></c:otherwise>
        </c:choose>
    </main>
</div>
</body>
</html>
