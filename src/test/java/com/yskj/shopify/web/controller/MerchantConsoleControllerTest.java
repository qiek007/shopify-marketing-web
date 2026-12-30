package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.alibaba.fastjson.JSONArray;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import com.yskj.shopify.web.upload.SharedCustomerImportStore;
import com.yskj.shopify.web.upload.CustomerImportTransferClient;
import com.yskj.shopify.web.export.CustomerImportTemplateExporter;
import com.yskj.shopify.web.export.RemoteTrendExcelExporter;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.ui.ExtendedModelMap;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.servlet.mvc.support.RedirectAttributesModelMap;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;

class MerchantConsoleControllerTest {
    @Test void exportsEveryPageWithOriginalFiltersAndTextCells() throws Exception {
        var params=new LinkedMultiValueMap<String,String>();
        params.add("shop","demo.myshopify.com");
        params.add("hasPhone","YES");
        params.add("storeSource","primary");
        params.add("tag","A");
        params.add("tag","B");
        params.add("page","4");
        params.add("cursor","ignored");
        params.add("afterId","ignored");
        var calls=new AtomicInteger();
        when(client.exchange(eq("customers.export-page"),any(),eq("demo.myshopify.com"),any(),eq(null))).thenAnswer(inv->{
            JSONObject filters=inv.getArgument(3);
            assertThat(filters).containsEntry("storeSource","primary").containsEntry("hasPhone","YES")
                    .doesNotContainKeys("cursor","page");
            assertThat(filters.getJSONArray("tag")).containsExactly("A","B");
            int n=calls.incrementAndGet();
            var page=new JSONObject();
            var row=new JSONObject();
            row.put("name","=1+1");row.put("phone","+86****0712");row.put("customerId","00000000000000000"+n);
            var rows=new com.alibaba.fastjson.JSONArray();rows.add(row);page.put("rows",rows);
            if(n==1){
                assertThat(filters).doesNotContainKey("afterId");
                page.put("nextType","IMPORTED");page.put("nextId","key1");
            }else assertThat(filters).containsEntry("afterType","IMPORTED").containsEntry("afterId","key1");
            return MerchantWebProtocol.json(page);
        });
        var response=new org.springframework.mock.web.MockHttpServletResponse();
        controller.exportCustomerList(params,session(),response);
        assertThat(calls.get()).isEqualTo(2);
        assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
        try(var book=new org.apache.poi.xssf.usermodel.XSSFWorkbook(new java.io.ByteArrayInputStream(response.getContentAsByteArray()))){
            var sheet=book.getSheetAt(0);
            assertThat(sheet.getLastRowNum()).isEqualTo(2);
            assertThat(sheet.getRow(1).getCell(0).getStringCellValue()).isEqualTo("=1+1");
            assertThat(sheet.getRow(2).getCell(1).getStringCellValue()).isEqualTo("000000000000000002");
            assertThat(sheet.getRow(1).getCell(3).getStringCellValue()).isEqualTo("+86****0712");
        }
    }

    @Test void phoneSearchForwardsExactNumberAndSelectedStorefront() {
        var params=new LinkedMultiValueMap<String,String>();
        params.add("shop","demo.myshopify.com");
        params.add("storeSource","primary");
        params.add("q","+852 5123 4567");
        when(client.exchange(eq("customers.results"),any(),eq("demo.myshopify.com"),any(),eq(null)))
                .thenReturn(MerchantWebProtocol.view("shopify/fragments/customer-results",new JSONObject()));
        controller.customerPhoneResults(params,session(),new ExtendedModelMap(),new RedirectAttributesModelMap());
        verify(client).exchange(eq("customers.results"),any(),eq("demo.myshopify.com"),argThat(p->
                "1".equals(p.getString("phoneLookup")) && "primary".equals(p.getString("storeSource"))
                && "+852 5123 4567".equals(p.getString("q"))),eq(null));
    }

    @Test
    void campaignCustomerDialogUsesCustomerSummaryForBothProfileTypes() {
        String shop="demo.myshopify.com";
        for(String customerId:java.util.List.of("100","imp_test")){
            var params=new LinkedMultiValueMap<String,String>();
            params.add("shop",shop);
            params.add("customerId",customerId);
            var detail=new JSONObject(Map.of("customer",new JSONObject(Map.of("sourceId",customerId)),
                    "canEditCustomerTags",true));
            when(client.exchange(eq("customers.summary"),any(),eq(shop),any(),eq(null)))
                    .thenReturn(MerchantWebProtocol.json(detail));
            var model=new ExtendedModelMap();
            assertThat(controller.campaignCustomer(params,session(),model))
                    .isEqualTo("shopify/fragments/campaign-customer-detail");
            assertThat(model.get("customerDetail")).isEqualTo(detail);
            verify(client).exchange(eq("customers.summary"),any(),eq(shop),
                    org.mockito.ArgumentMatchers.argThat((JSONObject p)->customerId.equals(p.getString("customerId"))),eq(null));
        }
    }

    @Test
    void exportsAllSuppressionCursorPagesUsingTheSameFilters() throws Exception {
        String shop = "demo.myshopify.com";
        var cursors = new java.util.ArrayList<Long>();
        when(client.exchange(eq("suppressions.export-page"), any(), eq(shop), any(), eq(null))).thenAnswer(call -> {
            JSONObject input = call.getArgument(3);
            assertThat(input).containsEntry("reason", "HARD_BOUNCE").containsEntry("status", "ACTIVE")
                    .containsEntry("q", "example").containsEntry("fromDate", "2026-11-01")
                    .containsEntry("toDate", "2026-11-30").doesNotContainKeys("page", "size");
            Long before = input.getLong("beforeId");
            cursors.add(before);
            var body = new JSONObject();
            body.put("rows", before == null ? "first@example.test\r\n" : "last@example.test\r\n");
            if (before == null) body.put("nextBeforeId", 50L);
            return MerchantWebProtocol.json(body);
        });
        var params = new LinkedMultiValueMap<String,String>();
        Map.of("shop", shop, "reason", "HARD_BOUNCE", "status", "ACTIVE", "q", "example",
                "fromDate", "2026-11-01", "toDate", "2026-11-30", "page", "2", "size", "10", "beforeId", "999")
                .forEach(params::add);
        var response = new org.springframework.mock.web.MockHttpServletResponse();

        controller.exportSuppressions(params, session(), response);

        assertThat(cursors).containsExactly(null, 50L);
        assertThat(response.getContentAsString(java.nio.charset.StandardCharsets.UTF_8))
                .contains("邮件地址", "first@example.test", "last@example.test");
        assertThat(response.getHeader("Content-Disposition")).contains("suppression-list.csv");
        assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
    }

