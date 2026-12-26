package com.yskj.shopify.web.controller;
import com.yskj.shopify.web.service.CustomStoreConnectionClient;import com.yskj.dao.dto.org.LoginedUser;import com.alibaba.fastjson.JSONObject;import javax.servlet.http.HttpSession;import org.springframework.stereotype.Controller;import org.springframework.ui.Model;import org.springframework.http.HttpStatus;import org.springframework.web.server.ResponseStatusException;import org.springframework.web.bind.annotation.*;import org.springframework.web.servlet.mvc.support.RedirectAttributes;import java.net.URLEncoder;import java.nio.charset.StandardCharsets;
@Controller public class CustomStoreConnectionController {
 private com.yskj.shopify.web.service.MerchantWebFacadeClient facade;
 @org.springframework.beans.factory.annotation.Autowired(required=false) public void setFacade(com.yskj.shopify.web.service.MerchantWebFacadeClient value){facade=value;}
 private final CustomStoreConnectionClient client;public CustomStoreConnectionController(CustomStoreConnectionClient client){this.client=client;}
 LoginedUser user(HttpSession session){var principal=session==null?null:session.getAttribute("logineduser");if(!(principal instanceof LoginedUser value)||value.getId()==null||value.getId().isBlank())throw new ResponseStatusException(HttpStatus.FORBIDDEN); return value;}
 JSONObject testable(LoginedUser user,String shop){var status=client.status(user,shop);if(!status.getBooleanValue("available"))throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);if(!status.getBooleanValue("featureEnabled"))throw new ResponseStatusException(HttpStatus.CONFLICT);if(!status.getBooleanValue("canTest"))throw new ResponseStatusException(HttpStatus.FORBIDDEN);return status;}
 String redirect(String shop){return "redirect:/stores?shop="+URLEncoder.encode(CustomStoreConnectionClient.shop(shop),StandardCharsets.UTF_8)+"#store-data-connection";}
 public String save(@RequestParam String shop,@RequestParam String apiBaseUrl,@RequestParam String sourceStoreId,@RequestParam String datasetEpoch,@RequestParam(defaultValue="") String apiToken,@RequestParam long expectedVersion,HttpSession session,RedirectAttributes flash){user(session);throw new ResponseStatusException(HttpStatus.FORBIDDEN,"连接配置仅由平台管理端维护");}
 public String probe(@RequestParam String shop,@RequestParam long expectedVersion,HttpSession session,RedirectAttributes flash){var u=user(session);testable(u,shop);try{var result=client.probe(u,shop,expectedVersion);if("VERIFIED".equals(result.getString("state")))flash.addFlashAttribute("successMessage","API鉴权与来源身份验证通过；数据签名与同步结果请查看本页状态。");else flash.addFlashAttribute("errorMessage","连接验证未通过，请核对连接状态和配置。");}catch(RuntimeException failure){flash.addFlashAttribute("errorMessage","连接验证未完成，请检查权限、配置及服务状态。");}return redirect(shop);}
 public String page(@RequestParam String shop,HttpSession session,Model model){user(session);return redirect(shop);}
 @GetMapping("/stores/custom-connection") public org.springframework.web.servlet.view.RedirectView pageRequest(@RequestParam String shop,HttpSession session){user(session);var target=new org.springframework.web.servlet.view.RedirectView(redirect(shop).substring("redirect:".length()),true);target.setExposeModelAttributes(false);return target;}
 @PostMapping("/stores/installed-transfer")
 public String transferRequest(@RequestParam String shop,@RequestParam String action,@RequestParam java.util.Map<String,String> fields,
                               @RequestParam(name="_connectionCsrf",required=false) String csrf,
                               HttpSession session,RedirectAttributes flash){
  var operator=user(session);
  checkCsrf(session,csrf);
  String local=CustomStoreConnectionClient.shop(shop);
  try{
   var result=client.transfer(operator,local,action,fields);
   if(result.containsKey("rejected"))flash.addFlashAttribute("errorMessage",result.getString("rejected"));
   else if("CHECK".equals(action)||"MERGE_CHECK".equals(action))flash.addFlashAttribute("transferCheck",result);
   else if("AUTHORIZE".equals(action)||"MERGE_AUTHORIZE".equals(action))flash.addFlashAttribute("transferGrant",result);
   else flash.addFlashAttribute("successMessage",switch(action){
    case "START","MERGE_START" -> "申请已登记，请按下方步骤继续核对。";
    case "PREVIEW","MERGE_PREVIEW" -> "已提交隔离预读取，请稍后刷新进度。";
    case "COMMIT" -> "网店已转入，原店额度已冻结。请核对首次同步和实时事件状态。";
    case "MERGE_COMMIT" -> "合并完成。请核对余额、历史活动、已暂停规则和网店同步状态。";
    case "APPROVE","MERGE_APPROVE" -> "已确认转出意愿，仍需来源网店授权和管理员最终确认。";
    default -> "转入申请已结束，未变更网店归属。";
   });
  }catch(RuntimeException failure){
   flash.addFlashAttribute("errorMessage","未能确认操作结果，请先刷新并核对申请状态。");
  }
  return "redirect:/stores?shop="+local+"#installed-transfer";
 }
 @PostMapping("/stores/market-invitation")
 public String marketInvitation(@RequestParam String shop,@RequestParam String action,
           @RequestParam String externalDomain,@RequestParam String binding,@RequestParam long expectedVersion,
           @RequestParam(name="_connectionCsrf",required=false) String csrf,HttpSession session,RedirectAttributes flash){
  var actor=user(session);
  checkCsrf(session,csrf);
  var local=CustomStoreConnectionClient.shop(shop);
  try{
   String value=client.marketInvite(actor,local,action,externalDomain,binding,expectedVersion);
   if(!value.isEmpty()){
    flash.addFlashAttribute("marketCode",value);
    flash.addFlashAttribute("marketCodeTarget",externalDomain);
   }else flash.addFlashAttribute("successMessage","接入邀请码已撤销。");
  }catch(RuntimeException unavailable){
   flash.addFlashAttribute("errorMessage","邀请码操作未完成，请刷新并核对接入状态和管理权限。");
  }
  return "redirect:/stores?shop="+local+"#market-invitation";
 }
 public static String csrf(HttpSession session){synchronized(session){Object value=session.getAttribute("customStoreConnectionCsrf");if(value instanceof String token)return token;String token=java.util.UUID.randomUUID().toString();session.setAttribute("customStoreConnectionCsrf",token);return token;}}
 static void checkCsrf(HttpSession session,String token){Object expected=session==null?null:session.getAttribute("customStoreConnectionCsrf");if(!(expected instanceof String value)||token==null||!java.security.MessageDigest.isEqual(value.getBytes(StandardCharsets.UTF_8),token.getBytes(StandardCharsets.UTF_8)))throw new ResponseStatusException(HttpStatus.FORBIDDEN);}
 @PostMapping("/stores/custom-connection/save") public String saveRequest(@RequestParam String shop,@RequestParam String apiBaseUrl,@RequestParam String sourceStoreId,@RequestParam String datasetEpoch,@RequestParam(defaultValue="") String apiToken,@RequestParam long expectedVersion,@RequestParam(name="_connectionCsrf",required=false) String csrf,HttpSession session,RedirectAttributes flash){user(session);checkCsrf(session,csrf);return save(shop,apiBaseUrl,sourceStoreId,datasetEpoch,apiToken,expectedVersion,session,flash);}
 @PostMapping("/stores/custom-connection/test") public String probeRequest(@RequestParam String shop,@RequestParam long expectedVersion,@RequestParam(name="_connectionCsrf",required=false) String csrf,HttpSession session,RedirectAttributes flash){user(session);checkCsrf(session,csrf);return probe(shop,expectedVersion,session,flash);}
 @PostMapping("/stores/custom-connection/source") public String sourceRequest(@RequestParam String shop,@RequestParam String sourceType,@RequestParam String connectorKey,@RequestParam long expectedVersion,@RequestParam(name="_connectionCsrf",required=false) String csrf,HttpSession session,RedirectAttributes flash){user(session);checkCsrf(session,csrf);throw new ResponseStatusException(HttpStatus.FORBIDDEN,"连接配置仅由平台管理端维护");}
 @PostMapping("/stores/custom-connection/sync-incremental")
 public String startIncrementalSync(@RequestParam String shop,@RequestParam long expectedVersion,
        @RequestParam String expectedBatchId,@RequestParam(name="_connectionCsrf",required=false) String csrf,
        HttpSession session,RedirectAttributes flash){
  var principal=user(session);
  checkCsrf(session,csrf);
  String target="redirect:/stores?shop="+URLEncoder.encode(CustomStoreConnectionClient.shop(shop),StandardCharsets.UTF_8);
  try {
   client.startIncrementalSync(principal,shop,expectedVersion,expectedBatchId);
   flash.addFlashAttribute("successMessage","增量同步已受理，商品、客户和订单的处理进度可在本页查看。");
  } catch(SecurityException denied){
   throw new ResponseStatusException(HttpStatus.FORBIDDEN,denied.getMessage());
  } catch(IllegalArgumentException | IllegalStateException rejected){
   flash.addFlashAttribute("errorMessage",rejected.getMessage());
  }
  return target;
 }
}
