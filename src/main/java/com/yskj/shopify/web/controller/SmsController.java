package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import javax.servlet.http.*;
import java.security.MessageDigest;
import java.util.*;
import java.math.BigDecimal;
import java.time.Instant;
import static java.nio.charset.StandardCharsets.UTF_8;

@Controller
public class SmsController {
    private static final Set<String> OPS=Set.of("plan","dashboard","sources","template","preview","prepare","test","test-quote","launch",
            "pause","resume","cancel","report","automation");
    private static final Set<String> FIELDS=Set.of("id","name","body","destination","revision","region","sample",
            "template","budget","due","segment","phone","requestId","trigger","source","step","minutes","skipPaid","flowRevision");
    private static final Set<String> PLAN_FIELDS=Set.of("action","id","name","body","destination","revision","region",
            "sample","template","validDays","repeatIntervalHours","publishPage","prepay","delta","approvalFirst","confirmUnknown","unknownCount","budget","due","requestId","skipPaid","mode","pageId","cutoff","ends","expires",
            "daysAfter","rules","run","quoted","utm","utmEnabled","utmSource","utmMedium","utmCampaign","utmContent","coupon","zone","memo","dual","hash","page","message","dispatchId","q","status","fromDate","toDate","lifecycle","size","values","phone","previewCursor");
    private final MerchantWebFacadeClient client;
    private final RemotePageSupport pages;
    private final boolean enabled;
    public SmsController(MerchantWebFacadeClient client,RemotePageSupport pages,@Value("${AUW_SMS_WEB_ENABLED:false}") boolean enabled){
        this.client=client;this.pages=pages;this.enabled=enabled;
    }
    private LoginedUser actor(HttpSession session,String shop){
        if(!enabled)throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if(shop.isBlank()||shop.length()>255)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        return PlatformUserContext.current(session).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }
    private String key(LoginedUser user,String shop){return "sms.csrf."+user.getDomainid()+":"+user.getId()+":"+shop;}
    @GetMapping(path="/sms",params="view=bill")
    public String oldBill(@RequestParam("shop") String shop,HttpSession session,RedirectAttributes redirect){
        actor(session,shop);
        redirect.addAttribute("shop",shop);
        return "redirect:/sms/billing";
    }

    @GetMapping("/sms/billing")
    public String billing(@RequestParam("shop") String shop,HttpSession session,HttpServletResponse response,Model model){
        response.setHeader("Cache-Control","no-store");
        var user=actor(session,shop);
        var shell=(JSONObject)pages.applyBody(client.exchange("shell.load",user,shop,
                new JSONObject(Map.of("activeMenu","stores","shop",shop)),null)).getBody();
        if(shell==null||!shop.equals(shell.getString("selectedShop"))||!shell.getBooleanValue("canManageAccess"))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        shell.forEach(model::addAttribute);
        String page="shopify/sms";
        model.addAttribute("activeMenu","stores");
        model.addAttribute("currentPath","sms/billing");
        model.addAttribute("smsBillingPage",true);
        try{
            var result=pages.applyBody(client.exchange("sms.dashboard",user,shop,new JSONObject(),new JSONObject()));
            var data=(JSONObject)result.getBody();
            if(data==null||data.getBooleanValue("draftOnly"))throw new ResponseStatusException(HttpStatus.FORBIDDEN);
            var account=data.getJSONObject("account");
            if(account==null)return page;
            String currency=account.getString("currency");
            model.addAttribute("billingAvailable",money(currency,account.getLongValue("available")));
            model.addAttribute("billingHeld",money(currency,account.getLongValue("held")));
            model.addAttribute("billingSpent",money(currency,account.getLongValue("spent")));
            model.addAttribute("billingDiscount",account.getString("discount"));
            model.addAttribute("billingLimit",account.getLongValue("daily_limit"));
            model.addAttribute("billingCooldown",account.getLongValue("cooldown_minutes"));
            var rates=new ArrayList<Map<String,Object>>();
            var ledger=new ArrayList<Map<String,String>>();
            var priceList=data.getJSONArray("rates");
            for(int i=0;i<priceList.size();i++){
                var rate=priceList.getJSONObject(i);
                rates.add(Map.of("region",rate.getString("region"),"unit",money(currency,rate.getLongValue("unit_micros")),
                        "parts",rate.getIntValue("max_parts")));
            }
            var types=Map.of("CREDIT","充值","HOLD","冻结","CHARGE","扣款","RELEASE","解冻");
            var entries=data.getJSONArray("ledger");
            for(int i=0;i<entries.size();i++){
                var entry=entries.getJSONObject(i);
                String kind=entry.getString("kind");
                ledger.add(Map.of("stamp",Instant.ofEpochSecond(entry.getLongValue("at_time")).toString(),
                        "type",types.getOrDefault(kind,kind),"ref",entry.getString("reference_id"),
                        "amount",money(entry.getString("currency"),entry.getLongValue("amount"))));
            }
            model.addAttribute("billingRates",rates);
            model.addAttribute("billingLedger",ledger);
        }catch(ResponseStatusException failure){
            if(failure.getStatus().is4xxClientError())throw failure;
            model.addAttribute("billingUnavailable",true);
        }catch(RuntimeException unavailable){
            model.addAttribute("billingUnavailable",true);
        }
        return page;
    }

