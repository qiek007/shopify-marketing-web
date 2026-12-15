<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ taglib prefix="fmt" uri="http://java.sun.com/jsp/jstl/fmt" %>
<%@ page language="java" pageEncoding="UTF-8" contentType="text/html; charset=UTF-8" %>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>营销活动 - Shopify 邮件营销</title>
<c:set var="ctx" value="${pageContext.request.contextPath}"/>
    <link rel="stylesheet" href="${ctx}/shopify/css/campaign-link-clicks.css?v=20261127-link-dialog-icon">
<c:url var="campaignListReturnUrl" value="/campaigns">
    <c:param name="shop" value="${campaignDetail.shopDomain}"/>
    <c:param name="page" value="${empty param.listPage ? 1 : param.listPage}"/>
    <c:param name="size" value="${empty param.listSize ? 10 : param.listSize}"/>
    <c:param name="q" value="${param.listQ}"/>
    <c:param name="status" value="${param.listStatus}"/>
    <c:param name="fromDate" value="${param.listFromDate}"/>
    <c:param name="toDate" value="${param.listToDate}"/>
</c:url>
<c:url var="campaignRefreshUrl" value="/campaigns/detail">
    <c:param name="shop" value="${campaignDetail.shopDomain}"/>
    <c:param name="campaignId" value="${campaignDetail.campaignId}"/>
    <c:param name="listPage" value="${empty param.listPage ? 1 : param.listPage}"/>
    <c:param name="listSize" value="${empty param.listSize ? 10 : param.listSize}"/>
    <c:param name="listQ" value="${param.listQ}"/>
    <c:param name="listStatus" value="${param.listStatus}"/>
    <c:param name="listFromDate" value="${param.listFromDate}"/>
    <c:param name="listToDate" value="${param.listToDate}"/>
</c:url>
<c:url var="campaignProgressUrl" value="/campaigns/detail/progress">
    <c:param name="shop" value="${campaignDetail.shopDomain}"/>
    <c:param name="campaignId" value="${campaignDetail.campaignId}"/>
</c:url>
<c:url var="campaignRecipientsUrl" value="/campaigns/detail/recipients"/>
<c:url var="campaignRecipientExportsUrl" value="/campaigns/detail/recipients/exports">
    <c:param name="shop" value="${campaignDetail.shopDomain}"/>
    <c:param name="campaignId" value="${campaignDetail.campaignId}"/>
</c:url>
<c:set var="showExecutionRefresh" value="${campaignDetail.status eq 'PREPARING'
        or campaignDetail.status eq 'QUEUED'
        or campaignDetail.status eq 'RUNNING'
        or campaignDetail.status eq 'PAUSED'
        or campaignDetail.status eq 'COMPLETED'
        or campaignDetail.status eq 'CANCELLED'
        or campaignDetail.status eq 'FAILED'}"/>
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui/css/H-ui.min.css">
    <link rel="stylesheet" href="${ctx}/baseui/static/h-ui.admin/css/H-ui.admin.css">
    <link rel="stylesheet" href="${ctx}/baseui/lib/font-awesome-4.7.0/css/font-awesome.min.css">
    <link rel="stylesheet" href="${ctx}${uiAssetBase}/css/dashboard.css?v=20261127-preview-stretch">
<link rel="stylesheet" href="${ctx}/shopify/css/manual-campaign-receipts.css?v=20261028-manual">
    <style data-campaign-detail-status-styles>
        #campaign-current-status { color: #475569; background: #f1f5f9; font-weight: 600; white-space: nowrap; }
        #campaign-current-status[data-campaign-status="DRAFT"] { color: #475569; background: #f1f5f9; }
        #campaign-current-status[data-campaign-status="PENDING_APPROVAL"] { color: #854d0e; background: #fef9c3; }
        #campaign-current-status[data-campaign-status="APPROVED"] { color: #164e63; background: #cffafe; }
        #campaign-current-status[data-campaign-status="PREPARING"] { color: #3730a3; background: #e0e7ff; }
        #campaign-current-status[data-campaign-status="SCHEDULED"] { color: #1e40af; background: #dbeafe; }
        #campaign-current-status[data-campaign-status="RUNNING"] { color: #115e59; background: #ccfbf1; }
        #campaign-current-status[data-campaign-status="QUEUED"] { color: #075985; background: #e0f2fe; }
        #campaign-current-status[data-campaign-status="PAUSED"] { color: #9a3412; background: #ffedd5; }
        #campaign-current-status[data-campaign-status="ARCHIVED"] { color: #5b21b6; background: #ede9fe; }
        #campaign-current-status[data-campaign-status="COMPLETED"] { color: #166534; background: #dcfce7; }
        #campaign-current-status[data-campaign-status="CANCELLED"] { color: #57534e; background: #e7e5e4; }
        #campaign-current-status[data-campaign-status="FAILED"] { color: #991b1b; background: #fee2e2; }
    </style>
