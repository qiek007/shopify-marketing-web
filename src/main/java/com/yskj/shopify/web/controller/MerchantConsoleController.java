package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONArray;
import com.alibaba.fastjson.JSONObject;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import com.yskj.shopify.web.upload.SharedCustomerImportStore;
import com.yskj.shopify.web.upload.CustomerImportTransferClient;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.export.CustomerImportTemplateExporter;
import com.yskj.shopify.web.export.RemoteTrendExcelExporter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ContentDisposition;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import javax.servlet.http.HttpSession;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Controller
public class MerchantConsoleController {

    private static final Set<String> ARRAY_PARAMETERS = Set.of(
            "fields", "operators", "values",
            "groupIds", "groupMatchModes", "ruleGroupIds", "segmentIds", "excludeSegmentIds");

    private final MerchantWebFacadeClient client;
    private final RemotePageSupport support;
    private com.yskj.shopify.web.service.CustomStoreConnectionClient sourceConnections;
    @Autowired(required = false)
    public void setSourceConnections(com.yskj.shopify.web.service.CustomStoreConnectionClient value) { sourceConnections = value; }
    private SharedCustomerImportStore customerImportStore;
    private CustomerImportTransferClient customerImportTransfer;
    private CustomerImportTemplateExporter customerImportTemplateExporter;
    private RemoteTrendExcelExporter remoteTrendExcelExporter;

    public MerchantConsoleController(MerchantWebFacadeClient client, RemotePageSupport support) {
        this.client = client;
        this.support = support;
    }

    @Autowired(required = false)
    public void setCustomerImportStore(SharedCustomerImportStore value) {
        this.customerImportStore = value;
    }

    @Autowired(required = false)
    public void setCustomerImportTransfer(CustomerImportTransferClient value) {
        this.customerImportTransfer = value;
    }

    @Autowired(required = false)
    public void setCustomerImportTemplateExporter(CustomerImportTemplateExporter value) {
        this.customerImportTemplateExporter = value;
    }

    @Autowired(required = false)
    public void setRemoteTrendExcelExporter(RemoteTrendExcelExporter value) {
        this.remoteTrendExcelExporter = value;
    }

    @GetMapping({"/", "/dashboard"})
    public String dashboard(@RequestParam MultiValueMap<String, String> params,
                            HttpSession session, Model model, RedirectAttributes redirect) {
        return view("dashboard.load", params, session, model, redirect);
    }

    @GetMapping("/stores/transactional-email")
    public String transactionalEmail(@RequestParam MultiValueMap<String,String> params,HttpSession session,
            Model model,RedirectAttributes redirect){
        String target=view("transactional-email.page",params,session,model,redirect);
        synchronized(session){
            if(!(session.getAttribute("transactionalEmailCsrf") instanceof String))
                session.setAttribute("transactionalEmailCsrf",java.util.UUID.randomUUID().toString());
            model.addAttribute("transactionalEmailCsrf",session.getAttribute("transactionalEmailCsrf"));
        }
        return target;
    }

    @PostMapping("/stores/transactional-email")
    public String saveTransactionalEmail(@RequestParam MultiValueMap<String,String> params,HttpSession session,
            Model model,RedirectAttributes redirect){
        requireUser(session);
        Object expected=session.getAttribute("transactionalEmailCsrf");String supplied=params.getFirst("_transactionalCsrf");
        if(!(expected instanceof String token)||supplied==null||!java.security.MessageDigest.isEqual(
                token.getBytes(StandardCharsets.UTF_8),supplied.getBytes(StandardCharsets.UTF_8)))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return view("transactional-email.save",params,session,model,redirect);
    }

