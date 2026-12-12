package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AutomationWorkflowControllerTest {
    @Test
    void downloadsAllFilteredBatchesAsOneCsv() throws Exception {
        var client = mock(MerchantWebFacadeClient.class);
        var user = new LoginedUser();
        user.setId("owner");
        user.setDomainid("org");
        user.setApplicationid("app");
        var session = new MockHttpSession();
        session.setAttribute("logineduser", user);
        when(client.exchange(eq("automation-workflows.email-export-page"), eq(user), eq("test.myshopify.com"), any(), isNull()))
                .thenAnswer(call -> {
                    JSONObject filters = call.getArgument(3);
                    assertThat(filters).containsEntry("id", "flow1").containsEntry("recipient", "test@")
                            .containsEntry("from", "2026-12-12").doesNotContainKeys("page", "size");
                    if (!filters.containsKey("beforeAt")) {
                        return MerchantWebProtocol.json(new JSONObject(Map.of("rows", "batch1\r\n",
                                "nextAt", "2026-12-12T02:00:00Z", "nextMessage", "message-2")));
                    }
                    assertThat(filters).containsEntry("beforeAt", "2026-12-12T02:00:00Z")
                            .containsEntry("beforeMessage", "message-2");
                    return MerchantWebProtocol.json(new JSONObject(Map.of("rows", "batch2\r\n")));
                });
        var mvc = MockMvcBuilders.standaloneSetup(new AutomationWorkflowController(client, new RemotePageSupport())).build();
        var response = mvc.perform(get("/automation-workflows/api/emails/export.csv").session(session)
                        .param("shop", "test.myshopify.com").param("id", "flow1")
                        .param("recipient", "test@").param("from", "2026-12-12").param("page", "2").param("size", "10")
                        .accept("text/csv"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"workflow-emails.csv\""))
                .andReturn().getResponse();
        assertThat(response.getContentAsString(StandardCharsets.UTF_8))
                .startsWith("\ufeff收件邮箱,旅程").contains("发件通道").endsWith("batch1\r\nbatch2\r\n");
    }

    @Test
    void workflowHistoryForwardsOnlySupportedFilters() throws Exception {
        var client = mock(MerchantWebFacadeClient.class);
        when(client.exchange(anyString(), any(), anyString(), any(), isNull()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject()));
        var mvc = MockMvcBuilders.standaloneSetup(new AutomationWorkflowController(client, new RemotePageSupport())).build();
        var session = new MockHttpSession();
        var user = new LoginedUser();
        user.setId("owner");
        user.setDomainid("org");
        user.setApplicationid("app");
        session.setAttribute("logineduser", user);

        mvc.perform(get("/automation-workflows/api/history").session(session)
                        .param("shop", "test.myshopify.com").param("id", "flow1")
                        .param("status", "EXITED").param("journeyId", "journey1")
                        .param("from", "2026-12-09").param("to", "2026-12-10")
                        .param("unknown", "not forwarded"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));
        var params = ArgumentCaptor.forClass(JSONObject.class);
        verify(client).exchange(eq("automation-workflows.history"), eq(user), eq("test.myshopify.com"),
                params.capture(), isNull());
        assertThat(params.getValue()).containsOnlyKeys("id", "status", "journeyId", "from", "to")
                .containsEntry("id", "flow1").containsEntry("journeyId", "journey1")
                .containsEntry("status", "EXITED").containsEntry("from", "2026-12-09")
                .containsEntry("to", "2026-12-10");

        mvc.perform(get("/automation-workflows/api/flows").session(session)
                        .param("shop", "test.myshopify.com").param("page", "2").param("size", "30"))
                .andExpect(status().isOk());
        verify(client).exchange(eq("automation-workflows.flow-page"), eq(user), eq("test.myshopify.com"),
                params.capture(), isNull());
        assertThat(params.getValue()).containsOnlyKeys("page", "size")
                .containsEntry("page", 2).containsEntry("size", 30);

        mvc.perform(get("/automation-workflows/api/emails").session(session)
                        .param("shop", "test.myshopify.com").param("id", "flow1").param("page", "2").param("size", "10"))
                .andExpect(status().isOk());
        verify(client).exchange(eq("automation-workflows.emails"), eq(user), eq("test.myshopify.com"),
                params.capture(), isNull());
        assertThat(params.getValue()).containsOnlyKeys("id", "page", "size")
                .containsEntry("id", "flow1").containsEntry("page", 2).containsEntry("size", 10);
    }

    @Test
    void workflowCommandsRequireAnAjaxRequestAndKeepMetadataOutOfTheRemotePayload() throws Exception {
        var client = mock(MerchantWebFacadeClient.class);
        when(client.exchange(anyString(), any(), anyString(), any(), isNull()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject()));
        var mvc = MockMvcBuilders.standaloneSetup(new AutomationWorkflowController(client, new RemotePageSupport())).build();
        var session = new MockHttpSession();
        var user = new LoginedUser();
        user.setId("owner");
        user.setDomainid("org");
        user.setApplicationid("app");
        session.setAttribute("logineduser", user);

        var command = post("/automation-workflows/api").session(session)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .param("shop", "test.myshopify.com").param("action", "save").param("id", "flow1")
                .param("revision", "4").param("steps", "[]").param("layout", "{\"wait\":{\"x\":4,\"y\":7}}")
                .param("trigger", "{\"event\":\"CHECKOUT_STARTED\"}").param("exit", "{\"onPaid\":true}")
                .param("facts", "{\"orderCount\":2}").param("interruptionEvent", "ORDER_CANCELLED")
                .param("interruptionAtMinute", "5").param("unknown", "not forwarded");
        mvc.perform(command).andExpect(status().isForbidden());
        verifyNoInteractions(client);

        mvc.perform(command.header("X-Requested-With", "XMLHttpRequest"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));
        var params = ArgumentCaptor.forClass(JSONObject.class);
        verify(client).exchange(eq("automation-workflows.command"), eq(user), eq("test.myshopify.com"),
                params.capture(), isNull());
        assertThat(params.getValue()).containsOnlyKeys("action", "id", "revision", "steps", "layout", "trigger", "exit",
                        "facts", "interruptionEvent", "interruptionAtMinute")
                .containsEntry("id", "flow1").containsEntry("revision", "4")
                .containsEntry("layout", "{\"wait\":{\"x\":4,\"y\":7}}")
                .containsEntry("trigger", "{\"event\":\"CHECKOUT_STARTED\"}").containsEntry("exit", "{\"onPaid\":true}")
                .containsEntry("facts", "{\"orderCount\":2}")
                .containsEntry("interruptionEvent", "ORDER_CANCELLED").containsEntry("interruptionAtMinute", "5");
    }
}
