package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ContactWorkspaceControllerTest {
    private static final String SHOP = "sample.myshopify.com";
    private final MerchantWebFacadeClient client = mock(MerchantWebFacadeClient.class);
    private final MockHttpSession session = new MockHttpSession();
    private final LoginedUser user = new LoginedUser();

    private MockMvc mvc(boolean enabled) {
        user.setId("operator");
        user.setDomainid("team");
        session.setAttribute("logineduser", user);
        return MockMvcBuilders.standaloneSetup(
                new ContactWorkspaceController(client, new RemotePageSupport(), enabled)).build();
    }

    @Test void embeddedLookupChecksCapabilitiesScopeAndRequestShape() throws Exception {
        var mvc=mvc(true);
        when(client.exchange(eq("contactV2.capabilities"),any(),eq(SHOP),any(),any()))
            .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("read",true,"profileLookup",true))));
        var panel=mvc.perform(get("/customers/contacts/panel").param("shop",SHOP).session(session))
            .andExpect(header().string("Cache-Control","no-store"))
            .andExpect(forwardedUrl("/WEB-INF/shared/contact-panel.jsp")).andReturn();
        String token=(String)panel.getModelAndView().getModel().get("contactCsrf");
        String path="/customers/contacts/profile.list";
        String body="{\"profileIds\":[\"abc\",\"i2\"]}";
        when(client.exchange(eq("contactV2.profile.list"),any(),eq(SHOP),any(),any()))
            .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("rows",List.of()))));
        mvc.perform(post(path).param("shop",SHOP).session(session).contentType("application/json")
            .header("X-Contact-CSRF",token).content(body)).andExpect(status().isOk());
        mvc.perform(post(path).param("shop",SHOP).session(session).contentType("application/json")
            .content(body)).andExpect(status().isForbidden());
        for(String invalid:List.of("{\"profileIds\":[1]}","{\"profileIds\":[]}","{\"profileIds\":[\"x\"],\"includePhone\":true}")) {
            mvc.perform(post(path).param("shop",SHOP).session(session).contentType("application/json")
                .header("X-Contact-CSRF",token).content(invalid)).andExpect(status().isBadRequest());
        }
        when(client.exchange(eq("contactV2.capabilities"),any(),eq(SHOP),any(),any()))
            .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("read",true))));
        mvc.perform(post(path).param("shop",SHOP).session(session).contentType("application/json")
            .header("X-Contact-CSRF",token).content(body)).andExpect(status().isForbidden());
        verify(client,times(1)).exchange(eq("contactV2.profile.list"),any(),eq(SHOP),any(),any());
    }

    @Test void smsSuppressionListRequiresReadAccessAndCsrfWithoutUnmaskOrShopOverride() throws Exception {
        var mvc=mvc(true);
        when(client.exchange(eq("contactV2.capabilities"),any(),eq(SHOP),any(),any()))
            .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("read",true))));
        var panel=mvc.perform(get("/customers/contacts/panel").param("shop",SHOP).session(session)).andReturn();
        String token=(String)panel.getModelAndView().getModel().get("contactCsrf");
        String path="/customers/contacts/suppression.list";
        when(client.exchange(eq("contactV2.suppression.list"),any(),eq(SHOP),any(),any()))
            .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("rows",List.of(),"total",0))));
        mvc.perform(post(path).param("shop",SHOP).session(session).contentType("application/json")
            .header("X-Contact-CSRF",token).content("{\"q\":\"2671\",\"status\":\"ACTIVE\",\"page\":1}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        mvc.perform(post(path).param("shop",SHOP).session(session).contentType("application/json")
            .content("{}")).andExpect(status().isForbidden());
        for(String body:List.of("{\"shop\":\"other\"}","{\"includePhone\":true}")){
            mvc.perform(post(path).param("shop",SHOP).session(session).contentType("application/json")
                .header("X-Contact-CSRF",token).content(body)).andExpect(status().isBadRequest());
        }
        verify(client,times(1)).exchange(eq("contactV2.suppression.list"),any(),eq(SHOP),any(),any());
    }

    @Test void distinguishWorkbooksByHeadersOnly() throws Exception {
        for (String field:List.of("email","phone","phoneRegion","smsConsent","customerId")) {
            try (var book=new org.apache.poi.xssf.usermodel.XSSFWorkbook();
                 var bytes=new java.io.ByteArrayOutputStream()) {
                var sheet=book.createSheet();
                var header=sheet.createRow(0);
                header.createCell(0).setCellValue("firstName");
                header.createCell(1).setCellValue("lastName");
                header.createCell(2).setCellValue(field);
                sheet.createRow(1).createCell(0).setCellValue("phone");
                book.write(bytes);
                assertThat(ContactWorkbookHeaders.hasContacts(new org.springframework.mock.web.MockMultipartFile(
                        "file","test.xlsx","application/octet-stream",bytes.toByteArray())))
                        .as(field).isEqualTo(!field.equals("email"));
            }
        }
    }

    @Test void uploadProbeRequiresPreviewAndDoesNotImport() throws Exception {
        var mvc=mvc(true);
        when(client.exchange(eq("contactV2.capabilities"),any(),eq(SHOP),any(),any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("read",true,"preview",true))));
        var panel=mvc.perform(get("/customers/contacts/panel").session(session).param("shop",SHOP)).andReturn();
        String token=(String)panel.getModelAndView().getModel().get("contactCsrf");
        String path="/customers/contacts/workbook";
        byte[] template;
        try(var book=new org.apache.poi.xssf.usermodel.XSSFWorkbook(); var bytes=new java.io.ByteArrayOutputStream()) {
            book.createSheet().createRow(0).createCell(0).setCellValue("phone");
            book.write(bytes);
            template=bytes.toByteArray();
        }
        mvc.perform(multipart(path).file("file",template).session(session).param("shop",SHOP)
                .header("X-Contact-CSRF",token)).andExpect(status().isOk()).andExpect(jsonPath("$.contacts").value(true));
        mvc.perform(multipart(path).file("file",template).session(session).param("shop",SHOP)
                .header("X-Contact-CSRF","invalid")).andExpect(status().isForbidden());
        when(client.exchange(eq("contactV2.capabilities"),any(),eq(SHOP),any(),any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("read",true))));
        mvc.perform(multipart(path).file("file",template).session(session).param("shop",SHOP)
                .header("X-Contact-CSRF",token)).andExpect(status().isForbidden());
        verify(client,never()).exchange(startsWith("contactV2.import."),any(),any(),any(),any());
    }

    @Test void noNewRpcWhenDisabledOrAnonymous() throws Exception {
        mvc(false).perform(get("/customers/contacts").param("shop", SHOP).session(session))
                .andExpect(status().isNotFound());
        mvc(true).perform(get("/customers/contacts").param("shop", SHOP))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(client);
    }

    @Test void oldCoreOrDisabledShopHidesEntryWithoutLoadingLegacyPage() throws Exception {
        when(client.exchange(eq("contactV2.capabilities"), any(), eq(SHOP), any(), any()))
                .thenThrow(new IllegalArgumentException("unsupported operation"))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("read", false))));
        MockMvc mvc = mvc(true);
        mvc.perform(get("/customers/contacts/available").param("shop", SHOP).session(session))
                .andExpect(status().isOk()).andExpect(jsonPath("$.read").value(false));
        mvc.perform(get("/customers/contacts").param("shop", SHOP).session(session))
                .andExpect(status().isNotFound());
        verify(client, never()).exchange(eq("customers.page"), any(), any(), any(), any());
    }

    @Test void viewsAndSignedPostUseTheAuthorizedShopAndOriginalProtocol() throws Exception {
        var mvc = mvc(true);
        when(client.exchange(eq("contactV2.capabilities"), any(), eq(SHOP), any(), any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("read", true, "write", true))));
        when(client.exchange(eq("customers.page"), any(), eq(SHOP), any(), isNull()))
                .thenReturn(MerchantWebProtocol.view("shopify/customers", new JSONObject(Map.of("selectedShop", SHOP))));
        var page = mvc.perform(get("/customers/contacts").session(session).param("shop", SHOP))
                .andExpect(view().name("shopify/contacts")).andExpect(header().string("Cache-Control","no-store"))
                .andReturn();
        String token = (String) page.getModelAndView().getModel().get("contactCsrf");
        assertThat(token).isNotBlank();
        mvc.perform(get("/mobile/customers/contacts").session(session).param("shop", SHOP))
                .andExpect(view().name("mobile/contacts"));
        when(client.exchange(eq("contactV2.search"), eq(user), eq(SHOP), any(), any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("nextCursor", "after"))));
        mvc.perform(post("/customers/contacts/search").session(session).param("shop", SHOP)
                .header("X-Contact-CSRF",token).contentType("application/json").content("{\"hasPhone\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.nextCursor").value("after"));
        verify(client).exchange(eq("contactV2.search"), eq(user), eq(SHOP), any(),
                argThat(data -> data.getBooleanValue("hasPhone")));
        mvc.perform(post("/customers/contacts/review").session(session).param("shop", "other")
                .header("X-Contact-CSRF",token).contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/customers/contacts/customers.delete").session(session).param("shop", SHOP)
                .header("X-Contact-CSRF",token).contentType("application/json").content("{}"))
                .andExpect(status().isNotFound());
        user.setId("new-user");
        mvc.perform(post("/customers/contacts/review").session(session).param("shop", SHOP)
                .header("X-Contact-CSRF",token).contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        verify(client,never()).exchange(eq("contactV2.review"), any(), any(), any(), any());
    }

    @Test void desktopThemesAndMobileSharePhoneWorkflowWithNoInlineCustomerData() throws Exception {
        var base=Path.of("src/main/resources/META-INF/resources/WEB-INF");
        for (String theme : List.of("shopify", "shopify-theme2", "mobile")) {
            assertThat(Files.readString(base.resolve(theme + "/customers.jsp"))).contains("contact-entry.jspf");
            assertThat(Files.readString(base.resolve(theme + "/contacts.jsp"))).contains("contact-workspace.jspf");
        }
        var script = Files.readString(base.resolve("../shopify/js/contact-workspace.js"));
        assertThat(script).contains("import.preview", "import.confirm", "import.chunk", "export.create",
                "segment.save", "segment.list", "conflict.list", "X-Contact-CSRF").doesNotContain(".innerHTML");
    }

    @Test void retainedJobsRemainManageableWhenPreviewClosesAndErasureNeedsConfirmation() throws Exception {
        var mvc = mvc(true);
        var caps = new JSONObject(Map.of("read",true,"preview",false,"write",false,"manageJobs",true,"erase",true));
        when(client.exchange(eq("contactV2.capabilities"), any(), eq(SHOP), any(), any()))
                .thenReturn(MerchantWebProtocol.json(caps));
        when(client.exchange(eq("customers.page"), any(), eq(SHOP), any(), isNull()))
                .thenReturn(MerchantWebProtocol.view("shopify/customers", new JSONObject(Map.of("selectedShop", SHOP))));
        var page = mvc.perform(get("/customers/contacts").param("shop",SHOP).session(session)).andReturn();
        var token = (String) page.getModelAndView().getModel().get("contactCsrf");
        when(client.exchange(eq("contactV2.import.cancel"),any(),eq(SHOP),any(),any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("status","CANCELLED"))));
        mvc.perform(post("/customers/contacts/import.cancel").session(session).param("shop",SHOP)
                        .header("X-Contact-CSRF",token).contentType("application/json").content("{\"jobId\":\"prev\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        mvc.perform(post("/customers/contacts/import.preview").session(session).param("shop",SHOP)
                        .header("X-Contact-CSRF",token).contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/customers/contacts/review").session(session).param("shop",SHOP)
                        .header("X-Contact-CSRF",token).contentType("application/json")
                        .content("{\"mode\":\"ERASE\",\"customerId\":\"a\",\"confirmCustomerId\":\"b\",\"expectedVersion\":1}"))
                .andExpect(status().isBadRequest());
        verify(client,never()).exchange(eq("contactV2.review"),any(),any(),any(),any());
    }

    @Test void previewOnlyAccessCannotConfirmOrInjectAuthorityIntoTheCore() throws Exception {
        var mvc = mvc(true);
        when(client.exchange(eq("contactV2.capabilities"), any(), eq(SHOP), any(), any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("read",true,"preview",true,"export",true))));
        when(client.exchange(eq("customers.page"), any(), eq(SHOP), any(), isNull()))
                .thenReturn(MerchantWebProtocol.view("shopify/customers", new JSONObject(Map.of("selectedShop", SHOP))));
        when(client.exchange(eq("contactV2.import.preview"),any(),eq(SHOP),any(),any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("status","PREVIEWING"))));
        var page = mvc.perform(get("/customers/contacts").param("shop",SHOP).session(session)).andReturn();
        var token = (String) page.getModelAndView().getModel().get("contactCsrf");
        mvc.perform(post("/customers/contacts/import.preview").session(session).param("shop",SHOP)
                        .header("X-Contact-CSRF",token).contentType("application/json")
                        .content("{\"format\":\"csv\",\"mode\":\"ENRICH\",\"fileBase64\":\"Zm9v\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/customers/contacts/import.confirm").session(session).param("shop",SHOP)
                        .header("X-Contact-CSRF",token).contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        for (String invalid : List.of("{\"grantConsent\":true}","{\"filters\":{\"includePhone\":true}}",
                "{\"allowPhone\":true}","{\"_conflict\":true}", "{\"user\":{\"actor\":\"admin\"}}")) {
            mvc.perform(post("/customers/contacts/export.create").session(session).param("shop", SHOP)
                    .header("X-Contact-CSRF",token).contentType("application/json").content(invalid))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(post("/customers/contacts/export.create").session(session).param("shop",SHOP)
                        .header("X-Contact-CSRF",token).contentType("application/json")
                        .content("{\"includePhone\":true}"))
                .andExpect(status().isForbidden());
        verify(client,never()).exchange(eq("contactV2.export.create"),any(),any(),any(),any());
        verify(client,never()).exchange(eq("contactV2.import.confirm"),any(),any(),any(),any());
    }
}
