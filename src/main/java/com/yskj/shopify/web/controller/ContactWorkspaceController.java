package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.view.JstlView;
import org.springframework.web.multipart.MultipartFile;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import javax.servlet.http.HttpSession;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Controller
public class ContactWorkspaceController {
    private static final Set<String> FILTERS = Set.of("q", "hasPhone", "hasEmail", "phoneRegion",
            "smsEligible", "emailConsent", "smsConsent", "sourceType");
    private static final Set<String> UPLOAD = Set.of("jobId", "format", "mode", "idempotencyKey",
            "fileSha256", "chunkIndex", "chunkCount", "fileBase64");
    private static final Set<String> DOWNLOAD = Set.of("jobId", "chunkIndex");
    private static final Map<String,Set<String>> FIELDS = Map.ofEntries(
            Map.entry("profile.list", Set.of("profileIds")),
            Map.entry("suppression.change",Set.of("customerId","expectedVersion","action","confirm","idempotencyKey")),
            Map.entry("suppression.list", Set.of("q","region","status","fromDate","toDate","page")),
            Map.entry("search", Set.of("q", "hasPhone", "hasEmail", "phoneRegion", "smsEligible",
                    "emailConsent", "smsConsent", "sourceType", "cursor", "limit")),
            Map.entry("segment.save", Set.of("name", "idempotencyKey", "filters")),
            Map.entry("segment.list", Set.of()),
            Map.entry("review", Set.of("customerId", "expectedVersion", "mode", "email", "firstName", "lastName",
                    "phone", "phoneRegion", "idempotencyKey", "decision", "eventKey", "confirmCustomerId")),
            Map.entry("consent", Set.of("customerId", "expectedVersion", "smsConsent", "smsSource",
                    "smsConsentAt", "smsEvidenceRef", "resubscribe", "idempotencyKey")),
            Map.entry("conflict.list", Set.of()), Map.entry("import.preview", UPLOAD), Map.entry("import.chunk", UPLOAD),
            Map.entry("import.confirm", Set.of("jobId", "digest")), Map.entry("import.cancel", Set.of("jobId")),
            Map.entry("import.status", Set.of("jobId", "offset", "limit")), Map.entry("import.result", DOWNLOAD),
            Map.entry("export.create", Set.of("filters", "format", "idempotencyKey", "includePhone",
                    "withPhone", "withRegion", "withSms")),
            Map.entry("export.status", Set.of("jobId", "offset", "limit")), Map.entry("export.download", DOWNLOAD),
            Map.entry("template", Set.of("format", "chunkIndex")));
    private final MerchantWebFacadeClient client;
    private final RemotePageSupport pages;
    private final boolean enabled;

    public ContactWorkspaceController(MerchantWebFacadeClient client, RemotePageSupport pages,
                                      @Value("${shopify.web.contact-v2.enabled:false}") boolean enabled) {
        this.client = client;
        this.pages = pages;
        this.enabled = enabled;
    }

