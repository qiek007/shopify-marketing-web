package com.yskj.shopify.web.view;

import org.apache.catalina.startup.Tomcat;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.io.TempDir;

import javax.servlet.ServletException;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class StoreTransferJspRenderingTest {
    @TempDir Path temporary;

    @Test
    @Timeout(90)
    void approvalUsesSelectedOwnerAndPreservesVersionedActionsInBothThemes() throws Exception {
        Tomcat tomcat = new Tomcat();
        tomcat.setBaseDir(temporary.toString());
        tomcat.setPort(0);
        tomcat.getConnector().setProperty("address", "127.0.0.1");
        var context = tomcat.addWebapp("/web",
                Path.of("src/main/resources/META-INF/resources").toAbsolutePath().toString());
        context.setParentClassLoader(getClass().getClassLoader());
        context.setContainerSciFilter("org.springframework.web.SpringServletContainerInitializer");
        Tomcat.addServlet(context, "fixture", new HttpServlet() {
            @Override
            protected void doGet(HttpServletRequest request, HttpServletResponse response)
                    throws IOException, ServletException {
                var theme="shopify-theme2".equals(request.getParameter("theme"))?"shopify-theme2":"shopify";
                var move=new java.util.HashMap<String,Object>();
                move.put("state","OWNER");move.put("sourceSide",true);
                move.put("source","from.myshopline.com");move.put("target","destination-example.myshopify.com");
                move.put("full",request.getParameter("simple")==null);
                move.put("ready",request.getParameter("blocked")==null);move.put("gift",100L);
                move.put("summary",Map.of("balance",9998L,"consumed",2L));
                move.put("id","a".repeat(32));move.put("version",3L);move.put("grantVersion",7L);
                request.setAttribute("selectedShop",request.getParameter("other")==null?move.get("source"):move.get("target"));
                request.setAttribute("customConnectionCsrf","fixture-csrf");
                request.setAttribute("smsWorkspaceEnabled",true);
                request.setAttribute("canManageAccess",request.getParameter("readonly")==null);
                request.setAttribute("storeSmsQuota",Map.of("opened",true,"enabled",true,"available","USD 10.00",
                        "held","USD 0.01","spent","USD 2.35","discount","1.0000"));
                request.setAttribute("sourceProfile",Map.of("storeTransfer",move,"connectorLabel","Shopify 原生连接"));
                if(request.getParameter("shopline")!=null || request.getParameter("split")!=null || request.getParameter("scoped")!=null || request.getParameter("full")!=null || request.getParameter("readonly")!=null || request.getParameter("legacy")!=null){
                    request.setAttribute("connectorSyncCsrf","fixture-source-token");
                    request.setAttribute("currentStore",Map.of("shopDomain","from.myshopline.com","status","ACTIVE"));
                    request.setAttribute("shopifyStore",true);
                    request.setAttribute("canConfigureSender",request.getParameter("readonly")==null);
                    request.setAttribute("canConfigureStore",true);
                    request.setAttribute("liveControlsAvailable",true);
                    request.setAttribute("liveRefreshAvailable",request.getParameter("legacy")==null);
                    request.setAttribute("liveWorkflowEnabled",true);
                    request.setAttribute("primaryLive",Map.of("revision","0","enabled",true,"binding","8".repeat(64)));
                    request.setAttribute("sourceFilter",Map.of("multiple",true,"primaryLabel","Shopify · main.myshopify.com（主连接）",
                            "additional",List.of(Map.of("platform","Shopline","domain","extra.myshopline.com",
                                    "baseline",true,"connection","ACTIVE","addedAt","2026-12-10T02:03:04Z",
                                    "sync","ACTIVE","live","FAILED","lastSync","2026-12-25T14:11:21Z","version","4","id","b".repeat(32)),
                                    Map.of("platform","Shopline","domain","expired.myshopline.com","sync","EXPIRED","live","EXPIRED","version","3","id","c".repeat(32)),
                                    Map.of("platform","AUW","domain","auw","sync","PAUSED","live","PAUSED","version","2","id","d".repeat(32)),
                                    Map.of("platform","Shopify","domain","second","baseline",true,"sync","SYNCING","live","READY","version","1","id","e".repeat(32)),
                                    Map.of("platform","Shopify","domain","third","sync","QUEUED","live","READY","version","5","id","f".repeat(32)),
                                    Map.of("platform","Shopline","domain","active.myshopline.com","baseline",true,"sync","ACTIVE","live","READY","version","7","id","a".repeat(32),"liveSince","2026-12-26T06:40:12Z"))));
                    if(request.getParameter("shopline")!=null){
                        request.setAttribute("shopifyStore",false);
                        request.setAttribute("sourceFilter",Map.of("multiple",false));
                        request.setAttribute("primaryLive",Map.of("platform","SHOPLINE","enabled",true,"binding","c".repeat(64),"revision","5"));
                        request.setAttribute("shoplineSync",Map.of("pixelSetupStatus","已配置","authorizationStatus","AUTHORIZED",
                                "webhooksReady",20,"pixelRefreshKey","d".repeat(64),"statusLabel","已授权"));
                    }
                    if(request.getParameter("legacy")!=null){
                        request.setAttribute("sourceFilter",Map.of("multiple",true,"additional",List.of(
                                Map.of("platform","Shopline","domain","extra.myshopline.com","id","b".repeat(32),
                                        "sync","ACTIVE","live","OFF","lastSync","2026-12-25T14:11:21Z"))));
                    }
                    if(request.getParameter("split")!=null){
                        request.setAttribute("liveRefreshAvailable",false);
                        request.setAttribute("ga4Stores",Map.of("managed",true,"revision","1",
                                "properties",List.of(Map.of("property_id","properties/55","property_name","Shopify original","health","DATA",
                                        "zone_id","Asia/Shanghai","currency","USD","sync_version","6","busy","0")),
                                "sources",List.of(Map.of("id","primary","label","Shopify","property","properties/55"),
                                        Map.of("id","b".repeat(32),"label","Shopline"))));
                    }
                    if(request.getParameter("scoped")!=null){
                        request.setAttribute("ga4Stores",Map.of("managed",true,"revision","7",
                                "properties",List.of(Map.of("property_id","properties/55","health","DATA","sync_version","11","busy","0")),
                                "sources",List.of(Map.of("id","primary","label","Shopify","property","properties/55"),
                                        Map.of("id","b".repeat(32),"label","Shopline","hosts","b.test","property","properties/55"))));
                    }
                    request.setAttribute("ga4Connection",Map.of("propertyId","properties/55","status","CONNECTED","healthStatus","SYNC_FAILED"));
                    request.setAttribute("ga4SyncHistory",Map.of("noResponse",true,"lastSuccess","2026-12-03T03:28:24Z","lastFailure","2026-12-25T13:19:18Z"));
                }
                request.setAttribute("uiAssetBase","/"+theme);
                request.getRequestDispatcher("/WEB-INF/"+theme+"/stores.jsp").forward(request,response);
            }
        });
        context.addServletMappingDecoded("/fixture","fixture");
        try {
            tomcat.start();
            var client=HttpClient.newHttpClient();
            for(String theme:List.of("shopify","shopify-theme2")){
                String url="http://127.0.0.1:"+tomcat.getConnector().getLocalPort()+"/web/fixture?theme="+theme;
                for(String mode:List.of("full","simple","other","blocked","readonly","legacy","scoped","split","shopline")){
                    var response=client.send(HttpRequest.newBuilder(URI.create(url+"&"+mode+"=1")).build(),HttpResponse.BodyHandlers.ofString());
                    assertThat(response.statusCode()).as(theme+" "+mode).isEqualTo(200);
                    var page=Jsoup.parse(response.body());
                    // A partial navigation imports only the new main and sidebar, not the head.
                    var main=page.selectFirst("main.console-main");
                    var sms=main.select("[data-store-panel=sms-quota]");
                    if("readonly".equals(mode))assertThat(sms).isEmpty();
                    else {
                        assertThat(sms.select(".store-quota-metric strong").eachText())
                                .containsExactly("USD 10.00","USD 0.01","USD 2.35","1.0000");
                        var ledger=URI.create(sms.select("a").attr("href"));
                        assertThat(ledger.getPath().split(";")[0]).endsWith("/sms/billing");
                        String selectedShop = "other".equals(mode) ? "destination-example.myshopify.com" : "from.myshopline.com";
                        assertThat(ledger.getQuery()).isEqualTo("shop=" + selectedShop);
                    }
                    assertThat(main.select("link[href*=store-transfer-confirmation]")).hasSize(1);
                    assertThat(main.select("link[href*=store-domain-verification]")).hasSize(1);
                    assertThat(main.select("style[data-store-panel-fold-styles]").html())
                            .contains(".linked-store .linked-state", ".linked-store-action", ".linked-store-hint")
                            .doesNotContain(".linked-store { display:grid");
                    assertThat(main.select("style").html()).contains(".store-sync-timing");
                    if("shopline".equals(mode)){
                        var refresh=main.select(".store-live form.live-refresh");
                        assertThat(refresh).hasSize(1);
                        assertThat(refresh.select("[name=sourceId]").val()).isEqualTo("primary");
                        assertThat(refresh.select("[name=binding]").val()).isEqualTo("d".repeat(64));
                        assertThat(refresh.select("[name=sourceVersion]").val()).isEqualTo("5");
                        assertThat(main.select(".store-live form.live-control [name=binding]").val()).isEqualTo("c".repeat(64));
                        assertThat(main.select("[data-pixel-enable]")).isEmpty();
                        continue;
                    }
                    if("split".equals(mode)){
                        assertThat(main.select(".live-refresh")).isEmpty();
                        assertThat(main.select(".live-upgrade button[disabled]")).hasSize(2);
                        var sites=main.select(".ga4-sites > .ga4-site");
                        assertThat(sites).hasSize(2);
                        assertThat(main.select(".ga4-sites > :not(.ga4-site)")).isEmpty();
                        var primary=sites.get(0);
                        var second=sites.get(1);
                        assertThat(primary.select(".ga4-site-info").text()).contains("Shopify original","properties/55");
                        assertThat(primary.select("option[selected]").val()).isEqualTo("properties/55");
                        assertThat(primary.select("[data-fields=renew] [name=propertyName]").val()).isEqualTo("Shopify original");
                        assertThat(primary.select("input[type=file]").first().closest("fieldset").hasAttr("disabled")).isTrue();
                        assertThat(primary.select(".ga4-site-actions button").text()).contains("立即同步","编辑 GA4 连接");
                        assertThat(second.select(".ga4-site-info").text()).contains("Shopline","未连接").doesNotContain("properties/55");
                        assertThat(second.select(".ga4-site-actions form")).isEmpty();
                        assertThat(second.select("option[selected]").text()).isEqualTo("新建独立连接");
                        assertThat(second.select("fieldset:not([disabled]) input[type=file][required]")).hasSize(1);
                        assertThat(second.select("[data-fields=new] input[name=propertyId]").val()).isEmpty();
                        assertThat(second.select("option[data-mode=reuse]").val()).isEqualTo("properties/55");
                        assertThat(main.select("dialog[id^=ga4-site-]").eachAttr("id")).containsExactly("ga4-site-0","ga4-site-1");
                        continue;
                    }
                    if("scoped".equals(mode)){
                        var binds=main.select("form[action$=/settings/ga4/store-bind]");
                        assertThat(binds).hasSize(2);
                        assertThat(binds.select("[name=ga4Source]").eachAttr("value")).containsExactly("primary","b".repeat(32));
                        assertThat(binds.select("[name=revision]").eachAttr("value")).containsOnly("7");
                        assertThat(binds.select("fieldset[disabled] input[type=file]")).hasSize(2);
                        assertThat(main.select("form[action$=/settings/ga4/store-sync] [name=syncVersion]").eachAttr("value")).containsExactly("11");
                        assertThat(main.select("#ga4-connection-dialog")).isEmpty();
                        continue;
                    }
                    if("legacy".equals(mode)){
                        assertThat(main.select(".linked-store form")).isEmpty();
                        assertThat(main.select(".linked-store button[disabled]")).hasSize(1);
                        assertThat(main.select(".linked-store-action").text()).contains("请更新核心服务后刷新");
                        continue;
                    }
                    if("full".equals(mode) || "readonly".equals(mode)){
                        assertThat(main.select("#store-quota-summary, #store-transactional-heading, details.store-sender-details, "
                                + "#store-pixel-summary, #store-ga4-summary, details.store-member-details")
                                .stream().map(el->el.id().isEmpty()?el.className():el.id()).toList())
                                .containsExactly("store-quota-summary","store-transactional-heading","store-sender-details",
                                        "store-pixel-summary","store-ga4-summary","store-member-details");
                        var rows=main.select("table.status-table.wide-table > tbody > tr");
                        assertThat(rows).hasSize(7);
                        assertThat(rows.select("tr.linked-store")).hasSize(6);
                        for(var row:rows){
                            assertThat(row.children()).hasSize(7);
                            assertThat(row.select(".store-identity .store-avatar")).hasSize(1);
                            assertThat(row.select("td:nth-child(7) .store-sync-cell .store-sync-timing")).hasSize(1);
                        }
                        var linked=rows.get(1);
                        assertThat(rows.get(0).select(".store-identity .cell-note").last().text()).isEqualTo("Shopify 原生连接");
                        assertThat(linked.select(".store-main-label").text()).isEqualTo("Shopline 连接器");
                        assertThat(linked.child(1).text()).isEqualTo("ACTIVE");
                        assertThat(linked.select(".status-pill").text()).isEqualTo("ACTIVE");
                        assertThat(linked.select(".sync-state").eachText()).containsExactly("COMPLETED","COMPLETED","COMPLETED");
                        assertThat(linked.select("time").eachAttr("data-browser-time")).containsExactly(
                                "2026-12-10T02:03:04Z","2026-12-25T14:11:21Z");
                        assertThat(linked.select("time[data-browser-time-format]")).isEmpty();
                        assertThat(rows.get(2).select("time")).isEmpty();
                        assertThat(rows.get(2).text()).contains("需重新授权").doesNotContain("COMPLETED");
                        assertThat(rows.get(3).text()).contains("已暂停").doesNotContain("COMPLETED");
                        assertThat(rows.get(4).text()).contains("同步中").doesNotContain("COMPLETED");
                        assertThat(rows.get(5).text()).contains("等待同步").doesNotContain("COMPLETED");
                    }
                    if("readonly".equals(mode)){
                        assertThat(page.select(".linked-store button,.linked-store form")).isEmpty();
                        assertThat(main.select("form[action$=/stores/live]")).isEmpty();
                        continue;
                    }
                    if("full".equals(mode)){
                        assertThat(main.select(".store-live form.live-refresh button[disabled]")).hasSize(1);
                        var refreshed=main.select(".store-live form.live-refresh:has(button:not([disabled]))");
                        assertThat(refreshed).hasSize(1);
                        assertThat(refreshed.select("[name=sourceId]").val()).isEqualTo("a".repeat(32));
                        assertThat(refreshed.select("[name=sourceVersion]").val()).isEqualTo("7");
                        assertThat(refreshed.select("[name=liveMode]").val()).isEqualTo("REFRESH");
                        assertThat(refreshed.select("[name=_connectorSyncCsrf]").val()).isEqualTo("fixture-source-token");
                        assertThat(refreshed.select("button:not([disabled])").text()).contains("更新采集配置");
                        assertThat(main.select(".live-row .store-panel-badge").text()).contains("采集已开启");
                        assertThat(main.select("style").html()).contains("grid-template-columns:subgrid");
                        var live=main.select(".store-live form.live-control[action$=/stores/live]");
                        assertThat(live).hasSize(4);
                        assertThat(live.select("input[name=sourceId]").eachAttr("value")).containsExactly("primary","b".repeat(32),"e".repeat(32),"a".repeat(32));
                        assertThat(live.select("input[name=liveMode]").eachAttr("value")).containsExactly("OFF","ON","OFF","OFF");
                        assertThat(live.select("input[name=sourceVersion]").eachAttr("value")).containsExactly("0","4","1","7");
                        assertThat(live.select("input[name=_connectorSyncCsrf]").eachAttr("value")).containsOnly("fixture-source-token");
                        assertThat(live.select("input[name=binding]")).hasSize(1);
                        assertThat(live.select("button").get(1).attr("title")).contains("extra.myshopline.com","自动营销邮件");
                        assertThat(main.select(".store-live .live-row")).hasSize(7);
                        var sync=page.select(".linked-store form[action$=/stores/sources/sync]");
                        assertThat(sync).hasSize(2);
                        assertThat(sync.select("button[type=submit]:not([disabled])")).hasSize(2);
                        assertThat(sync.select("input[name=sourceId]").val()).isEqualTo("b".repeat(32));
                        assertThat(sync.select("input[name=sourceVersion]").val()).isEqualTo("4");
                        assertThat(sync.select("input[name=_connectorSyncCsrf]").val()).isEqualTo("fixture-source-token");
                        assertThat(page.select(".linked-store button[disabled]")).hasSize(4);
                        assertThat(page.select(".linked-store-hint").text()).contains("续授权");
                        assertThat(page.select(".store-identity a[href*=products]")).isEmpty();
                        assertThat(page.select(".linked-store").text()).contains("Shopline","extra.myshopline.com","配置失败").doesNotContain("同步正常");
                        assertThat(page.select("form[action$=/stores/sync] button").text()).contains("同步主网店");
                        assertThat(page.select("#store-pixel-summary").text()).contains("主网店");
                        assertThat(page.text()).contains("营销店铺共用一个 GA4 属性","该属性历史记录","GA4 连接器未返回报表");
                    }
                    var card=page.select("#installed-transfer");
                    if("other".equals(mode)){
                        assertThat(card).isEmpty();
                        continue;
                    }
                    assertThat(card.select("form[action=/web/stores/installed-transfer][method=post]")).hasSize(1);
                    assertThat(card.select("[name=_connectionCsrf]").val()).isEqualTo("fixture-csrf");
                    assertThat(card.select("[name=grantVersion]").val()).isEqualTo("7");
                    assertThat(card.select("[name=expectedVersion]").val()).isEqualTo("3");
                    assertThat(card.select("[value=DECLINE][formnovalidate]")).hasSize(1);
                    if("blocked".equals(mode)){
                        assertThat(card.select("button")).hasSize(1);
                        assertThat(card.text()).contains("服务暂未就绪");
                        continue;
                    }
                    assertThat(card.select("[name=confirmTarget][required]").val()).isEmpty();
                    assertThat(card.select("#transfer-domain").attr("placeholder")).doesNotContain("myshopify.com");
                    assertThat(card.select("input[name=confirmTarget][required]")).hasSize(1);
                    assertThat(card.select("input[name=acknowledged][required]")).hasSize(1);
                    assertThat(card.select("input[checked]")).isEmpty();
                    if("simple".equals(mode)){
                        assertThat(card.select("button[value=APPROVE]")).hasSize(1);
                        assertThat(card.text()).contains("原店冻结").doesNotContain("迁入余额");
                    }else{
                        assertThat(card.select("button[value=MERGE_APPROVE]")).hasSize(1);
                        assertThat(card.text()).contains("迁入余额","9998","历史核销","原管理机构");
                    }
                }
            }
        }finally{tomcat.stop();tomcat.destroy();}
    }
}
