package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import javax.servlet.http.*;
import java.io.Serializable;
import java.util.*;

@Controller
@ConditionalOnProperty(name="shopify.continuous.live.enabled",havingValue="true")
@RequestMapping({"/campaigns/continuous-editor","/mobile/campaigns/continuous-editor"})
public class ContinuousEditorController {
    private record Ticket(String actor,String shop,String campaign,String csrf,String request,long expiry) implements Serializable {}
    private static final String TOKEN=ContinuousEditorController.class.getName()+".ticket";
    private final MerchantWebFacadeClient client;
    public ContinuousEditorController(MerchantWebFacadeClient client){this.client=client;}

    private JSONObject exchange(LoginedUser user,String shop,String operation,JSONObject params){
        var reply=MerchantWebProtocol.validateResponse(client.exchange(operation,user,shop,params,null));
        if(MerchantWebProtocol.ERROR.equals(reply.getString("kind")))return reply;
        var body=reply.getJSONObject("body");
        String shopKey="shell.load".equals(operation)?"selectedShop":"shop";
        if(!MerchantWebProtocol.JSON.equals(reply.getString("kind"))||body==null||!shop.equals(body.getString(shopKey)))
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY);
        return body;
    }

    private static LoginedUser user(HttpSession session){
        return PlatformUserContext.current(session).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }
    private static String actor(LoginedUser user){return user.getDomainid()+":"+user.getId();}

    @GetMapping
    public String open(@RequestParam String shop,@RequestParam(defaultValue="") String campaignId,HttpServletRequest req,
                       HttpServletResponse res,HttpSession session,Model model){
        res.setHeader("Cache-Control","no-store");
        var user=user(session);
        var params=new JSONObject();
        params.put("campaignId",campaignId);
        model.addAttribute("campaignBase",req.getRequestURI().startsWith(req.getContextPath()+"/mobile/")?"/mobile/campaigns":"/campaigns");
        var shellParams=new JSONObject();
        shellParams.put("activeMenu","campaigns");
        var shell=exchange(user,shop,"shell.load",shellParams);
        if(MerchantWebProtocol.ERROR.equals(shell.getString("kind")))
            throw new ResponseStatusException(HttpStatus.valueOf(shell.getIntValue("httpStatus")));
        shell.forEach(model::addAttribute);
        model.addAttribute("logineduser",user);
        model.addAttribute("selectedShop",shop);
        var result=exchange(user,shop,"campaigns.continuous-editor.open",params);
        if(result.containsKey("kind")){
            model.addAttribute("editorError",result.getString("message"));
        }else{
            if(!campaignId.isEmpty()&&(result.getJSONObject("current")==null
                    ||!campaignId.equals(result.getJSONObject("current").getString("campaignId"))))
                throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            var ticket=new Ticket(actor(user),shop,campaignId,UUID.randomUUID().toString(),UUID.randomUUID().toString(),
                    System.currentTimeMillis()+1800000);
            session.setAttribute(TOKEN,ticket);
            model.addAttribute("editor",result);
            model.addAttribute("editorToken",ticket.csrf());
        }
        return "shared/continuous-editor";
    }

    @PostMapping(value={"/preview","/submit"},produces="application/json;charset=UTF-8")
    @ResponseBody
    public String apply(@RequestParam String shop,@RequestParam String csrf,HttpSession session,HttpServletRequest req,
                        HttpServletResponse res){
        res.setHeader("Cache-Control","no-store");
        var user=user(session);
        if(!(session.getAttribute(TOKEN) instanceof Ticket t)||!t.csrf().equals(csrf)||!t.shop().equals(shop)
                ||!t.actor().equals(actor(user))||t.expiry()<System.currentTimeMillis())
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        boolean submit=req.getServletPath().endsWith("/submit")||req.getRequestURI().endsWith("/submit");
        var p=new JSONObject();
        p.put("campaignId",t.campaign());
        p.put("requestId",t.request());
        if(t.campaign().isEmpty()){
            var fields=new JSONObject();
            for(String field:req.getParameterMap().keySet())if(field.startsWith("variable."))
                fields.put(field.substring("variable.".length()),req.getParameter(field));
            if(!fields.isEmpty())p.put("campaignVariables",fields);
            if(req.getParameterValues("productSourceIds")!=null)p.put("productSourceIds",Arrays.asList(req.getParameterValues("productSourceIds")));
            p.put("discountSourceId",req.getParameter("discountSourceId"));
            for(String field:List.of("utmEnabled","utmSource","utmMedium","utmCampaign","utmContent"))
                if(req.getParameter(field)!=null)p.put(field,req.getParameter(field));
        }
        for(String k:List.of("applicationId","templateId","externalCampaignId","provider","name","hotRetentionDays","tagMode","relation","runId"))
            p.put(k,req.getParameter(k));
        for(String k:List.of("segmentIds","excludeSegmentIds","includeTags","excludeTags"))
            p.put(k,req.getParameterValues(k)==null?List.of():Arrays.asList(req.getParameterValues(k)));
        for(String k:List.of("confirmNotSubscribed","allCustomers"))p.put(k,"yes".equals(req.getParameter(k)));
        if(submit){
            if(!"yes".equals(req.getParameter("confirmed"))||req.getParameter("previewProof")==null)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
            p.put("previewProof",req.getParameter("previewProof"));
        }
        var reply=exchange(user,shop,"campaigns.continuous-editor."+(submit?"submit":"preview"),p);
        if(reply.containsKey("kind"))res.setStatus(reply.getIntValue("httpStatus"));
        return reply.toJSONString();
    }
}
