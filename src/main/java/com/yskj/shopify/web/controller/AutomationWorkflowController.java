package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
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
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping(value = "/automation-workflows/api", produces = MediaType.APPLICATION_JSON_VALUE)
public class AutomationWorkflowController {
    private static final List<String> COMMAND_FIELDS =
            List.of("action", "id", "revision", "name", "provider", "steps", "paidAfterMinutes", "facts", "layout",
                    "trigger", "exit", "interruptionEvent", "interruptionAtMinute", "interruptionEvents");

    private final MerchantWebFacadeClient client;
    private final RemotePageSupport pages;

    public AutomationWorkflowController(MerchantWebFacadeClient client, RemotePageSupport pages) {
        this.client = client;
        this.pages = pages;
    }

    @GetMapping
    public ResponseEntity<?> list(@RequestParam String shop, @RequestParam(defaultValue = "false") boolean paged,
                                  HttpSession session) {
        var params = new JSONObject();
        if (paged) params.put("paged", "true");
        return exchange("list", shop, params, session);
    }

    @GetMapping("/flows")
    public ResponseEntity<?> flows(@RequestParam String shop, @RequestParam(defaultValue = "1") int page,
                                   @RequestParam(required = false) Integer size, HttpSession session) {
        var params = new JSONObject();
        params.put("page", page);
        if (size != null) params.put("size", size);
        return exchange("flow-page", shop, params, session);
    }

    @GetMapping("/flow")
    public ResponseEntity<?> flow(@RequestParam String shop, @RequestParam String id, HttpSession session) {
        var params = new JSONObject();
        params.put("id", id);
        return exchange("flow-detail", shop, params, session);
    }

    @GetMapping("/emails")
    public ResponseEntity<?> emails(@RequestParam String shop, @RequestParam String id,
                                    @RequestParam(defaultValue = "1") int page,
                                    @RequestParam(required = false) Integer size,
                                    @RequestParam MultiValueMap<String, String> fields, HttpSession session) {
        var params = emailFields(id, fields);
        params.put("page", page);
        if (size != null) params.put("size", size);
        return exchange("emails", shop, params, session);
    }

    @GetMapping(value = "/emails/export.csv", produces = "text/csv")
    public void exportEmails(@RequestParam String shop, @RequestParam String id,
                             @RequestParam MultiValueMap<String, String> fields,
                             HttpSession session, HttpServletResponse response) throws IOException {
        var params = emailFields(id, fields);
        var file = Files.createTempFile("workflow-mail-", ".csv");
        try {
            try (var writer = Files.newBufferedWriter(file, StandardCharsets.UTF_8)) {
                writer.write("\ufeff收件邮箱,旅程,入队时间（北京时间）,发送时间（北京时间）,发送状态,发件通道,"
                        + "送达状态,首次打开时间（北京时间）,首次点击时间（北京时间）,额度,邮件编号\r\n");
                for (;;) {
                    var batch = exchange("email-export-page", shop, params, session);
                    if (!batch.getStatusCode().is2xxSuccessful()) {
                        var error = (Map<?, ?>) batch.getBody();
                        throw new ResponseStatusException(batch.getStatusCode(), String.valueOf(error.get("message")));
                    }
                    var data = (JSONObject) batch.getBody();
                    writer.write(data.getString("rows"));
                    String nextAt = data.getString("nextAt");
                    if (nextAt == null) break;
                    String nextMessage = data.getString("nextMessage");
                    String previousAt = params.getString("beforeAt");
                    if (nextMessage == null || previousAt != null && !cursorAdvances(
                            previousAt, params.getString("beforeMessage"), nextAt, nextMessage)) {
                        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "邮件导出分页异常");
                    }
                    params.put("beforeAt", nextAt);
                    params.put("beforeMessage", nextMessage);
                }
            }
            response.setContentType("text/csv;charset=UTF-8");
            response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"workflow-emails.csv\"");
            response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
            response.setContentLengthLong(Files.size(file));
            Files.copy(file, response.getOutputStream());
        } finally {
            Files.deleteIfExists(file);
        }
    }

    private static boolean cursorAdvances(String previousAt, String previousMessage, String nextAt, String nextMessage) {
        int order = Instant.parse(nextAt).compareTo(Instant.parse(previousAt));
        return order < 0 || order == 0 && nextMessage.compareTo(previousMessage) < 0;
    }

    private static JSONObject emailFields(String id, MultiValueMap<String, String> fields) {
        var params = new JSONObject();
        params.put("id", id);
        for (String key : List.of("recipient", "from", "to")) {
            String value = fields.getFirst(key);
            if (value != null && !value.isBlank()) params.put(key, value);
        }
        return params;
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
