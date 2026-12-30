package com.yskj.shopify.web.view;

import org.apache.catalina.startup.Tomcat;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import javax.servlet.http.*;
import java.nio.file.Path;
import java.net.URI;
import java.net.http.*;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;

class StorefrontFilterJspRenderingTest {
    @TempDir Path temp;
    @Test void bothThemesKeepSelectionAcrossCardsListsDetailsAndPagination()throws Exception{
        var server=new Tomcat();server.setBaseDir(temp.toString());server.setPort(0);
        server.getConnector().setProperty("address","127.0.0.1");
        var ctx=server.addWebapp("/web",Path.of("src/main/resources/META-INF/resources").toAbsolutePath().toString());
        ctx.setParentClassLoader(getClass().getClassLoader());
        ctx.setContainerSciFilter("org.springframework.web.SpringServletContainerInitializer");
        String shop="market.test";
        String source="b".repeat(32);
        var themes=List.of("shopify","shopify-theme2");
        var views=List.of("products","orders","dashboard","product-detail","discounts","customers","fragments/customer-results");
        Tomcat.addServlet(ctx,"fixture",new HttpServlet(){
            protected void doGet(HttpServletRequest req,HttpServletResponse res)throws java.io.IOException,javax.servlet.ServletException{
                req.setAttribute("selectedShop",shop);req.setAttribute("selectedShopDisplayName","测试店");
                req.setAttribute("accessibleShops",List.of(Map.of("shopDomain",shop,"displayName","测试店")));
                req.setAttribute("logineduser",Map.of("domainid","test","id","test"));
                req.setAttribute("sourceFilter",Map.of("choices",List.of(Map.of("id",source,"label","SHOPLINE · B & C")),
                        "key",source,"primary",false,"multiple",true,"filtered",true));
                req.setAttribute("sourceLabels",Map.of("p1","B & C"));req.setAttribute("productOrigin","B & C");
                req.setAttribute("search","A&B");
                req.setAttribute("contactWorkspaceEnabled",true);
                var item=Map.of("sourceId","p1","title","相同商品名","orderName","#01","displayName","测试客户");
                var data=Map.of("pageSize",10,"page",1,"items",List.of(item),"hasNext",true,"total",12,"totalPages",2);
                req.setAttribute("products",data);req.setAttribute("orders",data);req.setAttribute("discounts",data);
                req.setAttribute("productDetail",Map.of("product",item));req.setAttribute("customers",List.of(item));req.setAttribute("customerPage",data);
                req.setAttribute("overview",Map.of("available",true,"products",12,"orders",6,"customers",8,"activeDiscounts",45));
                req.setAttribute("shoplineSync",Map.of("products",100,"productsCountAvailable",true));
                String theme=themes.get(Integer.parseInt(req.getParameter("t"))),page=views.get(Integer.parseInt(req.getParameter("v")));
                if("mobile".equals(req.getParameter("device"))) theme="mobile";
                req.getRequestDispatcher("/WEB-INF/"+theme+"/"+page+".jsp").forward(req,res);
            }
        });ctx.addServletMappingDecoded("/fixture","fixture");
        try{
            server.start();var client=HttpClient.newHttpClient();
            var mobile=client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+server.getConnector().getLocalPort()+
                    "/web/fixture?device=mobile&t=0&v="+views.indexOf("dashboard"))).GET().build(),HttpResponse.BodyHandlers.ofString());
            assertThat(mobile.statusCode()).isEqualTo(200);
            var mobileFilter=Jsoup.parse(mobile.body()).select("form[data-dashboard-source]");
            assertThat(mobileFilter.attr("action")).endsWith("/mobile/dashboard");
            assertThat(mobileFilter.attr("onchange")).isEqualTo("this.requestSubmit()");
            assertThat(mobileFilter.select("button")).isEmpty();
            assertThat(mobileFilter.select("input[name=trendRange]")).hasSize(1);
            for(int t=0;t<themes.size();t++)for(int v=0;v<views.size();v++){
                var resp=client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+server.getConnector().getLocalPort()+
                        "/web/fixture?t="+t+"&v="+v+"&q=A%26B")).GET().build(),HttpResponse.BodyHandlers.ofString());
                var doc=Jsoup.parse(resp.body());String view=views.get(v);
                assertThat(resp.statusCode()).as(view+" "+doc.text().substring(0,Math.min(170,doc.text().length()))).isEqualTo(200);
                if(!view.equals("product-detail")&&!view.startsWith("fragments"))
                    assertThat(doc.select("select[name=storeSource] option[selected]").attr("value")).as(view).isEqualTo(source);
                if(view.equals("customers")){
                    var form=doc.select("form[data-customer-results-form]");
                    assertThat(form.text()).doesNotContain("查询结果同步分页","按网店筛选客户归属");
                    assertThat(form.select(".section-heading select[name=storeSource]")).hasSize(1);
                    assertThat(form.select("select[name=storeSource]")).hasSize(1);
                    assertThat(form.select(".form-grid select[name=storeSource]")).isEmpty();
                    assertThat(form.select("input[name=q]").attr("placeholder")).contains("手机号");
                    assertThat(form.attr("data-phone-search")).isEqualTo("true");
                }
                if(view.equals("dashboard")){
                    var selector=doc.select("form[data-dashboard-source]");
                    assertThat(selector).hasSize(1);
                    assertThat(selector.attr("method")).isEqualTo("get");
                    assertThat(selector.attr("onchange")).isEqualTo("this.requestSubmit()");
                    assertThat(selector.select("button, input[type=submit]")).isEmpty();
                    assertThat(selector.select("input[name=shop]").val()).isEqualTo(shop);
                    assertThat(selector.select("select[name=storeSource] option[selected]").val()).isEqualTo(source);
                    assertThat(selector.select("input[name=trendPeriod],input[name=trendFrom],input[name=trendTo]")).hasSize(3);
                    assertThat(doc.select("[data-dashboard-trend]").attr("data-store-source")).isEqualTo(source);
                    assertThat(doc.select(".metric-grid a[href*='/products?']").attr("href")).contains("storeSource="+source);
                    assertThat(doc.select(".metric-grid").text()).contains("12","未同步").doesNotContain("100");
                    assertThat(doc.text()).contains("营销店铺合计");
                }
                if(view.equals("products") || view.equals("orders")){
                    assertThat(doc.select(".pagination-bar a").attr("href")).contains("storeSource="+source,"A%26B");
                    assertThat(doc.select(".storefront-origin").text()).contains("B & C");
                }
                if(view.equals("product-detail"))assertThat(doc.select(".page-heading a").attr("href")).contains("storeSource="+source);
            }
        }finally{server.stop();server.destroy();}
    }
}