    @GetMapping(value = "/dashboard/trends", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> trends(@RequestParam MultiValueMap<String, String> params,
                                    HttpSession session) {
        return body("dashboard.trends", params, session, null);
    }

    @GetMapping(value = "/dashboard/trends/hourly", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> hourlyTrends(@RequestParam MultiValueMap<String, String> params,
                                          HttpSession session) {
        return body("dashboard.trends.hourly", params, session, null);
    }

    @GetMapping("/dashboard/trends/export.xlsx")
    public ResponseEntity<?> exportTrends(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        if (remoteTrendExcelExporter == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }
        JSONObject response = client.exchange("dashboard.trends", requireUser(session),
                params.getFirst("shop"), parameters(params), null);
        if (!"JSON".equals(response.getString("kind"))) {
            support.applyBody(response);
            throw new IllegalStateException("Expected trend JSON response");
        }
        JSONObject trend = response.getJSONObject("body");
        String period = params.getFirst("period");
        if (period != null && !period.isBlank()) {
            if (!period.equals(trend.getString("period")) || !trend.getBooleanValue("ready")) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "所选周期的趋势尚未汇总");
            }
            if ("custom".equals(period)
                    && (!java.util.Objects.equals(params.getFirst("fromDate"), trend.getString("fromDate"))
                        || !java.util.Objects.equals(params.getFirst("toDate"), trend.getString("toDate")))) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "趋势数据与所选日期范围不一致");
            }
            return xlsx(remoteTrendExcelExporter.export(trend), "marketing-trend-" + period + ".xlsx");
        }
        return xlsx(remoteTrendExcelExporter.export(trend), "daily-marketing-trend.xlsx");
    }

    @GetMapping("/issues")
    public String issues(@RequestParam MultiValueMap<String, String> params,
                         HttpSession session, Model model, RedirectAttributes redirect) {
        return view("issues.page", params, session, model, redirect);
    }

    @PostMapping("/issues/replay")
    public String replayIssue(@RequestParam MultiValueMap<String, String> params,
                              HttpSession session, Model model, RedirectAttributes redirect) {
        return view("issues.replay", params, session, model, redirect);
    }

    @PostMapping("/issues/ignore")
    public String ignoreIssue(@RequestParam MultiValueMap<String, String> params,
                              HttpSession session, Model model, RedirectAttributes redirect) {
        return view("issues.ignore", params, session, model, redirect);
    }

    @GetMapping("/stores")
    public String stores(@RequestParam MultiValueMap<String, String> params,
                         HttpSession session, Model model, RedirectAttributes redirect) {
        String result = view("stores.load", params, session, model, redirect);
        Object shop = model.getAttribute("selectedShop");
        if (sourceConnections != null && shop instanceof String key && !key.isBlank() && !result.startsWith("redirect:")) {
            var profile = sourceConnections.sourceProfile(requireUser(session), key);
            model.addAttribute("sourceProfile", profile);
            model.addAttribute("shopifyStore", "SHOPIFY".equals(profile.getString("sourceType")));
            if(profile.containsKey("marketInvitation") || profile.containsKey("storeTransfer"))
                model.addAttribute("customConnectionCsrf", CustomStoreConnectionController.csrf(session));
            if (profile.getBooleanValue("available") && "AUW_V2".equals(profile.getString("connectorKey"))) {
                model.addAttribute("customConnection", sourceConnections.status(requireUser(session), key));
                model.addAttribute("customSync", sourceConnections.syncStatus(requireUser(session), key));
                model.addAttribute("customAutomation", sourceConnections.automationStatus(requireUser(session), key));
                model.addAttribute("customConnectionCsrf", CustomStoreConnectionController.csrf(session));
            }
        }
        if (!result.startsWith("redirect:")) {
            var user = requireUser(session);
            model.addAttribute("connectorSyncCsrf", com.yskj.shopify.web.security.SenderDomainCsrf.issue(
                    session, user.getDomainid() + ":" + user.getId()));
        }
        return result;
    }

    @GetMapping("/stores/quota/history")
    public String storeQuotaHistory(@RequestParam MultiValueMap<String, String> params,
                                    HttpSession session, Model model,
                                    RedirectAttributes redirect) {
        return view("store-quota.history", params, session, model, redirect);
    }

    @GetMapping("/stores/quota/history/export.csv")
    public void exportStoreQuotaHistory(@RequestParam String shop,
                                        @RequestParam(required = false) String fromDate,
                                        @RequestParam(required = false) String toDate,
                                        HttpSession session, javax.servlet.http.HttpServletResponse response) throws IOException {
        var user = requireUser(session);
        var filters = new com.yskj.shopify.contract.governance.StoreEmailQuotaLedgerQuery(
                1, shop, "", fromDate, toDate, 1, 20);
        try (var csv = com.yskj.shopify.contract.governance.StoreEmailQuotaLedgerCsv.prepare(filters, query -> {
            var fields = new JSONObject();
            fields.put("fromDate", query.getFromDate());
            fields.put("toDate", query.getToDate());
            fields.put("page", query.getPageNumber());
            fields.put("exportThroughId", query.getExportThroughId());
            var remote = client.exchange("store-quota.history.export-page", user, query.getShopDomain(), fields, null);
            if (!"JSON".equals(remote.getString("kind"))) {
                support.applyBody(remote);
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "额度记录导出暂不可用");
            }
            return remote.getJSONObject("body").toJavaObject(
                    com.yskj.shopify.contract.governance.StoreEmailQuotaLedgerPage.class);
        })) {
            response.setContentType(com.yskj.shopify.contract.governance.StoreEmailQuotaLedgerCsv.CONTENT_TYPE);
            response.setHeader(HttpHeaders.CONTENT_DISPOSITION, csv.contentDisposition());
            response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
            response.setContentLengthLong(csv.size());
            csv.copyTo(response.getOutputStream());
        } catch (java.time.DateTimeException invalidRange) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请填写有效日期，开始日期不能晚于结束日期。");
        }
    }

    @GetMapping("/stores/quota/lots")
    public String storeQuotaLots(@RequestParam MultiValueMap<String,String> params,HttpSession session,Model model,RedirectAttributes redirect) {
        return view("store-quota.lots",params,session,model,redirect);
    }

    @GetMapping("/settings/ga4")
    public String ga4Settings(@RequestParam MultiValueMap<String, String> params,
                              HttpSession session, Model model, RedirectAttributes redirect) {
        return view("ga4.settings", params, session, model, redirect);
    }

    @PostMapping("/settings/ga4/service-account")
    public String connectGa4(@RequestParam MultiValueMap<String, String> params,
                             @RequestParam("serviceAccountFile") MultipartFile file,
                             HttpSession session, Model model, RedirectAttributes redirect) {
        if (file == null || file.isEmpty() || file.getSize() > 64L * 1024L) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Service Account JSON 文件无效或超过 64 KiB");
        }
        try {
            JSONObject payload = new JSONObject(Map.of(
                    "serviceAccountJson", new String(file.getBytes(), StandardCharsets.UTF_8)));
            return view("ga4.connect", params, payload, session, model, redirect);
        } catch (IOException failure) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "无法读取凭据文件", failure);
        }
    }

    @GetMapping(value = "/stores/web-pixel/status", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> webPixelStatus(@RequestParam MultiValueMap<String, String> params,
                                            HttpSession session) {
        return body("webpixel.status", params, session, null);
    }

    @PostMapping("/settings/ga4/store-bind")
    public String bindStoreGa4(@RequestParam MultiValueMap<String,String> params,
            @RequestParam(value="serviceAccountFile",required=false) MultipartFile file,HttpSession session,
            Model model,RedirectAttributes redirect) throws IOException {
        var safe=ga4Parameters(params,session);
        JSONObject payload=new JSONObject();
        if("upload".equals(safe.getFirst("bindingMode"))){
            if(file==null || file.isEmpty() || file.getSize()>65536)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            payload.put("serviceAccountJson",new String(file.getBytes(),StandardCharsets.UTF_8));
        }
        return view("ga4.store.bind",safe,payload,session,model,redirect);
    }

    @PostMapping("/settings/ga4/store-sync")
    public String syncStoreGa4(@RequestParam MultiValueMap<String,String> params,HttpSession session,
            Model model,RedirectAttributes redirect){
        return view("ga4.store.sync",ga4Parameters(params,session),session,model,redirect);
    }

    private MultiValueMap<String,String> ga4Parameters(MultiValueMap<String,String> params,HttpSession session){
        var user=requireUser(session);
        com.yskj.shopify.web.security.SenderDomainCsrf.require(session,user.getDomainid()+":"+user.getId(),params.getFirst("_connectorSyncCsrf"));
        var safe=new org.springframework.util.LinkedMultiValueMap<String,String>();
        for(var key:java.util.List.of("shop","ga4Source","revision","streamId","hosts","bindingMode","propertyId",
                "propertyName","propertyTimeZone","reportCurrency","syncVersion")){
            if(!params.containsKey(key))continue;
            if(params.get(key).size()!=1)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            safe.set(key,params.getFirst(key));
        }
        safe.set("ga4Confirmed","true");
        return safe;
    }

    @PostMapping("/settings/ga4/sync")
    public String syncGa4(@RequestParam MultiValueMap<String, String> params,
                          HttpSession session, Model model, RedirectAttributes redirect) {
        return view("ga4.sync", params, session, model, redirect);
    }

    @PostMapping("/stores/web-pixel/enable")
    public String enableWebPixel(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        return view("webpixel.enable", params, session, model, redirect);
    }

    @PostMapping("/stores/sender-settings")
    public String senderSettings(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        return view("sender-settings.save", params, session, model, redirect);
    }

    @GetMapping(value = "/stores/sender-domain-verification", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> senderDomainVerification(@RequestParam MultiValueMap<String,String> params,HttpSession session) {
        LoginedUser user=requireUser(session);
        var response=body("sender-domain.status",params,session,null);
        var result=ResponseEntity.status(response.getStatusCode()).headers(response.getHeaders()).header("Cache-Control","no-store");
        if(response.getStatusCode().is2xxSuccessful())result.header("X-Store-Domain-Csrf",com.yskj.shopify.web.security.SenderDomainCsrf.issue(session,user.getDomainid()+":"+user.getId()));
        return result.body(response.getBody());
    }

    @PostMapping(value="/stores/sender-domain-verification", consumes=MediaType.APPLICATION_JSON_VALUE, produces=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> verifySenderDomain(@RequestParam MultiValueMap<String,String> params,
            @RequestBody JSONObject command,@RequestHeader(value="X-Store-Domain-Csrf",required=false) String csrf,HttpSession session) {
        LoginedUser user=requireUser(session);
        com.yskj.shopify.web.security.SenderDomainCsrf.require(session,user.getDomainid()+":"+user.getId(),csrf);
        var safeParams=new org.springframework.util.LinkedMultiValueMap<String,String>();
        safeParams.add("shop",params.getFirst("shop"));safeParams.add("provider",command==null?null:command.getString("provider"));
        var response=body("sender-domain.verify",safeParams,session,null);
        return ResponseEntity.status(response.getStatusCode()).headers(response.getHeaders()).header("Cache-Control","no-store").body(response.getBody());
    }

    @PostMapping("/stores/members/grant")
    public String grantStoreMember(@RequestParam MultiValueMap<String, String> params,
                                   HttpSession session, Model model,
                                   RedirectAttributes redirect) {
        return view("store-members.grant", params, session, model, redirect);
    }

    @PostMapping("/stores/members/revoke")
    public String revokeStoreMember(@RequestParam MultiValueMap<String, String> params,
                                    HttpSession session, Model model,
                                    RedirectAttributes redirect) {
        return view("store-members.revoke", params, session, model, redirect);
    }

    // A distinct operation prevents an old core from treating this as a primary-store sync.
    @PostMapping("/stores/live")
    public String configureStoreLive(@RequestParam MultiValueMap<String,String> params,HttpSession session,
                                     Model model,RedirectAttributes redirect){
        var user=requireUser(session);
        var safe=new org.springframework.util.LinkedMultiValueMap<String,String>();
        for(String key:java.util.List.of("shop","sourceId","sourceVersion","liveMode","_connectorSyncCsrf","confirmLive")){
            if(params.get(key)==null || params.get(key).size()!=1 || params.getFirst(key)==null || params.getFirst(key).isBlank())
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            safe.set(key,params.getFirst(key));
        }
        com.yskj.shopify.web.security.SenderDomainCsrf.require(session,user.getDomainid()+":"+user.getId(),safe.getFirst("_connectorSyncCsrf"));
        safe.remove("_connectorSyncCsrf");
        if(!"yes".equals(safe.getFirst("confirmLive")) || !java.util.Set.of("ON","OFF","REFRESH").contains(safe.getFirst("liveMode"))
                || !safe.getFirst("sourceVersion").matches("[0-9]{1,18}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        if("primary".equals(safe.getFirst("sourceId"))){
            if(params.get("binding")==null || params.get("binding").size()!=1 || !params.getFirst("binding").matches("[0-9a-f]{64}"))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            safe.set("binding",params.getFirst("binding"));
        }else if(!safe.getFirst("sourceId").matches("[0-9a-f]{32}"))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        safe.set("liveConfirmed","true");
        return view("store.live",safe,session,model,redirect);
    }

    @PostMapping("/stores/sources/sync")
    public String syncSource(@RequestParam MultiValueMap<String,String> params,
                             HttpSession session,Model model,RedirectAttributes redirect) {
        var user=requireUser(session);
        String shop=params.getFirst("shop");
        try {
            var safe=new org.springframework.util.LinkedMultiValueMap<String,String>();
            for(String key:java.util.List.of("shop","sourceId","sourceVersion","_connectorSyncCsrf")){
                if(params.get(key)==null || params.get(key).size()!=1 || params.getFirst(key)==null || params.getFirst(key).isBlank())
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
                safe.set(key,params.getFirst(key));
            }
            com.yskj.shopify.web.security.SenderDomainCsrf.require(session,user.getDomainid()+":"+user.getId(),safe.getFirst("_connectorSyncCsrf"));
            safe.remove("_connectorSyncCsrf");
            if(!safe.getFirst("sourceId").matches("[a-f0-9]{32}") || !safe.getFirst("sourceVersion").matches("[1-9][0-9]{0,17}"))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            safe.set("connectorSyncConfirmed","true");
            return view("store.source-sync",safe,session,model,redirect);
        } catch(ResponseStatusException denied){
            if(denied.getStatus()!=HttpStatus.FORBIDDEN && denied.getStatus()!=HttpStatus.BAD_REQUEST) throw denied;
            if(shop!=null)redirect.addAttribute("shop",shop);
            redirect.addFlashAttribute("errorMessage","请确认店铺同步权限，并刷新页面后重试。");
            return "redirect:/stores";
        }
    }

    @PostMapping("/stores/sync")
    public String syncStore(@RequestParam MultiValueMap<String, String> params,
                            HttpSession session, Model model, RedirectAttributes redirect) {
        var safeParams = new org.springframework.util.LinkedMultiValueMap<String, String>(params);
        safeParams.remove("connectorSyncConfirmed");
        var tokens = safeParams.remove("_connectorSyncCsrf");
        if (tokens != null) {
            var user = requireUser(session);
            String token = tokens.size() == 1 ? tokens.get(0) : null;
            try {
                com.yskj.shopify.web.security.SenderDomainCsrf.require(
                        session, user.getDomainid() + ":" + user.getId(), token);
            } catch (ResponseStatusException denied) {
                redirect.addAttribute("shop", safeParams.getFirst("shop"));
                redirect.addFlashAttribute("errorMessage", "同步页面已失效，请重新点击「立即同步」。");
                return "redirect:/stores";
            }
            safeParams.set("connectorSyncConfirmed", "true");
        }
        try {
            return view("store.sync", safeParams, session, model, redirect);
        } catch (ResponseStatusException denied) {
            if (denied.getStatus() != HttpStatus.FORBIDDEN) throw denied;
            redirect.addAttribute("shop", safeParams.getFirst("shop"));
            String reason = denied.getReason();
            redirect.addFlashAttribute("errorMessage", reason == null || reason.isBlank()
                    ? "当前账号没有此店铺的同步权限。" : reason);
            return "redirect:/stores";
        }
    }

    @GetMapping("/customers")
    public String customers(@RequestParam MultiValueMap<String, String> params,
                            HttpSession session, Model model, RedirectAttributes redirect) {
        return view("customers.page", params, session, model, redirect);
    }

    @GetMapping("/customers/deleted")
    public String deletedCustomers(@RequestParam MultiValueMap<String,String> params,HttpSession session,Model model,RedirectAttributes redirect,javax.servlet.http.HttpServletResponse response) {
        response.setHeader("Cache-Control","no-store");
        return view("customers.deleted",params,session,model,redirect);
    }

    @PostMapping(value="/customers/restore",produces=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> restoreCustomer(@RequestParam MultiValueMap<String,String> params,HttpSession session){return customerDeletionBody("customers.restore",params,session);}

    // Older cores must reject a filtered mutation instead of silently ignoring the new field.
    private String customerOperation(String operation,MultiValueMap<String,String> params) {
        String phone=params.getFirst("hasPhone");
        return phone==null||phone.isBlank()?operation:operation+"-phone";
    }

    @PostMapping("/customers/export.xlsx")
    public void exportCustomerList(@RequestParam MultiValueMap<String,String> params,
            HttpSession session,javax.servlet.http.HttpServletResponse response) throws IOException {
        var user=requireUser(session);
        String shop=params.getFirst("shop");
        JSONObject filters=parameters(params);
        for(String field:java.util.List.of("page","size","cursor","afterType","afterId")) filters.remove(field);
        var file=java.nio.file.Files.createTempFile("customer-list-", ".xlsx");
        try {
            try(var output=java.nio.file.Files.newOutputStream(file)){
                com.yskj.shopify.web.export.CustomerListWorkbook.write(output,(type,id)->{
                    var query=new JSONObject(new java.util.LinkedHashMap<>(filters));
                    if(type!=null){query.put("afterType",type);query.put("afterId",id);}
                    var page=MerchantWebProtocol.validateResponse(client.exchange("customers.export-page",user,shop,query,null));
                    if(!"JSON".equals(page.getString("kind"))){
                        support.applyBody(page);
                        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"导出未完成");
                    }
                    return page.getJSONObject("body");
                });
            }
            response.setHeader(HttpHeaders.CACHE_CONTROL,"no-store");
            response.setHeader(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=customers.xlsx");
            response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            response.setContentLengthLong(java.nio.file.Files.size(file));
            java.nio.file.Files.copy(file,response.getOutputStream());
        } finally {
            java.nio.file.Files.deleteIfExists(file);
        }
    }

    @GetMapping("/customers/results")
    public String customerResults(@RequestParam MultiValueMap<String, String> params,
                                  HttpSession session, Model model, RedirectAttributes redirect) {
        return view(customerOperation("customers.results",params), params, session, model, redirect);
    }

    @PostMapping("/customers/results")
    public String customerPhoneResults(@RequestParam MultiValueMap<String,String> params,
                                       HttpSession session, Model model, RedirectAttributes redirect) {
        params.set("phoneLookup","1");
        return view(customerOperation("customers.results",params), params, session, model, redirect);
    }

    @GetMapping(value = "/customers/tags/options", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> customerTags(@RequestParam MultiValueMap<String, String> params,
                                          HttpSession session) {
        ResponseEntity<?> response = body("customer-tags.options", params, session, null);
        if (response.getBody() instanceof JSONObject object && object.containsKey("items")) {
            return ResponseEntity.status(response.getStatusCode())
                    .contentType(MediaType.APPLICATION_JSON).body(object.get("items"));
        }
        return response;
    }

    @GetMapping(value = "/customers/locales/options", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> customerLocales(@RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return body("customer-locales.options", params, session, null);
    }

    @GetMapping("/customers/tags")
    public String customerTagCatalog(@RequestParam MultiValueMap<String, String> params,
                                     HttpSession session, Model model, RedirectAttributes redirect) {
        return view("customer-tags.catalog", params, session, model, redirect);
    }

    @PostMapping("/customers/tags")
    public String changeCustomerTagCatalog(@RequestParam MultiValueMap<String, String> params,
                                           HttpSession session, Model model, RedirectAttributes redirect) {
        return view("customer-tags.catalog.change", params, session, model, redirect);
    }

    @PostMapping(value = "/customers/tags/catalog/ensure", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> ensureCustomerTagCatalogEntry(@RequestParam MultiValueMap<String, String> params,
                                                           HttpSession session) {
        return body("customer-tags.catalog.ensure", params, session, null);
    }

    @PostMapping(value = "/customers/tags/add", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> addCustomerTag(@RequestParam MultiValueMap<String, String> params,
                                            HttpSession session) {
        return body(customerOperation("customer-tags.add",params), params, session, null);
    }

    @PostMapping(value = "/customers/tags/remove", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> removeCustomerTag(@RequestParam MultiValueMap<String, String> params,
                                               HttpSession session) {
        return body(customerOperation("customer-tags.remove",params), params, session, null);
    }

    @PostMapping(value = "/customers/detail/suppression", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> changeCustomerSuppression(@RequestParam String shop, @RequestBody JSONObject command,
                                                        HttpSession session) {
        return support.applyBody(client.exchange("customers.suppression", requireUser(session),
                shop, new JSONObject(), command));
    }

    @PostMapping(value = "/customers/detail/subscription", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> changeCustomerSubscription(@RequestParam String shop, @RequestBody JSONObject command,
                                                         HttpSession session) {
        return support.applyBody(client.exchange("customers.subscription", requireUser(session),
                shop, new JSONObject(), command));
    }

    @PostMapping(value = "/customers/detail/tags", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> changeCustomerTag(@RequestParam String shop, @RequestBody JSONObject command,
                                               HttpSession session) {
        return support.applyBody(client.exchange("customer-tags.change-one", requireUser(session),
                shop, new JSONObject(), command));
    }

    @PostMapping(value = "/customers/delete", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> deleteCustomers(@RequestParam MultiValueMap<String, String> params,
                                             HttpSession session) {
        return customerDeletionBody(customerOperation("customers.delete",params), params, session);
    }

    @GetMapping(value = "/customers/delete/jobs/latest", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> latestCustomerDeletion(@RequestParam MultiValueMap<String,String> params,HttpSession session) {
        return customerDeletionBody("customers.delete.latest",params,session);
    }
    @GetMapping(value = "/customers/delete/jobs/status", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> customerDeletionStatus(@RequestParam MultiValueMap<String,String> params,HttpSession session) {
        return customerDeletionBody("customers.delete.status",params,session);
    }
    @PostMapping(value = "/customers/delete/jobs/retry", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> retryCustomerDeletion(@RequestParam MultiValueMap<String,String> params,HttpSession session) {
        return customerDeletionBody("customers.delete.retry",params,session);
    }

    @PostMapping(value = "/segments/from-customer-filter",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> segmentFromFilter(@RequestParam MultiValueMap<String, String> params,
                                               HttpSession session) {
        return body(customerOperation("segments.from-filter",params), params, session, null);
    }

    @GetMapping("/customers/imports")
    public String customerImports(@RequestParam MultiValueMap<String, String> params,
                                  HttpSession session, Model model, RedirectAttributes redirect) {
        return view("customer-imports.page", params, session, model, redirect);
    }

    @PostMapping("/customers/imports/retry")
    public String retryCustomerImport(@RequestParam MultiValueMap<String, String> params,
                                      HttpSession session, Model model, RedirectAttributes redirect) {
        return view("customer-imports.retry", params, session, model, redirect);
    }

    @GetMapping("/customers/imports/template")
    public ResponseEntity<?> customerImportTemplate(HttpSession session) {
        requireUser(session);
        if (customerImportTemplateExporter == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }
        return xlsx(customerImportTemplateExporter.export(), "customer-import-template.xlsx");
    }

    @PostMapping("/customers/imports")
    public String uploadCustomers(@RequestParam MultiValueMap<String, String> params,
                                  @RequestParam("file") MultipartFile file,
                                  HttpSession session, Model model,
                                  RedirectAttributes redirect) {
        if (customerImportStore == null || customerImportTransfer == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "客户导入传输服务未配置");
        }
        String reference = null;
        try {
            reference = customerImportStore.save(file);
            LoginedUser user = requireUser(session);
            JSONObject startParameters = parameters(params);
            startParameters.put("originalFilename", file.getOriginalFilename());
            startParameters.put("contentType", file.getContentType() == null
                    ? "application/octet-stream" : file.getContentType());
            startParameters.put("sizeBytes", file.getSize());
            startParameters.put("fileSha256", customerImportStore.sha256(reference));
            JSONObject start = MerchantWebProtocol.validateResponse(client.exchange(
                    "customer-imports.upload-start", user, params.getFirst("shop"),
                    startParameters, null));
            JSONObject ticket = start.getJSONObject("body");
            try {
                uploadCustomerImport(customerImportStore.resolve(reference), ticket, ticket);
            } catch (IOException firstFailure) {
                JSONObject rebindParameters = new JSONObject(true);
                rebindParameters.put("uploadId", ticket.getString("uploadId"));
                rebindParameters.put("uploadToken", ticket.getString("token"));
                JSONObject rebound = MerchantWebProtocol.validateResponse(client.exchange(
                        "customer-imports.upload-endpoint", user, params.getFirst("shop"),
                        rebindParameters, null));
                uploadCustomerImport(customerImportStore.resolve(reference),
                        rebound.getJSONObject("body"), ticket);
            }
            JSONObject completeParameters = parameters(params);
            completeParameters.put("uploadId", ticket.getString("uploadId"));
            completeParameters.put("uploadToken", ticket.getString("token"));
            completeParameters.put("consentState", params.getFirst("consentState"));
            JSONObject complete = client.exchange("customer-imports.upload-complete", user,
                    params.getFirst("shop"), completeParameters, null);
            return support.applyView(complete, model, redirect);
        } catch (IOException | InterruptedException failure) {
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "无法将导入文件传输到业务服务", failure);
        } finally {
            if (reference != null) try { customerImportStore.delete(reference); }
            catch (IOException ignored) { }
        }
    }

    private void uploadCustomerImport(java.nio.file.Path file, JSONObject endpoint,
                                      JSONObject ticket)
            throws IOException, InterruptedException {
        customerImportTransfer.upload(file,
                endpoint.getString("serverId"), endpoint.getString("transferBaseUrl"),
                ticket.getString("uploadId"), ticket.getString("token"),
                ticket.getIntValue("chunkSize"), ticket.getIntValue("chunkCount"));
    }

    @GetMapping("/customers/imports/result")
    public ResponseEntity<StreamingResponseBody> customerImportResult(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        if (customerImportTransfer == null) throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE, "客户导入传输服务未配置");
        try {
            LoginedUser user = requireUser(session);
            JSONObject ticket = customerImportDownloadTicket(params, user);
            java.net.http.HttpResponse<java.io.InputStream> remote;
            try {
                remote = customerImportTransfer.download(
                        ticket.getString("serverId"), ticket.getString("transferBaseUrl"),
                        ticket.getString("jobId"), ticket.getString("token"));
            } catch (IOException firstFailure) {
                ticket = customerImportDownloadTicket(params, user);
                remote = customerImportTransfer.download(
                        ticket.getString("serverId"), ticket.getString("transferBaseUrl"),
                        ticket.getString("jobId"), ticket.getString("token"));
            }
            JSONObject resolvedTicket = ticket;
            java.net.http.HttpResponse<java.io.InputStream> resolvedRemote = remote;
            StreamingResponseBody stream = output -> {
                try (var input = resolvedRemote.body()) { input.transferTo(output); }
            };
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_OCTET_STREAM)
                    .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                            .filename(resolvedTicket.getString("filename"), StandardCharsets.UTF_8)
                            .build().toString())
                    .contentLength(resolvedTicket.getLongValue("sizeBytes")).body(stream);
        } catch (IOException | InterruptedException failure) {
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "无法下载导入结果", failure);
        }
    }

    private JSONObject customerImportDownloadTicket(
            MultiValueMap<String, String> params, LoginedUser user) {
        JSONObject response = MerchantWebProtocol.validateResponse(client.exchange(
                "customer-imports.result-download", user, params.getFirst("shop"),
                parameters(params), null));
        return response.getJSONObject("body");
    }

    @GetMapping("/suppressions")
    public String suppressions(@RequestParam MultiValueMap<String, String> params,
                               HttpSession session, Model model, RedirectAttributes redirect) {
        return view("suppressions.page", params, session, model, redirect);
    }

    @GetMapping("/suppressions/export.csv")
    public void exportSuppressions(@RequestParam MultiValueMap<String, String> params,
            HttpSession session, javax.servlet.http.HttpServletResponse response) throws IOException {
        var user = requireUser(session);
        String shop = params.getFirst("shop");
        JSONObject filter = parameters(params);
        filter.remove("page");
        filter.remove("size");
        filter.remove("beforeId");
        var file = com.yskj.shopify.contract.governance.SuppressionListCsv.prepare(beforeId -> {
            if (beforeId != null) filter.put("beforeId", beforeId);
            var remote = client.exchange("suppressions.export-page", user, shop, filter, null);
            if (!"JSON".equals(remote.getString("kind"))) {
                support.applyBody(remote);
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "抑制名单导出暂不可用");
            }
            var data = remote.getJSONObject("body");
            return data == null ? null : new com.yskj.shopify.contract.governance.SuppressionListCsv.Page(
                    data.getString("rows"), data.getLong("nextBeforeId"));
        });
        try {
            response.setContentType(com.yskj.shopify.contract.governance.SuppressionListCsv.CONTENT_TYPE);
            response.setHeader(HttpHeaders.CONTENT_DISPOSITION, com.yskj.shopify.contract.governance.SuppressionListCsv.CONTENT_DISPOSITION);
            response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
            response.setContentLengthLong(java.nio.file.Files.size(file));
            java.nio.file.Files.copy(file, response.getOutputStream());
        } finally {
            java.nio.file.Files.deleteIfExists(file);
        }
    }

    @PostMapping(value = "/suppressions/release", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> releaseSuppressions(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return body("suppressions.release", params, session, null);
    }

    @GetMapping("/products")
    public String products(@RequestParam MultiValueMap<String, String> params,
                           HttpSession session, Model model, RedirectAttributes redirect) {
        return view("products.page", params, session, model, redirect);
    }

    @GetMapping("/products/detail")
    public String productDetail(@RequestParam MultiValueMap<String, String> params,
                                HttpSession session, Model model, RedirectAttributes redirect) {
        return view("products.detail", params, session, model, redirect);
    }

    @GetMapping("/products/detail/orders")
    public String productOrders(@RequestParam MultiValueMap<String, String> params,
                                HttpSession session, Model model, RedirectAttributes redirect) {
        return view("products.orders", params, session, model, redirect);
    }

    @GetMapping("/orders")
    public String orders(@RequestParam MultiValueMap<String, String> params,
                         HttpSession session, Model model, RedirectAttributes redirect) {
        return view("orders.page", params, session, model, redirect);
    }

    @GetMapping("/discounts")
    public String discounts(@RequestParam MultiValueMap<String, String> params,
                            HttpSession session, Model model, RedirectAttributes redirect) {
        return view("discounts.page", params, session, model, redirect);
    }

    @GetMapping("/customers/detail")
    public String customerDetail(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        applyShell(params, session, model, redirect, "customers");
        JSONObject body = responseBody("customers.summary", params, session);
        model.addAttribute("customerDetail", body);
        model.addAttribute("canEditCustomerTags", body.getBooleanValue("canEditCustomerTags"));
        model.addAttribute("timelineWindow", body.get("timelineWindow"));
        model.addAttribute("timelineEarlierKnown", true);
        return "shopify/customer-detail";
    }

    @GetMapping("/customers/detail/timeline")
    public String customerTimeline(@RequestParam MultiValueMap<String, String> params,
                                   HttpSession session, Model model) {
        MultiValueMap<String, String> remoteParams = timelineParameters(params);
        JSONObject body = responseBody("customers.timeline", remoteParams, session);
        model.addAttribute("selectedShop", params.getFirst("shop"));
        model.addAttribute("customerId", params.getFirst("customerId"));
        model.addAttribute("timelineWindow", body);
        model.addAttribute("timelineEarlierKnown", params.containsKey("checkEarlier"));
        model.addAttribute("timelineGroupPagingEnabled", false);
        model.addAttribute("canViewCampaigns", true);
        return "shopify/fragments/customer-timeline-window";
    }

    @GetMapping("/customers/detail/timeline/group")
    public String customerTimelineGroup(@RequestParam MultiValueMap<String, String> params,
                                        HttpSession session, Model model) {
        JSONObject body = responseBody("customers.timeline", timelineParameters(params), session);
        model.addAttribute("activities", timelineActivities(body, params));
        model.addAttribute("canViewCampaigns", true);
        model.addAttribute("hasMore", false);
        model.addAttribute("nextOffset", 0);
        return "shopify/fragments/customer-timeline-group-page";
    }

    @GetMapping("/templates")
    public String templates(@RequestParam MultiValueMap<String, String> params,
                            HttpSession session, Model model, RedirectAttributes redirect) {
        return view("templates.page", params, session, model, redirect);
    }

    @PostMapping("/templates")
    public String saveTemplate(@RequestParam MultiValueMap<String, String> params,
                               HttpSession session, Model model, RedirectAttributes redirect) {
        String mode=params.getFirst("saveMode");
        return view(mode!=null&&"DRAFT".equalsIgnoreCase(mode.trim())?"templates.save-draft":"templates.save", params, session, model, redirect);
    }

    @PostMapping(value = "/templates/images", headers = "X-Template-Image=1",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> uploadTemplateImage(@RequestParam String shop, @RequestParam("file") MultipartFile file,
                                                  HttpSession session) throws java.io.IOException {
        LoginedUser user = requireUser(session);
        if (file.isEmpty() || file.getSize() > 5 * 1024 * 1024)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请选择非空且不超过 5 MiB 的图片");
        JSONObject payload = new JSONObject();
        payload.put("mime", file.getContentType());
        payload.put("image", file.getBytes());
        return support.applyBody(client.exchange("templates.image-upload", user, shop, new JSONObject(), payload));
    }

    @PostMapping("/templates/draft")
    public String saveTemplateDraft(@RequestParam MultiValueMap<String,String> params,HttpSession session,Model model,RedirectAttributes redirect) {
        var draftParams=new org.springframework.util.LinkedMultiValueMap<String,String>(params);draftParams.set("saveMode","DRAFT");
        return view("templates.save-draft",draftParams,session,model,redirect);
    }

    @GetMapping("/templates/platform/catalog")
    public String platformCatalog(@RequestParam MultiValueMap<String, String> params,
                                  HttpSession session, Model model, RedirectAttributes redirect) {
        return view("templates.platform-catalog", params, session, model, redirect);
    }

    @GetMapping("/templates/bindings")
    public String templateBindings(@RequestParam MultiValueMap<String, String> params,
                                   HttpSession session, Model model, RedirectAttributes redirect) {
        return view("templates.bindings", params, session, model, redirect);
    }

    @PostMapping("/templates/platform/copy")
    public String copyPlatformTemplate(@RequestParam MultiValueMap<String, String> params,
                                       HttpSession session, Model model, RedirectAttributes redirect) {
        return view("templates.platform-copy", params, session, model, redirect);
    }

    @GetMapping(value = "/templates/platform/preview", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> platformTemplatePreview(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return body("templates.platform-preview", params, session, null);
    }

    @GetMapping(value = "/templates/preview", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> templatePreview(@RequestParam MultiValueMap<String, String> params,
                                             HttpSession session) {
        return body("templates.preview", params, session, null);
    }

    @GetMapping("/templates/editor")
    public String templateEditor(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        return view("templates.editor", params, session, model, redirect);
    }

    @GetMapping(value = "/templates/products", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> templateProducts(@RequestParam MultiValueMap<String, String> params,
                                              HttpSession session) {
        return bodyItems("templates.products", params, session);
    }

    @GetMapping(value = "/templates/discounts", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> templateDiscounts(@RequestParam MultiValueMap<String, String> params,
                                               HttpSession session) {
        return bodyItems("templates.discounts", params, session);
    }

    @PostMapping("/templates/action")
    public String templateAction(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        return view("templates.action", params, session, model, redirect);
    }

    @GetMapping(value = "/campaigns/template-options", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> templateOptions(@RequestParam MultiValueMap<String, String> params,
                                             HttpSession session) {
        return body("campaigns.template-options", params, session, null);
    }

    @org.springframework.beans.factory.annotation.Value("${shopify.continuous.live.enabled:false}")
    private boolean liveTests;

    @GetMapping("/campaigns")
    public String campaigns(@RequestParam MultiValueMap<String, String> params,
                            HttpSession session, Model model, RedirectAttributes redirect) {
        String page=view("campaigns.page", params, session, model, redirect);
        if(liveTests)model.addAttribute("continuousTestEnabled",true);
        return page;
    }

    @PostMapping("/campaigns")
    public String saveCampaign(@RequestParam MultiValueMap<String, String> params,
                               HttpSession session, Model model, RedirectAttributes redirect) {
        String operation = params.containsKey("draftDispatch") ? "campaigns.dispatch-draft"
                : usesGlobalAudienceExclusions(params) ? "campaigns.save-audience-v2" : "campaigns.save";
        return view(operation, params, session, model, redirect);
    }

    @PostMapping("/campaigns/test-send")
    public String sendCampaignTest(@RequestParam MultiValueMap<String, String> params,
                                   HttpSession session, Model model,
                                   RedirectAttributes redirect) {
        return view("campaigns.test-send", params, session, model, redirect);
    }

    @GetMapping("/campaigns/editor")
    public String campaignEditor(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        return view("campaigns.editor", params, session, model, redirect);
    }

    @GetMapping("/campaigns/detail")
    public String campaignDetail(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        LoginedUser user = requireUser(session);
        JSONObject response = client.exchange("campaigns.detail", user, params.getFirst("shop"),
                parameters(params), null);
        String viewName = support.applyView(response, model, redirect);
        if (MerchantWebProtocol.VIEW.equals(response.getString("kind"))) {
            recoverCampaignUtmStatus(model, user);
        }
        return viewName;
    }

    private void recoverCampaignUtmStatus(Model model, LoginedUser user) {
        if (!Boolean.TRUE.equals(model.getAttribute("canManageCampaigns"))
                || !(model.getAttribute("campaignDetail") instanceof JSONObject detail)
                || detail.get("utmEnabled") != null) return;
        String status = detail.getString("status");
        if (!"DRAFT".equals(status) && !"PENDING_APPROVAL".equals(status)) return;
        String campaignId = detail.getString("campaignId");
        if (!(model.getAttribute("selectedShop") instanceof String shop) || shop.isBlank()
                || campaignId == null || campaignId.isBlank()) return;

        // Older deployments can provide the saved flag through the editor but omit it from the overview.
        try {
            JSONObject result = client.exchange("campaigns.editor", user, shop,
                    new JSONObject(Map.of("campaignId", campaignId)), null);
            if (!MerchantWebProtocol.VIEW.equals(result.getString("kind"))) return;
            JSONObject editorModel = result.getJSONObject("model");
            if (editorModel == null || !shop.equals(editorModel.getString("selectedShop"))) return;
            JSONObject editor = editorModel.getJSONObject("editorCampaign");
            if (editor != null && campaignId.equals(editor.getString("campaignId"))
                    && editor.get("utmEnabled") instanceof Boolean enabled) {
                JSONObject updatedDetail = new JSONObject(new LinkedHashMap<>(detail));
                updatedDetail.put("utmEnabled", enabled);
                model.addAttribute("campaignDetail", updatedDetail);
            }
        } catch (RuntimeException unavailable) {
            // The optional lookup can fail, for example if the campaign leaves its editable state.
            // The overview still renders with an unknown UTM status.
        }
    }

    @GetMapping("/campaigns/detail/recipients")
    public String campaignRecipients(@RequestParam MultiValueMap<String, String> params,
                                     HttpSession session, Model model, RedirectAttributes redirect) {
        return view("campaigns.recipients", params, session, model, redirect);
    }

    @PostMapping("/campaigns/detail/recipients/export")
    public String requestCampaignRecipientExport(
            @RequestParam MultiValueMap<String, String> params,
            HttpSession session, Model model, RedirectAttributes redirect) {
        return view("campaigns.recipient-export.request", params, session, model, redirect);
    }

    @GetMapping(value = "/campaigns/detail/recipients/exports",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> campaignRecipientExports(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return body("campaigns.recipient-exports", params, session, null);
    }

    @GetMapping("/campaigns/detail/recipients/export/download")
    public ResponseEntity<StreamingResponseBody> campaignRecipientExportDownload(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        if (customerImportTransfer == null) throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE, "活动收件人导出传输服务未配置");
        try {
            LoginedUser user = requireUser(session);
            JSONObject ticket = campaignRecipientExportDownloadTicket(params, user);
            java.net.http.HttpResponse<java.io.InputStream> remote;
            try {
                remote = customerImportTransfer.downloadCampaignExport(
                        ticket.getString("serverId"), ticket.getString("transferBaseUrl"),
                        ticket.getString("jobId"), ticket.getString("token"));
            } catch (IOException firstFailure) {
                ticket = campaignRecipientExportDownloadTicket(params, user);
                remote = customerImportTransfer.downloadCampaignExport(
                        ticket.getString("serverId"), ticket.getString("transferBaseUrl"),
                        ticket.getString("jobId"), ticket.getString("token"));
            }
            JSONObject resolvedTicket = ticket;
            java.net.http.HttpResponse<java.io.InputStream> resolvedRemote = remote;
            StreamingResponseBody stream = output -> {
                try (var input = resolvedRemote.body()) { input.transferTo(output); }
            };
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                            .filename(resolvedTicket.getString("filename"), StandardCharsets.UTF_8)
                            .build().toString())
                    .contentLength(resolvedTicket.getLongValue("sizeBytes")).body(stream);
        } catch (IOException | InterruptedException failure) {
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "无法下载活动收件人导出文件", failure);
        }
    }

    @PostMapping("/campaigns/detail/recipients/export/delete")
    public String deleteCampaignRecipientExport(
            @RequestParam MultiValueMap<String, String> params,
            HttpSession session, Model model, RedirectAttributes redirect) {
        return view("campaigns.recipient-export.delete", params, session, model, redirect);
    }

    private JSONObject campaignRecipientExportDownloadTicket(
            MultiValueMap<String, String> params, LoginedUser user) {
        JSONObject response = MerchantWebProtocol.validateResponse(client.exchange(
                "campaigns.recipient-export.download", user, params.getFirst("shop"),
                parameters(params), null));
        return response.getJSONObject("body");
    }

    @GetMapping("/campaigns/detail/customer")
    public String campaignCustomer(@RequestParam MultiValueMap<String, String> params,
                                   HttpSession session, Model model) {
        model.addAttribute("selectedShop", params.getFirst("shop"));
        JSONObject detail = responseBody("customers.summary", params, session);
        model.addAttribute("customerDetail", detail);
        model.addAttribute("canEditCustomerTags", detail.getBooleanValue("canEditCustomerTags"));
        return "shopify/fragments/campaign-customer-detail";
    }

    @GetMapping("/campaigns/detail/customer/timeline")
    public String campaignCustomerTimeline(@RequestParam MultiValueMap<String, String> params,
                                           HttpSession session, Model model) {
        LocalDateRange.ensure(params);
        return customerTimeline(params, session, model);
    }

    @GetMapping(value = "/campaigns/detail/progress", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> campaignProgress(@RequestParam MultiValueMap<String, String> params,
                                              HttpSession session) {
        return body("campaigns.progress", params, session, null);
    }

    @GetMapping(value = "/campaigns/detail/audience-preview",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> campaignAudiencePreview(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return audiencePreviewBody("campaigns.audience-preview",params,session);
    }

    @PostMapping(value = "/campaigns/editor/audience-preview", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> draftAudiencePreview(@RequestParam MultiValueMap<String,String> params,HttpSession session) {
        String operation = usesGlobalAudienceExclusions(params)
                ? "campaigns.draft-audience-preview-v2" : "campaigns.draft-audience-preview";
        return audiencePreviewBody(operation,params,session);
    }

    private boolean usesGlobalAudienceExclusions(MultiValueMap<String, String> params) {
        return "2".equals(params.getFirst("audienceRuleVersion")) || params.containsKey("excludeSegmentIds");
    }

    private ResponseEntity<?> audiencePreviewBody(String operation, MultiValueMap<String,String> params,HttpSession session) {
        try {
            ResponseEntity<?> response = body(operation, params, session, null);
            return ResponseEntity.status(response.getStatusCode())
                    .headers(response.getHeaders())
                    .cacheControl(org.springframework.http.CacheControl.noStore())
                    .body(response.getBody());
        } catch (ResponseStatusException failure) {
            JSONObject error = new JSONObject();
            error.put("message", failure.getReason() == null
                    ? "客户预览暂不可用，请稍后重试" : failure.getReason());
            return ResponseEntity.status(failure.getStatus())
                    .contentType(MediaType.APPLICATION_JSON)
                    .cacheControl(org.springframework.http.CacheControl.noStore())
                    .body(error);
        }
    }

    @GetMapping("/campaigns/link-clicks")
    public ResponseEntity<?> campaignLinkClicks(@RequestParam MultiValueMap<String, String> params, HttpSession session) {
        var response = body("campaigns.link-clicks", params, session, null);
        return ResponseEntity.status(response.getStatusCode()).headers(response.getHeaders())
                .cacheControl(org.springframework.http.CacheControl.noStore()).body(response.getBody());
    }

    @GetMapping("/campaigns/preview")
    public ResponseEntity<?> campaignPreview(@RequestParam MultiValueMap<String, String> params,
                                             HttpSession session) {
        if (!"true".equals(params.getFirst("fitWidth"))) {
            return body("campaigns.preview", params, session, null);
        }
        JSONObject previewParameters = parameters(params);
        previewParameters.remove("fitWidth");
        JSONObject response = client.exchange("campaigns.preview", requireUser(session),
                params.getFirst("shop"), previewParameters, null);
        ResponseEntity<?> result = support.applyBody(response);
        MediaType contentType = result.getHeaders().getContentType();
        if (!(result.getBody() instanceof byte[] html) || !MediaType.TEXT_HTML.isCompatibleWith(contentType)) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);
        }
        byte[] fitted = CampaignPreviewFit.render(html);
        return ResponseEntity.status(result.getStatusCode()).headers(result.getHeaders())
                .contentLength(fitted.length)
                .cacheControl(org.springframework.http.CacheControl.noStore())
                .header("Content-Security-Policy", CampaignPreviewFit.CONTENT_SECURITY_POLICY)
                .body(fitted);
    }

    @GetMapping("/customers/campaign-preview")
    public ResponseEntity<?> customerCampaignPreview(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return body("campaigns.customer-preview", params, session, null);
    }

    @PostMapping("/campaigns/action")
    public String campaignAction(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        return view("campaigns.action", params, session, model, redirect);
    }

    @GetMapping("/segments")
    public String segments(@RequestParam MultiValueMap<String, String> params,
                           HttpSession session, Model model, RedirectAttributes redirect) {
        return view("segments.page", params, session, model, redirect);
    }

    @PostMapping("/segments")
    public String saveSegment(@RequestParam MultiValueMap<String, String> params,
                              HttpSession session, Model model, RedirectAttributes redirect) {
        return view("segments.save", params, session, model, redirect);
    }

    @PostMapping("/segments/delete")
    public String deleteSegment(@RequestParam MultiValueMap<String,String> params,HttpSession session,Model model,RedirectAttributes redirect){
        return view("segments.delete",params,session,model,redirect);
    }

    @PostMapping("/segments/copy")
    public String copySegment(@RequestParam MultiValueMap<String, String> params,
                              HttpSession session, Model model, RedirectAttributes redirect) {
        return view("segments.copy", params, session, model, redirect);
    }

    @GetMapping("/segments/editor")
    public String segmentEditor(@RequestParam MultiValueMap<String, String> params,
                                HttpSession session, Model model, RedirectAttributes redirect) {
        return view("segments.editor", params, session, model, redirect);
    }

    @PostMapping("/segments/preview")
    public String segmentPreview(@RequestParam MultiValueMap<String, String> params,
                                 HttpSession session, Model model, RedirectAttributes redirect) {
        return view("segments.preview", params, session, model, redirect);
    }

    @PostMapping("/segments/preview/results")
    public String segmentPreviewResults(@RequestParam MultiValueMap<String, String> params,
                                        HttpSession session, Model model, RedirectAttributes redirect) {
        return view("segments.preview-results", params, session, model, redirect);
    }

    @PostMapping("/segments/export")
    public void exportSegmentCustomers(@RequestParam MultiValueMap<String, String> params,
                                       HttpSession session, javax.servlet.http.HttpServletResponse response)
            throws IOException {
        LoginedUser user = requireUser(session);
        String shop = params.getFirst("shop");
        JSONObject query = parameters(params);
        query.remove("afterSourceType");
        query.remove("afterSourceId");
        // All pages of this export must use the same rolling time window.
        query.put("segmentAsOf", java.time.Instant.now().toString());
        var file = java.nio.file.Files.createTempFile("segment-customers-", ".xlsx");
        try {
            try (var output = java.nio.file.Files.newOutputStream(file)) {
                customerImportTemplateExporter.writeCustomers(output, rows -> {
                    String afterType;
                    String afterId;
                    do {
                        JSONObject page = MerchantWebProtocol.validateResponse(client.exchange(
                                "segments.export-page", user, shop, query, null)).getJSONObject("body");
                        for (Object raw : page.getJSONArray("rows")) {
                            JSONObject row = (JSONObject) raw;
                            rows.accept(new CustomerImportTemplateExporter.CustomerRow(
                                    row.getString("firstName"), row.getString("lastName"), row.getString("email")));
                        }
                        afterType = page.getString("nextSourceType");
                        afterId = page.getString("nextSourceId");
                        if (afterId != null && afterId.equals(query.getString("afterSourceId"))
                                && java.util.Objects.equals(afterType, query.getString("afterSourceType"))) {
                            throw new IllegalStateException("客户分组导出游标未前进");
                        }
                        query.put("afterSourceType", afterType);
                        query.put("afterSourceId", afterId);
                    } while (afterId != null);
                });
            }
            long bytes = java.nio.file.Files.size(file);
            if (bytes > 64L * 1024 * 1024) {
                throw new IllegalArgumentException("导出文件超过 64 MiB，请缩小筛选范围后再导出");
            }
            response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
            response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                    .filename("分组客户.xlsx", StandardCharsets.UTF_8).build().toString());
            response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
            response.setContentLengthLong(bytes);
            java.nio.file.Files.copy(file, response.getOutputStream());
        } catch (IllegalArgumentException invalid) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, invalid.getMessage(), invalid);
        } finally {
            java.nio.file.Files.deleteIfExists(file);
        }
    }

    @GetMapping("/segments/customer/detail")
    public String segmentCustomer(@RequestParam MultiValueMap<String, String> params,
                                  HttpSession session, Model model, RedirectAttributes redirect) {
        return view("segments.customer-detail", params, session, model, redirect);
    }

    @GetMapping("/automations")
    public String automations(@RequestParam MultiValueMap<String, String> params,
                              HttpSession session, Model model, RedirectAttributes redirect) {
        return view("automations.page", params, session, model, redirect);
    }

    @PostMapping("/automations")
    public String createAutomation(@RequestParam MultiValueMap<String, String> params,
                                   HttpSession session, Model model, RedirectAttributes redirect) {
        return view("automations.create", params, session, model, redirect);
    }

    @GetMapping(value = "/automations/detail", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> automationDetail(@RequestParam MultiValueMap<String, String> params,
                                              HttpSession session) {
        return body("automations.detail", params, session, null);
    }

    @PostMapping(value = "/automations/detail/recipients/export",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> requestAutomationRecipientExport(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return body("automations.recipient-export.request", params, session, null);
    }

    @GetMapping(value = "/automations/detail/recipients/exports",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> automationRecipientExports(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return body("automations.recipient-exports", params, session, null);
    }

    @GetMapping("/automations/detail/recipients/export/download")
    public ResponseEntity<StreamingResponseBody> automationRecipientExportDownload(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        if (customerImportTransfer == null) throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE, "自动营销旅程导出传输服务未配置");
        try {
            LoginedUser user = requireUser(session);
            JSONObject ticket = automationRecipientExportDownloadTicket(params, user);
            java.net.http.HttpResponse<java.io.InputStream> remote;
            try {
                remote = customerImportTransfer.downloadCampaignExport(
                        ticket.getString("serverId"), ticket.getString("transferBaseUrl"),
                        ticket.getString("jobId"), ticket.getString("token"));
            } catch (IOException firstFailure) {
                ticket = automationRecipientExportDownloadTicket(params, user);
                remote = customerImportTransfer.downloadCampaignExport(
                        ticket.getString("serverId"), ticket.getString("transferBaseUrl"),
                        ticket.getString("jobId"), ticket.getString("token"));
            }
            JSONObject resolvedTicket = ticket;
            java.net.http.HttpResponse<java.io.InputStream> resolvedRemote = remote;
            StreamingResponseBody stream = output -> {
                try (var input = resolvedRemote.body()) { input.transferTo(output); }
            };
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                            .filename(resolvedTicket.getString("filename"), StandardCharsets.UTF_8)
                            .build().toString())
                    .contentLength(resolvedTicket.getLongValue("sizeBytes")).body(stream);
        } catch (IOException | InterruptedException failure) {
            if (failure instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "无法下载自动营销旅程导出文件", failure);
        }
    }

    @PostMapping(value = "/automations/detail/recipients/export/delete",
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> deleteAutomationRecipientExport(
            @RequestParam MultiValueMap<String, String> params, HttpSession session) {
        return body("automations.recipient-export.delete", params, session, null);
    }

    private JSONObject automationRecipientExportDownloadTicket(
            MultiValueMap<String, String> params, LoginedUser user) {
        JSONObject response = MerchantWebProtocol.validateResponse(client.exchange(
                "automations.recipient-export.download", user, params.getFirst("shop"),
                parameters(params), null));
        return response.getJSONObject("body");
    }

    @PostMapping("/automations/update")
    public String updateAutomation(@RequestParam MultiValueMap<String, String> params,
                                   HttpSession session, Model model, RedirectAttributes redirect) {
        return view("automations.update", params, session, model, redirect);
    }

    @PostMapping("/automations/action")
    public String automationAction(@RequestParam MultiValueMap<String, String> params,
                                   HttpSession session, Model model, RedirectAttributes redirect) {
        return view("automations.action", params, session, model, redirect);
    }

    @GetMapping("/reports")
    public String reports(@RequestParam MultiValueMap<String, String> params,
                          HttpSession session, Model model, RedirectAttributes redirect) {
        return view("reports.page", params, session, model, redirect);
    }

    @GetMapping("/reports/campaign-ledger/export.csv")
    public ResponseEntity<?> exportCampaignLedger(@RequestParam MultiValueMap<String, String> params, HttpSession session) {
        var result = body("reports.campaign-ledger.export", params, session, null);
        return ResponseEntity.status(result.getStatusCode()).headers(result.getHeaders())
                .cacheControl(org.springframework.http.CacheControl.noStore()).body(result.getBody());
    }

    private String view(String operation, MultiValueMap<String, String> values,
                        HttpSession session, Model model, RedirectAttributes redirect) {
        return view(operation, values, null, session, model, redirect);
    }

    private String view(String operation, MultiValueMap<String, String> values, JSONObject payload,
                        HttpSession session, Model model, RedirectAttributes redirect) {
        JSONObject response = client.exchange(operation, requireUser(session),
                values.getFirst("shop"), parameters(values), payload);
        return support.applyView(response, model, redirect);
    }

    private ResponseEntity<?> body(String operation, MultiValueMap<String, String> values,
                                   HttpSession session, JSONObject payload) {
        return support.applyBody(client.exchange(operation, requireUser(session),
                values.getFirst("shop"), parameters(values), payload));
    }

    private ResponseEntity<?> customerDeletionBody(String operation,MultiValueMap<String,String> values,HttpSession session) {
        JSONObject response=client.exchange(operation,requireUser(session),values.getFirst("shop"),parameters(values),null);
        if("ERROR".equals(response.getString("kind"))) {
            var error=new JSONObject();error.put("code",response.getString("code"));error.put("message",response.getString("message"));
            return ResponseEntity.status(response.getIntValue("httpStatus")).contentType(MediaType.APPLICATION_JSON).cacheControl(org.springframework.http.CacheControl.noStore()).body(error);
        }
        var result=support.applyBody(response);
        return ResponseEntity.status(result.getStatusCode()).headers(result.getHeaders()).cacheControl(org.springframework.http.CacheControl.noStore()).body(result.getBody());
    }

    private JSONObject responseBody(String operation, MultiValueMap<String, String> values,
                                    HttpSession session) {
        JSONObject response = client.exchange(operation, requireUser(session),
                values.getFirst("shop"), parameters(values), null);
        if (!"JSON".equals(response.getString("kind"))) {
            support.applyBody(response);
            throw new IllegalStateException("Expected JSON response");
        }
        return response.getJSONObject("body");
    }

    private ResponseEntity<?> bodyItems(String operation,
                                        MultiValueMap<String, String> values,
                                        HttpSession session) {
        ResponseEntity<?> response = body(operation, values, session, null);
        if (response.getBody() instanceof JSONObject object && object.containsKey("items")) {
            return ResponseEntity.status(response.getStatusCode())
                    .contentType(MediaType.APPLICATION_JSON).body(object.get("items"));
        }
        return response;
    }

    private void applyShell(MultiValueMap<String, String> values, HttpSession session,
                            Model model, RedirectAttributes redirect, String activeMenu) {
        var params = new org.springframework.util.LinkedMultiValueMap<String, String>();
        params.putAll(values);
        params.set("activeMenu", activeMenu);
        view("shell.load", params, session, model, redirect);
    }

    private JSONObject parameters(MultiValueMap<String, String> source) {
        JSONObject values = new JSONObject(new LinkedHashMap<>());
        source.forEach((key, entries) -> {
            if (entries == null || entries.isEmpty()) return;
            if (entries.size() == 1 && !ARRAY_PARAMETERS.contains(key)) {
                values.put(key, entries.get(0));
            } else {
                JSONArray array = new JSONArray();
                array.addAll(entries);
                values.put(key, array);
            }
        });
        return values;
    }

    private LoginedUser requireUser(HttpSession session) {
        return PlatformUserContext.current(session)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    private ResponseEntity<byte[]> xlsx(byte[] content, String filename) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(filename, StandardCharsets.UTF_8).build());
        headers.setContentLength(content.length);
        return new ResponseEntity<>(content, headers, HttpStatus.OK);
    }

    private List<?> timelineActivities(JSONObject timeline, MultiValueMap<String, String> params) {
        JSONArray groups = timeline.getJSONArray("completeGroups");
        if (groups == null || groups.isEmpty()) return List.of();
        int index = parseInt(params.getFirst("groupIndex"), 0);
        if (index < 0 || index >= groups.size()) return List.of();
        JSONArray activities = groups.getJSONObject(index).getJSONArray("activities");
        return activities == null ? List.of() : activities;
    }

    private int parseInt(String value, int fallback) {
        try { return value == null ? fallback : Integer.parseInt(value); }
        catch (NumberFormatException ignored) { return fallback; }
    }

    private MultiValueMap<String, String> timelineParameters(
            MultiValueMap<String, String> source) {
        var result = new org.springframework.util.LinkedMultiValueMap<String, String>();
        result.putAll(source);
        if (!result.containsKey("fromDate") && result.getFirst("timelineFromDate") != null) {
            result.set("fromDate", result.getFirst("timelineFromDate"));
        }
        if (!result.containsKey("toDate") && result.getFirst("timelineToDate") != null) {
            result.set("toDate", result.getFirst("timelineToDate"));
        }
        return result;
    }

    private static final class LocalDateRange {
        private static void ensure(MultiValueMap<String, String> params) {
            if (!params.containsKey("timelineToDate")) {
                java.time.LocalDate to = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Shanghai"));
                params.set("timelineToDate", to.toString());
                params.set("timelineFromDate", to.minusDays(29).toString());
                params.set("fromDate", to.minusDays(29).toString());
                params.set("toDate", to.toString());
            }
        }
    }
}
