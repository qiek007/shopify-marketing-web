<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
<c:set var="mobilePage" value="customers"/>
<!doctype html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>客户联系方式 · 滴答营销</title>
    <link rel="stylesheet" href="${ctx}/shopify/mobile/mobile.css?v=20261116-customer-icon">
    <link rel="stylesheet" href="${ctx}/shopify/css/contact-workspace.css?v=1">
</head>
<body>
<%@ include file="fragments/header.jspf" %>
<main class="mobile-main">
    <%@ include file="/WEB-INF/shared/contact-workspace.jspf" %>
</main>
<%@ include file="fragments/footer.jspf" %>
</body>
</html>
