package com.yskj.shopify.web.view;

import org.apache.catalina.startup.Tomcat;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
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

class ContactWorkspaceJspRenderingTest {
    @TempDir Path temp;

    @Test void allThreeViewsCompileAndOnlyRenderAuthorizedActions() throws Exception {
        Tomcat tomcat = new Tomcat();
        tomcat.setBaseDir(temp.toString());
        tomcat.setPort(0);
        tomcat.getConnector().setProperty("address", "127.0.0.1");
        var context = tomcat.addWebapp("/web", Path.of("src/main/resources/META-INF/resources").toAbsolutePath().toString());
        context.setParentClassLoader(getClass().getClassLoader());
        context.setContainerSciFilter("org.springframework.web.SpringServletContainerInitializer");
        Tomcat.addServlet(context,"fixture",new HttpServlet() {
            @Override protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws ServletException, IOException {
                boolean write = req.getParameter("write") != null;
                if(req.getParameter("hasPhone")!=null)
                    req.setAttribute("customerFilter",Map.of("hasPhone",req.getParameter("hasPhone")));
                req.setAttribute("selectedShop", "shop.example");
                req.setAttribute("canViewCustomers", true);
                req.setAttribute("canManageCustomers", write);
                req.setAttribute("canExportCustomerData", write);
                req.setAttribute("uiAssetBase", "/shopify");
                req.setAttribute("currentPath", "customers/contacts");
                req.setAttribute("logineduser", Map.of("lastName","测试"));
                req.setAttribute("contactAccess", Map.of("read",true,"write",write,"preview",write,
                        "export",write,"allowPhone",false,"profileLookup",true,"exportOptions",write));
                req.setAttribute("contactCsrf", "sample&token");
                req.setAttribute("contactWorkspaceEnabled", write);
                String theme = switch(req.getParameter("theme")) {
                    case "mobile" -> "mobile";
                    case "shopify-theme2" -> "shopify-theme2";
                    default -> "shopify";
                };
                String file = req.getParameter("legacy") == null ? "contacts.jsp" : "customers.jsp";
                if (req.getParameter("panel")!=null) {
                    req.getRequestDispatcher("/WEB-INF/shared/contact-panel.jsp").forward(req,resp);
                    return;
                }
                if (req.getParameter("groups")!=null) {
                    file="segments.jsp";
                    req.setAttribute("smsWorkspaceEnabled",true);
                    req.setAttribute("canManageCampaigns",true);
                    req.setAttribute("segments",List.of(Map.of("segmentId","seg-demo","name","历史邮件组","shopDomain","shop.example","status","ACTIVE")));
                }
                if (req.getParameter("editGroup")!=null) {
                    file="segment-editor.jsp";
                    req.setAttribute("canManageCampaigns",true);
                }
                if (req.getParameter("imports")!=null) file="customer-imports.jsp";
                if (req.getParameter("detail")!=null || req.getParameter("popup")!=null) {
                    req.setAttribute("customerDetail",Map.of("customer",Map.of("sourceId","c&1","displayName","顾客")));
                    file=req.getParameter("popup")!=null?"fragments/campaign-customer-detail.jsp":"customer-detail.jsp";
                }
                if (req.getParameter("results")!=null) {
                    req.setAttribute("customers",List.of(Map.of("sourceId","c&1","displayName","顾客")));
                    req.setAttribute("customerPage",Map.of("page",1,"pageSize",10,"total",1,"totalPages",1));
                    file="fragments/customer-results.jsp";
                }
                req.getRequestDispatcher("/WEB-INF/" + theme + "/" + file).forward(req,resp);
            }
        });
        context.addServletMappingDecoded("/fixture", "fixture");
        try {
            tomcat.start();
            // An authenticated workbench user carries the existing session cookie between views.
            var client = HttpClient.newBuilder().cookieHandler(new java.net.CookieManager()).build();
            for (String theme : List.of("shopify", "shopify-theme2", "mobile")) {
                for (boolean write : List.of(false,true)) {
                    String url = "http://127.0.0.1:" + tomcat.getConnector().getLocalPort()
                            + "/web/fixture?theme=" + theme + (write ? "&write=1" : "");
                    var page = client.send(HttpRequest.newBuilder(URI.create(url)).build(),HttpResponse.BodyHandlers.ofString());
                    assertThat(page.statusCode()).as(theme).isEqualTo(200);
                    var html = Jsoup.parse(page.body());
                    assertThat(html.select("#contacts-v2 h1").text()).as(theme).isEqualTo("客户联系方式");
                    assertThat(html.select("#cv-filters select[name=hasPhone] option").eachText())
                            .as(theme).containsExactly("不限", "有手机号", "无手机号");
                    assertThat(html.select("#contacts-v2").attr("data-csrf")).isEqualTo("sample&token");
                    assertThat(html.select("#cv-filters select[name=hasPhone]")).hasSize(1);
                    assertThat(html.select("#cv-new")).hasSize(write?1:0);
                    assertThat(html.select("#cv-export-form input[name=includePhone]")).isEmpty();
                    assertThat(html.select("#cv-export-form input[checked]")).hasSize(write?3:0);
                    assertThat(html.select("script[src*=contact-workspace]")).hasSize(1);
                    var legacy = client.send(HttpRequest.newBuilder(URI.create(url+"&legacy=1")).build(), HttpResponse.BodyHandlers.ofString());
                    assertThat(legacy.statusCode()).as(theme+" legacy").isEqualTo(200);
                    var old = Jsoup.parse(legacy.body());
                    assertThat(old.select("#contact-v2-entry")).hasSize(write?1:0);
                    assertThat(old.select("#contact-hub[data-view=list]")).hasSize(write?1:0);
                    if(!theme.equals("mobile")){
                        assertThat(old.select(".customer-list-heading h2")).isEmpty();
                        assertThat(old.select(".ci-tools [data-ci-filter]")).isEmpty();
                        var radios = ".customer-filter-range-grid [role=radiogroup] input[type=radio][name=hasPhone]";
                        assertThat(old.select("select[name=hasPhone]")).isEmpty();
                        assertThat(old.select(radios)).hasSize(write?3:0);
                        if(write){
                            assertThat(old.select(radios).eachAttr("value")).containsExactly("", "YES", "NO");
                            assertThat(old.select(".customer-phone-options label").eachText()).containsExactly("不限","有手机号","无手机号");
                            assertThat(old.select(radios+"[checked]")).hasSize(1);
                            assertThat(old.select(radios+"[checked]").val()).isEmpty();
                            for(String choice:List.of("YES","NO")){
                                var selected=client.send(HttpRequest.newBuilder(URI.create(url+"&legacy=1&hasPhone="+choice)).build(),
                                        HttpResponse.BodyHandlers.ofString());
                                assertThat(Jsoup.parse(selected.body()).select(radios+"[checked]").eachAttr("value"))
                                        .containsExactly(choice);
                            }
                        }
                        assertThat(old.select(".customer-bulk-actions [data-customer-export]")).hasSize(write?1:0);
                    }
                    assertThat(old.select("script[type=module]").stream().anyMatch(script ->
                            script.data().contains("mountContactHub(document.getElementById('contact-hub'))"))).isEqualTo(write);
                    if (write) {
                        for (String surface:theme.equals("mobile")?List.of("groups","editGroup","detail"):
                                List.of("panel","results","popup","groups","editGroup","detail","imports")) {
                            var extra=client.send(HttpRequest.newBuilder(URI.create(url+"&"+surface+"=1")).build(),
                                    HttpResponse.BodyHandlers.ofString());
                            assertThat(extra.statusCode()).as(theme+" "+surface).isEqualTo(200);
                            var doc=Jsoup.parse(extra.body());
                            if(surface.equals("groups") && !theme.equals("mobile")){
                                assertThat(doc.select("form[action$=/segments/copy]")).hasSize(1);
                                assertThat(doc.select("a[href*=segment=seg-demo][href*=view=create]")).isEmpty();
                                assertThat(doc.text()).doesNotContain("创建短信活动");
                                assertThat(doc.text()).doesNotContain("短信动态分组");
                            }
                            switch (surface) {
                                case "imports" -> {
                                    assertThat(doc.select("#contact-hub, [data-ci-template], [data-ci-action=import]")).isEmpty();
                                    assertThat(doc.select("form[data-customer-import-form]")).hasSize(1);
                                    assertThat(doc.select("[data-template-download]")).hasSize(1);
                                    assertThat(doc.text()).contains("phone", "邮箱必填", "留空保留原号码");
                                }
                                case "groups" -> assertThat(doc.select("#contact-hub")).isEmpty();
                                case "editGroup" -> {
                                    if(!theme.equals("mobile")){
                                        assertThat(doc.select("#campaign-customer-dialog [data-ci-reader]").attr("data-ci-reader"))
                                                .contains("/customers/contacts/panel","shop=shop.example");
                                    }
                                    assertThat(doc.select("select[name=fields] option[value=HAS_PHONE]").text()).contains("是否有手机号");
                                    assertThat(doc.select("select[name=fields] option[value=PHONE_REGION]").text()).contains("手机号归属地");
                                    assertThat(doc.select("script[src*=segment-rule-controls]").attr("src")).endsWith("216-phone");
                                }
                                case "panel" -> {
                                    assertThat(doc.select("#contacts-v2[data-profile-lookup=true]")).hasSize(1);
                                    assertThat(doc.select("script")).isEmpty();
                                }
                                case "popup","detail" -> {
                                    assertThat(doc.select(".ci-summary[data-ci-detail]").attr("data-ci-detail")).isEqualTo("c&1");
                                    if (surface.equals("popup")) {
                                        assertThat(doc.select(".campaign-customer-summary + .ci-summary")).hasSize(1);
                                    }
                                }
                                case "results" -> assertThat(doc.select("[data-ci-phone]").attr("data-ci-phone")).isEqualTo("c&1");
                                default -> assertThat(doc.select("#contact-hub[data-view="+surface+"]")).hasSize(1);
                            }
                        }
                        assertThat(old.select("#contact-v2-entry").text()).as(theme).isEqualTo("客户联系方式");
                        assertThat(html.select("#cv-new").text()).as(theme).isEqualTo("新增或补号");
                        String prefix = theme.equals("mobile") ? "/web/mobile" : "/web";
                        assertThat(old.select("#contact-v2-entry").attr("href")).isEqualTo(prefix + "/customers/contacts?shop=shop.example");
                    }
                }
            }
        } finally {
            tomcat.stop();
            tomcat.destroy();
        }
    }
}