    @GetMapping("/customers/contacts/available")
    public ResponseEntity<?> available(@RequestParam("shop") String shop, HttpSession session) {
        LoginedUser user = requireUser(session, shop);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("read", capabilities(user, shop).getBooleanValue("read")));
    }

    /** A small, shop-scoped fragment. Legacy views never wait for the contact service. */
    @GetMapping("/customers/contacts/panel")
    public ModelAndView panel(@RequestParam("shop") String shop, HttpSession session, HttpServletResponse response) {
        response.setHeader("Cache-Control","no-store");
        LoginedUser user=requireUser(session,shop);
        JSONObject access=capabilities(user,shop);
        if (!access.getBooleanValue("read")) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return new ModelAndView(new JstlView("/WEB-INF/shared/contact-panel.jsp"))
                .addObject("selectedShop",shop).addObject("contactAccess",access)
                .addObject("contactCsrf",issue(session,sessionKey(user,shop)));
    }

    @PostMapping(path="/customers/contacts/workbook",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> workbook(@RequestParam("shop") String shop, HttpSession session,
            @RequestHeader("X-Contact-CSRF") String token,@RequestParam("file") MultipartFile file) {
        LoginedUser user=requireUser(session,shop);
        verifyToken(session,user,shop,token);
        if (!capabilities(user,shop).getBooleanValue("preview")) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (file.isEmpty() || file.getSize()>8L*1024*1024) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(Map.of("contacts",ContactWorkbookHeaders.hasContacts(file)));
        } catch (Exception invalid) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        }
    }

    @GetMapping({"/customers/contacts", "/mobile/customers/contacts"})
    public String page(@RequestParam("shop") String shop, HttpSession session, Model model,
                       RedirectAttributes redirect, HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        LoginedUser user = requireUser(session, shop);
        JSONObject access = capabilities(user, shop);
        if (!access.getBooleanValue("read")) throw new ResponseStatusException(HttpStatus.NOT_FOUND);

        // Let the existing facade resolve the merchant, theme navigation and accessible shops.
        String page = pages.applyView(client.exchange("customers.page", user, shop,
                new JSONObject(Map.of("shop", shop)), null), model, redirect);
        if (page.startsWith("redirect:")) return page;
        if (!shop.equals(model.getAttribute("selectedShop"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        boolean mobile = request.getRequestURI().startsWith(request.getContextPath() + "/mobile/");
        model.addAttribute("currentPath", mobile ? "mobile/customers/contacts" : "customers/contacts");
        model.addAttribute("contactAccess", access);
        model.addAttribute("contactCsrf", issue(session, sessionKey(user, shop)));
        return mobile ? "mobile/contacts" : "shopify/contacts";
    }

    @PostMapping(path = "/customers/contacts/{operation}", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> perform(@PathVariable("operation") String operation, @RequestParam("shop") String shop,
                                     @RequestHeader(value = "X-Contact-CSRF", required = false) String token,
                                     @RequestBody JSONObject payload, HttpSession session, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store");
        LoginedUser user = requireUser(session, shop);
        if (!FIELDS.containsKey(operation)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        verifyToken(session,user,shop,token);
        if ("profile.list".equals(operation)) {
            if (!payload.keySet().equals(Set.of("profileIds")) || !(payload.get("profileIds") instanceof List<?> ids)
                    || ids.isEmpty() || ids.size()>100 || ids.stream().anyMatch(v->
                        !(v instanceof String id) || id.isBlank() || id.length()>191)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            }
        } else if (!FIELDS.get(operation).containsAll(payload.keySet()) || payload.entrySet().stream()
                .anyMatch(e -> !"filters".equals(e.getKey()) && !scalar(e.getValue()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (payload.containsKey("filters") && (!(payload.get("filters") instanceof Map<?,?> filters)
                || !FILTERS.containsAll(filters.keySet()) || !filters.values().stream().allMatch(ContactWorkspaceController::scalar)
                || ("segment.save".equals(operation) && filters.containsKey("q")))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (payload.containsKey("fileBase64") && (!(payload.get("fileBase64") instanceof String data)
                || data.length() > 512 * 1024)) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE);
        }
        requireCapability(operation, payload, capabilities(user, shop));
        var result = client.exchange("contactV2." + operation, user, shop, new JSONObject(), payload);
        return pages.applyBody(result);
    }

    private static void verifyToken(HttpSession session,LoginedUser user,String shop,String token) {
        String saved = (String) session.getAttribute(sessionKey(user, shop));
        if (saved == null || token == null || token.length() != saved.length()
                || !MessageDigest.isEqual(saved.getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
    }

    private static boolean scalar(Object value) {
        return value instanceof String || value instanceof Boolean || value instanceof Number;
    }

    private static void requireCapability(String operation, JSONObject data, JSONObject access) {
        String mode = data.getString("mode");
        String required = switch (operation) {
            case "profile.list" -> "profileLookup";
            case "segment.save", "import.confirm" -> "write";
            case "import.chunk", "import.preview", "template" -> "preview";
            case "import.status", "import.cancel", "import.result" ->
                    access.getBooleanValue("manageJobs") || access.getBooleanValue("write") ? "read" : "preview";
            case "export.create", "export.download", "export.status" -> "export";
            case "conflict.list" -> "review";
            case "consent" -> "consent";
            case "suppression.change" -> "smsSuppression";
            case "review" -> switch (mode == null ? "" : mode) {
                case "ENRICH", "CREATE" -> "write";
                case "REVIEW", "DISMISS", "RETIRE" -> "review";
                case "ERASE" -> "erase";
                default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            };
            default -> "read";
        };
        if (!access.getBooleanValue("read") || !access.getBooleanValue(required)
                || (Boolean.TRUE.equals(data.get("includePhone")) && !access.getBooleanValue("allowPhone"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        if (List.of("withPhone","withRegion","withSms").stream().anyMatch(data::containsKey)
                && !access.getBooleanValue("exportOptions")) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        if (List.of("includePhone","withPhone","withRegion","withSms").stream()
                .anyMatch(k->data.containsKey(k) && !(data.get(k) instanceof Boolean))
                || (Boolean.FALSE.equals(data.get("withPhone")) && Boolean.TRUE.equals(data.get("includePhone")))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if ("review".equals(operation) && "ERASE".equals(mode)) {
            String id = data.getString("customerId");
            if (id == null || id.isBlank() || !id.equals(data.remove("confirmCustomerId"))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            }
        }
    }

    private JSONObject capabilities(LoginedUser user, String shop) {
        try {
            JSONObject result = MerchantWebProtocol.validateResponse(
                    client.exchange("contactV2.capabilities", user, shop, new JSONObject(), new JSONObject()));
            if (MerchantWebProtocol.JSON.equals(result.getString("kind")) && result.getIntValue("httpStatus") == 200
                    && result.getJSONObject("body") != null) return result.getJSONObject("body");
        } catch (RuntimeException unavailable) {
            // An old or temporarily unreachable core must not break the existing customers page.
        }
        return new JSONObject();
    }

    private LoginedUser requireUser(HttpSession session, String shop) {
        if (!enabled) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if (shop.isBlank() || shop.length() > 255) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return PlatformUserContext.current(session).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    private static String sessionKey(LoginedUser user, String shop) {
        return ContactWorkspaceController.class.getName() + ":" + user.getDomainid() + ":" + user.getId() + ":" + shop;
    }

    private static String issue(HttpSession session, String key) {
        synchronized (session) {
            String value = (String) session.getAttribute(key);
            if (value == null) {
                value = UUID.randomUUID().toString();
                session.setAttribute(key, value);
            }
            return value;
        }
    }
}