</head>
<body class="shopify-console">
<%@ include file="fragments/header.jspf" %>
<div class="console-layout">
    <%@ include file="fragments/navigation.jspf" %>
    <main class="console-main">
        <a class="back-link" href="<c:out value='${campaignListReturnUrl}'/>">
            <i class="fa fa-arrow-left"></i> 返回活动列表
        </a>
        <section class="page-heading campaign-detail-heading">
            <div>
                <h1><c:out value="${campaignDetail.name}"/></h1>
            </div>
            <span id="campaign-current-status" data-archived="${campaignStatusDisplayName eq '已归档'}" data-campaign-status="<c:out value='${campaignStatusDisplayName eq "已归档" ? "ARCHIVED" : campaignDetail.status}'/>" class="status-pill campaign-status"><c:choose><c:when test="${not empty campaignStatusDisplayName}"><c:out value="${campaignStatusDisplayName}"/></c:when><c:when test="${campaignDetail.status eq 'DRAFT'}">草稿</c:when><c:when test="${campaignDetail.status eq 'PENDING_APPROVAL'}">待审批</c:when><c:when test="${campaignDetail.status eq 'APPROVED'}">已审批</c:when><c:when test="${campaignDetail.status eq 'PREPARING'}">准备中</c:when><c:when test="${campaignDetail.status eq 'SCHEDULED'}">已计划</c:when><c:when test="${campaignDetail.status eq 'RUNNING'}">发送中</c:when><c:when test="${campaignDetail.status eq 'QUEUED'}">已进入队列</c:when><c:when test="${campaignDetail.status eq 'PAUSED'}">已暂停</c:when><c:when test="${campaignDetail.status eq 'COMPLETED'}">已完成</c:when><c:when test="${campaignDetail.status eq 'CANCELLED'}">已取消</c:when><c:when test="${campaignDetail.status eq 'FAILED'}">失败</c:when><c:otherwise><c:out value="${campaignDetail.status}"/></c:otherwise></c:choose></span>
        </section>

        <c:if test="${campaignDetail.status eq 'CANCELLED'}"><div class="system-notice" role="status" data-campaign-cancel-notice><span>活动已取消。取消仅停止尚未提交的后续发送。本平台无法撤回已提交或正在提交给邮件通道的邮件，这些邮件仍可能继续送达。活动有效期内回调继续统计，已产生的明细和统计保留，并按有效期规则归档。</span></div></c:if>
        <c:if test="${not empty successMessage}"><div class="flash-message success"><i class="fa fa-check-circle"></i><c:out value="${successMessage}"/></div></c:if>
        <c:if test="${not empty errorMessage}"><div class="flash-message danger"><i class="fa fa-exclamation-circle"></i><c:out value="${errorMessage}"/></div></c:if>

        <section class="content-section spaced-section">
            <div class="section-heading"><div><h2>活动操作记录</h2></div></div>
            <div style="display:flex;flex-wrap:wrap;gap:24px;padding:16px">
                <div><strong>创建人</strong> <c:out value="${campaignActors.creator}" default="未记录"/><br><span>创建时间 </span><c:choose><c:when test="${not empty campaignActors.createdAt}"><time data-browser-time="<c:out value='${campaignActors.createdAt}'/>" data-browser-time-format="date-time"><c:out value="${campaignActors.createdAt}"/></time></c:when><c:otherwise>未记录</c:otherwise></c:choose></div>
                <div><strong>审批人</strong> <c:out value="${campaignActors.approver}" default="未记录"/><br><span>审批时间 </span><c:choose><c:when test="${not empty campaignActors.approvedAt}"><time data-browser-time="<c:out value='${campaignActors.approvedAt}'/>" data-browser-time-format="date-time"><c:out value="${campaignActors.approvedAt}"/></time></c:when><c:otherwise>未记录</c:otherwise></c:choose></div>
                <div><strong>执行人</strong> <c:out value="${campaignActors.executor}" default="未记录"/><br><span>执行时间 </span><c:choose><c:when test="${not empty campaignActors.executedAt}"><time data-browser-time="<c:out value='${campaignActors.executedAt}'/>" data-browser-time-format="date-time"><c:out value="${campaignActors.executedAt}"/></time></c:when><c:otherwise>未执行</c:otherwise></c:choose></div>
            </div>
        </section>
        <c:if test="${campaignDetail.status eq 'APPROVED' and approvedSendState eq 'APPROVE_AND_SEND'}"><div class="system-notice" role="status" id="campaign-approval-sending"><strong>已批准，等待发送</strong><span>受众冻结完成并通过发送校验后，系统将自动提交发送。</span></div></c:if>
        <c:if test="${campaignDetail.status eq 'APPROVED' and approvedSendState eq 'APPROVE_AND_SEND_FAILED'}"><div class="system-notice"><strong>自动发送未完成</strong><span>请检查冻结受众、额度及模板状态；如有尚未明确订阅的客户，请确认后手动发送。</span></div></c:if>
        <c:if test="${campaignDetail.status eq 'APPROVED' and approvedSendState eq 'APPROVE_AND_SCHEDULE'}">
            <div class="system-notice" role="status" id="campaign-approval-scheduling">
                <strong>已批准，等待完成定时</strong>
                <span>受众冻结后将自动设定发送时间 <time data-browser-time="<c:out value='${campaignDetail.scheduledAt}'/>"><c:out value="${campaignDetail.scheduledAt}"/></time>。如需停止，请撤回审批。</span>
            </div>
        </c:if>
        <c:if test="${campaignDetail.status eq 'APPROVED' and approvedSendState eq 'APPROVE_AND_SCHEDULE_FAILED'}">
            <div class="system-notice" role="alert"><strong>未能设置定时，未发送邮件</strong><span>请检查冻结结果、发送额度、订阅确认和计划时间，再重新定时。</span></div>
        </c:if>
        <section class="campaign-command-bar">
            <div>
                <strong>审批与执行</strong>
                <span>批准后系统冻结受众。可选择冻结完成后立即发送，或按指定时间发送。</span>
                <c:if test="${campaignDetail.pendingApproval}">
                    <form id="campaign-approve-send-form" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px" method="post" action="${ctx}/campaigns/action" onsubmit="return confirm('确认批准活动并在受众冻结完成后自动发送？');">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="APPROVE_AND_SEND">
                        <label class="campaign-send-confirmation"><input type="checkbox" name="confirmNotSubscribed" value="true">如有尚未明确订阅的客户，我确认向其发送</label>

                    </form>
                </c:if>
            </div>
            <div class="campaign-actions">
                <c:if test="${campaignDetail.status eq 'DRAFT' && canManageCampaigns}">
                    <form method="post" action="${ctx}/campaigns/action">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="SUBMIT">
                        <button class="primary-button" type="submit"><i class="fa fa-paper-plane-o"></i>提交审批</button>
                    </form>
                </c:if>
                <c:if test="${campaignDetail.status eq 'DRAFT' or campaignDetail.status eq 'PENDING_APPROVAL'}">
                    <a class="action-button" href="${ctx}/campaigns/editor?shop=${campaignDetail.shopDomain}&amp;campaignId=${campaignDetail.campaignId}"><i class="fa fa-pencil"></i>编辑活动</a>
                </c:if>
                <c:if test="${canWithdrawCampaign}">
                    <form method="post" action="${ctx}/campaigns/action" data-merchant-action-form data-confirm-message="撤回后返回草稿并清除冻结受众，发送前需重新审批" data-pending-label="撤回中…">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="WITHDRAW">
                        <button class="action-button" type="submit"><i class="fa fa-undo"></i>撤回审批</button>
                    </form>
                </c:if>
                <c:if test="${campaignDetail.pendingApproval}">
                    <form method="post" action="${ctx}/campaigns/action">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="APPROVE">
                        <button class="primary-button" type="submit"><i class="fa fa-check"></i>批准</button>
                    </form>
                    <button class="primary-button" type="submit" form="campaign-approve-send-form"><i class="fa fa-paper-plane"></i>批准并发送</button>
                    <c:if test="${canManageCampaigns}">
                        <button type="button" id="campaign-approve-schedule-open" class="primary-button" aria-haspopup="dialog" aria-controls="campaign-schedule-dialog"><i class="fa fa-clock-o" aria-hidden="true"></i>批准并定时发送</button>
                    </c:if>

                    <button class="action-button danger-text" type="button" onclick="document.getElementById('campaign-reject-dialog').showModal()"><i class="fa fa-times"></i>驳回</button>
                    <dialog id="campaign-reject-dialog" class="campaign-send-dialog campaign-schedule-dialog" aria-labelledby="campaign-reject-title">
                        <div class="campaign-send-dialog-icon"><i class="fa fa-times" aria-hidden="true"></i></div>
                        <div><h2 id="campaign-reject-title">驳回活动</h2><p>请填写驳回原因，提交后活动将返回草稿。</p></div>
                        <form method="post" action="${ctx}/campaigns/action" onsubmit="var reason=this.elements.reason;if(!reason.value.trim()){reason.setCustomValidity('请填写驳回原因');reason.reportValidity();return false;}return true;">
                            <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                            <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                            <input type="hidden" name="action" value="REJECT">
                            <label class="campaign-schedule-field"><span>驳回原因</span><input name="reason" required maxlength="500" placeholder="填写驳回原因" oninput="this.setCustomValidity('')" autofocus></label>
                            <div class="campaign-send-dialog-actions"><button class="action-button" type="button" onclick="document.getElementById('campaign-reject-dialog').close()">取消</button><button class="primary-button" type="submit">确认驳回</button></div>
                        </form>
                    </dialog>
                </c:if>
                <c:if test="${showExecutionRefresh}">
                    <a id="campaign-detail-refresh" class="action-button" href="${campaignRefreshUrl}"
                       data-progress-url="${campaignProgressUrl}"><i class="fa fa-refresh"></i>刷新执行数据</a>
                </c:if>
                <button id="campaign-snapshot-refresh" class="action-button" type="button"
                        data-campaign-send-gate="waiting"<c:if test="${not (campaignDetail.status eq 'APPROVED' && not campaignDetail.audienceReady)}"> hidden</c:if>>
                    <i class="fa fa-refresh"></i>刷新冻结进度
                </button>
                <c:if test="${canManageCampaigns && (campaignDetail.status eq 'QUEUED' or campaignDetail.status eq 'RUNNING')}">
                    <form method="post" action="${ctx}/campaigns/action" data-campaign-active-control>
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="PAUSE">
                        <button class="action-button" type="submit"><i class="fa fa-pause"></i>暂停发送</button>
                    </form>
                </c:if>
                <c:if test="${canManageCampaigns && campaignDetail.status eq 'PAUSED'}">
                    <form method="post" action="${ctx}/campaigns/action">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="RESUME">
                        <button class="primary-button" type="submit"><i class="fa fa-play"></i>继续发送</button>
                    </form>
                </c:if>
                <c:if test="${canManageCampaigns && (campaignDetail.status eq 'PREPARING' or campaignDetail.status eq 'QUEUED' or campaignDetail.status eq 'RUNNING' or campaignDetail.status eq 'PAUSED')}">
                    <form method="post" action="${ctx}/campaigns/action" data-campaign-active-control
                          onsubmit="return confirm('确认取消这个活动？已经提交给邮件通道的邮件无法撤回，尚未提交的邮件将不再发送。');">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="CANCEL">
                        <button class="action-button danger-text" type="submit"><i class="fa fa-ban"></i>取消发送</button>
                    </form>
                </c:if>
                <c:if test="${canManageCampaigns}">
                    <form id="campaign-send-form" class="campaign-send-form" method="post" action="${ctx}/campaigns/action" data-campaign-send-gate="sendable"<c:if test="${not campaignDetail.sendable or approvedSendState eq 'APPROVE_AND_SEND'}"> hidden</c:if>>
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="SEND">
                        <label id="campaign-send-confirmation" class="campaign-send-confirmation"<c:if test="${campaignDetail.confirmationRequiredCount le 0}"> hidden</c:if>>
                            <input id="campaign-send-confirmation-input" type="checkbox" name="confirmNotSubscribed" value="true"<c:if test="${campaignDetail.confirmationRequiredCount gt 0}"> required</c:if>>
                            我已确认向 <span id="campaign-confirmation-count"><c:out value="${campaignDetail.confirmationRequiredCount}"/></span> 位尚未明确订阅的客户发送
                        </label>
                        <button id="campaign-send-open" class="primary-button" type="button"><i class="fa fa-paper-plane"></i>立即发送</button>
                    </form>
                    <button id="campaign-schedule-open" class="action-button" type="button"
                            data-campaign-schedule-gate="open"<c:if test="${not (campaignDetail.sendable or campaignDetail.status eq 'SCHEDULED') or approvedSendState eq 'APPROVE_AND_SEND'}"> hidden</c:if>>
                        <i class="fa fa-clock-o"></i> <span id="campaign-schedule-open-label"><c:choose><c:when test="${campaignDetail.status eq 'SCHEDULED'}">修改定时</c:when><c:otherwise>定时发送</c:otherwise></c:choose></span>
                    </button>
                    <form method="post" action="${ctx}/campaigns/action" data-campaign-schedule-gate="cancel"<c:if test="${campaignDetail.status ne 'SCHEDULED'}"> hidden</c:if>
                          onsubmit="return confirm('确认取消定时？活动将回到已批准状态，不会自动发送。');">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="CANCEL_SCHEDULE">
                        <button class="action-button danger-text" type="submit"><i class="fa fa-times-circle"></i>取消定时</button>
                    </form>
                    <button class="primary-button" type="button" disabled title="冻结完成后才允许发送" data-campaign-send-gate="waiting"<c:if test="${not (campaignDetail.status eq 'APPROVED' && not campaignDetail.audienceReady)}"> hidden</c:if>><i class="fa fa-spinner fa-spin"></i>冻结完成前不可发送</button>
                </c:if>
                <c:if test="${campaignDetail.status eq 'APPROVED' && campaignDetail.audienceReady && campaignDetail.summary.audience eq 0}">
                    <form method="post" action="${ctx}/campaigns/action"
                          onsubmit="return confirm('将按当前分群和最新客户资格重新生成受众，活动需要重新审批。是否继续？');">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="REFRESH_AUDIENCE">
                        <button class="primary-button" type="submit"><i class="fa fa-refresh"></i>重新生成受众</button>
                    </form>
                </c:if>
                <c:if test="${campaignDetail.deletable}">
                    <form method="post" action="${ctx}/campaigns/action" onsubmit="return confirm('确认删除这个尚未发送的活动？');">
                        <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                        <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                        <input type="hidden" name="action" value="DELETE">
                        <button class="action-button danger-text" type="submit"><i class="fa fa-trash"></i>删除活动</button>
                    </form>
                </c:if>
            </div>
        </section>

        <section class="campaign-policy-strip" aria-label="当前活动发送设置">
            <div class="campaign-audience-policy"><i class="fa fa-filter"></i><span>目标受众</span><strong><c:out value="${campaignDetail.audienceSourceDisplayName}"/></strong>
                <c:if test="${campaignDetail.hasSegmentAudience}"><small>分群：<c:out value="${campaignDetail.segmentName}"/></small></c:if>
                <c:if test="${campaignDetail.hasIncludeTags}"><small>包含（<c:out value="${campaignDetail.includeTagModeDisplayName}"/>）：<c:out value="${campaignDetail.includeTagsDisplayName}"/></small></c:if>
                <c:if test="${campaignDetail.hasExcludeTags}"><small>排除标签：<c:out value="${campaignDetail.excludeTagsDisplayName}"/></small></c:if>
                <c:if test="${not empty campaignDetail.excludeSegmentsDisplayName}"><small>排除分群：<c:out value="${campaignDetail.excludeSegmentsDisplayName}"/></small></c:if>
                <c:if test="${canManageCampaigns && canViewCustomers && (campaignDetail.status eq 'DRAFT' or campaignDetail.status eq 'PENDING_APPROVAL')}"><button class="action-button campaign-audience-preview-button" type="button" data-campaign-audience-preview-open><i class="fa fa-users"></i>预览客户</button></c:if>
            </div>
            <div><i class="fa fa-file-text-o"></i><span>邮件模板</span><strong><c:out value="${campaignDetail.templateName}"/></strong></div>
            <div><i class="fa fa-envelope-o"></i><span>发送通道</span><strong><c:forEach items="${campaignDetail.providers}" var="provider" varStatus="status"><c:if test="${not status.first}">、</c:if><c:out value="${providerAliases[provider]}"/></c:forEach></strong><c:if test="${not empty campaignDetail.channelWeights}"><small style="grid-column:2" title="权重为计划分配比例，实际发送比例可能因限流或通道不可用而变化">配置权重：<c:forEach items="${campaignDetail.providers}" var="provider" varStatus="status"><c:if test="${not status.first}"> : </c:if><c:out value="${campaignDetail.channelWeights[provider]}"/></c:forEach></small></c:if></div>
            <div><i class="fa fa-clock-o"></i><span>重复发送间隔</span><strong><c:choose><c:when test="${campaignDetail.repeatIntervalHours == 0}">不限制</c:when><c:otherwise><c:out value="${campaignDetail.repeatIntervalHours}"/> 小时</c:otherwise></c:choose></strong></div>
            <div><i class="fa fa-database"></i><span>热数据保留</span><strong><c:out value="${campaignDetail.hotRetentionDays}"/> 天</strong></div>
            <div><i class="fa fa-users"></i><span>冻结状态</span><strong id="campaign-snapshot-status"><c:out value="${campaignDetail.snapshotStatusDisplayName}"/></strong></div>
        </section>

        <c:if test="${canManageCampaigns}">
            <dialog id="campaign-send-dialog" class="campaign-send-dialog" aria-labelledby="campaign-send-dialog-title">
                <div class="campaign-send-dialog-icon"><i class="fa fa-paper-plane"></i></div>
                <div>
                    <h2 id="campaign-send-dialog-title">确认发送</h2>
                    <p>将向当前冻结的 <strong id="campaign-send-audience"><c:out value="${campaignDetail.summary.audience}"/></strong> 位受众创建发送任务。任务开始后不能修改受众、模板或发送通道。</p>
                </div>
                <div class="campaign-send-dialog-actions">
                    <button id="campaign-send-cancel" class="action-button" type="button">取消</button>
                    <button class="primary-button" type="submit" form="campaign-send-form"><i class="fa fa-paper-plane"></i>确认发送</button>
                </div>
            </dialog>
            <dialog id="campaign-schedule-dialog" class="campaign-send-dialog campaign-schedule-dialog" aria-labelledby="campaign-schedule-dialog-title">
                <div class="campaign-send-dialog-icon"><i class="fa fa-clock-o"></i></div>
                <div>
                    <h2 id="campaign-schedule-dialog-title">${campaignDetail.pendingApproval ? '批准并定时发送' : '定时发送'}</h2>
                    <c:choose>
                        <c:when test="${campaignDetail.pendingApproval}"><p>确认后批准活动并冻结受众。冻结完成后按所选时间发送，若已错过时间则停止并提示重新定时。</p></c:when>
                        <c:otherwise><p>到达设定时间后，系统会向当前冻结受众自动创建发送任务。开始执行前可修改或取消定时。</p></c:otherwise>
                    </c:choose>
                </div>
                <form id="campaign-schedule-form" method="post" action="${ctx}/campaigns/action">
                    <input type="hidden" name="shop" value="${campaignDetail.shopDomain}">
                    <input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                    <input id="campaign-schedule-action" type="hidden" name="action" value="${campaignDetail.pendingApproval ? 'APPROVE_AND_SCHEDULE' : (campaignDetail.status eq 'SCHEDULED' ? 'RESCHEDULE' : 'SCHEDULE')}">
                    <input id="campaign-schedule-instant" type="hidden" name="scheduledAt">
                    <label class="campaign-schedule-field" for="campaign-schedule-local">发送日期和时间
                        <input id="campaign-schedule-local" type="datetime-local" required step="60">
                    </label>
                    <p id="campaign-schedule-timezone" class="campaign-schedule-timezone"></p>
                    <c:choose>
                        <c:when test="${campaignDetail.pendingApproval}">
                            <label class="campaign-send-confirmation"><input id="campaign-approval-confirmation" type="checkbox" name="confirmNotSubscribed" value="true">如有尚未明确订阅的客户，我确认向其发送</label>
                        </c:when>
                        <c:otherwise>
                    <label id="campaign-schedule-confirmation" class="campaign-send-confirmation"<c:if test="${campaignDetail.confirmationRequiredCount le 0}"> hidden</c:if>>
                        <input id="campaign-schedule-confirmation-input" type="checkbox" name="confirmNotSubscribed" value="true"<c:if test="${campaignDetail.confirmationRequiredCount gt 0}"> required</c:if>>
                        我已确认向 <span id="campaign-schedule-confirmation-count"><c:out value="${campaignDetail.confirmationRequiredCount}"/></span> 位尚未明确订阅的客户发送
                    </label>
                        </c:otherwise>
                    </c:choose>
                    <div class="campaign-send-dialog-actions">
                        <button id="campaign-schedule-close" class="action-button" type="button">返回</button>
                        <button class="primary-button" type="submit"><i class="fa fa-clock-o"></i>${campaignDetail.pendingApproval ? '确认批准并定时发送' : '保存定时'}</button>
                    </div>
                </form>
            </dialog>
        </c:if>

        <div id="campaign-schedule-notice" class="system-notice campaign-schedule-notice"
             data-campaign-schedule-gate="notice"<c:if test="${campaignDetail.status ne 'SCHEDULED'}"> hidden</c:if>>
            <i class="fa fa-clock-o"></i><div><strong>已设定定时发送</strong>
                <time id="campaign-schedule-time" data-browser-time="<c:out value='${campaignDetail.scheduledAt}'/>"
                      data-scheduled-at="<c:out value='${campaignDetail.scheduledAt}'/>"
                      datetime="<c:out value='${campaignDetail.scheduledAt}'/>"><c:out value="${campaignDetail.scheduledAt}"/></time>
                <span id="campaign-schedule-error" class="campaign-schedule-error"<c:if test="${empty campaignDetail.scheduleErrorSummary}"> hidden</c:if>><c:out value="${campaignDetail.scheduleErrorSummary}"/></span>
            </div>
        </div>

        <div class="system-notice campaign-consent-warning" data-campaign-send-gate="consent"<c:if test="${not (campaignDetail.confirmationRequiredCount gt 0 && campaignDetail.sendable) or approvedSendState eq 'APPROVE_AND_SEND'}"> hidden</c:if>><i class="fa fa-exclamation-triangle"></i><div><strong>发送前需要额外确认</strong><span>冻结受众中有 <span id="campaign-consent-count"><c:out value="${campaignDetail.confirmationRequiredCount}"/></span> 位客户尚未明确订阅邮件营销，但未退订且不在抑制名单。勾选确认后才会创建发送任务。</span></div></div>

        <div class="system-notice campaign-snapshot-progress" data-campaign-send-gate="waiting"<c:if test="${not (campaignDetail.status eq 'APPROVED' && not campaignDetail.audienceReady)}"> hidden</c:if>><i class="fa fa-spinner fa-spin"></i><div><strong>冻结受众计算中，暂不可发送</strong><span id="campaign-snapshot-progress-note">已检查 <c:out value="${campaignDetail.snapshotProcessedCount}"/> 条候选记录，当前冻结 <c:out value="${campaignDetail.summary.audience}"/> 位客户。页面会自动刷新，也可点击“刷新执行数据”。</span></div></div>

        <c:if test="${campaignDetail.audienceReady && campaignDetail.summary.audience eq 0}">
            <div class="system-notice campaign-zero-audience"><i class="fa fa-exclamation-triangle"></i><div><strong>冻结受众为空，不能发送</strong><span>当前分群或客户资格已经变化时，可重新生成受众；新受众生成后需要再次审批。</span></div></div>
        </c:if>

        <c:set var="statisticsMissingLabel" value="${campaignDetail.summary.statisticsPartial or campaignDetail.summary.statisticsStatus eq 'ARCHIVE_PENDING' ? '历史未记录' : '待核验'}"/>
        <c:if test="${campaignDetail.summary.statisticsStatus eq 'FROZEN_PARTIAL' and not campaignDetail.summary.statisticsReady}"><c:set var="savedLegacyEvents" value="${campaignDetail.summary.savedLegacyEvents}"/></c:if>
        <c:set var="legacySavedDelivery" value="${not campaignDetail.summary.outcomeStatisticsAvailable and savedLegacyEvents.delivered ne null}"/>
        <c:set var="legacySavedConversion" value="${not campaignDetail.summary.financialStatisticsAvailable and savedLegacyEvents.converted ne null}"/>
        <c:set var="legacySavedRisk" value="${not campaignDetail.summary.outcomeStatisticsAvailable and campaignDetail.summary.eventStatisticsAvailable and savedLegacyEvents.bounced ne null}"/>
        <p id="campaign-statistics-state" class="system-notice" role="status" aria-live="polite"<c:if test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady}"> hidden</c:if>><c:choose><c:when test="${not empty savedLegacyEvents}">已显示历史保留统计，缺失字段标为历史未记录。</c:when><c:when test="${campaignDetail.summary.statisticsStatus eq 'FROZEN_PARTIAL'}">已显示原固化统计，缺失字段标为历史未记录。</c:when><c:when test="${campaignDetail.summary.statisticsStatus eq 'ARCHIVE_PENDING'}">未找到完整历史固化统计，已有最终任务计数仍可查看。</c:when><c:otherwise>统计正在后台准备，请稍后刷新。</c:otherwise></c:choose><c:if test="${campaignDetail.summary.preservedEventStatistics}">（含历史保留的累计事件计数）</c:if></p>
        <section class="campaign-kpi-grid">
            <article><span>冻结受众</span><strong id="campaign-audience"><c:out value="${campaignDetail.summary.audience}"/></strong><small id="campaign-audience-note"><c:choose><c:when test="${campaignDetail.audienceReady}">审批后已固化</c:when><c:otherwise>已检查 <c:out value="${campaignDetail.snapshotProcessedCount}"/> 条候选记录</c:otherwise></c:choose></small></article>
            <c:choose><c:when test="${not empty campaignDetail.legacySendingProgress}"><article><span>发送处理</span><strong id="campaign-send-progress"><c:out value="${campaignDetail.legacySendingProgress.progressPercent}"/>%</strong><small id="campaign-send-note">原最终任务计数：已处理 <c:out value="${campaignDetail.legacySendingProgress.processed}"/> / <c:out value="${campaignDetail.legacySendingProgress.total}"/> · 接受 <c:out value="${campaignDetail.legacySendingProgress.accepted}"/></small></article></c:when><c:when test="${not empty campaignDetail.summary.statisticsStatus and not campaignDetail.summary.statisticsReady and campaignDetail.summary.statisticsStatus ne 'INITIALIZING' and not campaignDetail.summary.sendingStatisticsAvailable}"><article><span>发送处理</span><strong id="campaign-send-progress">—</strong><small id="campaign-send-note">历史发送统计未记录</small></article></c:when><c:otherwise><article><span>发送处理</span><strong id="campaign-send-progress"><c:out value="${campaignDetail.summary.progressPercent}"/>%</strong><small id="campaign-send-note"><c:out value="${campaignDetail.summary.accepted}"/> 接受 / <c:out value="${campaignDetail.summary.failed}"/> 失败 / <c:out value="${campaignDetail.summary.unknown}"/> 结果未知</small></article></c:otherwise></c:choose>
                        <article><span id="campaign-delivered-label"><c:choose><c:when test="${legacySavedDelivery}">送达累计记录</c:when><c:otherwise>送达</c:otherwise></c:choose></span><strong id="campaign-delivered"><c:choose><c:when test="${legacySavedDelivery}"><c:out value="${savedLegacyEvents.delivered}"/> 次</c:when><c:when test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or campaignDetail.summary.outcomeStatisticsAvailable}"><c:out value="${campaignDetail.summary.delivered}"/></c:when><c:otherwise><span data-statistics-pending>—</span></c:otherwise></c:choose></strong><small id="campaign-delivery-rate"><c:choose><c:when test="${legacySavedDelivery}">历史事件口径 · 去重送达人数历史未记录</c:when><c:when test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or (campaignDetail.summary.outcomeStatisticsAvailable and campaignDetail.summary.sendingStatisticsAvailable)}">送达率 <fmt:formatNumber value="${campaignDetail.summary.accepted gt 0 ? campaignDetail.summary.delivered * 100.0 / campaignDetail.summary.accepted : 0}" minFractionDigits="1" maxFractionDigits="1"/>% · <c:out value="${campaignDetail.summary.delivered}"/> / <c:out value="${campaignDetail.summary.accepted}"/></c:when><c:when test="${campaignDetail.summary.outcomeStatisticsAvailable and not empty campaignDetail.legacySendingProgress and campaignDetail.legacySendingProgress.accepted ge campaignDetail.summary.delivered}">送达率 <fmt:formatNumber value="${campaignDetail.legacySendingProgress.accepted gt 0 ? campaignDetail.summary.delivered * 100.0 / campaignDetail.legacySendingProgress.accepted : 0}" minFractionDigits="1" maxFractionDigits="1"/>% · <c:out value="${campaignDetail.summary.delivered}"/> / <c:out value="${campaignDetail.legacySendingProgress.accepted}"/>（原最终任务计数）</c:when><c:when test="${not empty campaignDetail.legacySendingProgress}">原最终任务已接受 <c:out value="${campaignDetail.legacySendingProgress.accepted}"/>（历史送达口径待核验）</c:when><c:otherwise>历史发送基数未记录</c:otherwise></c:choose></small><small id="campaign-delivery-note"><c:choose><c:when test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or campaignDetail.summary.eventStatisticsAvailable}">打开 <c:choose><c:when test="${campaignDetail.summary.openedRecipients eq null}"><c:out value="${statisticsMissingLabel}"/></c:when><c:otherwise><c:out value="${campaignDetail.summary.openedRecipients}"/> 人</c:otherwise></c:choose> / <c:out value="${campaignDetail.summary.opened}"/> 次 · 点击 <c:choose><c:when test="${campaignDetail.summary.clickedRecipients eq null}"><c:out value="${statisticsMissingLabel}"/></c:when><c:otherwise><c:out value="${campaignDetail.summary.clickedRecipients}"/> 人</c:otherwise></c:choose> / <c:out value="${campaignDetail.summary.clicked}"/> 次</c:when><c:otherwise>打开、点击统计<c:out value="${statisticsMissingLabel}"/></c:otherwise></c:choose></small></article>
            <article><span id="campaign-conversion-label"><c:choose><c:when test="${legacySavedConversion}">转化累计记录</c:when><c:otherwise>转化</c:otherwise></c:choose></span><strong id="campaign-orders"><c:choose><c:when test="${legacySavedConversion}"><c:out value="${savedLegacyEvents.converted}"/> 次</c:when><c:when test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or campaignDetail.summary.financialStatisticsAvailable}"><c:out value="${campaignDetail.summary.orders}"/> 单</c:when><c:otherwise><span data-statistics-pending>—</span></c:otherwise></c:choose></strong><small id="campaign-conversion-note"><c:choose><c:when test="${legacySavedConversion}">原转化记录（历史事件口径）；订单、客户及金额历史未记录</c:when><c:when test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or campaignDetail.summary.financialStatisticsAvailable}"><c:out value="${campaignDetail.summary.convertedRecipients}"/> 位客户 · <c:out value="${campaignDetail.summary.netRevenue}"/></c:when><c:otherwise>转化统计<c:out value="${statisticsMissingLabel}"/></c:otherwise></c:choose></small></article>
            <article><span id="campaign-risk-label">风险反馈<c:if test="${legacySavedRisk or (campaignDetail.summary.statisticsStatus eq 'FROZEN_PARTIAL' and campaignDetail.summary.outcomeStatisticsAvailable and campaignDetail.summary.eventStatisticsAvailable and campaignDetail.summary.unsubscribedRecipients eq null)}">（历史事件口径）</c:if></span><strong id="campaign-risk"><c:choose><c:when test="${legacySavedRisk}"><c:out value="${savedLegacyEvents.bounced + campaignDetail.summary.complained + campaignDetail.summary.unsubscribed}"/> 次</c:when><c:when test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or campaignDetail.summary.riskTotalAvailable or (campaignDetail.summary.statisticsStatus eq 'FROZEN_PARTIAL' and campaignDetail.summary.outcomeStatisticsAvailable and campaignDetail.summary.eventStatisticsAvailable and campaignDetail.summary.unsubscribedRecipients eq null)}"><c:out value="${campaignDetail.summary.bounced + campaignDetail.summary.complained + (campaignDetail.summary.unsubscribedRecipients eq null ? campaignDetail.summary.unsubscribed : campaignDetail.summary.unsubscribedRecipients)}"/></c:when><c:otherwise><span data-statistics-pending>—</span></c:otherwise></c:choose></strong><small id="campaign-risk-note"><c:choose><c:when test="${legacySavedRisk}">原退信记录 <c:out value="${savedLegacyEvents.bounced}"/> 次 / 投诉 <c:out value="${campaignDetail.summary.complained}"/> 次 / 退订事件 <c:out value="${campaignDetail.summary.unsubscribed}"/> 次（退订去重人数历史未记录）</c:when><c:otherwise>退信 <c:choose><c:when test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or campaignDetail.summary.outcomeStatisticsAvailable}"><c:out value="${campaignDetail.summary.bounced}"/></c:when><c:otherwise><c:out value="${statisticsMissingLabel}"/></c:otherwise></c:choose> / 投诉 <c:choose><c:when test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or campaignDetail.summary.eventStatisticsAvailable}"><c:out value="${campaignDetail.summary.complained}"/></c:when><c:otherwise><c:out value="${statisticsMissingLabel}"/></c:otherwise></c:choose> / <c:choose><c:when test="${campaignDetail.summary.unsubscribedRecipients ne null}">退订人数 <c:out value="${campaignDetail.summary.unsubscribedRecipients}"/></c:when><c:when test="${campaignDetail.summary.statisticsStatus eq 'FROZEN_PARTIAL' and campaignDetail.summary.outcomeStatisticsAvailable and campaignDetail.summary.eventStatisticsAvailable and campaignDetail.summary.unsubscribedRecipients eq null}">退订事件 <c:out value="${campaignDetail.summary.unsubscribed}"/>（历史未记录去重人数）</c:when><c:otherwise>退订人数 <c:out value="${statisticsMissingLabel}"/><c:if test="${empty campaignDetail.summary.statisticsStatus or campaignDetail.summary.statisticsReady or campaignDetail.summary.eventStatisticsAvailable}">（退订事件 <c:out value="${campaignDetail.summary.unsubscribed}"/>）</c:if></c:otherwise></c:choose></c:otherwise></c:choose></small></article>
        </section>

        <%@ include file="fragments/manual-campaign-receipts.jspf" %>
        <c:if test="${canManageHotCleanup}"><section class="content-section spaced-section" data-hot-cleanup data-base="${ctx}/campaigns/detail/hot-cleanup" data-shop="<c:out value="${campaignDetail.shopDomain}"/>" data-campaign="<c:out value="${campaignDetail.campaignId}"/>"><div class="section-heading"><div><h2>热数据清理</h2><p>核验不一致时，管理员可检查差异并决定是否清理。</p></div><button type="button" class="action-button" data-hot-cleanup-preview>检查并手动清理</button></div><p data-hot-cleanup-message aria-live="polite"></p></section></c:if>

        <section id="ga4-campaign-evaluation" class="content-section ga4-campaign-evaluation">
            <details class="ga4-campaign-evaluation-details">
            <summary class="section-heading ga4-campaign-evaluation-heading">
                <div>
                    <h2>GA4 活动级购买评估</h2>
                    <p>${empty campaignDetail.utmEnabled ? '查看此活动保存的 UTM 参数' : (campaignDetail.utmEnabled eq false ? '此活动发送时不附加 UTM 参数' : '按当前活动配置的 UTM 参数和活动 ID 汇总')}</p>
                </div>
                <span class="ga4-campaign-evaluation-summary-status">
                    <span class="status-pill neutral" data-campaign-utm-status>${empty campaignDetail.utmEnabled ? 'UTM 状态未返回' : (campaignDetail.utmEnabled eq false ? 'UTM 已关闭' : 'UTM 已启用')}</span>
                    <span class="status-pill neutral"><c:out value="${campaignDetail.ga4Evaluation.statusDisplayName}"/></span>
                    <i class="fa fa-chevron-down ga4-campaign-evaluation-toggle" aria-hidden="true"></i>
                </span>
            </summary>
            <div class="ga4-campaign-evaluation-body">
            <div class="ga4-utm-parameters" aria-label="当前活动 UTM 配置">
                <div><span>UTM 来源</span><code><c:out value="${campaignDetail.utmSource}"/></code></div>
                <div><span>UTM 媒介</span><code><c:out value="${campaignDetail.utmMedium}"/></code></div>
                <div><span>UTM 活动</span><code><c:out value="${campaignDetail.utmCampaign}"/></code></div>
                <div><span>UTM 内容</span><code><c:out value="${campaignDetail.utmContentDisplayName}"/></code></div>
            </div>
            <c:choose>
                <c:when test="${campaignDetail.ga4Evaluation.showMetrics}">
                    <c:if test="${not empty campaignDetail.ga4Evaluation.healthMessage}">
                        <p class="form-hint"><c:out value="${campaignDetail.ga4Evaluation.healthMessage}"/></p>
                    </c:if>
                    <div class="campaign-kpi-grid ga4-campaign-kpis">
                        <article><span>GA4 购买次数</span><strong><c:out value="${campaignDetail.ga4Evaluation.purchaseCountDisplay}"/></strong><small>活动级评估</small></article>
                        <article><span>GA4 购买收入</span><strong><c:out value="${campaignDetail.ga4Evaluation.purchaseRevenueDisplay}"/> <c:out value="${campaignDetail.ga4Evaluation.currency}"/></strong><small>GA4 报告口径</small></article>
                        <article><span>最后同步</span><strong class="ga4-sync-time"><time data-browser-time="<c:out value='${campaignDetail.ga4Evaluation.lastSyncedAt}'/>" datetime="<c:out value='${campaignDetail.ga4Evaluation.lastSyncedAt}'/>"><c:out value="${campaignDetail.ga4Evaluation.lastSyncedAt}"/></time></strong><small><c:out value="${campaignDetail.ga4Evaluation.reportingAttributionModel}"/></small></article>
                    </div>
                </c:when>
                <c:otherwise>
                    <div class="empty-state compact">
                        <i class="fa fa-line-chart"></i>
                        <strong><c:out value="${campaignDetail.ga4Evaluation.statusDisplayName}"/></strong>
                        <span><c:out value="${campaignDetail.ga4Evaluation.statusMessage}"/></span>
                    </div>
                </c:otherwise>
            </c:choose>
            <p class="form-hint">该指标独立于 Shopify 订单归因；订单、付款和退款仍以 Shopify 数据为准。</p>
            </div>
            </details>
        </section>

        <div class="campaign-detail-grid">
            <section class="content-section campaign-preview-panel">
                <div class="campaign-subject"><strong><c:out value="${campaignPreview.subject}"/></strong></div>
                <iframe id="campaign-preview-frame" title="活动邮件正文"
                        sandbox="allow-popups allow-popups-to-escape-sandbox" src="about:blank"
                        data-preview-src="${ctx}/campaigns/preview?shop=${campaignDetail.shopDomain}&amp;campaignId=${campaignDetail.campaignId}"></iframe>
            </section>
            <section class="content-section">
                <div class="section-heading"><div><h2>发送任务</h2><p>邮件发送服务的任务处理进度</p></div></div>
                <div id="campaign-job-list" aria-live="polite"><c:choose><c:when test="${empty campaignDetail.jobs}"><div class="empty-state compact"><i class="fa fa-clock-o"></i><strong>尚未创建发送任务</strong><span>活动批准后执行发送才会产生任务。</span></div></c:when><c:otherwise>
                    <div class="job-list"><c:forEach items="${campaignDetail.jobs}" var="job"><article><div><strong><c:out value="${providerAliases[job.provider]}"/> · <c:out value="${job.status}"/></strong><span><c:out value="${job.jobId}"/></span></div><div class="job-progress"><span style="width:${job.progressPercent}%"></span></div><small><c:out value="${job.processed}"/> / <c:out value="${job.total}"/> · 失败 <c:out value="${job.failed}"/></small></article></c:forEach></div>
                </c:otherwise></c:choose></div>
                <%@ include file="/WEB-INF/shared/campaign-link-clicks.jspf" %>
            </section>
        </div>

        <section class="content-section spaced-section campaign-test-history">
            <details class="campaign-test-history-details">
            <summary class="section-heading"><div><h2>测试邮件明细</h2><p>仅可在编辑活动时发送测试邮件</p></div><i class="fa fa-chevron-down" aria-hidden="true"></i></summary>
            <div class="campaign-test-history-body">
            <c:choose><c:when test="${empty campaignTestSendHistory}">
                <div class="empty-state compact"><i class="fa fa-envelope-o"></i><strong>暂无测试邮件记录</strong><span>保存活动后，可在编辑页面发送测试邮件。</span></div>
            </c:when><c:otherwise>
                <div class="campaign-test-history-scroll"><table class="status-table wide-table campaign-test-history-table"><thead><tr><th>测试时间</th><th>收件邮箱</th><th>邮件通道</th><th>发送状态</th><th>送达情况</th><th>发送/完成时间</th></tr></thead><tbody><c:forEach items="${campaignTestSendHistory}" var="testItem"><tr><td><time data-browser-time="<c:out value='${testItem.requestedAt}'/>" datetime="<c:out value='${testItem.requestedAt}'/>"><c:out value="${testItem.requestedAt}"/></time></td><td><c:out value="${testItem.recipientEmail}"/></td><td><c:out value="${providerAliases[testItem.provider]}"/></td><td><c:out value="${testItem.sendStatusDisplayName}"/><c:if test="${not empty testItem.lastErrorCode}"><small><c:out value="${testItem.lastErrorCode}"/></small></c:if></td><td><c:out value="${testItem.deliveryStatusDisplayName}"/><c:if test="${not empty testItem.deliveredAt}"><small><time data-browser-time="<c:out value='${testItem.deliveredAt}'/>" datetime="<c:out value='${testItem.deliveredAt}'/>"><c:out value="${testItem.deliveredAt}"/></time></small></c:if><c:if test="${not empty testItem.bouncedAt}"><small><time data-browser-time="<c:out value='${testItem.bouncedAt}'/>" datetime="<c:out value='${testItem.bouncedAt}'/>"><c:out value="${testItem.bouncedAt}"/></time></small></c:if></td><td><c:choose><c:when test="${not empty testItem.sentAt}"><time data-browser-time="<c:out value='${testItem.sentAt}'/>" datetime="<c:out value='${testItem.sentAt}'/>"><c:out value="${testItem.sentAt}"/></time></c:when><c:otherwise><time data-browser-time="<c:out value='${testItem.completedAt}'/>" datetime="<c:out value='${testItem.completedAt}'/>"><c:out value="${testItem.completedAt}" default="—"/></time></c:otherwise></c:choose></td></tr></c:forEach></tbody></table></div>
            </c:otherwise></c:choose>
            </div>
            </details>
        </section>

        <section class="content-section spaced-section">
            <div class="section-heading"><div><h2>收件人执行明细</h2><p>发送、送达、打开、点击和下单状态按用户归并显示</p></div><span class="section-count"><c:out value="${campaignDetail.summary.audience}"/> 人</span></div>
            <form class="campaign-filter-form" method="get" action="${campaignRecipientsUrl}" data-campaign-recipient-form>
                <input type="hidden" name="shop" value="${campaignDetail.shopDomain}"><input type="hidden" name="campaignId" value="${campaignDetail.campaignId}">
                <input type="hidden" name="size" value="10">
                <input name="q" value="${campaignFilter.search}" placeholder="客户姓名、邮箱或 ID">
                <select name="provider"><option value="ALL">全部通道</option><c:forEach items="${campaignDetail.providers}" var="item"><option value="${item}" ${campaignFilter.provider eq item ? 'selected' : ''}><c:out value="${providerAliases[item]}"/></option></c:forEach></select>
                <select name="lifecycle"><option value="ALL">全部状态</option><option value="PENDING" ${campaignFilter.lifecycle eq 'PENDING' ? 'selected' : ''}>待处理</option><option value="ACCEPTED" ${campaignFilter.lifecycle eq 'ACCEPTED' ? 'selected' : ''}>已接受</option><c:if test="${canFilterCampaignNoFeedback}"><option value="NO_FEEDBACK" ${campaignFilter.lifecycle eq 'NO_FEEDBACK' ? 'selected' : ''}>无回执</option></c:if><option value="DELIVERED" ${campaignFilter.lifecycle eq 'DELIVERED' ? 'selected' : ''}>已送达</option><option value="OPENED" ${campaignFilter.lifecycle eq 'OPENED' ? 'selected' : ''}>已打开</option><option value="CLICKED" ${campaignFilter.lifecycle eq 'CLICKED' ? 'selected' : ''}>已点击</option><option value="CONVERTED" ${campaignFilter.lifecycle eq 'CONVERTED' ? 'selected' : ''}>已下单</option><option value="FAILED" ${campaignFilter.lifecycle eq 'FAILED' ? 'selected' : ''}>失败</option><option value="UNKNOWN" ${campaignFilter.lifecycle eq 'UNKNOWN' ? 'selected' : ''}>结果未知</option><option value="BOUNCED" ${campaignFilter.lifecycle eq 'BOUNCED' ? 'selected' : ''}>退信</option><option value="UNSUBSCRIBED" ${campaignFilter.lifecycle eq 'UNSUBSCRIBED' ? 'selected' : ''}>退订</option><option value="COMPLAINT" ${campaignFilter.lifecycle eq 'COMPLAINT' ? 'selected' : ''}>投诉</option></select>
                <button class="action-button" type="submit"><i class="fa fa-search"></i>查询</button>
                <c:if test="${canExportCustomerData}"><button class="action-button campaign-export-button" type="submit" formaction="${ctx}/campaigns/detail/recipients/export" formmethod="post" data-campaign-recipient-export disabled title="请先执行查询"><i class="fa fa-file-excel-o"></i>导出查询结果</button></c:if>
            </form>
            <c:if test="${canExportCustomerData}"><details id="campaign-recipient-exports" class="campaign-export-panel" data-status-url="${campaignRecipientExportsUrl}" data-download-url="${ctx}/campaigns/detail/recipients/export/download" data-delete-url="${ctx}/campaigns/detail/recipients/export/delete"><summary class="campaign-export-heading"><div><strong>Excel 导出任务</strong><span>导出当前查询条件匹配的全部数据，文件保留 7 天</span></div><i class="fa fa-angle-down" aria-hidden="true"></i></summary><div id="campaign-recipient-export-list" class="campaign-export-list" aria-live="polite"><c:choose><c:when test="${empty recipientExports}"><div class="campaign-export-empty">尚未提交导出任务</div></c:when><c:otherwise><c:forEach items="${recipientExports}" var="exportJob"><article class="campaign-export-job"><div><strong><c:out value="${exportJob.status}"/></strong><span><c:out value="${exportJob.processedRows}"/> / <c:out value="${exportJob.totalRows}"/> 条</span></div><div class="campaign-export-actions"><c:if test="${exportJob.ready}"><a class="action-button" href="${ctx}/campaigns/detail/recipients/export/download?shop=${campaignDetail.shopDomain}&amp;jobId=${exportJob.jobId}"><i class="fa fa-download"></i>下载 Excel</a></c:if><c:if test="${exportJob.deletable}"><form method="post" action="${ctx}/campaigns/detail/recipients/export/delete" onsubmit="return confirm('确认删除这条导出记录及其文件吗？');"><input type="hidden" name="shop" value="${campaignDetail.shopDomain}"><input type="hidden" name="campaignId" value="${campaignDetail.campaignId}"><input type="hidden" name="jobId" value="${exportJob.jobId}"><input type="hidden" name="q" value="${campaignFilter.search}"><input type="hidden" name="provider" value="${campaignFilter.provider}"><input type="hidden" name="lifecycle" value="${campaignFilter.lifecycle}"><button class="action-button danger-text" type="submit"><i class="fa fa-trash-o"></i>删除</button></form></c:if></div></article></c:forEach></c:otherwise></c:choose></div></details></c:if>
            <div id="campaign-recipient-results" class="async-result-region" aria-live="polite">
                <div class="empty-state compact"><i class="fa fa-list-alt"></i><strong>尚未加载执行明细</strong><span>活动概况已显示</span></div>
            </div>
        </section>

        <c:if test="${canManageCampaigns && canViewCustomers && (campaignDetail.status eq 'DRAFT' or campaignDetail.status eq 'PENDING_APPROVAL')}">
        <dialog class="campaign-customer-dialog campaign-audience-preview-dialog"
                data-campaign-audience-preview-dialog aria-labelledby="campaign-audience-preview-title">
            <header class="campaign-customer-dialog-heading"><div><p class="eyebrow">批准前检查</p><h2 id="campaign-audience-preview-title">即将冻结的客户</h2></div><button class="icon-button dialog-close-button" type="button" data-campaign-audience-preview-close aria-label="关闭客户预览"><i class="fa fa-times"></i></button></header>
            <div class="campaign-customer-dialog-body campaign-audience-preview-body">
                <p class="system-notice compact">这是当前时点预览，正式批准时会按最新客户数据重新冻结。</p>
                <div class="empty-state compact" data-campaign-audience-preview-loading><i class="fa fa-spinner fa-spin"></i><strong>正在计算合格客户</strong><span>系统正在按正式冻结规则检查分群、标签、订阅、抑制和发送间隔。</span></div>
                <div class="empty-state compact" data-campaign-audience-preview-error hidden><i class="fa fa-exclamation-circle"></i><strong>客户预览加载失败</strong><span data-campaign-audience-preview-error-message>请稍后重试</span><button class="action-button" type="button" data-campaign-audience-preview-retry><i class="fa fa-refresh"></i>重新加载</button></div>
                <div data-campaign-audience-preview-content hidden>
                    <div class="campaign-audience-preview-summary"><span>当前合格客户</span><strong data-campaign-audience-preview-total role="status">尚未计算</strong><button class="action-button" type="button" data-campaign-audience-preview-count>计算总人数</button></div>
                    <div class="table-wrap campaign-audience-preview-table"><table class="status-table wide-table"><thead><tr><th>客户</th><th>邮箱</th><th>订阅状态</th><th>客户来源</th></tr></thead><tbody data-campaign-audience-preview-rows></tbody></table></div>
                    <div class="pagination-bar campaign-audience-preview-pagination"><button class="action-button" type="button" data-campaign-audience-preview-previous>上一页</button><span data-campaign-audience-preview-page>第 1 页</span><button class="action-button" type="button" data-campaign-audience-preview-next>下一页</button></div>
                </div>
            </div>
        </dialog>
        </c:if>
        <dialog id="campaign-customer-dialog" class="campaign-customer-dialog"
                aria-labelledby="campaign-customer-heading">
            <header class="campaign-customer-dialog-heading">
                <h2 id="campaign-customer-heading">客户详情</h2>
                <button class="icon-button dialog-close-button" type="button"
                        data-campaign-customer-close title="关闭客户详情" aria-label="关闭客户详情">
                    <i class="fa fa-times" aria-hidden="true"></i>
                </button>
            </header>
            <div id="campaign-customer-dialog-body" class="campaign-customer-dialog-body"></div>
        </dialog>
        <dialog id="campaign-customer-email-preview-dialog"
                class="template-preview-dialog customer-email-preview-dialog"
                aria-labelledby="campaign-customer-email-preview-title">
            <div class="template-preview-heading">
                <div><p class="eyebrow">客户实际内容</p><h2 id="campaign-customer-email-preview-title">营销邮件预览</h2></div>
                <button class="icon-button dialog-close-button" type="button"
                        data-campaign-customer-preview-close title="关闭预览" aria-label="关闭预览">
                    <i class="fa fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <div class="template-preview-body">
                <iframe id="campaign-customer-email-preview-frame" title="该客户收到的营销邮件"
                        sandbox src="about:blank"></iframe>
            </div>
        </dialog>
        <script src="${ctx}/shopify/js/customer-timeline.js?v=20261105-shanghai1"></script>
    </main>
