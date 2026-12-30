package com.yskj.shopify.web.view;

import org.apache.catalina.startup.Tomcat;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import javax.servlet.http.*;
import java.net.URI;
import java.net.http.*;
import java.nio.file.Path;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;

class CampaignDraftAudienceJspRenderingTest {
    @TempDir Path temporary;

    @Test void rendersSavedMultiSelectionsAndPreviewOnlyForAuthorizedDrafts() throws Exception {
        var tomcat = new Tomcat();
        tomcat.setBaseDir(temporary.toString());
        tomcat.setPort(0);
        tomcat.getConnector().setProperty("address","127.0.0.1");
        var ctx = tomcat.addWebapp("/web", Path.of("src/main/resources/META-INF/resources").toAbsolutePath().toString());
        ctx.setParentClassLoader(getClass().getClassLoader());
        ctx.setContainerSciFilter("org.springframework.web.SpringServletContainerInitializer");
        Tomcat.addServlet(ctx,"fixture",new HttpServlet() {
            @Override protected void doGet(HttpServletRequest req, HttpServletResponse res)
                    throws java.io.IOException, javax.servlet.ServletException {
                var editor = new HashMap<String,Object>(Map.of("campaignId","draft-1","existing",true,
                        "status",req.getParameter("status"),"segmentId","seg-a","segmentTagRelation","OR",
                        "includeTags",List.of("VIP"),"excludeTags",List.of("Blocked"),"providers",List.of(),
                        "providerSelections",Map.of(),"campaignVariablesJson","{}"));
                editor.put("templateId","template-1");
                editor.put("name","活动 \"A\" & B");
                editor.put("utmSource","newsletter");
                if ("false".equals(req.getParameter("utmEnabled"))) editor.put("utmEnabled", false);
                if (!"old".equals(req.getParameter("model"))) {
                    editor.put("segmentIds",List.of("seg-a","deleted"));
                    editor.put("excludeSegmentIds",List.of("seg-b","removed-exclusion"));
                }
                req.setAttribute("editorCampaign",editor);
                req.setAttribute("logineduser",Map.of("lastName","测试用户","domainid","tenant","id","user"));
                req.setAttribute("selectedShop","store.example");
                req.setAttribute("canManageCampaigns",!"viewer".equals(req.getParameter("role")));
                if (!"blocked".equals(req.getParameter("role"))) req.setAttribute("draftDispatchVersion","3");
                if ("new".equals(req.getParameter("role"))) editor.put("existing",false);
                req.setAttribute("canPreviewDraftAudience","yes".equals(req.getParameter("access")));
                req.setAttribute("customerTags",List.of("VIP","Blocked"));
                req.setAttribute("senderSettings",List.of(Map.of("provider","SENDGRID","fromHeader","sender@example.com")));
                req.setAttribute("templates",List.of(Map.of("templateId","template-1","name","邮件模板")));
                req.setAttribute("segments",List.of(Map.of("segmentId","seg-a","name","分群 A","ruleSummary","规则 A"),
                        Map.of("segmentId","seg-b","name","分群 B","ruleSummary","规则 B")));
                if (req.getParameter("continuous") != null) {
                    String theme=req.getParameter("theme");
                    req.setAttribute("uiTheme",theme.equals("shopify-theme2")?"theme2":"classic");
                    req.setAttribute("uiAssetBase","/"+theme);
                    req.setAttribute("activeMenu","campaigns");
                    req.setAttribute("currentPath","campaigns");
                    req.setAttribute("canViewCampaigns",true);
                    req.setAttribute("canViewCustomers",!"viewer".equals(req.getParameter("role")));
                    req.setAttribute("accessibleShops",List.of(Map.of("shopDomain","store.example","displayName","测试店铺")));
                    req.setAttribute("campaignBase",theme.equals("mobile")?"/mobile/campaigns":"/campaigns");
                    var batch = new HashMap<String,Object>();
                    batch.put("segments",List.of(Map.of("id","seg-a","name","分群 A","ruleSummary","规则 A"),
                            Map.of("id","seg-b","name","分群 B")));
                    batch.put("tags",List.of("VIP","Blocked"));
                    if ("append".equals(req.getParameter("continuous"))) {
                        batch.put("current",Map.of("campaignId","c1","name","正在发送","runId","r1"));
                    } else {
                        batch.put("applications",List.of(Map.of("name","应用","id","app")));
                    }
                    req.setAttribute("editor",batch);
                    req.getRequestDispatcher("/WEB-INF/shared/continuous-editor.jsp").forward(req,res);
                    return;
                }
                req.getRequestDispatcher("/WEB-INF/"+req.getParameter("theme")+"/campaign-editor.jsp").forward(req,res);
            }
        });
        ctx.addServletMappingDecoded("/fixture","fixture");
        try {
            tomcat.start();
            String base = "http://127.0.0.1:"+tomcat.getConnector().getLocalPort()+"/web/fixture?theme=";
            var client = HttpClient.newHttpClient();
            for (String theme:List.of("shopify","shopify-theme2","mobile")) {
                for (String mode:List.of("create","append")) {
                    var page=render(client,base+theme+"&status=DRAFT&continuous="+mode);
                    if (theme.equals("mobile")) {
                        assertThat(page.select(".mobile-header")).hasSize(1);
                        assertThat(page.select(".nav-item")).isEmpty();
                    } else {
                        assertThat(page.select(".shop-switcher option[selected]").val()).isEqualTo("store.example");
                        assertThat(page.select(".nav-item.active").attr("href")).isEqualTo("/web/campaigns?shop=store.example");
                    }
                    assertThat(page.select(".campaign-audience-tags details.customer-tag-select")).hasSize(4);
                    assertThat(page.select("[name=segmentTagRelation][checked]").val()).isEqualTo("AND");
                    assertThat(page.select("[name=includeTagMode][checked]").val()).isEqualTo("ANY");
                    assertThat(page.select("[name=segmentIds]").eachAttr("value")).containsExactly("seg-a","seg-b");
                    assertThat(page.select("[name=excludeTags]").eachAttr("value")).containsExactly("VIP","Blocked");
                    assertThat(page.select("#editor [name=allCustomersConfirmed], #editor [name=confirmNotSubscribed]")).hasSize(2);
                    assertThat(page.select("#review[hidden], #send[type=button]:not([disabled]):not([hidden])")).hasSize(2);
                    assertThat(page.select("#confirmed, #sendHint, [name=confirmed]")).isEmpty();
                    assertThat(page.text()).doesNotContain("勾选发送确认", "确认发送真实营销邮件");
                    assertThat(page.select("#review [data-draft-preview-rows]")).hasSize(1);
                    assertThat(page.select("#review [name=repeatIntervalHours]").val()).isEqualTo("0");
                    assertThat(page.select("#campaign-discount-picker, #campaign-product-picker, #campaign-selected-products"))
                            .hasSize(mode.equals("create")?3:0);
                    assertThat(page.select("#content")).hasSize(mode.equals("create")?1:0);
                    assertThat(page.select("#campaign-utm-panel")).hasSize(mode.equals("create")?1:0);
                    if(mode.equals("create")){
                        assertThat(page.select("[name=utmEnabled][checked]").val()).isEqualTo("true");
                        assertThat(page.select("[name=utmSource]").val()).isEqualTo("auw");
                        assertThat(page.select("[name=utmMedium]").val()).isEqualTo("email");
                        assertThat(page.select("[name=utmCampaign],[name=utmContent]")).hasSize(2);
                    }
                }
            }
            for (String theme:List.of("shopify","shopify-theme2")) {
                var restricted=render(client,base+theme+"&status=DRAFT&continuous=create&role=viewer");
                assertThat(restricted.select("[data-draft-audience-preview]")).isEmpty();
                var draft = render(client,base+theme+"&status=DRAFT&access=yes");
                assertThat(draft.select(".campaign-editor-top-actions [data-draft-dispatch]").eachText())
                        .as(theme).containsExactly("发送", "定时发送");
                assertThat(draft.select("input[name=draftVersion]").val()).isEqualTo("3");
                assertThat(draft.select("input[name=name]").val()).isEqualTo("活动 \"A\" & B");
                assertThat(draft.select("#draft-dispatch-dialog [name=confirmNotSubscribed][checked]")).isEmpty();
                var dispatch = draft.select("#draft-dispatch-dialog");
                assertThat(dispatch.select(".campaign-schedule-field").text()).as(theme).isEqualTo("发送日期和时间");
                assertThat(dispatch.select(".campaign-send-confirmation").text()).as(theme)
                        .isEqualTo("如有尚未明确订阅的客户，我确认向其发送");
                assertThat(dispatch.select(".field-note").text()).as(theme)
                        .isEqualTo("如未勾选且冻结名单中有这类客户，系统会暂停发送，等待你确认。");
                assertThat(dispatch.select("button[type=button]").text()).as(theme).isEqualTo("返回");
                for (String query : List.of("status=PENDING_APPROVAL","status=DRAFT&role=viewer",
                        "status=DRAFT&role=new","status=DRAFT&role=blocked")) {
                    assertThat(render(client,base+theme+"&"+query).select("[data-draft-dispatch], #draft-dispatch-dialog"))
                            .as(theme + query).isEmpty();
                }
                assertThat(draft.select("fieldset.campaign-utm-panel > legend input[type=radio][name=utmEnabled]").eachAttr("value"))
                        .as(theme).containsExactly("true", "false");
                assertThat(draft.select("input[type=radio][name=utmEnabled][checked]").eachAttr("value"))
                        .as(theme).containsExactly("true");
                assertThat(draft.select("#campaign-utm-fields input[readonly]")).as(theme).isEmpty();
                var withoutUtm = render(client,base+theme+"&status=DRAFT&access=yes&utmEnabled=false");
                assertThat(withoutUtm.select("input[type=radio][name=utmEnabled][checked]").eachAttr("value"))
                        .as(theme).containsExactly("false");
                assertThat(withoutUtm.select("#campaign-utm-fields input[readonly]:not([disabled])").eachAttr("name"))
                        .as(theme).containsExactly("utmSource", "utmMedium", "utmCampaign", "utmContent");
                assertThat(withoutUtm.select("input[name=utmSource]").attr("value")).as(theme).isEqualTo("newsletter");
                assertThat(draft.select("input[name=segmentIds][checked]").eachAttr("value")).containsExactly("seg-a","deleted");
                assertThat(draft.select("input[name=segmentIds]").eachAttr("value")).contains("seg-b");
                assertThat(draft.select("#campaign-segment-multi").text()).contains("原分群已失效");
                assertThat(draft.select("input[name=includeTags][checked]").eachAttr("value")).containsExactly("VIP");
                assertThat(draft.select("#campaign-audience-exclusions input[name=excludeTags][checked]").eachAttr("value"))
                        .containsExactly("Blocked");
                assertThat(draft.select("#campaign-audience-exclusions input[name=excludeSegmentIds][checked]").eachAttr("value"))
                        .containsExactly("seg-b", "removed-exclusion");
                assertThat(draft.select("#campaign-audience-exclusions input[name=includeTags], #campaign-audience-exclusions input[name=segmentIds]"))
                        .isEmpty();
                assertThat(draft.select("[data-draft-preview-open]").attr("type")).isEqualTo("button");
                assertThat(draft.select("[data-draft-preview-open]").text()).as(theme).isEqualTo("预览受众");
                var previewButton = draft.selectFirst(".campaign-audience-relation-options > [data-draft-preview-open]");
                assertThat(previewButton).as(theme).isNotNull();
                assertThat(previewButton.previousElementSibling().select("input[name=segmentTagRelation]").val()).isEqualTo("OR");
                assertThat(draft.select("[data-draft-audience-preview][hidden]")).hasSize(1);
                assertThat(draft.select("dialog[data-draft-preview-dialog] [data-draft-preview-result]")).hasSize(1);
                for (var editor : List.of(draft, render(client,base+theme+"&status=DRAFT&access=yes&role=new"))) {
                    var dialog = editor.select("dialog[data-draft-preview-dialog]");
                    assertThat(dialog.select("#draft-audience-heading").text()).as(theme).isEqualTo("预览受众");
                    assertThat(dialog.select(".draft-dialog-note").text()).as(theme)
                            .isEqualTo("按当前编辑的条件预览，无需保存。正式批准时会按最新客户数据重新冻结。");
                    var close = dialog.select("[data-draft-preview-close]");
                    assertThat(close.attr("aria-label")).as(theme).isEqualTo("关闭客户预览");
                    assertThat(close.text()).as(theme).isEqualTo("×");
                }
                assertThat(draft.select("[data-draft-preview-count-retry][hidden]").text()).isEqualTo("计算总人数");
                assertThat(draft.select(".draft-preview-table th").eachText()).as(theme)
                        .containsExactly("客户", "邮箱", "订阅状态", "来源");
                assertThat(draft.select("[data-draft-preview-prev], [data-draft-preview-next]").eachText()).as(theme)
                        .containsExactly("上一页", "下一页");
                assertThat(draft.select("[data-draft-audience-preview]").attr("data-draft-audience-preview"))
                        .startsWith("/web/campaigns/editor/audience-preview");
                var pending = render(client,base+theme+"&status=PENDING_APPROVAL&access=yes");
                assertThat(pending.select("[data-draft-preview-open], [data-campaign-editor-form]")).isEmpty();
                if (!theme.equals("mobile")) assertThat(pending.text()).contains("受众规则已锁定");
                assertThat(render(client,base+theme+"&status=DRAFT&access=no").select("[data-draft-preview-open]")).isEmpty();
                var old = render(client,base+theme+"&status=DRAFT&access=no&model=old");
                assertThat(old.select("select[name=segmentId] option[selected]").eachAttr("value")).containsExactly("seg-a");
                assertThat(old.select("input[name=segmentIds]")).isEmpty();
            }
        } finally { tomcat.stop(); tomcat.destroy(); }
    }

    private org.jsoup.nodes.Document render(HttpClient client,String url) throws Exception {
        var response=client.send(HttpRequest.newBuilder(URI.create(url)).build(),HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(url).isEqualTo(200);
        return Jsoup.parse(response.body());
    }
}
