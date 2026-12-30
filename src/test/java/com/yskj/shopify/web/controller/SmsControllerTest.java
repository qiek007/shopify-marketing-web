package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.util.Map;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class SmsControllerTest {
    private final MerchantWebFacadeClient client=mock(MerchantWebFacadeClient.class);
    private final MockHttpSession session=new MockHttpSession();
    @BeforeEach void session(){
        var user=new LoginedUser();
        user.setDomainid("demo");user.setId("admin");
        session.setAttribute("logineduser",user);
    }
    @Test void disabledByDefault() throws Exception{
        var mvc=MockMvcBuilders.standaloneSetup(new SmsController(client,new RemotePageSupport(),false)).build();
        mvc.perform(get("/sms").session(session).param("shop","example")).andExpect(status().isNotFound());
        mvc.perform(get("/sms/templates").session(session).param("shop","example")).andExpect(status().isNotFound());
        mvc.perform(get("/sms/billing").session(session).param("shop","example")).andExpect(status().isNotFound());
        verifyNoInteractions(client);
    }
    @Test void billingHasItsOwnStoreRouteAndRequiresAdministratorAccess() throws Exception {
        var mvc=MockMvcBuilders.standaloneSetup(new SmsController(client,new RemotePageSupport(),true)).build();
        mvc.perform(get("/sms").session(session).param("shop","demo").param("view","bill"))
                .andExpect(redirectedUrl("/sms/billing?shop=demo"));
        when(client.exchange(eq("shell.load"),any(),eq("demo"),any(),isNull()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("selectedShop","other","canManageAccess",true))))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("selectedShop","demo","canManageCampaigns",true))))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("selectedShop","demo","canManageAccess",true))));
        for(int i=0;i<2;i++)mvc.perform(get("/sms/billing").session(session).param("shop","demo")).andExpect(status().isForbidden());
        verify(client,never()).exchange(eq("sms.dashboard"),any(),any(),any(),any());
        var data=new JSONObject();
        data.put("account",Map.of("currency","USD","available",10000000,"held",12,"spent",0,"daily_limit",10,
                "cooldown_minutes",1440,"discount","1.0000"));
        data.put("rates",java.util.List.of(Map.of("region","HK","unit_micros",69300,"max_parts",3)));
        data.put("ledger",java.util.List.of(Map.of("reference_id","ref-1","amount",12,"kind","HOLD","currency","USD","at_time",1700000000)));
        when(client.exchange(eq("sms.dashboard"),any(),eq("demo"),any(),any()))
                .thenReturn(MerchantWebProtocol.json(data))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("draftOnly",true))));
        mvc.perform(get("/sms/billing").session(session).param("shop","demo"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andExpect(model().attribute("activeMenu","stores"))
                .andExpect(model().attribute("currentPath","sms/billing"))
                .andExpect(model().attribute("smsBillingPage",true))
                .andExpect(model().attribute("billingAvailable","USD 10.00"))
                .andExpect(model().attribute("billingHeld","USD 0.000012"))
                .andExpect(view().name("shopify/sms"));
        mvc.perform(get("/sms/billing").session(session).param("shop","demo")).andExpect(status().isForbidden());
    }

    @Test void templatePageUsesCurrentShopAndSmsAccess() throws Exception {
        var mvc=MockMvcBuilders.standaloneSetup(new SmsController(client,new RemotePageSupport(),true)).build();
        when(client.exchange(eq("customers.page"),any(),eq("demo"),any(),isNull()))
                .thenReturn(MerchantWebProtocol.view("shopify/customers",new JSONObject(Map.of("selectedShop","demo","canManageCampaigns",true))))
                .thenReturn(MerchantWebProtocol.view("shopify/customers",new JSONObject(Map.of("selectedShop","demo","canManageCampaigns",false))));
        mvc.perform(get("/sms/templates").session(session).param("shop","demo"))
                .andExpect(status().isOk()).andExpect(view().name("shopify/sms"))
                .andExpect(model().attribute("activeMenu","smsTemplates"))
                .andExpect(model().attribute("currentPath","sms/templates"))
                .andExpect(model().attribute("smsTemplatePage",true))
                .andExpect(model().attributeExists("smsToken"));
        mvc.perform(get("/sms/templates").session(session).param("shop","demo")).andExpect(status().isForbidden());
    }
    @Test void forwardsMailSelectionPreviewAndUtmWithoutLosingTheStoreScope()throws Exception{
        var mvc=MockMvcBuilders.standaloneSetup(new SmsController(client,new RemotePageSupport(),true)).build();
        when(client.exchange(eq("customers.page"),any(),eq("demo"),any(),isNull()))
                .thenReturn(MerchantWebProtocol.view("shopify/customers",new JSONObject(Map.of("selectedShop","demo"))));
        var page=mvc.perform(get("/sms").session(session).param("shop","demo")).andReturn();
        String token=(String)page.getModelAndView().getModel().get("smsToken");
        when(client.exchange(eq("sms.plan"),any(),eq("demo"),any(),any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("contentHtml","<p>Sample</p>"))));
        var values=JSONObject.toJSONString(Map.of("_productIds",java.util.List.of("B","A"),"_discountId","winter"));
        var input=new JSONObject();
        input.putAll(Map.of("action","contentPreview","mode","MAIL","template","mail","values",values));
        mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content(input.toJSONString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.contentHtml").value("<p>Sample</p>"));
        input.put("repeatIntervalHours",0);
        input.putAll(Map.of("action","draft","utmEnabled",true,"utmSource","dida","utmMedium","sms",
                "utmCampaign","winter","utmContent","tile","validDays",14,"publishPage",true,"prepay",true,"delta",8000));
        mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content(input.toJSONString())).andExpect(status().isOk());
        verify(client).exchange(eq("sms.plan"),any(),eq("demo"),any(),eq(input));
        var send=new JSONObject(Map.of("action","sendNow","approvalFirst",true,"confirmUnknown",true,"unknownCount",1));
        mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content(send.toJSONString())).andExpect(status().isOk());
        verify(client).exchange(eq("sms.plan"),any(),eq("demo"),any(),eq(send));
        String detail="第 1 件商品「Coat」（second.example）：来源网店已暂停，请恢复网店或移除此商品。";
        when(client.exchange(eq("sms.plan"),any(),eq("demo"),any(),any()))
                .thenReturn(MerchantWebProtocol.error("SMS_PRODUCT",detail,422))
                .thenReturn(MerchantWebProtocol.error("SMS_TAG","短信受众中缺少标签：会员",422))
                .thenReturn(MerchantWebProtocol.error("SMS_CHECK","PRODUCT_NODES_PENDING",422));
        for(String message:java.util.List.of(detail,"短信受众中缺少标签：会员","PRODUCT_NODES_PENDING")){
            mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                    .contentType("application/json").content(input.toJSONString()))
                    .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.message").value(message));
        }
    }
    @Test void enforceShopAndCsrf() throws Exception {
        var mvc=MockMvcBuilders.standaloneSetup(new SmsController(client,new RemotePageSupport(),true)).build();
        when(client.exchange(eq("customers.page"),any(),eq("demo"),any(),isNull()))
            .thenReturn(MerchantWebProtocol.view("shopify/customers",new JSONObject(Map.of("selectedShop","demo"))));
        var page=mvc.perform(get("/sms").session(session).param("shop","demo"))
            .andExpect(header().string("Cache-Control","no-store")).andExpect(view().name("shopify/sms")).andReturn();
        String token=(String)page.getModelAndView().getModel().get("smsToken");
        mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF","wrong")
                .contentType("application/json").content("{\"action\":\"start\"}")).andExpect(status().isForbidden());
        mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content("{\"action\":\"start\",\"shop\":\"other\"}")).andExpect(status().isBadRequest());
        when(client.exchange(eq("sms.plan"),any(),eq("demo"),any(),any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("enabled",false))));
        mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content("{\"action\":\"home\"}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));
        mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content("{\"action\":\"contact\",\"id\":\"plan\",\"dispatchId\":\"7\"}"))
                .andExpect(status().isOk());
        var list=new JSONObject(Map.of("action","activityList","status","ARCHIVED","q","冬季",
                "fromDate","2026-12-01","toDate","2026-12-29","page",2,"size",20));
        mvc.perform(post("/sms/plan").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content(list.toJSONString())).andExpect(status().isOk());
        verify(client).exchange(eq("sms.plan"),any(),eq("demo"),any(),eq(list));
        when(client.exchange(eq("sms.test-quote"),any(),eq("demo"),any(),any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("budget","0.207900"))));
        mvc.perform(post("/sms/test-quote").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content("{\"template\":\"t\",\"revision\":1,\"phone\":\"+85200000000\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.budget").value("0.207900"));
        mvc.perform(post("/sms/test").session(session).param("shop","foreign").header("X-SMS-CSRF",token)
                .contentType("application/json").content("{}")).andExpect(status().isForbidden());
        mvc.perform(post("/sms/launch").session(session).param("shop","demo").header("X-SMS-CSRF","x")
                .contentType("application/json").content("{}")).andExpect(status().isForbidden());
        mvc.perform(post("/sms/template").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content("{\"shop\":\"x\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/sms/topup").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        when(client.exchange(eq("sms.dashboard"),any(),eq("demo"),any(),any()))
            .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("live",false))));
        mvc.perform(post("/sms/dashboard").session(session).param("shop","demo").header("X-SMS-CSRF",token)
                .contentType("application/json").content("{}")).andExpect(status().isOk()).andExpect(jsonPath("$.live").value(false));
    }
}
