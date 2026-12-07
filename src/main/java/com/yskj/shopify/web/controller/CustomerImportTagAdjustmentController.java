package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import javax.servlet.http.HttpSession;
import java.util.Map;

@RestController
@RequestMapping("/customers/imports/tag-adjustments")
public class CustomerImportTagAdjustmentController {
    private final MerchantWebFacadeClient client;
    private final RemotePageSupport pages;

    public CustomerImportTagAdjustmentController(MerchantWebFacadeClient client, RemotePageSupport pages) {
        this.client = client;
        this.pages = pages;
    }

    @GetMapping("/preview")
    public ResponseEntity<?> preview(@RequestParam MultiValueMap<String, String> fields, HttpSession session) {
        return exchange("preview", fields, session);
    }

    @GetMapping
    public ResponseEntity<?> history(@RequestParam MultiValueMap<String, String> fields, HttpSession session) {
        return exchange("history", fields, session);
    }

    @PostMapping
    public ResponseEntity<?> submit(@RequestParam MultiValueMap<String, String> fields, HttpSession session) {
        return exchange("submit", fields, session);
    }

    private ResponseEntity<?> exchange(String operation, MultiValueMap<String, String> fields, HttpSession session) {
        var user = PlatformUserContext.current(session)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        var params = new JSONObject();
        fields.forEach((name, values) -> params.put(name, fields.getFirst(name)));
        JSONObject response = client.exchange("customer-imports.tag-adjustments." + operation,
                user, fields.getFirst("shop"), params, null);
        if (MerchantWebProtocol.ERROR.equals(response.getString("kind"))) {
            return ResponseEntity.status(response.getIntValue("httpStatus")).cacheControl(CacheControl.noStore())
                    .body(Map.of("message", response.getString("message")));
        }
        ResponseEntity<?> result = pages.applyBody(response);
        return ResponseEntity.status(result.getStatusCode()).headers(result.getHeaders())
                .cacheControl(CacheControl.noStore()).body(result.getBody());
    }
}
