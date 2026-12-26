<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ page language="java" pageEncoding="UTF-8" contentType="text/html; charset=UTF-8" %>
<span hidden data-customer-total="${customerPage.total}" data-customer-total-exact="${customerPage.totalExact}"></span>
<c:if test="${not behaviorFilterAvailable}">
    <div class="flash-message danger"><i class="fa fa-exclamation-circle"></i><span>客户行为数据源暂时不可用，请稍后重试浏览或加购筛选。<c:out value="${behaviorFilterMessage}"/></span></div>
</c:if>
<c:choose>
    <c:when test="${empty customers}">
        <div class="empty-state"><i class="fa fa-users"></i><strong>没有找到客户</strong><span>当前查询条件没有匹配数据。</span></div>
    </c:when>
    <c:otherwise>
        <div class="table-wrap"><table class="status-table wide-table"><thead><tr><th>客户</th><th>邮箱</th><th>营销同意</th><th>抑制</th><th>订单</th><th>累计消费</th><th>最近购买</th></tr></thead><tbody>
        <c:forEach items="${customers}" var="customer">
            <c:url var="customerDetailUrl" value="/customers/detail"><c:if test="${sourceFilter.filtered}"><c:param name="storeSource" value="${sourceFilter.key}"/></c:if><c:param name="shop" value="${selectedShop}"/><c:param name="customerId" value="${customer.sourceId}"/><c:param name="q" value="${customerFilter.search}"/><c:param name="activity" value="${customerFilter.activity}"/><c:forEach items="${customerFilter.tags}" var="selectedTag"><c:param name="tag" value="${selectedTag}"/></c:forEach><c:param name="minSpent" value="${customerFilter.minSpent}"/><c:param name="maxSpent" value="${customerFilter.maxSpent}"/><c:param name="fromDate" value="${customerFilter.fromDate}"/><c:param name="toDate" value="${customerFilter.toDate}"/><c:param name="page" value="${customerPage.page}"/></c:url>
            <c:url var="customerSummaryUrl" value="/campaigns/detail/customer"><c:param name="shop" value="${selectedShop}"/><c:param name="customerId" value="${customer.sourceId}"/></c:url>
            <tr><td><a class="table-link" href="${customerDetailUrl}" data-customer-summary data-summary-url="${customerSummaryUrl}"><strong><c:out value="${customer.displayName}"/></strong></a><c:if test="${not empty sourceLabels[customer.sourceId]}"><span class="storefront-origin"><c:out value="${sourceLabels[customer.sourceId]}"/></span></c:if><c:forEach items="${customer.tags}" var="tag"> <span class="status-pill neutral"><c:out value="${tag}"/></span></c:forEach><span class="cell-note"><c:out value="${customer.sourceId}"/></span></td><td><c:out value="${customer.email}" default="-"/></td><td><span class="status-pill neutral"><c:out value="${customer.consentState}"/></span></td><td><c:choose><c:when test="${customer.suppressed}"><span class="status-pill blocked">已抑制</span></c:when><c:otherwise><span class="muted-text">否</span></c:otherwise></c:choose></td><td><c:out value="${customer.orderCount}"/></td><td><c:out value="${customer.totalSpent}"/> <c:out value="${customer.currency}"/></td><td><c:choose><c:when test="${not empty customer.recencyDays}"><c:out value="${customer.recencyDays}"/> 天前</c:when><c:otherwise>-</c:otherwise></c:choose></td></tr>
        </c:forEach>
        </tbody></table></div>
        <div class="pagination-bar">
            <label class="pagination-actions">每页
                <select name="size" class="action-button" aria-label="每页显示行数" data-customer-results-size>
                    <option value="10"${customerPage.pageSize eq 10 ? ' selected' : ''}>10 行</option>
                    <option value="20"${customerPage.pageSize eq 20 ? ' selected' : ''}>20 行</option>
                    <option value="30"${customerPage.pageSize eq 30 ? ' selected' : ''}>30 行</option>
                </select>
            </label>
            <nav class="pagination-actions" aria-label="客户列表分页">
                <c:if test="${customerPage.hasPrevious}">
                    <a class="action-button" href="#" data-customer-results-page="${customerPage.page - 1}"
                       data-customer-page-cursor="<c:out value='${previousCustomerCursor}'/>">上一页</a>
                </c:if>
                <span>第 <c:out value="${customerPage.page}"/><c:if test="${customerPage.totalExact}"> / <c:out value="${customerPage.totalPages}"/></c:if> 页</span>
                <c:if test="${customerPage.hasNext}">
                    <a class="action-button" href="#" data-customer-results-page="${customerPage.page + 1}"
                       data-customer-page-cursor="<c:out value='${nextCustomerCursor}'/>">下一页</a>
                </c:if>
            </nav>
        </div>
    </c:otherwise>
</c:choose>
