package com.yskj.shopify.web.view;

import org.apache.catalina.startup.Tomcat;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.io.TempDir;
import javax.servlet.http.*;
import java.nio.file.Path;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;

class CampaignListContextJspRenderingTest {
    @TempDir Path temporary;
    static final String SEARCH="春季 A&B \"<tag>";
    static String encoded(String value){return URLEncoder.encode(value,StandardCharsets.UTF_8);}
    static Map<String,String> parameters(String href){
        var result=new LinkedHashMap<String,String>();String query=URI.create(href).getRawQuery();
        if(query!=null)for(String pair:query.split("&")){String[] p=pair.split("=",2);result.put(URLDecoder.decode(p[0],StandardCharsets.UTF_8),URLDecoder.decode(p.length>1?p[1]:"",StandardCharsets.UTF_8));}
        return result;
    }
    @Test @Timeout(120)
    void keepsOriginPageAndFiltersAcrossListDetailAndRefreshWithoutArbitraryReturnUrls() throws Exception {
        var tomcat=new Tomcat();tomcat.setBaseDir(temporary.toString());tomcat.setPort(0);
        tomcat.getConnector().setProperty("address","127.0.0.1");tomcat.getConnector().setURIEncoding("UTF-8");
        var ctx=tomcat.addWebapp("/web",Path.of("src/main/resources/META-INF/resources").toAbsolutePath().toString());
        ctx.setParentClassLoader(getClass().getClassLoader());ctx.setContainerSciFilter("org.springframework.web.SpringServletContainerInitializer");
        Tomcat.addServlet(ctx,"fixture",new HttpServlet(){@Override protected void doGet(HttpServletRequest req,HttpServletResponse res)throws java.io.IOException,javax.servlet.ServletException {
            req.setAttribute("logineduser",Map.of("lastName","测试用户","domainid","tenant","id","user"));
            req.setAttribute("selectedShop","store.example");req.setAttribute("campaignStatuses",List.of());
            req.setAttribute("campaignSearch",SEARCH);req.setAttribute("campaignStatus","COMPLETED");
            req.setAttribute("campaignFromDate","2026-10-01");req.setAttribute("campaignToDate","2026-11-12");
            req.setAttribute("campaignPage",Map.of("page",6,"pageSize",10,"total",77,"totalPages",8,"hasPrevious",true,"hasNext",true));
            req.setAttribute("campaigns",List.of(Map.of("shopDomain","store.example","campaignId","cmp&1","name","测试活动","status","COMPLETED","statusDisplayName","已完成","templateName","模板","audienceCount",291644,"snapshotStatus","READY")));
            var summary=new HashMap<String,Object>();for(String key:List.of("audience","recipients","accepted"))summary.put(key,291644);
            for(String key:List.of("pending","failed","unknown","complained","unsubscribed","orders","convertedRecipients","bounced"))summary.put(key,0);
            summary.put("delivered",222664);summary.put("opened",6892);summary.put("clicked",2017);summary.put("openedRecipients",6015);summary.put("clickedRecipients",648);summary.put("netRevenue","0.0000");summary.put("progressPercent",100);
            var detail=new HashMap<String,Object>();detail.put("shopDomain","store.example");detail.put("campaignId","cmp&1");detail.put("name","测试活动");detail.put("status","COMPLETED");detail.put("summary",summary);detail.put("jobs",List.of());detail.put("providers",List.of("INFOBIP"));detail.put("audienceReady",true);detail.put("snapshotStatus","READY");detail.put("ga4Evaluation",Map.of("configured",false,"showMetrics",false,"status","NOT_CONNECTED"));
            req.setAttribute("campaignDetail",detail);req.setAttribute("campaignFilter",Map.of("search","recipient filter","provider","ALL","lifecycle","ALL","page",9,"pageSize",80));req.setAttribute("campaignActors",Map.of());
            if(req.getParameter("runList")!=null){
                var runPage=Map.of("shop","store.example","page",1,"more",true,"search","task-001","rows",List.of(
                        Map.of("shop","store.example","id","r1","externalRun","r-1","externalCampaign","task-001","state","PAUSED",
                            "received",100,"variants",List.of(Map.of("campaignId","cmp&1","variant","A","template","t1","jobs",10),
                                Map.of("campaignId","cmp2","variant","B","template","t2","jobs",91)))));
                req.setAttribute("runs",runPage);
            }
            if(req.getParameter("multi")!=null){
                var active=new java.util.HashMap<String,Object>();
                active.put("shop","store.example");active.put("campaignId","cmp&1");
                active.put("binding",Map.of("applicationName","app","externalCampaignId","task-1","templateId","t1","provider","P"));
                var pageBatch=Map.of("batch","web-1","state","PENDING","processed",20,"queued",15,"duplicates",3,"excluded",2);
                if ("legacy".equals(req.getParameter("analytics"))) {
                    active.put("pageBatches",List.of(pageBatch));
                } else {
                    var page=new HashMap<String,Object>(pageBatch);
                    page.put("source","PAGE");
                    var api=Map.of("batch","web-from-api","state","ACCEPTED","source","API",
                            "processed",10,"queued",7,"duplicates",1,"excluded",2);
                    if ("api".equals(req.getParameter("batches"))) {
                        active.remove("binding");
                        active.put("submissionBatches",List.of(api,Map.of("source","API","batch","expired","state","UNAVAILABLE")));
                    } else {
                        active.put("submissionBatches",List.of(api,page));
                    }
                }
                active.put("runId","run-test");active.put("externalCampaign","plan-01");active.put("externalRun","r-1");
                active.put("state","OPEN");active.put("name","<script>alert(1)</script>多任务");
                active.put("variants",List.of(Map.of("id","cmp&1","variant","A","templateId","v1","templateName","邮件主版本"),
                        Map.of("id","cmp-2","variant","B","templateId","v2","templateName","新品模板")));
                active.put("summary",Map.of("frozen",4,"accepted",2,"failed",0,"unknown",1,"remaining",1,"cancelled",0,
                        "consistent",true,"held",1,"jobs",101,"consumed",3));
                var task=new HashMap<String,Object>(Map.of("jobId","job-2","unit",2,"status","COMPLETED","unknown",1,"quota","SETTLED","canReview",true,
                        "reservation","reserve-2","consumed",3,"generation",1,"proofId","p-001"));
                task.put("externalBatchIds",List.of("external-001","external-002"));
                task.putAll(Map.of("provider","INFOBIP","frozen",4,"remaining",1,"consistent",true,"failed",0));
                if(!"legacy".equals(req.getParameter("analytics"))) {
                    var evaluation="failed".equals(req.getParameter("analytics"))
                            ? Map.of("showMetrics",false,"statusDisplayName","同步失败","statusMessage","请检查连接")
                            : Map.of("showMetrics",true,"statusDisplayName","已同步","purchaseCountDisplay","2",
                                    "purchaseRevenueDisplay","88.25","currency","USD","lastSyncedAt","2026-12-19T08:00:00Z");
                    req.setAttribute("continuousInsights",Map.of("subject","新品 <script>alert(1)</script>","ga4Evaluation",evaluation,
                            "utmEnabled",!"failed".equals(req.getParameter("analytics")),
                            "utmSource","news","utmMedium","mail","utmCampaign","spring","utmContentDisplayName","banner"));
                }
                active.put("jobs",List.of(task));active.put("next","njob-2");
                active.put("actionProof","control-proof");active.put("exportProof","export-proof");active.put("actionUntil",123456L);
                active.put("idleCloseAt","2026-12-19T08:05:57.116896Z");
                active.put("asOf","2026-12-19T07:05:57Z");
                active.put("presentation",Map.of("firstJobLocal","2026-12-19 15:55:19","templateName","邮件主版本",
                        "hotRetentionDays",30,"lastArchiveLocal","2027-01-18 16:05:57"));
                active.put("engagement",Map.of("delivered",2,"opened",1));
                active.put("audience",Map.of("rows",List.of(Map.of("customerId","100","name","<script>hidden</script>",
                        "email","demo@example.org","state","ACCEPTED","paid",true,"delivered",true,"batch","test-batch"),
                        Map.of("customerId","imp_test","email","imported@example.org","source","IMPORTED","state","ACCEPTED"),
                        Map.of("state","REDACTED")),
                        "page",1,"more",true,"filter","ACCEPTED"));
                if("empty".equals(req.getParameter("people")))
                    active.put("audience",Map.of("queried",true,"rows",List.of(),"filter","OPENED","page",1));
                if("initial".equals(req.getParameter("people")))
                    active.put("audience",Map.of("queried",false,"job","","batch",""));
                active.put("archive",Map.of("published",true,"id","arc-77","revision",1,"delivered",2,
                        "issues",List.of(Map.of("type","PROOF_REQUIRED","owner","ops","due","2030-04-30"))));
                active.put("trace",List.of(Map.of("batch","erp-4","line",3,"jobId","job-2","state","ACCEPTED")));
                if(req.getParameter("collapsed")==null){
                    active.put("focusJob","job-2");active.put("selected",task);
                }
                req.setAttribute("continuousCampaign",active);
                req.setAttribute("continuousLabels",Map.of("cmp&1",Map.of("externalRun","r-1","variant","A",
                        "state","OPEN","displayName","节日追加","firstJobLocal","2026-12-19 15:55:19","lastArchiveLocal","2027-01-02 15:59:19")));
            }
            if(req.getParameter("real")!=null){
                req.setAttribute("continuousTestEnabled",true);
                req.setAttribute("continuousTestReady",true);
                req.setAttribute("canManageCampaigns",true);
                if(!"list".equals(req.getParameter("real"))){
                    var live=new HashMap<String,Object>();
                    live.put("templates", List.of(Map.of("name","<script>触达</script>","id","t1")));
                    live.put("providers",List.of("P","Q"));
                    live.put("applications",List.of(Map.of("name","<script>APP</script>","id","app")));
                    if(req.getParameter("real").startsWith("editor")){
                        live.put("segments",List.of(Map.of("id","g1","name","客户分组")));
                        live.put("tags",List.of("<script>vip</script>","二次购买"));
                        if(req.getParameter("real").equals("editor-append"))
                            live.put("current",Map.of("applicationId","app","externalCampaignId","task-1","templateId","t1","provider","P","runId","run1","campaignId","cmp"));
                        req.setAttribute("editor",live);
                        req.setAttribute("campaignBase","/campaigns");
                        req.getRequestDispatcher("/WEB-INF/shared/continuous-editor.jsp").forward(req,res);
                        return;
                    }
                    if("authorized".equals(req.getParameter("real")))
                        req.setAttribute("liveGrant",Map.of("externalCampaignId","approved","applicationId","app","templateId","t1","provider","P","limit",10));
                    if("open".equals(req.getParameter("real"))){
                        live.put("provider","P");
                        live.put("runId","run");live.put("campaignId","cmp");live.put("templateId","t1");live.put("state","OPEN");
                    }
                    req.setAttribute("liveTest",live);req.setAttribute("campaignBase","/campaigns");
                    req.setAttribute("liveCsrf","test");req.setAttribute("liveKey","key");
                    req.getRequestDispatcher("/WEB-INF/shared/continuous-live-test.jsp").forward(req,res);
                    return;
                }
            }
            String screen="detail".equals(req.getParameter("screen"))?"campaign-detail.jsp":"campaigns.jsp";
            req.getRequestDispatcher("/WEB-INF/"+req.getParameter("theme")+"/"+screen).forward(req,res);
        }});ctx.addServletMappingDecoded("/fixture","fixture");
        try {
            tomcat.start();String base="http://127.0.0.1:"+tomcat.getConnector().getLocalPort()+"/web/fixture";
            var client=HttpClient.newHttpClient();
            var live=fetch(client,base+"?real=new");
            var editor=fetch(client,base+"?real=editor");
            assertThat(editor.text()).contains("创建持续发送","基础客户分群","排除标签","确认并提交").doesNotContain("确认发送真实营销邮件");
            assertThat(editor.select("input[name=includeTags]")).hasSize(2);
            assertThat(editor.select("input[name=excludeSegmentIds]").val()).isEqualTo("g1");
            assertThat(editor.select("script").stream().map(org.jsoup.nodes.Element::data).toList()).noneMatch(code -> code.contains("触达") || code.contains("APP") || code.contains("vip"));
            var add=fetch(client,base+"?real=editor-append");
            assertThat(add.select("input[name=runId]").val()).isEqualTo("run1");
            assertThat(add.select("select[name=templateId]")).isEmpty();
            assertThat(live.text()).contains("真实发送","不改变订阅状态");
            assertThat(live.select("script").text()).doesNotContain("触达","APP");
            assertThat(live.select("#submit-form select[name=templateId] option")).hasSize(2);
            assertThat(live.select("#submit-form select[name=provider] option")).hasSize(3);
            assertThat(live.select("#authorize-form")).isEmpty();
            assertThat(live.select("details code").text()).contains("t1");
            assertThat(live.text()).contains("60 分钟","自动开启新一轮","500 人","60 秒").doesNotContain("24 小时","上限 10 人");
            assertThat(live.select("input[type=email]").val()).isEmpty();
            assertThat(live.select("input[name=confirmed][required]:not([checked])")).hasSize(1);
            var granted=fetch(client,base+"?real=authorized");
            assertThat(granted.select("pre").text()).contains("/openapi/v1/marketing/send","task-001","batch-001","templateId");
            assertThat(granted.select("#authorize-form")).isEmpty();
            var append=fetch(client,base+"?real=open");
            assertThat(append.select("select[name=templateId]")).isEmpty();
            assertThat(append.select("input[name=templateId]").val()).isEqualTo("t1");
            assertThat(append.select("input[name=provider]").val()).isEqualTo("P");
            assertThat(append.select("#authorize-form, select[name=provider]")).isEmpty();
            assertThat(append.select("#finish-form input[name=runId]").val()).isEqualTo("run");
            assertThat(append.text()).contains("追加","结束接收","查看任务与额度明细");
            for(String theme:List.of("shopify","shopify-theme2","mobile")) {
                var testList=fetch(client,base+"?theme="+theme+"&real=list");
                assertThat(testList.select("a[href*=continuous-test]")).isEmpty();
                assertThat(testList.select("a[href*=continuous-editor]")).hasSize(1);
                if(!"mobile".equals(theme)){
                    // The sidebar swaps only the main content and sidebar, not the document head.
                    assertThat(testList.select("link[rel=stylesheet][href*=/shopify/css/sms.css]")).hasSize(1);
                    assertThat(testList.select("#sms-workspace, script[src*=/shopify/js/sms.js]")).isEmpty();
                    assertThat(testList.select(".page-heading a[href*=continuous-editor]")).isEmpty();
                    var actions=testList.select(".section-heading-actions a.primary-button.compact");
                    assertThat(actions.eachText()).containsExactly("创建活动","创建持续发送");
                    assertThat(actions.select("i.fa.fa-plus")).hasSize(2);
                    var createLink=java.net.URI.create(actions.last().attr("href"));
                    assertThat(createLink.getPath().split(";")[0]).endsWith("/campaigns/continuous-editor");
                    assertThat(createLink.getQuery()).isEqualTo("shop=store.example");
                }
                var runs=fetch(client,base+"?theme="+theme+"&screen=list&runList=1");
                assertThat(runs.select(".cr-variant a")).hasSize(2);
                assertThat(runs.select(".cr-list").text()).contains("已暂停","task-001","91 个任务");
                assertThat(runs.select(".cr-variant a").first().attr("href")).contains("fromRuns=1","campaignId=cmp%261");
                assertThat(runs.select(".cr-list nav a").first().attr("href")).contains("page=2","view=continuous");
                var multi=fetch(client,base+"?theme="+theme+"&screen=detail&multi=1&listPage=6&listQ=x%26y&memberPage=1&memberState=ACCEPTED");
                var panel=multi.select(".run-panel");
                assertThat(panel.text()).contains("追加客户","API 对接信息","web-1","处理中");
                var batches = panel.select("details.rp-disclosure.rp-batches:not([open])");
                assertThat(batches.select("summary").text()).isEqualTo("提交批次 最近 20 批");
                assertThat(batches.select("table").attr("aria-label")).isEqualTo("提交批次，最近 20 批");
                assertThat(batches.select(".rp-disclosure-note").text()).contains("外部批次编号").doesNotContain("仅返回页面");
                assertThat(batches.select("a[data-run-tasks-link]").attr("href")).contains("showTasks=1").endsWith("#tasks");
                assertThat(batches.select("summary .rp-disclosure-badge").text()).isEqualTo("最近 20 批");
                assertThat(batches.select(".rp-batch-table thead th").eachText())
                        .containsExactly("外部批次编号","提交来源","提交时间","状态","已检查","已入队","重复","已过滤");
                assertThat(batches.select(".rp-batch-id").eachText()).containsExactly("web-from-api","web-1");
                assertThat(batches.select(".rp-batch-source").eachText()).containsExactly("API","页面");
                assertThat(batches.select(".rp-batch-status [data-state=ACCEPTED]").text()).isEqualTo("已受理");
                assertThat(batches.select(".rp-batch-status [data-state=PENDING]").text()).isEqualTo("处理中");
                assertThat(batches.select("td[data-label]").eachText()).containsExactly("10","7","1","2","20","15","3","2");
                assertThat(batches.select("td[data-cst]")).hasSize(2);
                var api = panel.select("details.rp-disclosure.rp-api:not([open])");
                assertThat(api.select("summary .rp-disclosure-badge").text()).isEqualTo("app");
                assertThat(api.select("dt span").eachText()).containsExactly("externalCampaignId","templateId","runId","provider");
                assertThat(api.select(".rp-api-value").eachText()).containsExactly("task-1","t1","run-test","P");
                assertThat(api.select("button[type=button].rp-api-copy").eachAttr("aria-label"))
                        .containsExactly("复制外部活动号","复制模板 ID","复制本轮 ID","复制发送通道");
                assertThat(api.select(".rp-disclosure-note").text()).contains("标准追加","极简追加","新的批次号");
                assertThat(panel.select("a[href*=continuous-editor]").attr("href")).contains("campaignId=cmp%261");
                assertThat(panel.text()).contains("发送进度","接收中","额度明细","reserve-2","erp-4","arc-77","多任务")
                        .doesNotContain("100%","核对本任务","p-001","PROOF_REQUIRED");
                assertThat(panel.select("script:not([src])")).isEmpty();
                assertThat(panel.select("script[src*=campaign-link-clicks.js]")).hasSize(1);
                assertThat(panel.select("#ga4-campaign-evaluation").text()).contains("GA4 活动级购买评估","已同步","88.25 USD","UTM 已启用");
                assertThat(panel.select(".ga4-utm-parameters code").eachText()).containsExactly("news","mail","spring","banner");
                assertThat(panel.select(".campaign-subject").text()).contains("新品 <script>alert(1)</script>");
                var frame=panel.select("#campaign-preview-frame");
                assertThat(frame.attr("sandbox")).doesNotContain("allow-scripts","allow-same-origin");
                assertThat(frame.attr("src")).contains("/campaigns/preview","shop=store.example","campaignId=cmp%261")
                        .isEqualTo(frame.attr("data-preview-src"));
                assertThat(panel.select("[data-campaign-link-clicks]").attr("data-campaign-link-clicks"))
                        .contains("/campaigns/link-clicks","shop=store.example","campaignId=cmp%261");
                assertThat(panel.select(".rp-job-summary progress").attr("value")).isEqualTo("3");
                assertThat(panel.select(".rp-job-summary article, .rp-job-summary .rp-id")).isEmpty();
                assertThat(panel.select(".rp-jobs-heading").text()).contains("101 个");
                assertThat(panel.select(".rp-jobs-heading a[data-run-tasks-link]").attr("href"))
                        .contains("showTasks=1","listPage=6","listQ=x%26y").endsWith("#tasks");
                assertThat(multi.select("style").html()).contains(".rp-bar{display:flex;overflow:hidden;height:1px;")
                        .doesNotContain("max-width:1460px");
                var failed=fetch(client,base+"?theme="+theme+"&screen=detail&multi=1&analytics=failed");
                assertThat(failed.select("#ga4-campaign-evaluation").text()).contains("同步失败","请检查连接","UTM 已关闭").doesNotContain("购买收入");
                var legacy=fetch(client,base+"?theme="+theme+"&screen=detail&multi=1&analytics=legacy");
                assertThat(legacy.select(".rp-batch-source").text()).isEqualTo("页面");
                var apiOnly=fetch(client,base+"?theme="+theme+"&screen=detail&multi=1&batches=api");
                assertThat(apiOnly.select(".rp-api")).isEmpty();
                assertThat(apiOnly.select(".rp-batches .rp-batch-source").eachText()).containsExactly("API","API");
                assertThat(apiOnly.select(".rp-batches tr:last-child td[data-label]").eachText()).containsExactly("—","—","—","—");
                assertThat(legacy.select("#ga4-campaign-evaluation").text()).contains("暂未返回").doesNotContain("购买收入");
                assertThat(panel.text()).contains("首次执行","2026-12-19 15:55:19","收件客户明细","结束接收","取消活动","导出筛选结果 CSV","已送达")
                    .doesNotContain("投递截止","auto_");
                var customerLink=panel.select(".rp-people a").first();
                assertThat(customerLink.attr("href")).contains("/campaigns/detail/customer","customerId=100","shop=store.example");
                assertThat(customerLink.attr("data-customer-detail-url")).isEqualTo(customerLink.attr("href"));
                assertThat(customerLink.hasAttr("target")).isFalse();
                var importedLink=panel.select(".rp-people a").get(1);
                assertThat(importedLink.attr("data-customer-detail-url")).contains("customerId=imp_test","shop=store.example");
                assertThat(panel.select(".rp-people a")).hasSize(2);
                assertThat(panel.select(".rp-people th").eachText()).containsExactly(
                        "客户 / 时间线","发送状态","送达时间","首次打开 / 点击","提交 / 执行时间","任务 / 外部批次");
                for(var row:panel.select(".rp-people tbody tr"))assertThat(row.select("td")).hasSize(6);
                assertThat(panel.select(".rp-people").text()).contains("无可用客户信息").doesNotContain("已核销","未核销");
                assertThat(multi.select("[data-customer-dialog-root] [data-customer-detail-dialog]")).hasSize(1);
                assertThat(multi.select("[data-customer-dialog-root] [data-customer-preview-dialog]")).hasSize(1);
                assertThat(multi.select("script[src*=customer-detail-dialog.js]")).hasSize(1);
                assertThat(multi.select("script[src*=customer-timeline.js]")).hasSize(1);
                assertThat(panel.select(".rp-table-nav a").attr("href")).contains("memberPage=2","memberState=ACCEPTED");
                assertThat(panel.select(".rp-table-nav a").attr("href")).contains("listPage=6","listQ=x%26y");
                assertThat(panel.select("#recipients button[data-run-people-export]:not([disabled])")).hasSize(1);
                assertThat(panel.select("#recipients #rp-people-export input[name=memberState]").val()).isEqualTo("ACCEPTED");
                assertThat(panel.select("form.rp-control input[name=confirmed]").val()).isEqualTo("no");
                assertThat(panel.select("a[href*=taskCursor]").attr("href")).contains("taskCursor=njob-2","listPage=6","listQ=x%26y");
                assertThat(panel.select("a[href*=jobId]").attr("href")).contains("jobId=job-2","campaignId=cmp%261");
                assertThat(panel.select(".rp-tabs a")).hasSize(2);
                assertThat(panel.select(".rp-tabs").text()).contains("邮件主版本","新品模板").doesNotContain("v1","v2");
                assertThat(panel.select(".rp-window").text()).contains("外部任务号","r-1","邮件模板","活动有效期","30 天","2027-01-18 16:05:57");
                var infoRows=panel.select(".rp-window > .rp-window-row");
                assertThat(infoRows).hasSize(2);
                assertThat(infoRows.get(0).text()).contains("外部任务号","邮件模板","活动有效期","热数据保留至")
                        .doesNotContain("开始接收","最后有效追加","首次执行");
                assertThat(infoRows.get(1).text()).contains("开始接收","最后有效追加","首次执行","预计停止接收");
                assertThat(panel.select(".rp-card h2").eachText()).startsWith("投递与互动","发送进度","额度明细","归档与核对");
                assertThat(multi.select("style").html())
                        .contains(".run-panel .rp-card h2,.run-panel .rp-jobs-heading h2{margin:0;color:inherit;font-size:15px")
                        .doesNotContain("#recipients *)))");
                assertThat(panel.select("summary").eachText()).doesNotContain("运行与关单信息");
                assertThat(panel.select("#tasks details[open]")).hasSize(1);
                assertThat(panel.select("#tasks .rp-external-batches").text()).contains("external-001","external-002");
                assertThat(panel.select("#tasks + #recipients")).hasSize(1);
                var collapsed=fetch(client,base+"?theme="+theme+"&screen=detail&multi=1&collapsed=1");
                assertThat(collapsed.select("#tasks details[open]")).isEmpty();
                assertThat(collapsed.select(".rp-people, .rp-table-nav")).isEmpty();
                assertThat(collapsed.text()).doesNotContain("demo@example.org");
                var initial=fetch(client,base+"?theme="+theme+"&screen=detail&multi=1&collapsed=1&people=initial");
                assertThat(initial.select("#recipients.content-section .section-heading h2").text()).isEqualTo("收件客户明细");
                assertThat(initial.select("#recipients .campaign-filter-form input[name=memberPage]").val()).isEqualTo("1");
                assertThat(initial.select("#recipients .campaign-filter-form button[data-run-people-export][disabled]")).hasSize(1);
                assertThat(initial.select("#recipients .empty-state").text()).contains("尚未加载执行明细");
                assertThat(initial.select(".rp-people, .rp-table-nav, [data-customer-detail-dialog]")).isEmpty();
                var empty=fetch(client,base+"?theme="+theme+"&screen=detail&multi=1&people=empty&memberState=OPENED");
                assertThat(empty.select("#recipients .empty-state").text()).contains("当前筛选条件下没有收件记录");
                assertThat(empty.select(".rp-people, .rp-table-nav")).isEmpty();
                assertThat(empty.select("#recipients a.action-button").attr("href")).contains("memberPage=1").endsWith("#recipients");
                var reopened=fetch(client,base+"?theme="+theme+"&screen=detail&multi=1&collapsed=1&showTasks=1");
                assertThat(reopened.select("#tasks details[open]")).hasSize(1);
                assertThat(reopened.select(".rp-people")).isEmpty();
                assertThat(panel.select(".rp-nav a").first().attr("href")).contains("page=6","q=x%26y");
                assertThat(panel.select("form[method=post]")).hasSize(2);
                assertThat(panel.select("form[method=post] input[name=proof]")).hasSize(2);
                var runList=fetch(client,base+"?theme="+theme+"&screen=list&multi=1");
                assertThat(runList.text()).contains("持续发送","r-1","节日追加","2026-12-19 15:55:19")
                        .doesNotContain("未执行","复制活动");
                var listing=fetch(client,base+"?theme="+theme+"&screen=list");
                var links=listing.select("a[href*=/campaigns/detail]");assertThat(links).hasSize(theme.equals("mobile")?1:2);
                String target=links.first().attr("href");var origin=parameters(target);
                assertThat(routePath(target)).isEqualTo(theme.equals("mobile")?"/web/mobile/campaigns/detail":"/web/campaigns/detail");
                assertThat(origin).containsEntry("shop","store.example").containsEntry("campaignId","cmp&1").containsEntry("listPage","6").containsEntry("listSize","10").containsEntry("listQ",SEARCH).containsEntry("listStatus","COMPLETED").containsEntry("listFromDate","2026-10-01").containsEntry("listToDate","2026-11-12");
                assertThat(links.eachAttr("href")).allMatch(target::equals);
                String sourceQuery=URI.create(target).getRawQuery();
                var detail=fetch(client,base+"?theme="+theme+"&screen=detail&"+sourceQuery+"&page=9&size=80&q=recipient&returnUrl="+encoded("https://evil.example/"));
                String back=detail.selectFirst(theme.equals("mobile")?"a.md-detail-back":"a.back-link").attr("href");
                assertThat(routePath(back)).isEqualTo(theme.equals("mobile")?"/web/mobile/campaigns":"/web/campaigns");
                assertThat(URI.create(back).getHost()).isNull();assertThat(back).doesNotContain("evil.example");
                assertThat(parameters(back)).containsEntry("shop","store.example").containsEntry("page","6").containsEntry("size","10").containsEntry("q",SEARCH).containsEntry("status","COMPLETED").containsEntry("fromDate","2026-10-01").containsEntry("toDate","2026-11-12");
                String refresh=detail.selectFirst(theme.equals("mobile")?".md-detail-toolbar a":"#campaign-detail-refresh").attr("href");
                assertThat(parameters(refresh)).containsEntry("listPage","6").containsEntry("listSize","10").containsEntry("listQ",SEARCH).containsEntry("listStatus","COMPLETED");
                var direct=fetch(client,base+"?theme="+theme+"&screen=detail&returnUrl="+encoded("//evil.example/"));
                String directBack=direct.selectFirst(theme.equals("mobile")?"a.md-detail-back":"a.back-link").attr("href");
                assertThat(parameters(directBack)).containsEntry("page","1").containsEntry("size","10").containsEntry("q","");assertThat(directBack).doesNotContain("evil.example");
            }
        } finally {tomcat.stop();tomcat.destroy();}
    }
    static Document fetch(HttpClient client,String uri)throws Exception {
        var response=client.send(HttpRequest.newBuilder(URI.create(uri)).build(),HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);return Jsoup.parse(response.body());
    }
    private static String routePath(String href){return URI.create(href).getPath().replaceAll(";jsessionid=[A-Za-z0-9._-]+", "");}
}
