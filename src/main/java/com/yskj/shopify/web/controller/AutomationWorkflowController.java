package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import javax.servlet.http.HttpSession;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping(value = "/automation-workflows/api", produces = MediaType.APPLICATION_JSON_VALUE)
public class AutomationWorkflowController {
    private static final List<String> COMMAND_FIELDS =
            List.of("action", "id", "revision", "name", "provider", "steps", "paidAfterMinutes", "facts", "layout",
                    "trigger", "exit", "interruptionEvent", "interruptionAtMinute");

    private final MerchantWebFacadeClient client;
    private final RemotePageSupport pages;

    public AutomationWorkflowController(MerchantWebFacadeClient client, RemotePageSupport pages) {
        this.client = client;
        this.pages = pages;
    }

    @GetMapping
    public ResponseEntity<?> list(@RequestParam String shop, HttpSession session) {
        return exchange("list", shop, new JSONObject(), session);
    }

    @PostMapping(consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
    public ResponseEntity<?> command(@RequestParam String shop, @RequestParam MultiValueMap<String, String> fields,
                                     @RequestHeader(value = "X-Requested-With", required = false) String requestType,
                                     HttpSession session) {
        if (!"XMLHttpRequest".equals(requestType)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "请从自动营销页面提交操作");
        }
        var params = new JSONObject();
        for (String field : COMMAND_FIELDS) {
            if (fields.containsKey(field)) params.put(field, fields.getFirst(field));
        }
        return exchange("command", shop, params, session);
    }

    @GetMapping("/history")
    public ResponseEntity<?> history(@RequestParam String shop, @RequestParam String id,
                                     @RequestParam(required = false) String status,
                                     @RequestParam(required = false) String journeyId,
                                     @RequestParam(required = false) String from,
                                     @RequestParam(required = false) String to,
                                     HttpSession session) {
        var params = new JSONObject();
        params.put("id", id);
        if (status != null && !status.isBlank()) params.put("status", status);
        if (journeyId != null && !journeyId.isBlank()) params.put("journeyId", journeyId);
        if (from != null && !from.isBlank()) params.put("from", from);
        if (to != null && !to.isBlank()) params.put("to", to);
        return exchange("history", shop, params, session);
    }

    private ResponseEntity<?> exchange(String operation, String shop, JSONObject params, HttpSession session) {
        var user = PlatformUserContext.current(session)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        JSONObject response = MerchantWebProtocol.validateResponse(
                client.exchange("automation-workflows." + operation, user, shop, params, null));
        if (MerchantWebProtocol.ERROR.equals(response.getString("kind"))) {
            return ResponseEntity.status(response.getIntValue("httpStatus")).cacheControl(CacheControl.noStore())
                    .body(Map.of("message", response.getString("message")));
        }
        ResponseEntity<?> result = pages.applyBody(response);
        return ResponseEntity.status(result.getStatusCode()).headers(result.getHeaders())
                .cacheControl(CacheControl.noStore()).body(result.getBody());
    }
}
