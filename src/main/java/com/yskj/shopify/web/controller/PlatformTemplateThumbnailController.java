package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;

import javax.servlet.http.HttpSession;

@Controller
public class PlatformTemplateThumbnailController {
    private final MerchantWebFacadeClient client;
    private final RemotePageSupport pages;

    public PlatformTemplateThumbnailController(MerchantWebFacadeClient client, RemotePageSupport pages) {
        this.client = client;
        this.pages = pages;
    }

    @GetMapping(value = "/templates/platform/thumbnail", produces = MediaType.IMAGE_PNG_VALUE)
    public ResponseEntity<?> thumbnail(@RequestParam String shop,
                                       @RequestParam String platformTemplateId,
                                       @RequestParam int version,
                                       @RequestParam int width,
                                       HttpSession session) {
        var user = PlatformUserContext.current(session)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        JSONObject filters = new JSONObject();
        filters.put("platformTemplateId", platformTemplateId);
        filters.put("version", version);
        filters.put("width", width);
        return pages.applyBody(client.exchange("templates.platform-thumbnail", user, shop, filters, null));
    }

    @GetMapping(value = "/templates/thumbnail", produces = MediaType.IMAGE_PNG_VALUE)
    public ResponseEntity<?> shopThumbnail(@RequestParam String shop,
                                           @RequestParam String templateId,
                                           @RequestParam String contentHash,
                                           @RequestParam int width,
                                           HttpSession session) {
        var user = PlatformUserContext.current(session)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        JSONObject filters = new JSONObject();
        filters.put("templateId", templateId);
        filters.put("contentHash", contentHash);
        filters.put("width", width);
        return pages.applyBody(client.exchange("templates.thumbnail", user, shop, filters, null));
    }
}
