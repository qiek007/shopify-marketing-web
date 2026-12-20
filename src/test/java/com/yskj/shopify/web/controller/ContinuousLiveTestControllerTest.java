package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ContinuousLiveTestControllerTest {
    MerchantWebFacadeClient client=mock(MerchantWebFacadeClient.class);
    MockMvc mvc=MockMvcBuilders.standaloneSetup(new ContinuousLiveTestController(client)).build();
    MockHttpSession session=new MockHttpSession();
    String base="/campaigns/continuous-test";
    String key,csrf;
    @BeforeEach void login(){
        var u=new LoginedUser();u.setId("u");u.setDomainid("org");u.setApplicationid("app");
        session.setAttribute("logineduser",u);
        when(client.exchange(eq("shell.load"),any(),eq("s"),any(),isNull())).thenAnswer(call->{
            assertThat(((JSONObject)call.getArgument(3)).getString("activeMenu")).isEqualTo("campaigns");
            return MerchantWebProtocol.json(new JSONObject(Map.of("selectedShop","s","activeMenu","campaigns",
                    "currentPath","campaigns","canViewCampaigns",true,"accessibleShops",java.util.List.of(Map.of("shopDomain","s")))));
        });
        when(client.exchange(eq("campaigns.continuous-test.page"),any(),eq("s"),any(),isNull())).thenAnswer(call->{
            var model=new JSONObject();
            model.putAll(Map.of("shop","s","state","OPEN","templateId","t","provider","P"));
            model.put("runId",((JSONObject)call.getArgument(3)).getString("runId"));
            return MerchantWebProtocol.json(model);
        });
    }
    private void open(String run)throws Exception{
        var model=mvc.perform(get(base).session(session).param("shop","s").param("runId",run))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
                .andExpect(view().name("shared/continuous-live-test")).andReturn().getModelAndView().getModel();
        key=model.get("liveKey").toString();csrf=model.get("liveCsrf").toString();
        assertThat(UUID.fromString(key)).isNotNull();
    }
    @Test void activationIsOptIn(){
        var condition=ContinuousLiveTestController.class.getAnnotation(org.springframework.boot.autoconfigure.condition.ConditionalOnProperty.class);
        assertThat(condition.havingValue()).isEqualTo("true");
        assertThat(condition.matchIfMissing()).isFalse();
    }
    @Test void editorBindsShopCampaignAndRequestAndRequiresConfirmation()throws Exception{
        var browser=MockMvcBuilders.standaloneSetup(new ContinuousEditorController(client)).build();
        var path="/campaigns/continuous-editor";
        var requests=new java.util.ArrayList<String>();
        when(client.exchange(startsWith("campaigns.continuous-editor."),any(),eq("s"),any(),isNull())).thenAnswer(call->{
            var p=(JSONObject)call.getArgument(3);
            assertThat(p.getString("campaignId")).isEqualTo("cmp");
            if(p.containsKey("requestId"))requests.add(p.getString("requestId"));
            var result=new JSONObject();
            result.put("shop","s");
            result.put("current",Map.of("campaignId","cmp"));
            return MerchantWebProtocol.json(result);
        });
        var model=browser.perform(get(path).session(session).param("shop","s").param("campaignId","cmp"))
                .andExpect(view().name("shared/continuous-editor")).andReturn().getModelAndView().getModel();
        assertThat(model).containsEntry("activeMenu","campaigns").containsEntry("canViewCampaigns",true)
                .containsKeys("accessibleShops","logineduser");
        var token=model.get("editorToken").toString();
        browser.perform(post(path+"/preview").session(session).param("shop","s").param("csrf","wrong")).andExpect(status().isForbidden());
        browser.perform(post(path+"/preview").session(session).param("shop","other").param("csrf",token)).andExpect(status().isForbidden());
        browser.perform(post(path+"/preview").session(session).param("shop","s").param("csrf",token)).andExpect(status().isOk());
        browser.perform(post(path+"/submit").session(session).param("shop","s").param("csrf",token)).andExpect(status().isBadRequest());
        browser.perform(post(path+"/submit").session(session).param("shop","s").param("csrf",token).param("campaignId","altered")
                .param("confirmed","yes").param("previewProof","proof")).andExpect(status().isOk());
        assertThat(requests).hasSize(2).containsOnly(requests.get(0));
    }
    @Test void newCampaignForwardsOnlyChosenFieldsInSlotOrder()throws Exception{
        var browser=MockMvcBuilders.standaloneSetup(new ContinuousEditorController(client)).build();
        String path="/campaigns/continuous-editor";
        when(client.exchange(startsWith("campaigns.continuous-editor."),any(),eq("s"),any(),isNull())).thenAnswer(call->{
            var p=(JSONObject)call.getArgument(3);
            if(p.containsKey("requestId")){
                assertThat(p.getJSONArray("productSourceIds").toJavaList(String.class)).containsExactly("p2","p1");
                assertThat(p.getString("discountSourceId")).isEqualTo("coupon");
                assertThat(p).containsEntry("utmEnabled","false").containsEntry("utmSource","shop")
                        .containsEntry("utmMedium","mail").containsEntry("utmCampaign","summer").containsEntry("utmContent","hero");
                assertThat(p.getJSONObject("campaignVariables").getString("campaignMessage")).isEqualTo("Special");
                assertThat(p.containsKey("firstName")).isFalse();
            }
            return MerchantWebProtocol.json(new JSONObject(Map.of("shop","s")));
        });
        var model=browser.perform(get(path).session(session).param("shop","s")).andReturn().getModelAndView().getModel();
        browser.perform(post(path+"/preview").session(session).param("shop","s").param("csrf",model.get("editorToken").toString())
                .param("utmEnabled","false").param("utmSource","shop").param("utmMedium","mail")
                .param("utmCampaign","summer").param("utmContent","hero")
                .param("variable.campaignMessage","Special").param("firstName","spoof")
                .param("productSourceIds","p2","p1").param("discountSourceId","coupon")).andExpect(status().isOk());
    }
    @Test void missingConfirmationIsNotSent()throws Exception{
        open("");
        mvc.perform(post(base+"/submit").session(session).param("shop","s").param("csrf",csrf)
                .param("requestId",key).param("templateId","t").param("email","qa@example.test").param("provider","P"))
                .andExpect(status().is3xxRedirection()).andExpect(flash().attributeExists("liveError"));
        verify(client,never()).exchange(eq("campaigns.continuous-test.submit"),any(),any(),any(),any());
    }
    @Test void firstSubmissionHasFreshIdentityAndDoubleClickIsBlocked()throws Exception{
        open("");
        when(client.exchange(eq("campaigns.continuous-test.submit"),any(),eq("s"),any(),isNull()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("shop","s","runId","run1"))));
        for(int i=0;i<2;i++){
            var res=mvc.perform(post(base+"/submit").session(session).param("shop","s").param("requestId",key)
                    .param("csrf",csrf).param("email","qa@example.test").param("templateId","t").param("confirmed","yes").param("actor","other").param("provider","P"));
            if(i==0)res.andExpect(status().is3xxRedirection()).andExpect(redirectedUrl(base+"?shop=s&runId=run1"));
            else res.andExpect(status().isForbidden());
        }
        verify(client).exchange(eq("campaigns.continuous-test.submit"),any(),eq("s"),argThat(params->
                key.equals(params.getString("requestId"))&&!params.containsKey("actor")&&"yes".equals(params.getString("confirmed"))&&"P".equals(params.getString("provider"))),isNull());
    }
    @Test void apiPreapprovalIsScopedConfirmedAndDoesNotSend()throws Exception{
        open("");
        var grant=Map.<String,Object>of("externalCampaignId","x","provider","P","applicationId","app1","limit",10,"templateId","t");
        var result=new JSONObject();result.putAll(grant);result.put("shop","s");
        when(client.exchange(eq("campaigns.continuous-test.authorize"),any(),eq("s"),any(),isNull()))
                .thenReturn(MerchantWebProtocol.json(result));
        mvc.perform(post(base+"/authorize").session(session).param("shop","s").param("requestId",key)
                .param("csrf","bad").param("templateId","t").param("provider","P").param("applicationId","app1").param("confirmed","yes"))
                .andExpect(status().isForbidden());
        for(int i=0;i<2;i++){
            var res=mvc.perform(post(base+"/authorize").session(session).param("shop","s").param("requestId",key)
                    .param("csrf",csrf).param("templateId","t").param("provider","P").param("applicationId","app1")
                    .param("confirmed","yes").param("email","ignored@example.test"));
            if(i==0)res.andExpect(redirectedUrl(base+"?shop=s")).andExpect(flash().attribute("liveGrant",grant));
            else res.andExpect(status().isForbidden());
        }
        verify(client).exchange(eq("campaigns.continuous-test.authorize"),any(),eq("s"),argThat(params->
                !params.containsKey("email")&&"app1".equals(params.getString("applicationId"))&&"P".equals(params.getString("provider"))),isNull());
        verify(client,never()).exchange(eq("campaigns.continuous-test.submit"),any(),any(),any(),any());
    }
    @Test void appendingCannotChangeChannelAndApprovalRequiresExplicitConsent()throws Exception{
        open("run");
        mvc.perform(post(base+"/submit").session(session).param("shop","s").param("requestId",key)
                .param("csrf",csrf).param("templateId","t").param("provider","other").param("confirmed","yes").param("runId","run")
                .param("email","qa@example.test")).andExpect(status().isBadRequest());
        open("");
        mvc.perform(post(base+"/authorize").session(session).param("shop","s").param("requestId",key)
                .param("csrf",csrf).param("templateId","t").param("provider","P").param("applicationId","app1"))
                .andExpect(status().is3xxRedirection()).andExpect(flash().attributeExists("liveError"));
        verify(client,never()).exchange(eq("campaigns.continuous-test.submit"),any(),any(),any(),any());
        verify(client,never()).exchange(eq("campaigns.continuous-test.authorize"),any(),any(),any(),any());
    }
    @Test void finishMustMatchSessionShopRunAndCsrf()throws Exception{
        base="/mobile"+base;
        open("run");
        when(client.exchange(eq("campaigns.continuous-test.finish"),any(),eq("s"),any(),isNull()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("shop","s","runId","run"))));
        for(var p:new String[][]{{"other","run",csrf},{"s","wrong",csrf},{"s","run","forged"}}){
            mvc.perform(post(base+"/finish").session(session).param("shop",p[0]).param("runId",p[1]).param("csrf",p[2])
                    .param("requestId",key)).andExpect(status().isForbidden());
        }
        mvc.perform(post(base+"/finish").session(session).param("shop","s").param("runId","run").param("csrf",csrf)
                .param("requestId",key)).andExpect(redirectedUrl(base+"?shop=s&runId=run"));
        verify(client).exchange(eq("campaigns.continuous-test.finish"),any(),eq("s"),any(),isNull());
    }
    @Test void unavailableShopDoesNotRenderSendTicket()throws Exception{
        when(client.exchange(eq("campaigns.continuous-test.page"),any(),eq("other"),any(),isNull()))
                .thenReturn(MerchantWebProtocol.error("ACCESS_DENIED","拒绝",403));
        mvc.perform(get(base).session(session).param("shop","other")).andExpect(status().isForbidden())
                .andExpect(model().attributeDoesNotExist("liveCsrf","liveKey","liveTest"));
    }
}
