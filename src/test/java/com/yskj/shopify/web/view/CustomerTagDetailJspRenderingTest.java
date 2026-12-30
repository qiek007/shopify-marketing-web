package com.yskj.shopify.web.view;

import org.apache.catalina.startup.Tomcat;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.servlet.http.*;
import java.net.URI;
import java.net.http.*;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class CustomerTagDetailJspRenderingTest {
    @TempDir Path temporary;

    @Test
    void customerInfoShowsEscapedTagsAndManagementControlsOnlyWhenAuthorized() throws Exception {
        var tomcat = new Tomcat();
        tomcat.setBaseDir(temporary.toString());
        tomcat.setPort(0);
        tomcat.getConnector().setProperty("address", "127.0.0.1");
        var context = tomcat.addWebapp("/web", Path.of("src/main/resources/META-INF/resources").toAbsolutePath().toString());
        context.setParentClassLoader(getClass().getClassLoader());
        context.setContainerSciFilter("org.springframework.web.SpringServletContainerInitializer");
        Tomcat.addServlet(context, "fixture", new HttpServlet() {
            @Override protected void doGet(HttpServletRequest request, HttpServletResponse response)
                    throws java.io.IOException, javax.servlet.ServletException {
                boolean editable = Boolean.parseBoolean(request.getParameter("editable"));
                var customer = Map.of("sourceId", "customer-1", "shopDomain", "test.example",
                        "sourceType", editable ? "SHOPIFY" : "IMPORTED", "consentState", "SUBSCRIBED",
                        "suppressed", false, "tags", List.of("VIP", "常客 <春季>"));
                var normalOrder = Map.of("orderName", "#1001", "financialStatus", "PAID");
                var testOrder = Map.of("orderName", "#1002", "historyClassification", "TEST");
                var unverifiedOrder = Map.of("orderName", "#1003", "historyClassification", "UNVERIFIED");
                var giftCardOrder = Map.of("orderName", "#1004", "giftCardOnly", true,
                        "currency", "USD", "totalPrice", "23.7500");
                request.setAttribute("selectedShop", "test.example");
                String theme = "shopify-theme2".equals(request.getParameter("theme")) ? "shopify-theme2" : "shopify";
                if ("orders".equals(request.getParameter("view"))) {
                    request.setAttribute("orders", Map.of("items", List.of(normalOrder, giftCardOrder)));
                    request.getRequestDispatcher("/WEB-INF/" + theme + "/orders.jsp").forward(request, response);
                    return;
                }
                request.setAttribute("customerDetail", editable
                        ? Map.of("customer", customer, "createdAt", "2026-11-20T02:03:04Z",
                                 "updatedAt", "2026-11-25T01:02:03Z", "orderHistory", List.of(normalOrder, giftCardOrder),
                                 "otherOrderHistory", List.of(testOrder, unverifiedOrder))
                         : Map.of("customer", customer, "orders", List.of(normalOrder)));
                request.setAttribute("canEditCustomerTags", Boolean.valueOf(request.getParameter("editable")));
                request.getRequestDispatcher("/WEB-INF/" + theme + "/fragments/campaign-customer-detail.jsp")
                        .forward(request, response);
            }
        });
        context.addServletMappingDecoded("/fixture", "fixture");
        try {
            tomcat.start();
            var client = HttpClient.newHttpClient();
            for (String theme : List.of("shopify", "shopify-theme2")) {
                String orderUrl = "http://127.0.0.1:" + tomcat.getConnector().getLocalPort()
                        + "/web/fixture?theme=" + theme + "&view=orders";
                var orderResponse = client.send(HttpRequest.newBuilder(URI.create(orderUrl)).build(),
                        HttpResponse.BodyHandlers.ofString());
                assertThat(orderResponse.statusCode()).isEqualTo(200);
                var transactions = Jsoup.parse(orderResponse.body()).select("table.status-table tbody tr");
                assertThat(transactions).hasSize(2);
                assertThat(transactions.get(0).text()).doesNotContain("纯礼品卡订单");
                assertThat(transactions.get(1).text()).contains("#1004", "纯礼品卡订单", "USD 23.7500");
                assertThat(transactions.get(1).select(".status-pill.gift-card-order").eachText())
                        .containsExactly("纯礼品卡订单");
                for (boolean editable : List.of(true, false)) {
                    String url = "http://127.0.0.1:" + tomcat.getConnector().getLocalPort()
                            + "/web/fixture?theme=" + theme + "&editable=" + editable;
                    var response = client.send(HttpRequest.newBuilder(URI.create(url)).build(), HttpResponse.BodyHandlers.ofString());
                    assertThat(response.statusCode()).isEqualTo(200);
                    var root = Jsoup.parse(response.body()).selectFirst("[data-customer-detail-tags]");
                    assertThat(root).isNotNull();
                    assertThat(root.select("[data-customer-tag-list] .status-pill > span").eachText())
                            .containsExactly("VIP", "常客 <春季>");
                    assertThat(root.select("[data-customer-tag-add] button[type=submit]")).hasSize(editable ? 1 : 0);
                    assertThat(root.select("[data-customer-tag-toggle][type=button]")).hasSize(editable ? 1 : 0);
                    assertThat(root.select("[data-customer-tag-options][role=listbox]")).hasSize(editable ? 1 : 0);
                    assertThat(root.select("[data-remove-customer-tag]")).hasSize(editable ? 2 : 0);
                    assertThat(root.select("[data-customer-tag-search][role=combobox]")).hasSize(editable ? 1 : 0);
                    var page = Jsoup.parse(response.body());
                    var orderSection = page.selectFirst("section.campaign-customer-section:has(h3:matchesOwn(^订单记录$))");
                    var defaultOrders = orderSection.select("table").first().select("tbody tr");
                    assertThat(defaultOrders.select("td:first-child").eachText())
                            .containsExactlyElementsOf(editable ? List.of("#1001", "#1004 纯礼品卡订单") : List.of("#1001"));
                    if (editable) {
                        assertThat(defaultOrders.last().select("td").get(5).text()).isEqualTo("USD 23.7500");
                        assertThat(defaultOrders.last().select(".status-pill.gift-card-order").eachText())
                                .containsExactly("纯礼品卡订单");
                    }
                    var otherOrders = orderSection.selectFirst("details");
                    if (editable) {
                        assertThat(otherOrders.hasAttr("open")).isFalse();
                        assertThat(otherOrders.select("tbody td:first-child").eachText())
                                .containsExactly("#1002 测试订单", "#1003 订单类型待核实");
                    } else {
                        assertThat(otherOrders).isNull();
                    }
                    assertThat(page.selectFirst(".campaign-customer-facts").children()).hasSize(8);
                    var created = page.selectFirst("dt:matchesOwn(^创建时间$)").nextElementSibling();
                    var updated = page.selectFirst("dt:matchesOwn(^更新时间$)").nextElementSibling();
                    if (editable) {
                        assertThat(created.text()).isEqualTo("2026-11-20T02:03:04Z 首次同步");
                        assertThat(created.select("time").attr("datetime")).isEqualTo("2026-11-20T02:03:04Z");
                        assertThat(updated.select("time").attr("datetime")).isEqualTo("2026-11-25T01:02:03Z");
                    } else {
                        assertThat(created.text()).isEqualTo("— 首次导入");
                        assertThat(updated.text()).isEqualTo("—");
                    }
                    assertThat(page.select("[data-customer-subscription-value]").text()).isEqualTo("SUBSCRIBED");
                    assertThat(page.select("[data-customer-subscription-form]")).hasSize(editable ? 1 : 0);
                    assertThat(page.select("[data-customer-suppression-value]").text()).isEqualTo("否");
                    var suppression = page.selectFirst("[data-customer-suppression-value]").parent();
                    var reasons = suppression.select("[data-customer-suppression-reasons][hidden]");
                    assertThat(reasons.select("[data-customer-suppression-reason-list]")).hasSize(1);
                    assertThat(reasons.select("[data-customer-suppression-reasons-unavailable]")).hasSize(1);
                    assertThat(suppression.select("[data-customer-suppression-form]")).hasSize(editable ? 1 : 0);
                    assertThat(suppression.select("[data-suppression-confirm-dialog]")).hasSize(editable ? 1 : 0);
                    assertThat(page.select("[data-customer-suppression-form] button").eachText())
                            .containsExactlyElementsOf(editable ? List.of("加入抑制名单") : List.of());
                    assertThat(page.select("[data-suppression-confirm-dialog] form[method=dialog] button").eachAttr("value"))
                            .containsExactlyElementsOf(editable ? List.of("cancel", "confirm") : List.of());
                    if (editable) {
                        assertThat(page.select("select[name=state] option").eachText())
                                .containsExactly("已订阅", "未订阅", "已退订");
                    }
                }
            }
        } finally {
            tomcat.stop();
            tomcat.destroy();
        }
    }
}