    @Test
    void ga4ManualSyncUsesItsOwnStoreCommand() {
        String shop = "custom.example";
        when(client.exchange(eq("ga4.sync"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.redirect("/stores", "已开始 GA4 指标同步", null,
                        new JSONObject(Map.of("shop", shop, "openGa4", "true"))));
        var params = new LinkedMultiValueMap<String,String>();
        params.add("shop", shop);
        var redirect = new RedirectAttributesModelMap();

        assertThat(controller.syncGa4(params, session(), new ExtendedModelMap(), redirect)).isEqualTo("redirect:/stores");
        assertThat(redirect.asMap()).containsEntry("openGa4", "true");
        verify(client).exchange(eq("ga4.sync"), any(), eq(shop), any(), eq(null));
    }

    @Test
    void downloadsCampaignLedgerForTheCurrentDateRange() {
        String shop = "demo.myshopify.com";
        byte[] content = "活动名称,活动 ID\r\n".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        when(client.exchange(eq("reports.campaign-ledger.export"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.binary("text/csv;charset=UTF-8", "campaign-ledger.csv", content));
        var params = new LinkedMultiValueMap<String,String>();
        params.add("shop", shop);
        params.add("period", "month");
        params.add("fromDate", "2026-11-01");
        params.add("toDate", "2026-11-30");

        var response = controller.exportCampaignLedger(params, session());

        assertThat(response.getBody()).isEqualTo(content);
        assertThat(response.getHeaders().getContentDisposition().getFilename()).isEqualTo("campaign-ledger.csv");
        var fields = org.mockito.ArgumentCaptor.forClass(JSONObject.class);
        verify(client).exchange(eq("reports.campaign-ledger.export"), any(), eq(shop), fields.capture(), eq(null));
        assertThat(fields.getValue()).containsEntry("period", "month")
                .containsEntry("fromDate", "2026-11-01").containsEntry("toDate", "2026-11-30");
    }

    @Test void exportsQuotaHistoryUsingTheAuthenticatedDateFilteredReadOperation() throws Exception {
        String shop = "demo.myshopify.com";
        var row = new com.yskj.shopify.contract.governance.StoreEmailQuotaLedgerEntry(
                1, "op-1", "GRANT", 20, 20, 0, 20, "admin", "管理员",
                "测试额度", java.time.Instant.parse("2026-11-26T16:00:00Z"));
        var page = new com.yskj.shopify.contract.governance.StoreEmailQuotaLedgerPage(
                1, shop, 1, 200, 1, java.util.List.of(row));
        page.setExportThroughId(1L);
        when(client.exchange(eq("store-quota.history.export-page"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.json((JSONObject) com.alibaba.fastjson.JSON.toJSON(page)));
        var response = new org.springframework.mock.web.MockHttpServletResponse();

        controller.exportStoreQuotaHistory(shop, "2026-11-25", "2026-11-27", session(), response);

        assertThat(response.getHeader("Content-Disposition")).contains("quota-history-demo.myshopify.com.csv");
        assertThat(response.getContentAsString(java.nio.charset.StandardCharsets.UTF_8))
                .contains("2026-11-27 00:00:00", "发放额度", "测试额度");
        var parameters = org.mockito.ArgumentCaptor.forClass(JSONObject.class);
        verify(client).exchange(eq("store-quota.history.export-page"), any(), eq(shop), parameters.capture(), eq(null));
        assertThat(parameters.getValue()).containsEntry("fromDate", "2026-11-25")
                .containsEntry("toDate", "2026-11-27").containsEntry("exportThroughId", 0L);
    }

    @Test void hourlyTrendRouteForwardsOnlyToTheHourlyReadOperation() {
        var expected = new JSONObject(Map.of("date","2026-11-09","hours",new JSONArray()));
        when(client.exchange(eq("dashboard.trends.hourly"),any(),eq("demo.myshopify.com"),any(),eq(null)))
                .thenReturn(MerchantWebProtocol.json(expected));
        var params = new LinkedMultiValueMap<String,String>();params.add("shop","demo.myshopify.com");
        assertThat(controller.hourlyTrends(params,session()).getBody()).isEqualTo(expected);
        verify(client).exchange(eq("dashboard.trends.hourly"),any(),eq("demo.myshopify.com"),any(),eq(null));
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> controller.hourlyTrends(params,new MockHttpSession()))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
    }

    @Test void auwStoresLoadIndependentReadonlySyncStatusIntoThePageModel() {
        var connections=mock(com.yskj.shopify.web.service.CustomStoreConnectionClient.class);controller.setSourceConnections(connections);
        String shop="custom.example";
        when(client.exchange(eq("stores.load"),any(),eq(shop),any(),eq(null))).thenReturn(MerchantWebProtocol.view("shopify/stores",new JSONObject(Map.of("selectedShop",shop))));
        when(connections.sourceProfile(any(),eq(shop))).thenReturn(new JSONObject(Map.of("available",true,"sourceType","CUSTOM","connectorKey","AUW_V2")));
        var sync=new JSONObject(Map.of("available",true,"signatureState","VERIFIED","syncState","COMPLETED","canManage",false));
        when(connections.syncStatus(any(),eq(shop))).thenReturn(sync);
        var params=new LinkedMultiValueMap<String,String>();params.add("shop",shop);var model=new ExtendedModelMap();
        assertThat(controller.stores(params,session(),model,new RedirectAttributesModelMap())).isEqualTo("shopify/stores");
        assertThat(model.get("customSync")).isSameAs(sync);
        verify(connections).syncStatus(org.mockito.ArgumentMatchers.argThat(u->"user-1".equals(u.getId())),eq(shop));
    }
    @Test void shopifyStoresNeverAskForAuwSyncStatus() {
        var connections=mock(com.yskj.shopify.web.service.CustomStoreConnectionClient.class);controller.setSourceConnections(connections);
        String shop="demo.myshopify.com";
        when(client.exchange(eq("stores.load"),any(),eq(shop),any(),eq(null))).thenReturn(MerchantWebProtocol.view("shopify/stores",new JSONObject(Map.of("selectedShop",shop))));
        when(connections.sourceProfile(any(),eq(shop))).thenReturn(new JSONObject(Map.of("available",true,"sourceType","SHOPIFY","connectorKey","SHOPIFY_NATIVE")));
        var params=new LinkedMultiValueMap<String,String>();params.add("shop",shop);var model=new ExtendedModelMap();
        controller.stores(params,session(),model,new RedirectAttributesModelMap());
        assertThat(model).doesNotContainKey("customSync");org.mockito.Mockito.verify(connections,org.mockito.Mockito.never()).syncStatus(any(),any());
    }
    @Test
    void retryImportUsesTheExistingFacadeWithoutUploadingTheFileAgain() throws Exception {
        when(client.exchange(eq("customer-imports.retry"), any(), eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.redirect("/customers/imports", "Queued", null,
                        new JSONObject(Map.of("shop", "demo.myshopify.com", "page", 2))));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com"); params.add("jobId", "failed-job");
        params.add("confirm", "RETRY_IMPORT"); params.add("page", "2");
        var redirect = new RedirectAttributesModelMap();
        var method = MerchantConsoleController.class.getMethod("retryCustomerImport",
                org.springframework.util.MultiValueMap.class, javax.servlet.http.HttpSession.class,
                org.springframework.ui.Model.class, org.springframework.web.servlet.mvc.support.RedirectAttributes.class);
        assertThat(method.invoke(controller, params, session(), new ExtendedModelMap(), redirect))
                .isEqualTo("redirect:/customers/imports");
        verify(client).exchange(eq("customer-imports.retry"), any(), eq("demo.myshopify.com"),
                org.mockito.ArgumentMatchers.argThat(body -> "failed-job".equals(body.getString("jobId"))), eq(null));
        assertThat(redirect.getFlashAttributes().get("successMessage")).isEqualTo("Queued");
    }
    @Test void dedicatedDraftRouteUsesANewOperationInsteadOfLegacyPublication() {
        when(client.exchange(eq("templates.save-draft"),any(),eq("demo.myshopify.com"),any(),eq(null))).thenReturn(MerchantWebProtocol.redirect("/templates/editor","Draft saved",null,new JSONObject(Map.of("shop","demo.myshopify.com","templateId","tpl-draft"))));
        var params=new LinkedMultiValueMap<String,String>();params.add("shop","demo.myshopify.com");params.add("saveMode","SYNC");
        var redirect=new RedirectAttributesModelMap();
        assertThat(controller.saveTemplateDraft(params,session(),new ExtendedModelMap(),redirect)).isEqualTo("redirect:/templates/editor");
        verify(client).exchange(eq("templates.save-draft"),any(),eq("demo.myshopify.com"),any(),eq(null));
        org.mockito.Mockito.verify(client,org.mockito.Mockito.never()).exchange(eq("templates.save"),any(),any(),any(),any());
    }
    @Test void cachedFormDraftModeAlsoUsesTheFailClosedOperation() {
        when(client.exchange(eq("templates.save-draft"),any(),eq("demo.myshopify.com"),any(),eq(null))).thenReturn(MerchantWebProtocol.redirect("/templates/editor","Draft saved",null,new JSONObject(Map.of("shop","demo.myshopify.com","templateId","tpl-draft"))));
        var params=new LinkedMultiValueMap<String,String>();params.add("shop","demo.myshopify.com");params.add("saveMode","DRAFT");
        assertThat(controller.saveTemplate(params,session(),new ExtendedModelMap(),new RedirectAttributesModelMap())).isEqualTo("redirect:/templates/editor");
        org.mockito.Mockito.verify(client,org.mockito.Mockito.never()).exchange(eq("templates.save"),any(),any(),any(),any());
    }
    @Test void senderDomainCsrfIsStableAndRequiredBeforeVerificationRpc() {
        var expected=new JSONObject(Map.of("provider","INFOBIP","domain","mail.example.com","status","VERIFIED"));
        when(client.exchange(eq("sender-domain.status"),any(),eq("demo.myshopify.com"),any(),eq(null)))
                .thenReturn(MerchantWebProtocol.json(expected));
        when(client.exchange(eq("sender-domain.verify"),any(),eq("demo.myshopify.com"),any(),eq(null)))
                .thenReturn(MerchantWebProtocol.json(expected));
        var params=new LinkedMultiValueMap<String,String>();params.add("shop","demo.myshopify.com");params.add("provider","INFOBIP");
        var currentSession=session();
        String token=controller.senderDomainVerification(params,currentSession).getHeaders().getFirst("X-Store-Domain-Csrf");
        assertThat(token).isNotBlank();
        assertThat(controller.senderDomainVerification(params,currentSession).getHeaders().getFirst("X-Store-Domain-Csrf")).isEqualTo(token);
        var body=new JSONObject(Map.of("provider","INFOBIP","domain","attacker.example","actorId","attacker","configVersion",999));
        org.assertj.core.api.Assertions.assertThatThrownBy(()->controller.verifySenderDomain(params,body,null,currentSession))
                .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,e->assertThat(e.getStatus()).isEqualTo(org.springframework.http.HttpStatus.FORBIDDEN));
        org.assertj.core.api.Assertions.assertThatThrownBy(()->controller.verifySenderDomain(params,body,"incorrect",currentSession))
                .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,e->assertThat(e.getStatus()).isEqualTo(org.springframework.http.HttpStatus.FORBIDDEN));
        org.mockito.Mockito.verify(client,org.mockito.Mockito.never()).exchange(eq("sender-domain.verify"),any(),any(),any(),any());
        assertThat(controller.verifySenderDomain(params,body,token,currentSession).getBody()).isEqualTo(expected);
        var sent=org.mockito.ArgumentCaptor.forClass(JSONObject.class);
        verify(client).exchange(eq("sender-domain.verify"),any(),eq("demo.myshopify.com"),sent.capture(),eq(null));
        assertThat(sent.getValue()).doesNotContainKeys("domain","actorId","configVersion");
        assertThat(sent.getValue().getString("provider")).isEqualTo("INFOBIP");
    }
    @Test void senderDomainStatusUsesReadOnlyFacadeOperationAndNeverCachesResult() {
        var expected=new JSONObject(Map.of("provider","INFOBIP","domain","mail.example.com","status","VERIFIED"));
        when(client.exchange(eq("sender-domain.status"),any(),eq("demo.myshopify.com"),any(),eq(null)))
                .thenReturn(MerchantWebProtocol.json(expected));
        var params=new LinkedMultiValueMap<String,String>();params.add("shop","demo.myshopify.com");params.add("provider","INFOBIP");
        var response=controller.senderDomainVerification(params,session());
        assertThat(response.getBody()).isEqualTo(expected);
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        verify(client).exchange(eq("sender-domain.status"),any(),eq("demo.myshopify.com"),any(),eq(null));
    }

    @Test void customerDeletionProgressAndFailedRetryUseDedicatedAuthorizedOperations() {
        var params=new LinkedMultiValueMap<String,String>();params.add("shop","demo.myshopify.com");params.add("jobId","cdj-test");params.add("confirm","RETRY_FAILED_CUSTOMERS");
        var payload=new JSONObject(Map.of("job",new JSONObject(Map.of("jobId","cdj-test","status","RUNNING","total",946,"succeeded",20,"pending",926))));
        for(String operation:java.util.List.of("customers.delete.latest","customers.delete.status","customers.delete.retry"))
            when(client.exchange(eq(operation),any(),eq("demo.myshopify.com"),any(),eq(null))).thenReturn(MerchantWebProtocol.json(payload));
        assertThat(controller.latestCustomerDeletion(params,session()).getBody()).isEqualTo(payload);
        assertThat(controller.customerDeletionStatus(params,session()).getBody()).isEqualTo(payload);
        assertThat(controller.retryCustomerDeletion(params,session()).getBody()).isEqualTo(payload);
        org.assertj.core.api.Assertions.assertThatThrownBy(()->controller.customerDeletionStatus(params,new MockHttpSession())).isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        verify(client).exchange(eq("customers.delete.status"),any(),eq("demo.myshopify.com"),org.mockito.ArgumentMatchers.argThat(p->"cdj-test".equals(p.getString("jobId"))),eq(null));
        verify(client).exchange(eq("customers.delete.retry"),any(),eq("demo.myshopify.com"),org.mockito.ArgumentMatchers.argThat(p->"RETRY_FAILED_CUSTOMERS".equals(p.getString("confirm"))),eq(null));
    }

    @Test void deletionTaskRejectionKeepsSafeReasonAndDisablesCaching() {
        var params=new LinkedMultiValueMap<String,String>();params.add("shop","demo.myshopify.com");
        when(client.exchange(eq("customers.delete"),any(),eq("demo.myshopify.com"),any(),eq(null)))
                .thenReturn(MerchantWebProtocol.error("DELETION_ALREADY_RUNNING","该店铺已有删除任务，请先查看当前任务进度",409));
        var response=controller.deleteCustomers(params,session());
        assertThat(response.getStatusCodeValue()).isEqualTo(409);assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        assertThat((JSONObject)response.getBody()).containsEntry("code","DELETION_ALREADY_RUNNING").containsEntry("message","该店铺已有删除任务，请先查看当前任务进度");
    }
    @Test void customerRestoreForwardsTheObservedTokenAndUsesNoStoreResponses(){
        var params=new LinkedMultiValueMap<String,String>();params.add("shop","demo.myshopify.com");params.add("customerId","original-id");params.add("sourceType","IMPORTED");params.add("deletionToken","observed");params.add("confirm","RESTORE_CUSTOMER");
        when(client.exchange(eq("customers.restore"),any(),eq("demo.myshopify.com"),any(),eq(null))).thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("restored",true))));
        var response=controller.restoreCustomer(params,session());assertThat(response.getStatusCodeValue()).isEqualTo(200);assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        verify(client).exchange(eq("customers.restore"),any(),eq("demo.myshopify.com"),org.mockito.ArgumentMatchers.argThat(p->"observed".equals(p.getString("deletionToken"))&&"RESTORE_CUSTOMER".equals(p.getString("confirm"))),eq(null));
    }

    private final MerchantWebFacadeClient client = mock(MerchantWebFacadeClient.class);
    private final MerchantConsoleController controller =
            new MerchantConsoleController(client, new RemotePageSupport());

    @Test
    void imageUploadForwardsFileUnderAuthenticatedShopAndRejectsOversize() throws Exception {
        var file = new MockMultipartFile("file","image.png","image/png",new byte[]{1,2,3});
        String url = "https://images.example.com/templates/test.png";
        when(client.exchange(eq("templates.image-upload"),any(),eq("demo.myshopify.com"),any(),any()))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of("url",url))));
        var result = controller.uploadTemplateImage("demo.myshopify.com",file,session());
        assertThat(result.getBody()).isEqualTo(Map.of("url",url));
        var payload = org.mockito.ArgumentCaptor.forClass(JSONObject.class);
        verify(client).exchange(eq("templates.image-upload"),any(),eq("demo.myshopify.com"),any(),payload.capture());
        assertThat(payload.getValue().getBytes("image")).isEqualTo(file.getBytes());
        assertThat(payload.getValue().getString("mime")).isEqualTo("image/png");
        var big = new MockMultipartFile("file","image.png","image/png",new byte[5242881]);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> controller.uploadTemplateImage("demo.myshopify.com",big,session()))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        org.mockito.Mockito.verifyNoMoreInteractions(client);
    }

    @Test
    void fitsMobileCampaignPreviewFromAnUnmodifiedBackendResponse() throws Exception {
        String shop = "demo.myshopify.com";
        String original = "<!doctype html><html><head><meta charset='UTF-8'></head><body>"
                + "<table width='960'><tr><td>左栏</td><td>右栏</td></tr></table>"
                + "<script>templateScript()</script><meta http-equiv='refresh' content='0'></body></html>";
        byte[] originalBytes = original.getBytes(StandardCharsets.UTF_8);
        var backend = MerchantWebProtocol.binary("text/html;charset=UTF-8", "campaign-preview.html", originalBytes);
        backend.put("inline", true);
        when(client.exchange(eq("campaigns.preview"), any(), eq(shop), any(), eq(null))).thenReturn(backend);

        var params = new LinkedMultiValueMap<String, String>();
        params.set("shop", shop);
        params.set("campaignId", "campaign-1");
        assertThat(controller.campaignPreview(params, session()).getBody()).isEqualTo(originalBytes);

        params.set("fitWidth", "true");
        var result = controller.campaignPreview(params, session());
        byte[] bytes = (byte[]) result.getBody();
        assertThat(result.getHeaders().getContentLength()).isEqualTo(bytes.length);
        var preview = Jsoup.parse(new String(bytes, StandardCharsets.UTF_8));
        assertThat(preview.select("#campaign-preview-content td").eachText()).containsExactly("左栏", "右栏");
        assertThat(preview.select("meta[http-equiv=refresh]")).isEmpty();
        assertThat(preview.select("script")).hasSize(1);
        String script = preview.selectFirst("script").data();
        assertThat(script).contains("content.scrollWidth", "content.style.zoom");
        String hash = Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256")
                .digest(script.getBytes(StandardCharsets.UTF_8)));
        assertThat(result.getHeaders().getFirst("Content-Security-Policy"))
                .startsWith("sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; ")
                .contains("script-src 'sha256-" + hash + "'")
                .doesNotContain("allow-same-origin");
        verify(client, times(2)).exchange(eq("campaigns.preview"), any(), eq(shop),
                argThat(value -> !value.containsKey("fitWidth") && "campaign-1".equals(value.getString("campaignId"))),
                eq(null));
    }

    @Test
    void connectorSyncConfirmationComesOnlyFromTheSessionToken() {
        String shop = "demo.myshopline.com";
        var session = session();
        var page = new ExtendedModelMap();
        when(client.exchange(eq("stores.load"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.view("shopify/stores", new JSONObject(Map.of(
                        "selectedShop", shop, "manualConnectorSync", Map.of("supported", "true", "ready", true)))));
        when(client.exchange(eq("store.sync"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.view("shopify/stores", new JSONObject()));

        var params = new LinkedMultiValueMap<String, String>();
        params.set("shop", shop);
        controller.stores(params, session, page, new RedirectAttributesModelMap());
        String token = (String) page.getAttribute("connectorSyncCsrf");
        assertThat(token).isNotBlank();

        params.set("connectorSyncConfirmed", "true");
        controller.syncStore(params, session, new ExtendedModelMap(), new RedirectAttributesModelMap());

        params.set("_connectorSyncCsrf", token);
        controller.syncStore(params, session, new ExtendedModelMap(), new RedirectAttributesModelMap());

        var sent = org.mockito.ArgumentCaptor.forClass(JSONObject.class);
        verify(client, org.mockito.Mockito.times(2)).exchange(eq("store.sync"), any(), eq(shop), sent.capture(), eq(null));
        assertThat(sent.getAllValues().get(0)).doesNotContainKeys("connectorSyncConfirmed", "_connectorSyncCsrf");
        assertThat(sent.getAllValues().get(1)).containsEntry("connectorSyncConfirmed", "true")
                .doesNotContainKey("_connectorSyncCsrf");
    }

    @Test
    void ga4StoreAccessRequiresTokenAndForwardsOnlyScopedParameters() throws Exception {
        var session=session();
        var params=new LinkedMultiValueMap<String,String>();
        String shop="demo.myshopify.com";
        params.set("shop",shop);params.set("ga4Source","primary");params.set("revision","1");
        params.set("bindingMode","properties/123");params.set("connector_key","forbidden");
        org.assertj.core.api.Assertions.assertThatThrownBy(()->controller.bindStoreGa4(params,null,session,
                new ExtendedModelMap(),new RedirectAttributesModelMap())).isInstanceOf(RuntimeException.class);
        org.mockito.Mockito.verifyNoInteractions(client);
        params.set("_connectorSyncCsrf",com.yskj.shopify.web.security.SenderDomainCsrf.issue(session,"domain-1:user-1"));
        when(client.exchange(eq("ga4.store.bind"),any(),eq(shop),any(),any()))
                .thenReturn(MerchantWebProtocol.redirect("/stores","ok",null,new JSONObject(Map.of("shop",shop))));
        controller.bindStoreGa4(params,null,session,new ExtendedModelMap(),new RedirectAttributesModelMap());
        var sent=org.mockito.ArgumentCaptor.forClass(JSONObject.class);
        verify(client).exchange(eq("ga4.store.bind"),any(),eq(shop),sent.capture(),any());
        assertThat(sent.getValue()).containsEntry("ga4Source","primary").containsEntry("ga4Confirmed","true")
                .doesNotContainKeys("connector_key","_connectorSyncCsrf");
    }

    @Test
    void liveChangesRequireExplicitConfirmationAndCsrfAndCannotInjectSourceCommands(){
        var session=session();
        String shop="demo.myshopify.com";
        var params=new LinkedMultiValueMap<String,String>();
        params.set("shop",shop);params.set("sourceId","a".repeat(32));params.set("sourceVersion","4");
        params.set("action","SOURCE_REKEY");params.set("liveMode","ON");params.set("liveConfirmed","true");
        Runnable operation=()->controller.configureStoreLive(params,session,new ExtendedModelMap(),new RedirectAttributesModelMap());
        org.assertj.core.api.Assertions.assertThatThrownBy(operation::run).isInstanceOf(RuntimeException.class);
        params.set("_connectorSyncCsrf",com.yskj.shopify.web.security.SenderDomainCsrf.issue(session,"domain-1:user-1"));
        org.assertj.core.api.Assertions.assertThatThrownBy(operation::run).isInstanceOf(RuntimeException.class);
        params.set("confirmLive","yes");params.add("sourceId","b".repeat(32));
        org.assertj.core.api.Assertions.assertThatThrownBy(operation::run).isInstanceOf(RuntimeException.class);
        org.mockito.Mockito.verifyNoInteractions(client);
        params.set("sourceId","b".repeat(32));
        when(client.exchange(eq("store.live"),any(),eq(shop),any(),eq(null)))
                .thenReturn(MerchantWebProtocol.redirect("/stores","ok",null,new JSONObject(Map.of("shop",shop))));
        operation.run();
        var sent=org.mockito.ArgumentCaptor.forClass(JSONObject.class);
        verify(client,org.mockito.Mockito.only()).exchange(eq("store.live"),any(),eq(shop),sent.capture(),eq(null));
        assertThat(sent.getValue()).containsEntry("liveConfirmed","true").containsEntry("sourceId","b".repeat(32))
                .doesNotContainKeys("action","_connectorSyncCsrf");
    }

    @Test
    void sourceSyncRejectsMissingTokenOrDuplicateIdsAndNeverFallsBackToPrimary(){
        var session=session();
        String shop="demo.myshopify.com";
        var params=new LinkedMultiValueMap<String,String>();
        params.set("shop",shop);
        params.set("sourceId","a".repeat(32));params.set("sourceVersion","4");
        params.set("connectorSyncConfirmed","true");params.set("action","SOURCE_LIVE");
        var redirect=new RedirectAttributesModelMap();
        controller.syncSource(params,session,new ExtendedModelMap(),redirect);
        assertThat(redirect.getFlashAttributes()).containsKey("errorMessage");
        params.set("_connectorSyncCsrf",com.yskj.shopify.web.security.SenderDomainCsrf.issue(session,"domain-1:user-1"));
        params.add("sourceId","b".repeat(32));
        controller.syncSource(params,session,new ExtendedModelMap(),new RedirectAttributesModelMap());
        org.mockito.Mockito.verifyNoInteractions(client);
        params.set("sourceId","b".repeat(32));
        when(client.exchange(eq("store.source-sync"),any(),eq(shop),any(),eq(null)))
                .thenReturn(MerchantWebProtocol.redirect("/stores","已提交",null,new JSONObject(Map.of("shop",shop))));
        controller.syncSource(params,session,new ExtendedModelMap(),new RedirectAttributesModelMap());
        var sent=org.mockito.ArgumentCaptor.forClass(JSONObject.class);
        verify(client,org.mockito.Mockito.only()).exchange(eq("store.source-sync"),any(),eq(shop),sent.capture(),eq(null));
        assertThat(sent.getValue()).containsEntry("sourceId","b".repeat(32)).containsEntry("connectorSyncConfirmed","true")
                .doesNotContainKeys("_connectorSyncCsrf","action");
    }

    @Test
    void expiredConnectorSyncFormReturnsToTheSameStoreWithAnError() {
        String shop = "demo.myshopline.com";
        var params = new LinkedMultiValueMap<String, String>();
        params.set("shop", shop);
        params.set("_connectorSyncCsrf", "");
        var redirect = new RedirectAttributesModelMap();

        String view = controller.syncStore(params, session(), new ExtendedModelMap(), redirect);

        assertThat(view).isEqualTo("redirect:/stores");
        assertThat(redirect.getAttribute("shop")).isEqualTo(shop);
        assertThat(redirect.getFlashAttributes().get("errorMessage"))
                .isEqualTo("同步页面已失效，请重新点击「立即同步」。");
        org.mockito.Mockito.verifyNoInteractions(client);
    }

    @Test
    void remoteSyncPermissionDenialStaysOnTheCurrentStorePage() {
        String shop = "demo.myshopline.com";
        var session = session();
        var params = new LinkedMultiValueMap<String, String>();
        params.set("shop", shop);
        params.set("_connectorSyncCsrf", com.yskj.shopify.web.security.SenderDomainCsrf.issue(
                session, "domain-1:user-1"));
        when(client.exchange(eq("store.sync"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.error("FORBIDDEN", "当前店铺未满足同步条件", 403));
        var redirect = new RedirectAttributesModelMap();

        assertThat(controller.syncStore(params, session, new ExtendedModelMap(), redirect))
                .isEqualTo("redirect:/stores");
        assertThat(redirect.getAttribute("shop")).isEqualTo(shop);
        assertThat(redirect.getFlashAttributes().get("errorMessage")).isEqualTo("当前店铺未满足同步条件");
    }

    @Test
    void dashboardUsesTheLoggedInUserAndRemoteViewModel() {
        MockHttpSession session = session();
        when(client.exchange(eq("dashboard.load"), any(), eq("demo.myshopify.com"),
                any(), eq(null))).thenReturn(MerchantWebProtocol.view(
                "shopify/dashboard", new JSONObject(Map.of("selectedShop", "demo.myshopify.com"))));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        ExtendedModelMap model = new ExtendedModelMap();

        String view = controller.dashboard(
                params, session, model, new RedirectAttributesModelMap());

        assertThat(view).isEqualTo("shopify/dashboard");
        assertThat(model).containsEntry("selectedShop", "demo.myshopify.com");
        verify(client).exchange(eq("dashboard.load"), any(), eq("demo.myshopify.com"),
                any(), eq(null));
    }

    @Test
    void draftDispatchUsesDedicatedCommandWithTheWholeForm() {
        String shop = "demo.myshopify.com";
        when(client.exchange(eq("campaigns.dispatch-draft"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.redirect("/campaigns/detail", "已批准", null,
                        new JSONObject(Map.of("shop",shop,"campaignId","campaign-1"))));
        var params = new LinkedMultiValueMap<String,String>();
        params.add("shop",shop);
        params.add("draftDispatch","SEND");
        params.add("draftVersion","3");
        params.add("campaignId","campaign-1");
        params.add("name","Edited");
        params.add("excludeSegmentIds","s2");
        assertThat(controller.saveCampaign(params, session(), new ExtendedModelMap(), new RedirectAttributesModelMap()))
                .isEqualTo("redirect:/campaigns/detail");
        verify(client).exchange(eq("campaigns.dispatch-draft"),any(),eq(shop),
                org.mockito.ArgumentMatchers.argThat(values -> "Edited".equals(values.getString("name"))
                        && "SEND".equals(values.getString("draftDispatch"))
                        && "3".equals(values.getString("draftVersion"))
                        && "s2".equals(values.getJSONArray("excludeSegmentIds").getString(0))),eq(null));
    }

    @Test
    void campaignActionsReturnRemoteRedirectAndFlash() {
        MockHttpSession session = session();
        when(client.exchange(eq("campaigns.action"), any(), eq("demo.myshopify.com"),
                any(), eq(null))).thenReturn(MerchantWebProtocol.redirect(
                "/campaigns/detail", "已提交", null,
                new JSONObject(Map.of("shop", "demo.myshopify.com",
                        "campaignId", "campaign-1"))));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("campaignId", "campaign-1");
        params.add("action", "SUBMIT");
        RedirectAttributesModelMap redirect = new RedirectAttributesModelMap();

        String view = controller.campaignAction(
                params, session, new ExtendedModelMap(), redirect);

        assertThat(view).isEqualTo("redirect:/campaigns/detail");
        assertThat(redirect.getFlashAttributes().get("successMessage")).isEqualTo("已提交");
    }

    @Test
    void campaignDetailRecoversDisabledUtmFromTheSavedEditorWhenOverviewOmitsIt() {
        String shop = "custom.example";
        String campaignId = "campaign-1";
        var params = new LinkedMultiValueMap<String, String>();
        params.set("shop", shop);
        params.set("campaignId", campaignId);
        var detail = new JSONObject(Map.of("campaignId", campaignId, "shopDomain", shop,
                "status", "PENDING_APPROVAL"));
        when(client.exchange(eq("campaigns.detail"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.view("shopify/campaign-detail", new JSONObject(
                        Map.of("selectedShop", shop, "canManageCampaigns", true, "campaignDetail", detail))));
        when(client.exchange(eq("campaigns.editor"), any(), eq(shop),
                eq(new JSONObject(Map.of("campaignId", campaignId))), eq(null)))
                .thenReturn(MerchantWebProtocol.view("shopify/campaign-editor", new JSONObject(
                        Map.of("selectedShop", shop, "editorCampaign", new JSONObject(
                                Map.of("campaignId", campaignId, "utmEnabled", false))))));
        var model = new ExtendedModelMap();

        assertThat(controller.campaignDetail(params, session(), model, new RedirectAttributesModelMap()))
                .isEqualTo("shopify/campaign-detail");
        assertThat(((JSONObject) model.get("campaignDetail")).get("utmEnabled")).isEqualTo(false);
        assertThat(detail).doesNotContainKey("utmEnabled");
    }

    @Test
    void campaignDetailKeepsAnExplicitDisabledUtmWithoutLoadingTheEditor() {
        String shop = "custom.example";
        var params = new LinkedMultiValueMap<String, String>();
        params.set("shop", shop);
        params.set("campaignId", "campaign-1");
        var detail = new JSONObject(Map.of("campaignId", "campaign-1", "shopDomain", shop,
                "status", "PENDING_APPROVAL", "utmEnabled", false));
        when(client.exchange(eq("campaigns.detail"), any(), eq(shop), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.view("shopify/campaign-detail", new JSONObject(
                        Map.of("selectedShop", shop, "canManageCampaigns", true, "campaignDetail", detail))));
        var model = new ExtendedModelMap();

        controller.campaignDetail(params, session(), model, new RedirectAttributesModelMap());

        assertThat(((JSONObject) model.get("campaignDetail")).get("utmEnabled")).isEqualTo(false);
        verify(client, org.mockito.Mockito.never()).exchange(eq("campaigns.editor"), any(), any(), any(), any());
    }

    @Test
    void campaignAudiencePreviewForwardsTheReadOnlyPagingRequest() {
        JSONObject body = new JSONObject(Map.of("total", 51, "page", 2, "pageSize", 50));
        when(client.exchange(eq("campaigns.audience-preview"), any(),
                eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.json(body));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("campaignId", "campaign-1");
        params.add("page", "2");
        params.add("size", "50");

        var response = controller.campaignAudiencePreview(params, session());

        assertThat(response.getBody()).isEqualTo(body);
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        verify(client).exchange(eq("campaigns.audience-preview"), any(),
                eq("demo.myshopify.com"), org.mockito.ArgumentMatchers.argThat(parameters ->
                        "campaign-1".equals(parameters.getString("campaignId"))
                                && "2".equals(parameters.getString("page"))
                                && "50".equals(parameters.getString("size"))), eq(null));
    }

    @Test
    void passesCurrentDraftAudienceSelectionsAsArraysAndReturnsNoStore() {
        JSONObject result = new JSONObject(Map.of("total",0,"page",1,"pageSize",20));
        when(client.exchange(eq("campaigns.draft-audience-preview-v2"), any(), eq("demo.myshopify.com"), any(),eq(null)))
                .thenReturn(MerchantWebProtocol.json(result));
        var params=new LinkedMultiValueMap<String,String>();
        params.add("shop","demo.myshopify.com");
        params.add("segmentIds","seg-a");
        params.add("segmentIds","seg-b");
        params.add("excludeSegmentIds","seg-excluded");
        params.add("audienceRuleVersion","2");
        params.add("cursorPaging","true");
        params.add("includeTags","VIP");
        params.add("segmentTagRelation","AND");
        var response=controller.draftAudiencePreview(params,session());
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        assertThat(response.getBody()).isEqualTo(result);
        verify(client).exchange(eq("campaigns.draft-audience-preview-v2"),any(),eq("demo.myshopify.com"),
                org.mockito.ArgumentMatchers.argThat(p -> p.getJSONArray("segmentIds").toJavaList(String.class).equals(java.util.List.of("seg-a","seg-b"))
                    && p.getJSONArray("excludeSegmentIds").toJavaList(String.class).equals(java.util.List.of("seg-excluded"))
                    && p.getBooleanValue("cursorPaging")
                    && "VIP".equals(p.getString("includeTags"))),eq(null));
    }

    @Test
    void campaignAudiencePreviewReturnsTheSafeConflictReasonWithoutCachingIt() {
        when(client.exchange(eq("campaigns.audience-preview"), any(),
                eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.error(
                        "CONFLICT", "当前可发送受众超过100000人，请先细分受众", 409));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("campaignId", "campaign-1");

        var response = controller.campaignAudiencePreview(params, session());

        assertThat(response.getStatusCodeValue()).isEqualTo(409);
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        assertThat(response.getBody()).isInstanceOf(JSONObject.class);
        assertThat(((JSONObject) response.getBody()).getString("message"))
                .contains("100000人", "细分受众");
    }

    @Test
    void customerAndSuppressionBulkActionsForwardToTheirWriteCommands() {
        JSONObject customerBody = new JSONObject(Map.of("affected", 4));
        JSONObject suppressionBody = new JSONObject(Map.of("released", 7, "tagged", 5));
        when(client.exchange(eq("customers.delete"), any(), eq("demo.myshopify.com"),
                any(), eq(null))).thenReturn(MerchantWebProtocol.json(customerBody));
        when(client.exchange(eq("suppressions.release"), any(), eq("demo.myshopify.com"),
                any(), eq(null))).thenReturn(MerchantWebProtocol.json(suppressionBody));
        var customerParams = new LinkedMultiValueMap<String, String>();
        customerParams.add("shop", "demo.myshopify.com");
        customerParams.add("q", "alice");
        var suppressionParams = new LinkedMultiValueMap<String, String>();
        suppressionParams.add("shop", "demo.myshopify.com");
        suppressionParams.add("reason", "HARD_BOUNCE");
        suppressionParams.add("targetTag", "恢复发送");

        assertThat(controller.deleteCustomers(customerParams, session()).getBody())
                .isEqualTo(customerBody);
        assertThat(controller.releaseSuppressions(suppressionParams, session()).getBody())
                .isEqualTo(suppressionBody);
        verify(client).exchange(eq("customers.delete"), any(), eq("demo.myshopify.com"),
                any(), eq(null));
        verify(client).exchange(eq("suppressions.release"), any(), eq("demo.myshopify.com"),
                any(), eq(null));
    }

    @Test
    void storeMemberFormsUseTheRemoteRoleCommands() {
        when(client.exchange(eq("store-members.grant"), any(),
                eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.redirect(
                        "/stores", "店铺成员已更新", null,
                        new JSONObject(Map.of("shop", "demo.myshopify.com"))));
        when(client.exchange(eq("store-members.revoke"), any(),
                eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.redirect(
                        "/stores", "店铺成员已移除", null,
                        new JSONObject(Map.of("shop", "demo.myshopify.com"))));
        var grant = new LinkedMultiValueMap<String, String>();
        grant.add("shop", "demo.myshopify.com");
        grant.add("targetUserId", "member-1");
        grant.add("targetUserName", "Member");
        grant.add("role", "MARKETER");
        var revoke = new LinkedMultiValueMap<String, String>();
        revoke.add("shop", "demo.myshopify.com");
        revoke.add("targetUserId", "member-1");

        assertThat(controller.grantStoreMember(grant, session(), new ExtendedModelMap(),
                new RedirectAttributesModelMap())).isEqualTo("redirect:/stores");
        assertThat(controller.revokeStoreMember(revoke, session(), new ExtendedModelMap(),
                new RedirectAttributesModelMap())).isEqualTo("redirect:/stores");

        verify(client).exchange(eq("store-members.grant"), any(),
                eq("demo.myshopify.com"), any(), eq(null));
        verify(client).exchange(eq("store-members.revoke"), any(),
                eq("demo.myshopify.com"), any(), eq(null));
    }

    @Test
    void customerImportStagesLocallyAndTransfersBinaryChunksToTheBackend() throws Exception {
        SharedCustomerImportStore store = mock(SharedCustomerImportStore.class);
        CustomerImportTransferClient transfer = mock(CustomerImportTransferClient.class);
        controller.setCustomerImportStore(store);
        controller.setCustomerImportTransfer(transfer);
        MockMultipartFile file = new MockMultipartFile(
                "file", "contacts.csv", "text/csv", "email\na@example.com".getBytes());
        java.nio.file.Path staged = java.nio.file.Path.of("staged.csv");
        when(store.save(file)).thenReturn("2026/09/staged.csv");
        when(store.resolve("2026/09/staged.csv")).thenReturn(staged);
        when(store.sha256("2026/09/staged.csv")).thenReturn("a".repeat(64));
        when(client.exchange(eq("customer-imports.upload-start"), any(),
                eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of(
                        "uploadId", "impupl_1", "token", "token-1",
                        "chunkSize", 4, "chunkCount", 4,
                        "serverId", "server-12", "transferBaseUrl",
                        "http://10.0.0.12:7020/shopify-marketing"))));
        when(client.exchange(eq("customer-imports.upload-complete"), any(),
                eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.redirect(
                        "/customers/imports", "已接收", null,
                        new JSONObject(Map.of("shop", "demo.myshopify.com", "jobId", "impjob_1"))));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("customerTag", "VIP");
        params.add("consentState", "SUBSCRIBED");
        params.add("validateEmails", "true");
        params.add("suppressionAction", "RELEASE_ALL");
        params.add("suppressionReleaseConfirm", "RELEASE_ALL_SUPPRESSIONS");
        params.add("suppressionReleaseReason", "已复核");

        String view = controller.uploadCustomers(
                params, file, session(), new ExtendedModelMap(), new RedirectAttributesModelMap());

        assertThat(view).isEqualTo("redirect:/customers/imports");
        verify(store).save(file);
        verify(client).exchange(eq("customer-imports.upload-start"), any(),
                eq("demo.myshopify.com"), org.mockito.ArgumentMatchers.argThat(value ->
                        "a".repeat(64).equals(value.getString("fileSha256"))
                                && !value.containsKey("storedPath")
                                && !value.containsKey("fileBytes")), eq(null));
        var uploadInvocation = org.mockito.Mockito.mockingDetails(transfer).getInvocations().stream()
                .filter(invocation -> "upload".equals(invocation.getMethod().getName()))
                .findFirst().orElseThrow();
        assertThat(uploadInvocation.getArguments()).containsExactly(
                staged, "server-12", "http://10.0.0.12:7020/shopify-marketing",
                "impupl_1", "token-1", 4, 4);
        verify(client).exchange(eq("customer-imports.upload-complete"), any(),
                eq("demo.myshopify.com"), org.mockito.ArgumentMatchers.argThat(value ->
                        "SUBSCRIBED".equals(value.getString("consentState"))
                                && "RELEASE_ALL".equals(value.getString("suppressionAction"))
                                && "RELEASE_ALL_SUPPRESSIONS".equals(value.getString("suppressionReleaseConfirm"))
                                && "已复核".equals(value.getString("suppressionReleaseReason"))
                                && value.getBooleanValue("validateEmails")), eq(null));
        verify(store).delete("2026/09/staged.csv");
    }

    @Test
    void customerImportRebindsOnceWhenTheSelectedInstanceStopsDuringUpload()
            throws Exception {
        SharedCustomerImportStore store = mock(SharedCustomerImportStore.class);
        AtomicInteger uploadAttempts = new AtomicInteger();
        CustomerImportTransferClient transfer = mock(CustomerImportTransferClient.class,
                invocation -> {
                    if ("upload".equals(invocation.getMethod().getName())
                            && uploadAttempts.getAndIncrement() == 0) {
                        throw new java.io.IOException("selected instance unavailable");
                    }
                    return org.mockito.Answers.RETURNS_DEFAULTS.answer(invocation);
                });
        controller.setCustomerImportStore(store);
        controller.setCustomerImportTransfer(transfer);
        MockMultipartFile file = new MockMultipartFile(
                "file", "contacts.csv", "text/csv", "email\na@example.com".getBytes());
        java.nio.file.Path staged = java.nio.file.Path.of("staged.csv");
        when(store.save(file)).thenReturn("2026/09/staged.csv");
        when(store.resolve("2026/09/staged.csv")).thenReturn(staged);
        when(store.sha256("2026/09/staged.csv")).thenReturn("a".repeat(64));
        when(client.exchange(eq("customer-imports.upload-start"), any(), any(), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of(
                        "uploadId", "impupl_1", "token", "token-1",
                        "chunkSize", 4, "chunkCount", 4,
                        "serverId", "server-11", "transferBaseUrl",
                        "http://10.0.0.11:7020/shopify-marketing"))));
        when(client.exchange(eq("customer-imports.upload-endpoint"), any(), any(), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of(
                        "uploadId", "impupl_1", "serverId", "server-12",
                        "transferBaseUrl", "http://10.0.0.12:7020/shopify-marketing"))));
        when(client.exchange(eq("customer-imports.upload-complete"), any(), any(), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.redirect(
                        "/customers/imports", "已接收", null,
                        new JSONObject(Map.of("shop", "demo.myshopify.com"))));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("consentState", "SUBSCRIBED");

        String view = controller.uploadCustomers(
                params, file, session(), new ExtendedModelMap(), new RedirectAttributesModelMap());

        assertThat(view).isEqualTo("redirect:/customers/imports");
        assertThat(uploadAttempts).hasValue(2);
        verify(client).exchange(eq("customer-imports.upload-endpoint"), any(),
                eq("demo.myshopify.com"), org.mockito.ArgumentMatchers.argThat(value ->
                        "impupl_1".equals(value.getString("uploadId"))
                                && "token-1".equals(value.getString("uploadToken"))), eq(null));
    }

    @Test
    void customerImportResultRebindsToAnotherRpcSelectedInstanceOnConnectionFailure()
            throws Exception {
        AtomicInteger downloadAttempts = new AtomicInteger();
        @SuppressWarnings("unchecked")
        java.net.http.HttpResponse<java.io.InputStream> remote =
                mock(java.net.http.HttpResponse.class);
        when(remote.body()).thenReturn(new java.io.ByteArrayInputStream("result".getBytes()));
        CustomerImportTransferClient transfer = mock(CustomerImportTransferClient.class,
                invocation -> {
                    if ("download".equals(invocation.getMethod().getName())) {
                        if (downloadAttempts.getAndIncrement() == 0) {
                            throw new java.io.IOException("selected instance unavailable");
                        }
                        return remote;
                    }
                    return org.mockito.Answers.RETURNS_DEFAULTS.answer(invocation);
                });
        controller.setCustomerImportTransfer(transfer);
        when(client.exchange(eq("customer-imports.result-download"), any(),
                eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(
                        MerchantWebProtocol.json(new JSONObject(Map.of(
                                "jobId", "impjob_1", "token", "download-1",
                                "filename", "contacts-result.csv", "sizeBytes", 6,
                                "serverId", "server-11", "transferBaseUrl",
                                "http://10.0.0.11:7020/shopify-marketing"))),
                        MerchantWebProtocol.json(new JSONObject(Map.of(
                                "jobId", "impjob_1", "token", "download-2",
                                "filename", "contacts-result.csv", "sizeBytes", 6,
                                "serverId", "server-12", "transferBaseUrl",
                                "http://10.0.0.12:7020/shopify-marketing"))));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("jobId", "impjob_1");

        var response = controller.customerImportResult(params, session());
        java.io.ByteArrayOutputStream output = new java.io.ByteArrayOutputStream();
        response.getBody().writeTo(output);

        assertThat(output.toString()).isEqualTo("result");
        assertThat(downloadAttempts).hasValue(2);
        var downloads = org.mockito.Mockito.mockingDetails(transfer).getInvocations().stream()
                .filter(invocation -> "download".equals(invocation.getMethod().getName()))
                .map(invocation -> invocation.getArguments()).toList();
        assertThat(downloads).containsExactly(
                new Object[]{"server-11", "http://10.0.0.11:7020/shopify-marketing",
                        "impjob_1", "download-1"},
                new Object[]{"server-12", "http://10.0.0.12:7020/shopify-marketing",
                        "impjob_1", "download-2"});
    }

    @Test
    void localExcelEndpointsUseRemoteDataWithoutBackendFiles() {
        controller.setCustomerImportTemplateExporter(new CustomerImportTemplateExporter());
        controller.setRemoteTrendExcelExporter(new RemoteTrendExcelExporter());
        when(client.exchange(eq("dashboard.trends"), any(), eq("demo.myshopify.com"),
                any(), eq(null))).thenReturn(MerchantWebProtocol.json(new JSONObject(Map.of(
                "shopDomain", "demo.myshopify.com", "timeZone", "Asia/Shanghai"))));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");

        var template = controller.customerImportTemplate(session());
        var trends = controller.exportTrends(params, session());

        assertThat((byte[]) template.getBody()).isNotEmpty();
        assertThat(template.getHeaders().getFirst("Content-Disposition"))
                .contains("customer-import-template.xlsx");
        assertThat((byte[]) trends.getBody()).isNotEmpty();
        assertThat(trends.getHeaders().getFirst("Content-Disposition"))
                .contains("daily-marketing-trend");
    }

    @Test
    void exportsDashboardTrendOnlyForTheRequestedCustomDates() {
        controller.setRemoteTrendExcelExporter(new RemoteTrendExcelExporter());
        String shop = "demo.myshopify.com";
        when(client.exchange(eq("dashboard.trends"), any(), eq(shop), any(), eq(null)))
                .thenAnswer(call -> {
                    JSONObject query = call.getArgument(3);
                    assertThat(query).containsEntry("period", "custom")
                            .containsEntry("fromDate", "2026-11-24").containsEntry("toDate", "2026-11-27");
                    return MerchantWebProtocol.json(new JSONObject(Map.of("shopDomain", shop,
                            "period", "custom", "fromDate", "2026-11-24", "toDate", "2026-11-27",
                            "ready", true, "timeZone", "Asia/Shanghai")));
                });
        var params = new LinkedMultiValueMap<String, String>();
        params.set("shop", shop);
        params.set("period", "custom");
        params.set("fromDate", "2026-11-24");
        params.set("toDate", "2026-11-27");
        var response = controller.exportTrends(params, session());
        assertThat((byte[]) response.getBody()).isNotEmpty();
        assertThat(response.getHeaders().getFirst("Content-Disposition")).contains("marketing-trend-custom.xlsx");
    }

    @Test
    void exportsEveryMatchingPageUsingTheCustomerImportWorkbookLayout() throws Exception {
        controller.setCustomerImportTemplateExporter(new CustomerImportTemplateExporter());
        var queryTimes = new java.util.ArrayList<java.time.Instant>();
        when(client.exchange(eq("segments.export-page"), any(), eq("demo.myshopify.com"), any(), eq(null)))
                .thenAnswer(call -> {
                    JSONObject query = call.getArgument(3);
                    queryTimes.add(java.time.Instant.parse(query.getString("segmentAsOf")));
                    assertThat(query.getString("matchMode")).isEqualTo("ALL");
                    JSONObject page = new JSONObject();
                    JSONArray rows = new JSONArray();
                    if (query.getString("afterSourceId") == null) {
                        rows.add(new JSONObject(Map.of("firstName", "Ada", "lastName", "De La Cruz",
                                "email", "ada@example.test")));
                        page.put("nextSourceType", "IMPORTED");
                        page.put("nextSourceId", "imported-1");
                    } else {
                        assertThat(query.getString("afterSourceId")).isEqualTo("imported-1");
                        assertThat(query.getString("afterSourceType")).isEqualTo("IMPORTED");
                        rows.add(new JSONObject(Map.of("firstName", "", "lastName", "Sun",
                                "email", "sun@example.test")));
                    }
                    page.put("rows", rows);
                    return MerchantWebProtocol.json(page);
                });
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("matchMode", "ALL");
        params.add("previewPage", "3");
        var response = new org.springframework.mock.web.MockHttpServletResponse();

        controller.exportSegmentCustomers(params, session(), response);
        assertThat(queryTimes).hasSize(2).containsOnly(queryTimes.get(0));

        try (var workbook = new org.apache.poi.xssf.usermodel.XSSFWorkbook(
                new java.io.ByteArrayInputStream(response.getContentAsByteArray()))) {
            var sheet = workbook.getSheetAt(0);
            assertThat(sheet.getLastRowNum()).isEqualTo(2);
            assertThat(sheet.getRow(0).getCell(0).getStringCellValue()).isEqualTo("firstName");
            assertThat(sheet.getRow(0).getCell(1).getStringCellValue()).isEqualTo("lastName");
            assertThat(sheet.getRow(0).getCell(2).getStringCellValue()).isEqualTo("email");
            assertThat(sheet.getRow(1).getCell(1).getStringCellValue()).isEqualTo("De La Cruz");
            assertThat(sheet.getRow(2).getCell(0).getStringCellValue()).isEmpty();
            assertThat(sheet.getRow(2).getCell(2).getStringCellValue()).isEqualTo("sun@example.test");
        }
        verify(client, org.mockito.Mockito.times(2)).exchange(
                eq("segments.export-page"), any(), eq("demo.myshopify.com"), any(), eq(null));
    }

    @Test
    void forwardsTheReportDateRangeAndGranularityToMarketingCore() {
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("period", "year");
        params.add("fromDate", "2026-01-04");
        params.add("toDate", "2026-11-12");
        when(client.exchange(eq("reports.page"), any(), eq("demo.myshopify.com"), any(), eq(null)))
                .thenReturn(MerchantWebProtocol.view("shopify/reports", new JSONObject()));

        assertThat(controller.reports(params, session(), new ExtendedModelMap(), new RedirectAttributesModelMap()))
                .isEqualTo("shopify/reports");
        verify(client).exchange(eq("reports.page"), any(), eq("demo.myshopify.com"),
                org.mockito.ArgumentMatchers.argThat(query -> "year".equals(query.getString("period"))
                        && "2026-01-04".equals(query.getString("fromDate"))
                        && "2026-11-12".equals(query.getString("toDate"))), eq(null));
    }

    @Test
    void listJsonEndpointsReturnTheRemoteItemsArray() {
        JSONArray items = new JSONArray();
        items.add(new JSONObject(Map.of("sourceId", "product-1")));
        when(client.exchange(eq("templates.products"), any(), eq("demo.myshopify.com"),
                any(), eq(null))).thenReturn(MerchantWebProtocol.json(
                new JSONObject(Map.of("items", items))));
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");

        var response = controller.templateProducts(params, session());

        assertThat(response.getBody()).isEqualTo(items);
    }

    @Test
    void singleSegmentRuleKeepsListParametersAsJsonArraysAcrossRpc() {
        AtomicReference<JSONObject> captured = new AtomicReference<>();
        when(client.exchange(eq("segments.preview-results"), any(),
                eq("demo.myshopify.com"), any(), eq(null))).thenAnswer(invocation -> {
            captured.set(invocation.getArgument(3));
            return MerchantWebProtocol.view(
                    "shopify/fragments/segment-preview-results", new JSONObject());
        });
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com");
        params.add("matchMode", "ALL");
        params.add("fields", "TAG");
        params.add("operators", "EQ");
        params.add("values", "VIP");
        params.add("groupIds", "group-1");
        params.add("groupMatchModes", "ALL");
        params.add("ruleGroupIds", "group-1");
        params.add("previewPage", "1");

        String view = controller.segmentPreviewResults(
                params, session(), new ExtendedModelMap(), new RedirectAttributesModelMap());

        assertThat(view).isEqualTo("shopify/fragments/segment-preview-results");
        for (String key : new String[]{"fields", "operators", "values",
                "groupIds", "groupMatchModes", "ruleGroupIds"}) {
            assertThat(captured.get().get(key)).as(key).isInstanceOf(JSONArray.class);
            assertThat(captured.get().getJSONArray(key)).hasSize(1);
        }
    }

    @Test
    void segmentSaveForwardsTheChosenInnerAnyAndAllGroupMembershipArrays() {
        AtomicReference<JSONObject> captured = new AtomicReference<>();
        when(client.exchange(eq("segments.save"), any(), eq("demo.myshopify.com"), any(), eq(null)))
                .thenAnswer(invocation -> {
                    captured.set(invocation.getArgument(3));
                    return MerchantWebProtocol.redirect("/segments", "Saved", null,
                            new JSONObject(Map.of("shop", "demo.myshopify.com")));
                });
        var params = new LinkedMultiValueMap<String, String>();
        params.add("shop", "demo.myshopify.com"); params.add("segmentId", "seg-1");
        params.add("name", "Any contact"); params.add("matchMode", "ALL");
        params.add("fields", "EMAIL"); params.add("fields", "CUSTOMER_NAME");
        params.add("operators", "EQ"); params.add("operators", "CONTAINS");
        params.add("values", "person@example.test"); params.add("values", "Name");
        params.add("groupIds", "contact"); params.add("groupMatchModes", "ANY");
        params.add("ruleGroupIds", "contact"); params.add("ruleGroupIds", "contact");

        controller.saveSegment(params, session(), new ExtendedModelMap(), new RedirectAttributesModelMap());

        assertThat(captured.get().getJSONArray("groupMatchModes")).containsExactly("ANY");
        assertThat(captured.get().getJSONArray("groupIds")).containsExactly("contact");
        assertThat(captured.get().getJSONArray("ruleGroupIds")).containsExactly("contact", "contact");
        assertThat(captured.get().getJSONArray("fields")).containsExactly("EMAIL", "CUSTOMER_NAME");
        assertThat(captured.get().getString("matchMode")).isEqualTo("ALL");
    }

    private MockHttpSession session() {
        LoginedUser user = new LoginedUser();
        user.setId("user-1");
        user.setDomainid("domain-1");
        user.setApplicationid("app-1");
        MockHttpSession session = new MockHttpSession();
        session.setAttribute("logineduser", user);
        return session;
    }
}
