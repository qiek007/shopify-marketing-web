package com.yskj.shopify.web.controller;

import com.alibaba.fastjson.JSONObject;
import com.yskj.dao.dto.org.LoginedUser;
import com.yskj.shopify.contract.web.MerchantWebProtocol;
import com.yskj.shopify.web.security.PlatformUserContext;
import com.yskj.shopify.web.service.MerchantWebFacadeClient;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import javax.servlet.http.HttpSession;
import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

@Controller
@ConditionalOnProperty(name="shopify.continuous.live.enabled",havingValue="true")
@RequestMapping({"/campaigns/continuous-test","/mobile/campaigns/continuous-test"})
public class ContinuousLiveTestController {
    private static final String TOKEN=ContinuousLiveTestController.class.getName()+".form";
    private record Ticket(String actor,String shop,String run,String csrf,String requestId,String template,String provider) implements Serializable {}
    private final MerchantWebFacadeClient client;

    public ContinuousLiveTestController(MerchantWebFacadeClient client){this.client=client;}

    private JSONObject exchange(LoginedUser user,String shop,String action,JSONObject params){
        String operation="campaigns.continuous-test."+action;
        var response=MerchantWebProtocol.validateResponse(client.exchange(operation,user,shop,params,null));
        if(MerchantWebProtocol.ERROR.equals(response.getString("kind"))){
            int code=response.getIntValue("httpStatus");
            var status=HttpStatus.resolve(code);
            throw new ResponseStatusException(status==null?HttpStatus.BAD_GATEWAY:status,publicReason(response));
        }
        JSONObject data=response.getJSONObject("body");
        if(!MerchantWebProtocol.JSON.equals(response.getString("kind")) || data==null || !shop.equals(data.getString("shop")))
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"无法核对当前店铺的测试结果，请先查看持续发送记录。");
        return data;
    }

    private static String publicReason(JSONObject response){
        String code=Objects.toString(response.getString("code"),"");
        if("LIVE_REJECTED".equals(code))return response.getString("message");
        return switch(code){
            case "RUN_CLOSED","ACCEPT_UNTIL" -> "本次运行已经停止接收，请刷新查看结果。";
            case "CAPACITY","ARCHIVE_CAPACITY","RUN_CAPACITY" -> "当前可用容量不足，请稍后再试。";
            case "LIMIT_REACHED","GRANT_LIMIT","ROUND_LIMIT","RUN_LIMIT" -> "已达到原授权上限，请核对运行记录。";
            case "CONFIG_CHANGED","ROUTE_CHANGED","TEMPLATE_CHANGED" -> "模板或发送通道已变更，请重新核对。";
            case "NO_NEW_RECIPIENTS" -> "该地址已在本次运行中提交，不会重复发送。";
            case "INVALID_CUSTOMER","INVALID_REQUEST" -> "请核对测试邮箱、模板和发送资格。";
            case "MODE_UNSUPPORTED","ACCOUNT_HELD" -> "当前店铺的额度状态不支持测试，请联系管理员。";
            case "RELEASE_NOT_READY","INCOMPATIBLE_WRITER","PROTOCOL_DOWNGRADE" -> "发送节点尚未就绪，请联系管理员。";
            default -> switch(response.getIntValue("httpStatus")){
                case 401,403 -> "当前账号无权执行此店铺的持续发送测试。";
                case 404 -> "未找到运行记录，或中心尚未启用持续发送测试。";
                default -> "暂时无法确认结果，请先核对持续发送记录，避免重复提交。";
            };
        };
    }

    private static String base(HttpServletRequest req){
        return req.getRequestURI().startsWith(req.getContextPath()+"/mobile/")?"/mobile/campaigns":"/campaigns";
    }
    private static LoginedUser user(HttpSession session){
        return PlatformUserContext.current(session).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }
    private static String actor(LoginedUser user){return user.getDomainid()+":"+user.getId();}
    private static String uuid(){return UUID.randomUUID().toString();}
    private static String run(String value){return value==null||value.isBlank()?null:value;}

    @GetMapping
    public String page(@RequestParam String shop,@RequestParam(required=false) String runId,HttpSession session,
                       HttpServletRequest req,HttpServletResponse res,Model model){
        res.setHeader("Cache-Control","no-store");
        var user=user(session);
        model.addAttribute("campaignBase",base(req));
        model.addAttribute("selectedShop",shop);
        try{
            var params=new JSONObject();
            params.put("runId",run(runId));
            var result=exchange(user,shop,"page",params);
            String active=run(result.getString("runId"));
            if(run(runId)!=null&&!runId.equals(active))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"未找到测试运行。");
            var ticket=new Ticket(actor(user),shop,active,uuid(),uuid(),result.getString("templateId"),result.getString("provider"));
            synchronized(session){session.setAttribute(TOKEN,ticket);}
            model.addAttribute("liveTest",result);
            model.addAttribute("liveCsrf",ticket.csrf());
            model.addAttribute("liveKey",ticket.requestId());
        }catch(ResponseStatusException ex){
            res.setStatus(ex.getStatus().value());
            model.addAttribute("liveError",ex.getReason());
        }catch(RuntimeException unavailable){
            res.setStatus(503);
            model.addAttribute("liveError","营销中心未就绪，请稍后重新加载。");
        }
        return "shared/continuous-live-test";
    }

    @PostMapping("/control")
    public String control(@RequestParam String shop,@RequestParam String campaignId,@RequestParam String runId,
            @RequestParam String command,@RequestParam long until,@RequestParam String proof,@RequestParam String confirmed,
            HttpSession session,HttpServletRequest req,RedirectAttributes redirect){
        if(!"yes".equals(confirmed)||!java.util.Set.of("FINISH","CANCEL","RETRY_PAGES","RETRY_PREPARATION").contains(command))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        var params=target(campaignId,runId,until,proof);
        params.put("command",command);
        redirect.addAttribute("shop",shop);
        redirect.addAttribute("campaignId",campaignId);
        try{
            var result=exchange(user(session),shop,"control",params);
            redirect.addFlashAttribute("continuousNotice",command.startsWith("RETRY_")?"已恢复 "+result.getIntValue("resumed")+" 项，请刷新查看进度。":
                    result.getBooleanValue("replayed")?"本轮已停止接收，请查看当前状态。":
                    "CANCEL".equals(command)?"已提交取消，未发送部分将按实际提交结果释放额度。":"已结束本轮接收，已接收的任务会继续处理。");
        }catch(ResponseStatusException e){
            redirect.addFlashAttribute("continuousNotice","操作未确认，请刷新后核对运行状态和操作权限。");
        }
        return "redirect:"+base(req)+"/detail";
    }

    private static JSONObject target(String campaign,String run,long until,String proof){
        var p=new JSONObject();
        p.put("campaignId",campaign);p.put("runId",run);p.put("until",until);p.put("proof",proof);
        return p;
    }

    @PostMapping("/export")
    public void export(@RequestParam String shop,@RequestParam String campaignId,@RequestParam String runId,
            @RequestParam long until,@RequestParam String proof,@RequestParam java.util.Map<String,String> query,
            HttpSession session,javax.servlet.http.HttpServletResponse response)throws java.io.IOException{
        var actor=user(session);
        var params=target(campaignId,runId,until,proof);
        for(String field:java.util.List.of("memberEmail","memberState","jobId","externalBatchId"))
            if(query.containsKey(field))params.put(field,query.get(field));
        params.put("memberPage",1);
        var result=exchange(actor,shop,"export",params);
        response.setContentType("text/csv;charset=UTF-8");
        response.setHeader("Cache-Control","private, no-store");
        response.setHeader("Content-Disposition","attachment; filename=continuous-recipients.csv");
        var out=response.getWriter();
        out.print("\uFEFF姓名,邮箱,客户编号,外部批次,批次行号,任务编号,通道,受理时间,开始执行,状态,原因,送达,送达时间,首次打开,首次点击,已核销\r\n");
        int page=1;
        while(true){
            var items=result.getJSONArray("rows");
            for(int i=0;i<items.size();i++){
                var item=items.getJSONObject(i);
                var fields=new java.util.StringJoiner(",");
                for(String field:java.util.List.of("name","email","customerId","batch","line","job","provider","received","started",
                        "state","reason","delivered","deliveryTime","opened","clicked","paid")){
                    String value=Objects.toString(item.getString(field),"");
                    if(java.util.Set.of("received","started","deliveryTime","opened","clicked").contains(field)&&!value.isBlank())
                        value=java.time.Instant.parse(value).atZone(java.time.ZoneId.of("Asia/Shanghai"))
                                .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
                    fields.add(csvField(value));
                }
                out.print(fields+"\r\n");
            }
            if(!result.getBooleanValue("more")||items.isEmpty()||out.checkError())break;
            params.put("memberPage",++page);
            result=exchange(actor,shop,"export",params);
        }
    }
    static String csvField(String value){
        String plain=value.replace('\r',' ').replace('\n',' ').replace('\t',' ');
        if(plain.stripLeading().matches("^[=+@-].*"))plain="'"+plain;
        return "\""+plain.replace("\"","\"\"")+"\"";
    }

    @PostMapping("/{action:submit|finish|authorize}")
    public String write(@PathVariable String action,@RequestParam String shop,@RequestParam(required=false) String runId,
                        @RequestParam(required=false) String templateId,@RequestParam(required=false) String email,
                        @RequestParam(required=false) String provider,@RequestParam(required=false) String applicationId,
                        @RequestParam(required=false) String confirmed,@RequestParam String requestId,@RequestParam String csrf,
                        HttpSession session,HttpServletRequest req,RedirectAttributes redirect){
        var user=user(session);
        String active=run(runId);
        synchronized(session){
            if(!(session.getAttribute(TOKEN) instanceof Ticket t) || !t.actor().equals(actor(user)) ||
                    !t.shop().equals(shop)||!Objects.equals(t.run(),active)||!t.requestId().equals(requestId)||!t.csrf().equals(csrf))
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,"页面已失效或提交过，请刷新核对发送记录。");
            session.removeAttribute(TOKEN);
            if(active!=null && ("authorize".equals(action)||"submit".equals(action) &&
                    (!Objects.equals(t.template(),templateId)||!Objects.equals(t.provider(),provider))))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"已创建的运行不允许更换模板或通道。");
        }
        redirect.addAttribute("shop",shop);
        var params=new JSONObject();
        params.put("requestId",requestId);params.put("runId",active);
        boolean approve="authorize".equals(action);
        if("submit".equals(action)||approve){
            if(!"yes".equals(confirmed)||templateId==null||templateId.isBlank()||provider==null||provider.isBlank()||
                    (approve ? applicationId==null||applicationId.isBlank() : email==null||email.isBlank())){
                redirect.addFlashAttribute("liveError",approve?"请确认应用、模板、通道及预审批范围。":"请确认模板、通道、测试邮箱及真实发送授权。");
                if(active!=null)redirect.addAttribute("runId",active);
                return "redirect:"+base(req)+"/continuous-test";
            }
            params.put("templateId",templateId);params.put("provider",provider);params.put("confirmed",confirmed);
            if(approve)params.put("applicationId",applicationId);
            else params.put("email",email.trim());
        }else if(active==null)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        try{
            var result=exchange(user,shop,action,params);
            if(approve){
                String externalId=run(result.getString("externalCampaignId"));
                String sizeField=result.containsKey("batchLimit")?"batchLimit":"limit";
                if(externalId==null||!templateId.equals(result.getString("templateId"))||
                        !provider.equals(result.getString("provider"))||!applicationId.equals(result.getString("applicationId"))||
                        result.getIntValue(sizeField)<1)
                    throw new IllegalStateException("Invalid authorization receipt");
                redirect.addFlashAttribute("liveGrant",java.util.Map.of("externalCampaignId",externalId,
                        "applicationId",applicationId,"provider",provider,"templateId",templateId,sizeField,result.getIntValue(sizeField)));
                return "redirect:"+base(req)+"/continuous-test";
            }
            var id=run(result.getString("runId"));
            if(id==null||active!=null&&!active.equals(id))throw new IllegalStateException("Missing run identity");
            active=id;
            redirect.addFlashAttribute("liveNotice",Objects.toString(result.getString("message"),
                    "submit".equals(action)?"已提交，请刷新核对处理进度。":"已提交结束请求，请核对剩余任务。"));
        }catch(ResponseStatusException ex){
            redirect.addFlashAttribute("liveError",ex.getReason());
        }catch(RuntimeException unavailable){
            redirect.addFlashAttribute("liveError",approve?"预审批结果尚未确认，请先核对授权，避免重复申请。":"结果尚未确认，请先查看持续发送记录，避免重复发送。");
        }
        if(active!=null)redirect.addAttribute("runId",active);
        return "redirect:"+base(req)+"/continuous-test";
    }
}