    private static String money(String currency,long micros){
        var value=BigDecimal.valueOf(micros,6).stripTrailingZeros();
        return currency+" "+value.setScale(Math.max(2,value.scale())).toPlainString();
    }

    @GetMapping("/sms/templates")
    public String templates(@RequestParam("shop") String shop,HttpSession session,HttpServletResponse response,
                            Model model,RedirectAttributes redirect){
        String page=home(shop,session,response,model,redirect);
        if(page.startsWith("redirect:"))return page;
        if(!Boolean.TRUE.equals(model.getAttribute("canManageCampaigns")))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        model.addAttribute("activeMenu","smsTemplates");
        model.addAttribute("currentPath","sms/templates");
        model.addAttribute("smsTemplatePage",true);
        return page;
    }

    @GetMapping("/sms")
    public String home(@RequestParam("shop") String shop,HttpSession session,HttpServletResponse response,Model model,RedirectAttributes redirect){
        response.setHeader("Cache-Control","no-store");
        LoginedUser user=actor(session,shop);
        String page=pages.applyView(client.exchange("customers.page",user,shop,new JSONObject(Map.of("shop",shop)),null),model,redirect);
        if(page.startsWith("redirect:"))return page;
        if(!shop.equals(model.getAttribute("selectedShop")))throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        synchronized(session){
            String k=key(user,shop);
            if(session.getAttribute(k)==null)session.setAttribute(k,UUID.randomUUID().toString());
            model.addAttribute("smsToken",session.getAttribute(k));
        }
        model.addAttribute("activeMenu","sms");
        model.addAttribute("currentPath","sms");
        return "shopify/sms";
    }
    @PostMapping(path="/sms/{op}",consumes=MediaType.APPLICATION_JSON_VALUE,produces=MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> execute(@PathVariable("op") String op,@RequestParam("shop") String shop,HttpSession session,
            @RequestHeader("X-SMS-CSRF") String csrf,@RequestBody JSONObject data,HttpServletResponse response){
        response.setHeader("Cache-Control","no-store");
        LoginedUser user=actor(session,shop);
        String token=(String)session.getAttribute(key(user,shop));
        if(token==null || !MessageDigest.isEqual(token.getBytes(UTF_8),csrf.getBytes(UTF_8)))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        boolean plan=op.equals("plan");
        if(!OPS.contains(op) || !(plan?PLAN_FIELDS:FIELDS).containsAll(data.keySet()) || data.entrySet().stream().anyMatch(e->
                !(e.getValue() instanceof Boolean || e.getValue() instanceof Number || e.getValue() instanceof String x &&
                        x.length()<=(plan&&e.getKey().equals("values")?24000:plan&&e.getKey().equals("rules")?12000:plan&&e.getKey().equals("destination")?1800:1600))))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try{
            var result=client.exchange("sms."+op,user,shop,new JSONObject(),data);
            // Spring may omit exception reasons. Return only SMS business errors as structured data.
            if(plan&&MerchantWebProtocol.ERROR.equals(result.getString("kind"))&&result.getIntValue("httpStatus")==422){
                MerchantWebProtocol.validateResponse(result);
                String code=result.getString("code"),message=result.getString("message");
                if("SMS_PRODUCT".equals(code)||"SMS_TAG".equals(code)||("SMS_CHECK".equals(code)&&message.matches("[A-Z_]{1,60}")))
                    return ResponseEntity.unprocessableEntity().body(Map.of("error",code,"message",message));
            }
            return pages.applyBody(result);
        }
        catch(ResponseStatusException failure){throw failure;}
        catch(RuntimeException unavailable){throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);}
    }
}
