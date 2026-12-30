package com.yskj.shopify.web.controller;

import org.apache.catalina.startup.Tomcat;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import javax.servlet.ServletException;
import javax.servlet.http.*;
import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.nio.file.Path;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class SmsJspTest {
    @TempDir Path tmp;
    @Test void themes() throws Exception {
        var server=new Tomcat();server.setBaseDir(tmp.toString());server.setPort(0);
        server.getConnector().setProperty("address","127.0.0.1");
        var context=server.addWebapp("/web",Path.of("src/main/resources/META-INF/resources").toAbsolutePath().toString());
        context.setParentClassLoader(getClass().getClassLoader());
        context.setContainerSciFilter("org.springframework.web.SpringServletContainerInitializer");
        Tomcat.addServlet(context,"fixture",new HttpServlet(){
            @Override protected void doGet(HttpServletRequest req,HttpServletResponse res)throws ServletException,IOException{
                req.setAttribute("logineduser",Map.of("lastName","测试"));
                req.setAttribute("selectedShop","demo.example");req.setAttribute("uiAssetBase","/shopify");
                req.setAttribute("smsToken","test&token");req.setAttribute("canViewCampaigns",true);
                req.setAttribute("canManageCampaigns",true);req.setAttribute("smsWorkspaceEnabled",true);
                req.setAttribute("contactWorkspaceEnabled",true);
                req.setAttribute("canViewCustomers",true);
                boolean templates=req.getParameter("templates")!=null;
                boolean billing=req.getParameter("billing")!=null;
                req.setAttribute("smsBillingPage",billing);
                if(billing){
                    req.setAttribute("billingAvailable","USD 10.00");
                    req.setAttribute("billingHeld","USD 0.00");req.setAttribute("billingSpent","USD 0.00");
                    req.setAttribute("billingDiscount","1.0000");
                    req.setAttribute("billingLimit",10);req.setAttribute("billingCooldown",1440);
                    req.setAttribute("billingRates",List.of(Map.of("region","HK","unit","USD 0.0693","parts",3)));
                    req.setAttribute("billingLedger",List.of(Map.of("stamp","2026-12-27T07:16:35Z","type","充值",
                            "amount","USD 10.00","ref","<ref>")));
                }
                req.setAttribute("smsTemplatePage",templates);
                req.setAttribute("activeMenu",billing?"stores":templates?"smsTemplates":"sms");
                req.setAttribute("currentPath",billing?"sms/billing":templates?"sms/templates":"sms");
                String theme=req.getParameter("two")==null?"shopify":"shopify-theme2";
                if(req.getParameter("imports")!=null){
                    req.setAttribute("canManageCustomers",true);
                    req.setAttribute("canChangeImportSmsSuppression",true);
                    req.getRequestDispatcher("/WEB-INF/"+theme+"/customer-imports.jsp").forward(req,res);
                    return;
                }
                if(req.getParameter("suppressions")!=null){
                    req.setAttribute("suppressions",Map.of("items",List.of(),"total",0,"page",1,"pageSize",10));
                    req.getRequestDispatcher("/WEB-INF/"+theme+"/suppressions.jsp").forward(req,res);
                    return;
                }
                req.getRequestDispatcher("/WEB-INF/"+theme+"/sms.jsp").forward(req,res);
            }
        });
        context.addServletMappingDecoded("/fixture","fixture");
        try{
            server.start();var client=HttpClient.newHttpClient();
            for(String suffix:List.of("","?two=1")){
                var req=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+server.getConnector().getLocalPort()+"/web/fixture"+suffix)).build();
                var r=client.send(req,HttpResponse.BodyHandlers.ofString());
                assertEquals(200,r.statusCode());
                var doc=Jsoup.parse(r.body());
                var channels=client.send(HttpRequest.newBuilder(URI.create(req.uri()+(suffix.isEmpty()?"?":"&")+"suppressions=1")).build(),
                        HttpResponse.BodyHandlers.ofString());
                assertEquals(200,channels.statusCode());
                var imports=client.send(HttpRequest.newBuilder(URI.create(req.uri()+(suffix.isEmpty()?"?":"&")+"imports=1")).build(),
                        HttpResponse.BodyHandlers.ofString());
                assertEquals(200,imports.statusCode());
                var upload=Jsoup.parse(imports.body());
                assertEquals(List.of("KEEP","ADD","RELEASE"),upload.select("select[name=smsSuppressionAction] option").eachAttr("value"));
                assertEquals(1,upload.select("select[name=suppressionAction] option[value=RELEASE_ALL]").size());
                assertEquals("KEEP",upload.select("select[name=smsSuppressionAction] option[selected]").val());
                var suppression=Jsoup.parse(channels.body());
                assertEquals(List.of("邮件抑制名单","短信抑制名单"),suppression.select(".suppression-tabs button").eachText());
                assertEquals(1,suppression.select("#email-suppression-list [data-suppression-filter-form]").size());
                assertEquals(1,suppression.select("#sms-suppression-list[hidden] [data-sms-filter]").size());
                assertTrue(suppression.select("#sms-suppression-list [data-suppression-release]").isEmpty());
                assertEquals(1,suppression.select("#suppression-customer-dialog [data-ci-reader]").size());
                assertEquals(1,doc.select("link[rel=stylesheet][href*=/shopify/css/sms.css]").size());
                assertEquals("test&token",doc.select("#sms-workspace").attr("data-token"));
                assertEquals(3,doc.select("[data-page]").size());
                assertTrue(doc.select("[data-tab=bill],[data-page=bill],#sm-ledger,#sm-account,#sm-rates").isEmpty());
                assertFalse(doc.text().contains("费率与流水"));
                assertTrue(doc.select(".sm-nav,[data-tab],#sm-plans-tab").isEmpty());
                var shortcuts=doc.select(".sm-toolbar [data-sms-view]");
                assertEquals(List.of("返回活动列表","营销落地页","自动化"),shortcuts.eachText());
                assertEquals(List.of("plans","landing","auto"),shortcuts.eachAttr("data-sms-view"));
                for(var button:shortcuts)assertEquals(1,doc.select("[data-page="+button.attr("data-sms-view")+"]").size());
                assertFalse(doc.select("#sm-activities").hasAttr("hidden"));
                assertTrue(doc.select("#sm-create,[data-go=new],[data-page=new],[data-page=list]").isEmpty());
                assertFalse(doc.text().contains("原有任务")||doc.text().contains("新建群发"));
                assertTrue(doc.select("[data-page=edit],#sm-editor,#sm-test,#sm-template-dialog").isEmpty());
                assertEquals("短信营销",doc.select("a.nav-item.active").text());
                assertTrue(doc.select("a.nav-item").eachText().containsAll(List.of("邮件模板","短信模板","邮件营销","短信营销")));
                assertFalse(doc.select("a.nav-item").eachText().contains("营销活动"));
                assertEquals(2,doc.select("[data-page=auto] #sm-automation,[data-page=auto] #sm-nodes").size());
                assertTrue(doc.select("[data-page=records],#sm-records,#sm-report").isEmpty());
                assertFalse(doc.text().contains("发送记录"));
                assertEquals(1,doc.select("dialog#sm-customer #sm-contact").size());
                assertTrue(doc.text().contains("短信营销"));
                assertTrue(doc.select("#sm-summary").isEmpty());
                assertEquals(1,doc.select("link[href*=sms-audience]").size());
                assertEquals(1,doc.select("link[href*=sms-page-editor]").size());
                assertEquals(1,doc.select("script[src*=campaign-search-picker]").size());
                assertEquals(1,doc.select("#sm-automation [name=budget][required]").size());
                assertEquals(1,doc.select("#sm-automation select[name=template]").size());
                assertTrue(doc.select("script[src*=sms.js]").attr("src").endsWith("sms.js?v=247"));
                assertEquals(1,doc.select("[data-customer-dialog-root] dialog[data-customer-detail-dialog] [data-customer-detail-body]").size());
                assertEquals(1,doc.select("script[src*=customer-detail-dialog]").size());
                assertEquals(1,doc.select("script[src*=customer-timeline]").size());
                assertEquals("测试",doc.select("#sms-workspace").attr("data-self-name"));
                assertTrue(doc.text().contains("自动化"));
                assertTrue(doc.select("#sm-ready").hasAttr("hidden"));
                var link=doc.select("a.nav-item").stream().filter(a->a.text().contains("短信营销")).findFirst().orElseThrow();
                assertTrue(link.attr("href").startsWith("/web/sms"));
                assertTrue(link.attr("href").endsWith("?shop=demo.example"));
                var billingPage=client.send(HttpRequest.newBuilder(URI.create(req.uri()+(suffix.isEmpty()?"?":"&")+"billing=1")).build(),
                        HttpResponse.BodyHandlers.ofString());
                assertEquals(200,billingPage.statusCode());
                var bill=Jsoup.parse(billingPage.body());
                assertEquals(suffix.isEmpty()?"店铺管理":"我的店铺",bill.select("a.nav-item.active").text());
                assertEquals("/web/stores?shop=demo.example",bill.select("a.nav-item.active").attr("href"));
                assertEquals("短信费率与流水",bill.select("h1").text());
                assertTrue(bill.select("#sms-workspace,.sm-nav,script[src*=sms.js]").isEmpty());
                String back=bill.select("a:contains(返回店铺管理)").attr("href");
                assertEquals("/web/stores?shop=demo.example",back.replaceFirst(";jsessionid=[^?]*",""));
                assertEquals("HK USD 0.0693 3",bill.select("#sms-rate-list tbody tr").text());
                assertTrue(bill.select("#sms-ledger-list tbody").text().contains("充值 USD 10.00 <ref>"));
                var editorPage=client.send(HttpRequest.newBuilder(URI.create(req.uri()+(suffix.isEmpty()?"?":"&")+"templates=1")).build(),
                        HttpResponse.BodyHandlers.ofString());
                assertEquals(200,editorPage.statusCode());
                var templates=Jsoup.parse(editorPage.body());
                assertEquals("短信模板",templates.select("a.nav-item.active").text());
                assertTrue(templates.select("a.nav-item.active").attr("href").startsWith("/web/sms/templates"));
                assertTrue(templates.select("a.nav-item.active").attr("href").endsWith("?shop=demo.example"));
                assertEquals(1,templates.select("#sm-template-rows").size());
                assertEquals(1,templates.select("#sm-new").size());
                assertEquals(2,templates.select("dialog#sm-template-dialog #sm-editor,dialog#sm-template-dialog #sm-test").size());
                assertTrue(templates.select(".sm-nav,#sm-choose,#sm-automation").isEmpty());
                assertTrue(templates.text().contains("自动在末尾追加退订链接"));
                assertFalse(templates.select("#sm-editor textarea").text().contains("{{unsubscribe}}"));
                assertTrue(templates.select("#sm-preview-info").hasAttr("hidden"));
                assertEquals(1,templates.select("#sm-recipient-preview input[name=destination][form=sm-editor]").size());
                assertEquals(1,templates.select("#sm-recipient-preview #sm-preview[type=button]").size());
                assertTrue(templates.select("#sm-test select, #sm-test [name=budget], #sm-editor #sm-preview").isEmpty());
                assertEquals(1,templates.select("#sm-recipient-preview > .sm-pair + label > #sm-destination").size());
                assertEquals(1,templates.select("#sm-test input[name=phone][required]").size());
                assertEquals(1,templates.select("#sm-test #sm-test-submit[disabled]").size());
                assertTrue(templates.select("script[src*=sms.js]").attr("src").endsWith("sms.js?v=233"));
            }
        }finally{server.stop();server.destroy();}
    }
}