</div>
<script src="${ctx}/shopify/js/campaign-schedule-window.js?v=20261211-10min"></script>
<div id="provider-alias-data" hidden><c:forEach items="${providerAliases}" var="entry"><span data-provider-code="<c:out value='${entry.key}'/>" data-provider-alias="<c:out value='${entry.value}'/>"></span></c:forEach></div>
<script>
    (function () {
        var providerAliases = {};
        document.querySelectorAll('#provider-alias-data [data-provider-code]').forEach(function (item) {
            providerAliases[item.dataset.providerCode] = item.dataset.providerAlias;
        });
        var dialog = document.getElementById('campaign-send-dialog');
        var openButton = document.getElementById('campaign-send-open');
        var cancelButton = document.getElementById('campaign-send-cancel');
        if (dialog && openButton && cancelButton) {
            openButton.addEventListener('click', function () {
                var form = document.getElementById('campaign-send-form');
                if (form && !form.reportValidity()) return;
                dialog.showModal();
            });
            cancelButton.addEventListener('click', function () { dialog.close(); });
            dialog.addEventListener('click', function (event) {
                if (event.target === dialog) dialog.close();
            });
        }

        var scheduleDialog = document.getElementById('campaign-schedule-dialog');
        var approveSchedule = document.getElementById('campaign-approve-schedule-open');
        var scheduleOpen = approveSchedule || document.getElementById('campaign-schedule-open');
        var scheduleClose = document.getElementById('campaign-schedule-close');
        var scheduleForm = document.getElementById('campaign-schedule-form');
        var scheduleLocal = document.getElementById('campaign-schedule-local');
        var scheduleInstant = document.getElementById('campaign-schedule-instant');
        var scheduleTime = document.getElementById('campaign-schedule-time');
        var scheduleAction = document.getElementById('campaign-schedule-action');

        function localDateTimeValue(date) {
            return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
                    .toISOString().slice(0, 16);
        }

        function hasAmbiguousLocalTime(date, requested) {
            var nextDay = new Date(date.getTime() + 24 * 60 * 60000);
            var offsetChange = nextDay.getTimezoneOffset() - date.getTimezoneOffset();
            return offsetChange > 0
                    && localDateTimeValue(new Date(date.getTime() + offsetChange * 60000)) === requested;
        }

        function normalizeInstantValue(value) {
            if (value === null || value === undefined || value === '') return null;
            var numeric = typeof value === 'number' ? value
                    : (/^-?\d+(\.\d+)?$/.test(String(value)) ? Number(value) : NaN);
            if (Number.isFinite(numeric)) {
                if (Math.abs(numeric) < 100000000000) numeric *= 1000;
                return new Date(numeric);
            }
            return new Date(value);
        }

        function showScheduledTime(value) {
            if (!scheduleTime) return;
            scheduleTime.dataset.scheduledAt = value || '';
            var date = normalizeInstantValue(value);
            scheduleTime.textContent = date && !isNaN(date.getTime())
                    ? date.toLocaleString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit',
                        hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
                    : '时间未设置';
        }

        showScheduledTime(scheduleTime ? scheduleTime.dataset.scheduledAt : '');
        if (scheduleDialog && scheduleOpen && scheduleForm && scheduleLocal) {
            var scheduleWindow = window.CampaignScheduleWindow;
            var zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '浏览器本地时区';
            setText('campaign-schedule-timezone', '按当前浏览器时区 ' + zone + ' 选择时间。' + scheduleWindow.message + '。');
            scheduleOpen.addEventListener('click', function () {
                var current = scheduleTime && scheduleTime.dataset.scheduledAt
                        ? normalizeInstantValue(scheduleTime.dataset.scheduledAt) : null;
                scheduleWindow.initialize(scheduleLocal, current, Date.now());
                if (approveSchedule) {
                    scheduleLocal.value = '';
                    scheduleInstant.value = '';
                    document.getElementById('campaign-approval-confirmation').checked =
                        document.querySelector('#campaign-approve-send-form [name="confirmNotSubscribed"]').checked;
                }
                scheduleLocal.setCustomValidity('');
                scheduleDialog.showModal();
            });
            scheduleClose.addEventListener('click', function () { scheduleDialog.close(); });
            scheduleDialog.addEventListener('click', function (event) {
                if (event.target === scheduleDialog) scheduleDialog.close();
            });
            scheduleLocal.addEventListener('input', function () {
                scheduleWindow.setBounds(scheduleLocal, Date.now());
                scheduleLocal.setCustomValidity('');
            });
            scheduleForm.addEventListener('submit', function (event) {
                var selected = new Date(scheduleLocal.value);
                var now = Date.now();
                scheduleWindow.setBounds(scheduleLocal, now);
                if (!scheduleLocal.value || !scheduleWindow.contains(selected, now)) {
                    event.preventDefault();
                    scheduleLocal.setCustomValidity(scheduleWindow.message);
                    scheduleLocal.reportValidity();
                    return;
                }
                if (localDateTimeValue(selected) !== scheduleLocal.value
                        || hasAmbiguousLocalTime(selected, scheduleLocal.value)) {
                    event.preventDefault();
                    scheduleLocal.setCustomValidity('此时间位于夏令时切换时段，请选择其他时间');
                    scheduleLocal.reportValidity();
                    return;
                }
                scheduleInstant.value = selected.toISOString();
            });
        }

        var previewFrame = document.getElementById('campaign-preview-frame');
        if (previewFrame) {
            window.addEventListener('load', function () {
                if (previewFrame.src === 'about:blank') previewFrame.src = previewFrame.dataset.previewSrc;
            }, { once: true });
        }

        var refreshLink = document.getElementById('campaign-detail-refresh');
        var campaignSnapshotRefresh = document.getElementById('campaign-snapshot-refresh');
        var campaignProgressUrl = '${campaignProgressUrl}';
        var approvalSending = !!document.getElementById('campaign-approval-sending');
        var approvalScheduling = !!document.getElementById('campaign-approval-scheduling');
        var autoRefresh = approvalScheduling || approvalSending || ${campaignDetail.summary.statisticsStatus eq 'INITIALIZING'
                || campaignDetail.snapshotBuilding
                || campaignDetail.status eq 'PREPARING'
                || campaignDetail.status eq 'SCHEDULED'
                || campaignDetail.status eq 'QUEUED'
                || campaignDetail.status eq 'RUNNING'
                || (campaignDetail.summary.statisticsStatus eq 'INCREMENTAL'
                    and (campaignDetail.status eq 'COMPLETED' or campaignDetail.status eq 'CANCELLED'))};
        var refreshTimer;
        var refreshInFlight = false;

        function setText(id, value) {
            var element = document.getElementById(id);
            if (element) element.textContent = value;
        }

        function deliveryRate(delivered, accepted) {
            var deliveredCount = Number(delivered) || 0;
            var acceptedCount = Number(accepted) || 0;
            return acceptedCount > 0 ? (deliveredCount * 100 / acceptedCount).toFixed(1) : '0.0';
        }

        function displayCampaignStatus(status) {
            var badge = document.getElementById('campaign-current-status');
            if ((status === 'COMPLETED' || status === 'CANCELLED') && badge && badge.dataset.archived === 'true') return '已归档';
            return ({ DRAFT: '草稿', PENDING_APPROVAL: '待审批', APPROVED: '已审批', PREPARING: '准备中', SCHEDULED: '已计划', RUNNING: '发送中', QUEUED: '已进入队列', PAUSED: '已暂停', COMPLETED: '已完成', CANCELLED: '已取消', FAILED: '失败' })[status] || status || '-';
        }
        function displaySnapshotStatus(status) {
            return ({ READY: '已完成', BUILDING: '计算中', PROCESSING: '计算中',
                FAILED: '失败' })[status] || status || '-';
        }

        function applySendGate(progress) {
            var waiting = progress.status === 'APPROVED' && progress.snapshotStatus !== 'READY';
            var confirmationCount = Number(progress.confirmationRequiredCount || 0);
            document.querySelectorAll('[data-campaign-send-gate]').forEach(function (element) {
                var gate = element.dataset.campaignSendGate;
                var visible = (gate === 'sendable' && progress.sendable)
                        || (gate === 'waiting' && waiting)
                        || (gate === 'consent' && progress.sendable && confirmationCount > 0);
                element.hidden = !visible;
            });
            var confirmation = document.getElementById('campaign-send-confirmation');
            var confirmationInput = document.getElementById('campaign-send-confirmation-input');
            if (confirmation) confirmation.hidden = confirmationCount <= 0;
            if (confirmationInput) confirmationInput.required = confirmationCount > 0;
            setText('campaign-confirmation-count', confirmationCount);
            setText('campaign-consent-count', confirmationCount);
            setText('campaign-snapshot-progress-note', '已检查 ' + progress.snapshotProcessedCount
                    + ' 条候选记录，当前冻结 ' + progress.summary.audience
                    + ' 位客户。页面会自动刷新，也可点击“刷新执行数据”。');
            var active = ['PREPARING', 'QUEUED', 'RUNNING', 'PAUSED'].includes(progress.status);
            document.querySelectorAll('[data-campaign-active-control]').forEach(function (element) {
                element.hidden = !active;
            });
        }

        function applyScheduleGate(progress) {
            if (approveSchedule) return;
            var scheduled = progress.status === 'SCHEDULED';
            document.querySelectorAll('[data-campaign-schedule-gate]').forEach(function (element) {
                var gate = element.dataset.campaignScheduleGate;
                element.hidden = gate === 'open' ? !(progress.sendable || scheduled) : !scheduled;
            });
            setText('campaign-schedule-open-label', scheduled ? '修改定时' : '定时发送');
            if (scheduleAction) scheduleAction.value = scheduled ? 'RESCHEDULE' : 'SCHEDULE';
            showScheduledTime(progress.scheduledAt);
            var error = document.getElementById('campaign-schedule-error');
            if (error) {
                error.textContent = progress.scheduleErrorSummary || '';
                error.hidden = !scheduled || !progress.scheduleErrorSummary;
            }
            var confirmation = document.getElementById('campaign-schedule-confirmation');
            var confirmationInput = document.getElementById('campaign-schedule-confirmation-input');
            var confirmationCount = Number(progress.confirmationRequiredCount || 0);
            if (confirmation) confirmation.hidden = confirmationCount <= 0;
            if (confirmationInput) confirmationInput.required = confirmationCount > 0;
            setText('campaign-schedule-confirmation-count', confirmationCount);
            if (!scheduled && !progress.sendable && scheduleDialog && scheduleDialog.open) {
                scheduleDialog.close();
            }
        }

        function renderJobs(jobs) {
            var host = document.getElementById('campaign-job-list');
            if (!host) return;
            host.replaceChildren();
            if (!jobs || jobs.length === 0) {
                var empty = document.createElement('div');
                empty.className = 'empty-state compact';
                var title = document.createElement('strong');
                title.textContent = '尚未创建发送任务';
                var note = document.createElement('span');
                note.textContent = '活动批准后执行发送才会产生任务。';
                empty.append(title, note);
                host.appendChild(empty);
                return;
            }
            var list = document.createElement('div');
            list.className = 'job-list';
            jobs.forEach(function (job) {
                var article = document.createElement('article');
                var heading = document.createElement('div');
                var title = document.createElement('strong');
                title.textContent = (providerAliases[job.provider] || '') + ' · ' + job.status;
                var id = document.createElement('span');
                id.textContent = job.jobId;
                heading.append(title, id);
                var bar = document.createElement('div');
                bar.className = 'job-progress';
                var fill = document.createElement('span');
                fill.style.width = job.progressPercent + '%';
                bar.appendChild(fill);
                var note = document.createElement('small');
                note.textContent = job.processed + ' / ' + job.total + ' · 失败 ' + job.failed;
                article.append(heading, bar, note);
                list.appendChild(article);
            });
            host.appendChild(list);
        }

        function engagementPeople(value) { return value == null ? '待核验' : value + ' 人'; }

        function applyStatisticsState(summary) {
            var ready = !summary.statisticsStatus || summary.statisticsReady === true;
            var partial = summary.statisticsStatus === 'FROZEN_PARTIAL';
            var archived = summary.statisticsStatus === 'ARCHIVE_PENDING';
            var historical = partial || archived;
            var missing = historical ? '历史未记录' : '待核验';
            var message = partial ? '已显示原固化统计，缺失字段标为历史未记录。' : archived ? '未找到完整历史固化统计，已有最终任务计数仍可查看。' : '统计正在后台准备，请稍后刷新。';
            if (partial && summary.savedLegacyEvents) message = '已显示历史保留统计，缺失字段标为历史未记录。';
            if (partial && (summary.preservedEventStatistics === true || (summary.statisticsAvailability && summary.statisticsAvailability.preservedEvents === true))) message += '（含历史保留的累计事件计数）';
            var notice = document.getElementById('campaign-statistics-state');
            if (notice) { notice.hidden = ready; notice.textContent = ready ? '' : message; }
            if (ready) return;
            function available(group, field) {
                if (summary.statisticsAvailability && Object.prototype.hasOwnProperty.call(summary.statisticsAvailability, group)) return summary.statisticsAvailability[group] === true;
                return summary[field] === true || (group === 'sending' && summary.statisticsStatus === 'INITIALIZING');
            }
            var sending = available('sending', 'sendingStatisticsAvailable');
            var outcomes = available('outcomes', 'outcomeStatisticsAvailable');
            var events = available('events', 'eventStatisticsAvailable');
            var finance = available('finance', 'financialStatisticsAvailable');
            if (!sending) { setText('campaign-send-progress', '—'); setText('campaign-send-note', historical ? '历史发送统计未记录' : message); }
            if (!outcomes) setText('campaign-delivered', '—');
            if (!sending || !outcomes) setText('campaign-delivery-rate', historical ? '历史发送基数未记录' : message);
            if (!events) setText('campaign-delivery-note', historical ? '打开、点击统计历史未记录' : message);
            else if (partial) setText('campaign-delivery-note', '打开 ' + (summary.openedRecipients == null ? missing : summary.openedRecipients + ' 人') + ' / ' + summary.opened + ' 次 · 点击 ' + (summary.clickedRecipients == null ? missing : summary.clickedRecipients + ' 人') + ' / ' + summary.clicked + ' 次');
            if (!finance) { setText('campaign-orders', '—'); setText('campaign-conversion-note', historical ? '转化统计历史未记录' : message); }
            var legacyRisk = partial && outcomes && events && summary.unsubscribedRecipients == null;
            if (outcomes && events && (summary.unsubscribedRecipients != null || legacyRisk)) {
                setText('campaign-risk', summary.bounced + summary.complained + (summary.unsubscribedRecipients == null ? summary.unsubscribed : summary.unsubscribedRecipients));
            } else setText('campaign-risk', '—');
            if (legacyRisk) setText('campaign-risk-label', '风险反馈（历史事件口径）');
            var unsubscribe = summary.unsubscribedRecipients != null ? '退订人数 ' + summary.unsubscribedRecipients
                    : legacyRisk ? '退订事件 ' + summary.unsubscribed + '（历史未记录去重人数）'
                    : '退订人数 ' + missing + (events ? '（退订事件 ' + summary.unsubscribed + '）' : '');
            setText('campaign-risk-note', '退信 ' + (outcomes ? summary.bounced : missing) + ' / 投诉 ' + (events ? summary.complained : missing) + ' / ' + unsubscribe);
            var saved = partial && summary.savedLegacyEvents ? summary.savedLegacyEvents : {};
            function savedCount(value) { return Number.isSafeInteger(value) && value >= 0; }
            if (!outcomes && savedCount(saved.delivered)) {
                setText('campaign-delivered-label', '送达累计记录');
                setText('campaign-delivered', saved.delivered + ' 次');
                setText('campaign-delivery-rate', '历史事件口径 · 去重送达人数历史未记录');
            }
            if (!finance && savedCount(saved.converted)) {
                setText('campaign-conversion-label', '转化累计记录');
                setText('campaign-orders', saved.converted + ' 次');
                setText('campaign-conversion-note', '原转化记录（历史事件口径）；订单、客户及金额历史未记录');
            }
            if (!outcomes && events && savedCount(saved.bounced)) {
                setText('campaign-risk-label', '风险反馈（历史事件口径）');
                setText('campaign-risk', (saved.bounced + summary.complained + summary.unsubscribed) + ' 次');
                setText('campaign-risk-note', '原退信记录 ' + saved.bounced + ' 次 / 投诉 ' + summary.complained + ' 次 / 退订事件 ' + summary.unsubscribed + ' 次（退订去重人数历史未记录）');
            }
        }

        function applyLegacySendingProgress(legacy, summary) {
            if (!legacy || !summary || !['FROZEN_PARTIAL','ARCHIVE_PENDING'].includes(summary.statisticsStatus)
                    || summary.sendingStatisticsAvailable === true || (summary.statisticsAvailability && summary.statisticsAvailability.sending === true)) return;
            var total = Number(legacy.total), processed = Number(legacy.processed), accepted = Number(legacy.accepted);
            if (![total,processed,accepted].every(function(value){return Number.isSafeInteger(value) && value >= 0;}) || processed > total || accepted > processed) return;
            setText('campaign-send-progress', (total === 0 ? 0 : Math.round(processed * 100 / total)) + '%');
            setText('campaign-send-note', '原最终任务计数：已处理 ' + processed + ' / ' + total + ' · 接受 ' + accepted);
            var outcomes = summary.outcomeStatisticsAvailable === true || (summary.statisticsAvailability && summary.statisticsAvailability.outcomes === true);
            if (!outcomes && summary.savedLegacyEvents && Number.isSafeInteger(summary.savedLegacyEvents.delivered) && summary.savedLegacyEvents.delivered >= 0) return;
            if (!outcomes) setText('campaign-delivery-rate', '原最终任务已接受 ' + accepted + '（送达数历史未记录）');
            else if (accepted >= summary.delivered && (accepted > 0 || summary.delivered === 0)) setText('campaign-delivery-rate', '送达率 ' + (accepted === 0 ? '0.0' : (summary.delivered * 100 / accepted).toFixed(1)) + '% · ' + summary.delivered + ' / ' + accepted + '（原最终任务计数）');
            else setText('campaign-delivery-rate', '原最终任务已接受 ' + accepted + '（历史送达口径待核验）');
        }

        function scheduleRefresh() {
            clearTimeout(refreshTimer);
            if (autoRefresh) refreshTimer = setTimeout(refreshProgress, 10000);
        }

        function applyProgress(progress) {
            if (approvalSending && (progress.status !== 'APPROVED' || progress.approvalSending === false) ||
                    approveSchedule && progress.status !== 'PENDING_APPROVAL' ||
                    approvalScheduling && (progress.status !== 'APPROVED' || !progress.scheduledAt)) {
                window.location.reload();
                return;
            }
            if (${campaignDetail.status eq 'SCHEDULED'} && progress.status !== 'SCHEDULED') {
                window.location.reload();
                return;
            }
            var summary = progress.summary;
            var statusBadge = document.getElementById('campaign-current-status');
            if (statusBadge) statusBadge.dataset.campaignStatus = (progress.status === 'COMPLETED' || progress.status === 'CANCELLED') && statusBadge.dataset.archived === 'true' ? 'ARCHIVED' : progress.status;
            setText('campaign-current-status', displayCampaignStatus(progress.status));
            setText('campaign-snapshot-status', displaySnapshotStatus(progress.snapshotStatus));
            setText('campaign-audience', summary.audience);
            setText('campaign-send-audience', summary.audience);
            setText('campaign-audience-note', progress.snapshotStatus === 'READY'
                    ? '审批后已固化' : '已检查 ' + progress.snapshotProcessedCount + ' 条候选记录');
            setText('campaign-send-progress', summary.progressPercent + '%');
            setText('campaign-send-note', summary.accepted + ' 接受 / ' + summary.failed
                    + ' 失败 / ' + summary.unknown + ' 结果未知');
            setText('campaign-delivered-label', '送达');
            setText('campaign-conversion-label', '转化');
            setText('campaign-delivered', summary.delivered);
            setText('campaign-delivery-rate', '送达率 ' + deliveryRate(summary.delivered, summary.accepted) + '% · ' + summary.delivered + ' / ' + summary.accepted);
            setText('campaign-delivery-note', '打开 ' + engagementPeople(summary.openedRecipients) + ' / ' + summary.opened + ' 次 · 点击 ' + engagementPeople(summary.clickedRecipients) + ' / ' + summary.clicked + ' 次');
            setText('campaign-orders', summary.orders + ' 单');
            setText('campaign-conversion-note', summary.convertedRecipients + ' 位客户 · ' + summary.netRevenue);
            setText('campaign-risk', summary.bounced + summary.complained + (summary.unsubscribedRecipients == null ? summary.unsubscribed : summary.unsubscribedRecipients));
            setText('campaign-risk-note', '退信 ' + summary.bounced + ' / 投诉 ' + summary.complained + ' / 退订人数 ' + (summary.unsubscribedRecipients == null ? '待核验（退订事件 ' + summary.unsubscribed + '）' : summary.unsubscribedRecipients));
            setText('campaign-risk-label', '风险反馈');
            applyStatisticsState(summary);
            applyLegacySendingProgress(progress.legacySendingProgress, summary);
            renderJobs(progress.jobs);
            applySendGate(progress);
            applyScheduleGate(progress);
            autoRefresh = approvalScheduling || approvalSending || summary.statisticsStatus === 'INITIALIZING' || ['PREPARING', 'SCHEDULED', 'QUEUED', 'RUNNING'].includes(progress.status)
                    || ['BUILDING', 'PROCESSING'].includes(progress.snapshotStatus)
                    || (summary.statisticsStatus === 'INCREMENTAL' && ['COMPLETED', 'CANCELLED'].includes(progress.status));
        }

        function refreshProgress(event) {
            if (event) event.preventDefault();
            if (refreshInFlight) return;
            refreshInFlight = true;
            if (refreshLink) refreshLink.classList.add('disabled');
            if (campaignSnapshotRefresh) campaignSnapshotRefresh.disabled = true;
            fetch(campaignProgressUrl, {
                credentials: 'same-origin',
                headers: { Accept: 'application/json' }
            }).then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            }).then(applyProgress).catch(function () {
                if (refreshLink) refreshLink.title = '刷新失败，请稍后重试';
                if (campaignSnapshotRefresh) campaignSnapshotRefresh.title = '刷新失败，请稍后重试';
            }).finally(function () {
                refreshInFlight = false;
                if (refreshLink) refreshLink.classList.remove('disabled');
                if (campaignSnapshotRefresh) campaignSnapshotRefresh.disabled = false;
                scheduleRefresh();
            });
        }

        if (refreshLink) {
            refreshLink.addEventListener('click', refreshProgress);
        }
        if (campaignSnapshotRefresh) campaignSnapshotRefresh.addEventListener('click', refreshProgress);
        if (refreshLink || campaignSnapshotRefresh) scheduleRefresh();

        var recipientForm = document.querySelector('[data-campaign-recipient-form]');
        var recipientHost = document.getElementById('campaign-recipient-results');
        var recipientRequest;
        var customerDialog = document.getElementById('campaign-customer-dialog');
        var customerDialogBody = document.getElementById('campaign-customer-dialog-body');
        var customerPreviewDialog = document.getElementById('campaign-customer-email-preview-dialog');
        var customerPreviewFrame = document.getElementById('campaign-customer-email-preview-frame');
        var customerRequest;
        var customerDialogScrollY = 0;
        var customerDialogScrollX = 0;
        var audiencePreviewOpen = document.querySelector('[data-campaign-audience-preview-open]');
        var audiencePreviewDialog = document.querySelector('[data-campaign-audience-preview-dialog]');
        var audiencePreviewLoading = document.querySelector('[data-campaign-audience-preview-loading]');
        var audiencePreviewError = document.querySelector('[data-campaign-audience-preview-error]');
        var audiencePreviewErrorMessage = document.querySelector('[data-campaign-audience-preview-error-message]');
        var audiencePreviewContent = document.querySelector('[data-campaign-audience-preview-content]');
        var audiencePreviewRows = document.querySelector('[data-campaign-audience-preview-rows]');
        var audiencePreviewTotal = document.querySelector('[data-campaign-audience-preview-total]');
        var audiencePreviewCount = document.querySelector('[data-campaign-audience-preview-count]');
        var audiencePreviewPage = document.querySelector('[data-campaign-audience-preview-page]');
        var audiencePreviewPrevious = document.querySelector('[data-campaign-audience-preview-previous]');
        var audiencePreviewNext = document.querySelector('[data-campaign-audience-preview-next]');
        var audiencePreviewRequest;
        var audiencePreviewCountRequest;
        var audiencePreviewCursors = [];
        var audiencePreviewRequestedPage = 1;
        var audiencePreviewCurrentPage = 1;
        var previewDialogTrigger;

        function audiencePreviewCell(row, value) {
            var cell = document.createElement('td');
            cell.textContent = value == null || value === '' ? '-' : String(value);
            row.appendChild(cell);
        }

        function renderAudiencePreview(data) {
            audiencePreviewRows.replaceChildren();
            (data.customers || []).forEach(function (customer) {
                var row = document.createElement('tr');
                audiencePreviewCell(row, customer.customerName);
                audiencePreviewCell(row, customer.email);
                audiencePreviewCell(row, customer.consentState);
                audiencePreviewCell(row, customer.sourceTypeDisplayName);
                audiencePreviewRows.appendChild(row);
            });
            if (!audiencePreviewRows.children.length) {
                var emptyRow = document.createElement('tr');
                var emptyCell = document.createElement('td');
                emptyCell.colSpan = 4;
                emptyCell.textContent = '当前没有符合冻结条件的客户';
                emptyRow.appendChild(emptyCell);
                audiencePreviewRows.appendChild(emptyRow);
            }
            audiencePreviewPage.textContent = '第 ' + audiencePreviewCurrentPage + ' 页';
            audiencePreviewPrevious.disabled = audiencePreviewCurrentPage === 1;
            audiencePreviewNext.disabled = !data.nextCursor;
            audiencePreviewLoading.hidden = true;
            audiencePreviewError.hidden = true;
            audiencePreviewContent.hidden = false;
        }

        function fetchAudiencePreview(parameters, request) {
            var query = new URLSearchParams({
                shop: '${campaignDetail.shopDomain}',
                campaignId: '${campaignDetail.campaignId}'
            });
            Object.keys(parameters).forEach(function (key) { query.set(key, parameters[key]); });
            return fetch('${ctx}/campaigns/detail/audience-preview?' + query.toString(), {
                headers: { 'Accept': 'application/json' },
                cache: 'no-store',
                signal: request.signal
            }).then(function (response) {
                return response.json().catch(function () { return {}; }).then(function (payload) {
                    if (!response.ok) {
                        throw new Error(payload.message || '无法加载客户预览，请稍后重试。');
                    }
                    return payload;
                });
            });
        }

        function loadAudiencePreview(page) {
            if (audiencePreviewRequest) audiencePreviewRequest.abort();
            var request = new AbortController();
            audiencePreviewRequest = request;
            audiencePreviewRequestedPage = page;
            audiencePreviewLoading.hidden = false;
            audiencePreviewError.hidden = true;
            audiencePreviewContent.hidden = true;
            fetchAudiencePreview({
                cursorPaging: 'true',
                cursor: audiencePreviewCursors[page - 1],
                size: '50'
            }, request).then(function (data) {
                if (audiencePreviewRequest !== request) return;
                audiencePreviewCurrentPage = page;
                audiencePreviewCursors[page] = data.nextCursor || '';
                renderAudiencePreview(data);
                if (page === 1 && !data.nextCursor && !audiencePreviewCountRequest) {
                    showAudiencePreviewTotal((data.customers || []).length);
                }
            }).catch(function (error) {
                if (audiencePreviewRequest !== request || error.name === 'AbortError') return;
                audiencePreviewLoading.hidden = true;
                audiencePreviewError.hidden = false;
                audiencePreviewErrorMessage.textContent = error.message || '无法加载客户预览，请稍后重试。';
            });
        }

        function showAudiencePreviewTotal(total) {
            audiencePreviewTotal.textContent = total + ' 位';
            audiencePreviewCount.hidden = true;
        }

        function loadAudiencePreviewTotal() {
            var request = new AbortController();
            audiencePreviewCountRequest = request;
            audiencePreviewCount.disabled = true;
            audiencePreviewTotal.textContent = '计算中…';
            fetchAudiencePreview({ countOnly: 'true' }, request).then(function (data) {
                if (audiencePreviewCountRequest !== request) return;
                showAudiencePreviewTotal(data.total);
            }).catch(function (error) {
                if (audiencePreviewCountRequest !== request || error.name === 'AbortError') return;
                audiencePreviewTotal.textContent = error.message || '计算失败，请重试';
                audiencePreviewCount.disabled = false;
            }).finally(function () {
                if (audiencePreviewCountRequest === request) audiencePreviewCountRequest = null;
            });
        }
        var customerDialogTrigger = null;

        function initializeCustomerTimeline() {
            var timelineRoot = customerDialogBody.querySelector('[data-customer-timeline]');
            if (timelineRoot && window.ShopifyCustomerTimeline) {
                window.ShopifyCustomerTimeline.init(timelineRoot);
            }
        }

        function openCustomerDetail(link) {
            if (!customerDialog || !customerDialogBody) return;
            if (customerRequest) customerRequest.abort();
            customerRequest = new AbortController();
            customerDialogScrollY = window.scrollY;
            customerDialogScrollX = window.scrollX;
            customerDialogTrigger = link;
            customerDialogBody.setAttribute('aria-busy', 'true');
            customerDialogBody.innerHTML = '<div class="async-loading campaign-customer-loading"><i class="fa fa-spinner fa-spin"></i><strong>正在加载客户详情</strong></div>';
            if (!customerDialog.open) {
                customerDialog.showModal();
                window.scrollTo(customerDialogScrollX, customerDialogScrollY);
            }
            fetch(link.dataset.detailUrl, {
                credentials: 'same-origin', signal: customerRequest.signal,
                headers: { Accept: 'text/html' }
            }).then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.text();
            }).then(function (html) {
                customerDialogBody.innerHTML = html;
                initializeCustomerTimeline();
            }).catch(function (error) {
                if (error.name === 'AbortError') return;
                customerDialogBody.innerHTML = '<div class="empty-state"><i class="fa fa-exclamation-circle"></i><strong>客户详情加载失败</strong><span>请关闭后重新打开</span></div>';
            }).finally(function () {
                customerDialogBody.removeAttribute('aria-busy');
            });
        }

        function loadRecipients(page) {
            if (!recipientForm || !recipientHost) return;
            var params = new URLSearchParams(new FormData(recipientForm));
            params.set('page', page || '1');
            var url = recipientForm.action + '?' + params.toString();
            if (recipientRequest && recipientRequest.url === url) return;
            if (recipientRequest) recipientRequest.controller.abort();
            var request = {url: url, controller: new AbortController()};
            recipientRequest = request;
            markRecipientExportUnqueried();
            recipientHost.setAttribute('aria-busy', 'true');
            recipientHost.innerHTML = '<div class="async-loading campaign-recipient-loading"><i class="fa fa-spinner fa-spin"></i><strong>正在加载执行明细</strong></div>';
            fetch(url, {
                credentials: 'same-origin', signal: request.controller.signal,
                headers: { Accept: 'text/html' }
            }).then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.text();
            }).then(function (html) {
                if (recipientRequest !== request) return;
                recipientHost.innerHTML = html;
                var currentParams = new URLSearchParams(new FormData(recipientForm));
                currentParams.set('page', page || '1');
                if (currentParams.toString() !== params.toString()
                        || recipientHost.querySelector('[data-campaign-recipient-syncing], [data-campaign-recipient-incomplete]')) {
                    markRecipientExportUnqueried();
                } else {
                    markRecipientExportQueried();
                }
            }).catch(function (error) {
                if (recipientRequest !== request || error.name === 'AbortError') return;
                markRecipientExportUnqueried();
                recipientHost.innerHTML = '<div class="empty-state compact"><i class="fa fa-exclamation-circle"></i><strong>执行明细加载失败</strong><span>请稍后重新查询</span></div>';
            }).finally(function () {
                if (recipientRequest === request) {
                    recipientRequest = null;
                    recipientHost.removeAttribute('aria-busy');
                }
            });
        }

        var recipientExportPanel=document.getElementById('campaign-recipient-exports'), recipientExportList=document.getElementById('campaign-recipient-export-list'), recipientExportButton=document.querySelector('[data-campaign-recipient-export]'), recipientExportTimer;
        function markRecipientExportUnqueried(){if(!recipientExportButton)return;recipientExportButton.disabled=true;recipientExportButton.title='请先执行查询';}
        function markRecipientExportQueried(){if(!recipientExportButton)return;recipientExportButton.disabled=false;recipientExportButton.title='导出当前查询条件的全部结果';}
        function exportStatusText(status){return {PENDING:'排队中',RUNNING:'生成中',READY:'已完成',FAILED:'生成失败',EXPIRED:'已过期'}[status]||status;}
        function renderRecipientExports(items){if(!recipientExportList)return false;recipientExportList.replaceChildren();if(!items||items.length===0){var empty=document.createElement('div');empty.className='campaign-export-empty';empty.textContent='尚未提交导出任务';recipientExportList.appendChild(empty);return false;}var active=false;items.forEach(function(job){active=active||job.status==='PENDING'||job.status==='RUNNING';var article=document.createElement('article');article.className='campaign-export-job '+String(job.status||'').toLowerCase();var summary=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span');title.textContent=exportStatusText(job.status);detail.textContent=(job.processedRows||0)+' / '+(job.totalRows||0)+' 条 · '+(job.progressPercent||0)+'%';summary.append(title,detail);article.appendChild(summary);var actions=document.createElement('div');actions.className='campaign-export-actions';if(job.status==='READY'){var link=document.createElement('a'),url=new URL(recipientExportPanel.dataset.downloadUrl,window.location.href);url.searchParams.set('shop',recipientForm.elements.shop.value);url.searchParams.set('jobId',job.jobId);link.href=url.toString();link.className='action-button';link.innerHTML='<i class="fa fa-download"></i>下载 Excel';actions.appendChild(link);}else if(job.status==='FAILED'){var error=document.createElement('span');error.className='campaign-export-error';error.textContent=job.errorSummary||'生成失败，请重新提交';article.appendChild(error);}if(job.status!=='PENDING'&&job.status!=='RUNNING'){var form=document.createElement('form');form.method='post';form.action=recipientExportPanel.dataset.deleteUrl;form.onsubmit=function(){return window.confirm('确认删除这条导出记录及其文件吗？');};[['shop',recipientForm.elements.shop.value],['campaignId',recipientForm.elements.campaignId.value],['jobId',job.jobId],['q',recipientForm.elements.q.value],['provider',recipientForm.elements.provider.value],['lifecycle',recipientForm.elements.lifecycle.value]].forEach(function(entry){var input=document.createElement('input');input.type='hidden';input.name=entry[0];input.value=entry[1];form.appendChild(input);});var remove=document.createElement('button');remove.type='submit';remove.className='action-button danger-text';remove.innerHTML='<i class="fa fa-trash-o"></i>删除';form.appendChild(remove);actions.appendChild(form);}if(actions.childElementCount)article.appendChild(actions);recipientExportList.appendChild(article);});return active;}
        function refreshRecipientExports(){if(!recipientExportPanel||!recipientExportPanel.open)return;clearTimeout(recipientExportTimer);fetch(recipientExportPanel.dataset.statusUrl,{credentials:'same-origin',headers:{Accept:'application/json'}}).then(function(response){if(!response.ok)throw new Error('HTTP '+response.status);return response.json();}).then(function(payload){if(renderRecipientExports(payload.items||payload))recipientExportTimer=setTimeout(refreshRecipientExports,2000);}).catch(function(){recipientExportTimer=setTimeout(refreshRecipientExports,5000);});}

        function reloadRecipientsForSelection(){markRecipientExportUnqueried();loadRecipients(1);}

        if (recipientForm && recipientHost) {
            recipientForm.addEventListener('input', markRecipientExportUnqueried);
            recipientForm.elements.provider.addEventListener('change', reloadRecipientsForSelection);
            recipientForm.elements.lifecycle.addEventListener('change', reloadRecipientsForSelection);
            recipientForm.addEventListener('submit', function (event) {
                if(event.submitter&&event.submitter.hasAttribute('data-campaign-recipient-export')){event.submitter.disabled=true;event.submitter.innerHTML='<i class="fa fa-spinner fa-spin"></i>已提交';return;}
                event.preventDefault();
                loadRecipients(1);
            });
            recipientHost.addEventListener('click', function (event) {
                var customerLink = event.target.closest('[data-campaign-customer-detail]');
                if (customerLink) {
                    event.preventDefault();
                    openCustomerDetail(customerLink);
                    return;
                }
                var link = event.target.closest('[data-campaign-recipient-page]');
                if (!link) return;
                event.preventDefault();
                loadRecipients(link.dataset.campaignRecipientPage);
            });
        }
        if(recipientExportPanel)recipientExportPanel.addEventListener('toggle',function(){clearTimeout(recipientExportTimer);if(recipientExportPanel.open)refreshRecipientExports();});

        if (customerDialog) {
            customerDialogBody.addEventListener('click', function (event) {
                var previewLink = event.target.closest('[data-customer-email-preview]');
                if (!previewLink || !customerPreviewDialog || !customerPreviewFrame) return;
                event.preventDefault();
                customerPreviewFrame.src = previewLink.href;
                if (!customerPreviewDialog.open) customerPreviewDialog.showModal();
            });
            customerDialog.querySelector('[data-campaign-customer-close]').addEventListener('click', function () {
                customerDialog.close();
            });
            customerDialog.addEventListener('click', function (event) {
                if (event.target === customerDialog) customerDialog.close();
            });
            customerDialog.addEventListener('close', function () {
                var returnFocus = customerDialogTrigger;
                var scrollX = customerDialogScrollX;
                var scrollY = customerDialogScrollY;
                if (customerRequest) customerRequest.abort();
                if (customerPreviewDialog && customerPreviewDialog.open) customerPreviewDialog.close();
                customerDialogBody.replaceChildren();
                customerDialogTrigger = null;
                if (returnFocus && document.contains(returnFocus)) {
                    returnFocus.focus({ preventScroll: true });
                }
                window.scrollTo(scrollX, scrollY);
            });
        }
        if (audiencePreviewOpen && audiencePreviewDialog) {
            audiencePreviewOpen.addEventListener('click', function () {
                previewDialogTrigger = audiencePreviewOpen;
                audiencePreviewCursors = [''];
                audiencePreviewTotal.textContent = '尚未计算';
                audiencePreviewCount.hidden = false;
                audiencePreviewCount.disabled = false;
                audiencePreviewDialog.showModal();
                loadAudiencePreview(1);
            });
            audiencePreviewDialog.querySelector('[data-campaign-audience-preview-close]')
                    .addEventListener('click', function () { audiencePreviewDialog.close(); });
            audiencePreviewDialog.querySelector('[data-campaign-audience-preview-retry]')
                    .addEventListener('click', function () { loadAudiencePreview(audiencePreviewRequestedPage); });
            audiencePreviewCount.addEventListener('click', loadAudiencePreviewTotal);
            audiencePreviewPrevious.addEventListener('click', function () {
                loadAudiencePreview(Math.max(1, audiencePreviewCurrentPage - 1));
            });
            audiencePreviewNext.addEventListener('click', function () {
                loadAudiencePreview(audiencePreviewCurrentPage + 1);
            });
            audiencePreviewDialog.addEventListener('click', function (event) {
                if (event.target === audiencePreviewDialog) audiencePreviewDialog.close();
            });
            audiencePreviewDialog.addEventListener('close', function () {
                if (audiencePreviewRequest) audiencePreviewRequest.abort();
                if (audiencePreviewCountRequest) audiencePreviewCountRequest.abort();
                audiencePreviewRequest = null;
                audiencePreviewCountRequest = null;
                if (previewDialogTrigger && document.contains(previewDialogTrigger)) {
                    previewDialogTrigger.focus({ preventScroll: true });
                }
                previewDialogTrigger = null;
            });
        }
        if (customerPreviewDialog && customerPreviewFrame) {
            customerPreviewDialog.querySelector('[data-campaign-customer-preview-close]').addEventListener('click', function () {
                customerPreviewDialog.close();
            });
            customerPreviewDialog.addEventListener('click', function (event) {
                if (event.target === customerPreviewDialog) customerPreviewDialog.close();
            });
            customerPreviewDialog.addEventListener('close', function () {
                customerPreviewFrame.src = 'about:blank';
            });
        }
    }());
</script>
<script data-merchant-action-handler>
(function () {
    document.querySelectorAll('form[data-merchant-action-form]').forEach(function (form) {
        form.addEventListener('submit', function (event) {
            if (event.defaultPrevented) return;
            if (form.dataset.submitting === 'true') {
                event.preventDefault();
                return;
            }
            var message = form.getAttribute('data-confirm-message');
            if (message && !window.confirm(message)) {
                event.preventDefault();
                return;
            }
            form.dataset.submitting = 'true';
            var button = form.querySelector('button[type="submit"]');
            if (button) {
                button.disabled = true;
                button.innerHTML = '<i class="fa fa-spinner fa-spin"></i>' + form.getAttribute('data-pending-label');
            }
        });
    });
}());
</script>
<script src="${ctx}/shopify/js/manual-campaign-receipts.js?v=20261028-followup"></script>
<script src="${ctx}/shopify/js/campaign-hot-cleanup.js?v=20261107-1"></script>
</body>
</html>
