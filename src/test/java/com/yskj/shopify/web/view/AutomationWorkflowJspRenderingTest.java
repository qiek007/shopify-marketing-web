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

class AutomationWorkflowJspRenderingTest {
    @TempDir Path temporary;

    @Test
    @Timeout(120)
    void rendersTheGatedWorkflowAndTheLegacyListInBothDesktopThemes() throws Exception {
        var tomcat = new Tomcat();
        tomcat.setBaseDir(temporary.toString());
        tomcat.setPort(0);
        tomcat.getConnector().setProperty("address", "127.0.0.1");
        var context = tomcat.addWebapp("/web",
                Path.of("src/main/resources/META-INF/resources").toAbsolutePath().toString());
        context.setParentClassLoader(getClass().getClassLoader());
        context.setContainerSciFilter("org.springframework.web.SpringServletContainerInitializer");
        Tomcat.addServlet(context, "workflow-fixture", new HttpServlet() {
            @Override
            protected void doGet(HttpServletRequest request, HttpServletResponse response)
                    throws IOException, ServletException {
                request.setAttribute("logineduser", Map.of("lastName", "测试用户", "domainid", "tenant", "id", "user"));
                request.setAttribute("selectedShop", "store.myshopify.com");
                request.setAttribute("automationPage", Map.of("total", 0, "page", 1, "totalPages", 1));
                String view = "shopify-theme2".equals(request.getParameter("theme")) ? "shopify-theme2" : "shopify";
                request.getRequestDispatcher("/WEB-INF/" + view + "/automations.jsp").forward(request, response);
            }
        });
        context.addServletMappingDecoded("/workflow-fixture", "workflow-fixture");

        try {
            tomcat.start();
            var client = HttpClient.newHttpClient();
            String base = "http://127.0.0.1:" + tomcat.getConnector().getLocalPort() + "/web/workflow-fixture?theme=";
            for (String theme : List.of("shopify", "shopify-theme2")) {
                var request = HttpRequest.newBuilder(URI.create(base + theme)).build();
                var response = client.send(request, HttpResponse.BodyHandlers.ofString());
                assertThat(response.statusCode()).as(theme).isEqualTo(200);
                var page = Jsoup.parse(response.body());
                // Sidebar navigation replaces only the main content and sidebar, not the head.
                assertThat(page.select("link[href*='/shopify/css/automation-workflows.css']")).as(theme).hasSize(1);
                assertThat(page.select("main.console-main link[data-workflow-styles][rel=stylesheet]").attr("href"))
                        .as(theme).startsWith("/web/shopify/css/automation-workflows.css?");
                var entry = page.selectFirst("[data-workflow-root][hidden]");
                assertThat(entry).as(theme).isNotNull();
                assertThat(entry.attr("data-api-url")).isEqualTo("/web/automation-workflows/api");
                assertThat(entry.attr("data-shop")).isEqualTo("store.myshopify.com");
                assertThat(entry.select("[data-workflow-title]").text()).as(theme).isEqualTo("自动营销新版");
                assertThat(entry.select("[data-workflow-preset] strong").eachText()).as(theme)
                        .containsExactly("空白流程", "单封弃单提醒", "三封弃单召回", "按下单次数分流");
                assertThat(entry.select("[data-workflow-blank-choice] h3").text()).isEqualTo("从空白创建");
                assertThat(entry.select("[data-workflow-tool=EXIT]").text()).isEqualTo("结束本次流程");
                assertThat(entry.select("[data-workflow-tool=CONTINUE]")).isEmpty();
                var pageHeading = entry.selectFirst(".autom-workflow-page-heading[hidden]");
                assertThat(pageHeading).as(theme).isNotNull();
                assertThat(pageHeading.text()).isEqualTo("流程列表");
                assertThat(pageHeading.select("nav [data-workflow-back]")).hasSize(1);
                assertThat(pageHeading.select("[data-workflow-state][hidden]")).hasSize(1);
                assertThat(pageHeading.select("[data-workflow-version] + [data-workflow-state]")).hasSize(1);
                assertThat(entry.select(".autom-workflow-toolbar [data-workflow-back]")).isEmpty();
                assertThat(entry.select("[data-workflow-editor] [data-workflow-version]")).isEmpty();
                assertThat(entry.select("[data-workflow-history-panel][tabindex='-1'][aria-label]")).hasSize(1);
                assertThat(entry.select("[data-workflow-history-panel] > h3")).isEmpty();
                assertThat(entry.select(".autom-workflow-test-workspace > form[data-workflow-test-form]")).hasSize(1);
                assertThat(entry.select("details[data-workflow-test-extra] > summary").text()).isEqualTo("其他可模拟条件");
                assertThat(entry.select("details[data-workflow-test-extra] > p")).isEmpty();
                assertThat(entry.select(".autom-workflow-test-workspace .autom-workflow-journey [data-workflow-test-result]")).hasSize(1);
                assertThat(entry.select("label[for=automation-workflow-name]").text()).isEqualTo("标题：");
                assertThat(entry.select(".pagination-bar [data-workflow-list-size] option").eachText())
                        .containsExactly("10 行", "20 行", "30 行");
                assertThat(entry.select(".pagination-bar [data-workflow-email-size] option").eachText())
                        .containsExactly("10 行", "20 行", "30 行");
                assertThat(entry.select(".pagination-bar [data-workflow-email-size] option[selected]").eachText())
                        .containsExactly("20 行");
                assertThat(entry.select("[data-workflow-tracking-name][hidden]")).hasSize(1);
                assertThat(entry.select("[data-workflow-entry-diagnostics]")).isEmpty();
                assertThat(entry.select("[data-workflow-email-form] [data-workflow-email-export]")).hasSize(1);
                assertThat(entry.select("[data-workflow-emails-view] th").eachText()).contains("发件通道");
                assertThat(entry.select(".autom-workflow-table th.autom-workflow-number").eachText())
                        .containsExactly("当前在流程中", "已触发邮件");
                assertThat(page.select("[data-workflow-legacy]:not([hidden])")).hasSize(1);
                assertThat(page.select("script[src*='/shopify/js/automation-workflows.js']")).hasSize(1);
            }
        } finally {
            tomcat.stop();
            tomcat.destroy();
        }
    }
}
