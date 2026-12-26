package com.yskj.shopify.web.service;
import com.alibaba.fastjson.JSONObject;import com.yskj.core.annotation.HkInject;import com.yskj.core.annotation.HkInjectService;import com.yskj.dao.dto.org.LoginedUser;import com.yskj.shopify.contract.connection.ICustomStoreConnectionService;import org.springframework.stereotype.Service;import java.util.*;
@HkInject @Service public class CustomStoreConnectionClient {
 @HkInjectService(ServiceName="shopifymarketingmerchant",ServicePackage="com.yskj.shopify.online.CustomStoreConnectionServiceImpl") private ICustomStoreConnectionService remote;
 public CustomStoreConnectionClient(){} public CustomStoreConnectionClient(ICustomStoreConnectionService remote){this.remote=remote;}
 public static String shop(String input){if(input==null)throw new IllegalArgumentException("店铺无效");String value=input.trim().toLowerCase(Locale.ROOT);if(value.length()>253||!value.matches("[a-z0-9]+(?:[a-z0-9.-]*[a-z0-9])?\\.[a-z0-9-]+")||value.contains(".."))throw new IllegalArgumentException("店铺域名无效");return value;}
 JSONObject request(LoginedUser user,String shop,JSONObject payload){if(user==null||user.getId()==null||user.getId().isBlank())throw new IllegalArgumentException("需要登录");var principal=new JSONObject();principal.put("id",user.getId());principal.put("domainid",user.getDomainid());principal.put("applicationid",user.getApplicationid());principal.put("aclNameList",user.getAclNameList());var r=new JSONObject();r.put("schemaVersion",1);r.put("surface","MERCHANT");r.put("user",principal);r.put("shopDomain",shop(shop));if(payload!=null)r.put("payload",payload);return r;}
 public JSONObject status(LoginedUser user,String shop){var r=request(user,shop,null);try{return view(remote.getConnection(r),r.getString("shopDomain"));}catch(RuntimeException unavailable){return unavailable(r.getString("shopDomain"));}}
 public JSONObject save(LoginedUser user,String shop,String url,String source,String epoch,String token,long version){request(user,shop,null);throw new IllegalStateException("连接配置仅由平台管理端维护");}
 public JSONObject probe(LoginedUser user,String shop,long version){var p=new JSONObject();p.put("expectedVersion",version);var r=request(user,shop,p);return command(()->remote.testConnection(r),r.getString("shopDomain"),false,version);}
 JSONObject command(java.util.function.Supplier<JSONObject> call,String shop,boolean saving,long expected){try{var raw=call.get();if(raw==null||raw.containsKey("errorCode")||Boolean.FALSE.equals(raw.get("success")))throw new IllegalStateException();var result=view(raw,shop);String state=result.getString("state");boolean valid=result.getBooleanValue("available")&&result.getBooleanValue("featureEnabled")&&result.getLongValue("version")==expected+(saving?1:0)&&(saving?result.getBooleanValue("configured")&&"PENDING_VERIFICATION".equals(state):Set.of("VERIFIED","FAILED").contains(state));if(!valid)throw new IllegalStateException();return result;}catch(RuntimeException unavailable){throw new IllegalStateException("连接操作未完成，请检查权限、配置版本或服务状态");}}
 public static JSONObject unavailable(String shop){var v=new JSONObject();v.put("available",false);v.put("featureEnabled",false);v.put("canConfigure",false);v.put("canTest",false);v.put("shopDomain",shop);v.put("state","UNAVAILABLE");v.put("signatureState","NOT_VERIFIED");v.put("syncEnabled",false);return v;}
 static JSONObject view(JSONObject raw,String shop){if(raw==null||raw.containsKey("errorCode")||!"1".equals(String.valueOf(raw.get("schemaVersion")))||!shop.equals(raw.getString("shopDomain"))||!"CUSTOM".equals(raw.getString("provider"))||!"AUW_V2".equals(raw.getString("connectorType"))||!Set.of("DISABLED","NOT_CONFIGURED","PENDING_VERIFICATION","VERIFIED","FAILED").contains(raw.getString("state")))return unavailable(shop);var v=new JSONObject();v.put("available",true);v.put("shopDomain",shop);for(String key:List.of("state","apiBaseUrl","lastCheckedAt","lastErrorCode")){Object value=raw.get(key);if(value instanceof String text&&text.length()<=2048)v.put(key,text);}for(String key:List.of("featureEnabled","configured"))v.put(key,Boolean.TRUE.equals(raw.get(key)));v.put("canConfigure",false);v.put("canTest",(raw.containsKey("canTest")?Boolean.TRUE.equals(raw.get("canTest")):Boolean.TRUE.equals(raw.get("canConfigure")))&&v.getBooleanValue("configured")&&v.getBooleanValue("featureEnabled"));Object version=raw.get("version");v.put("version",version instanceof Number?((Number)version).longValue():0);v.put("signatureState","NOT_VERIFIED");v.put("syncEnabled",false);v.put("environment","TEST");v.put("effectPolicy","SUPPRESS");return v;}

 public JSONObject sourceProfile(LoginedUser user,String shop){var r=request(user,shop,null);try{return profileView(remote.getSourceProfile(r),r.getString("shopDomain"));}catch(RuntimeException failure){return profileUnavailable(r.getString("shopDomain"));}}
 public JSONObject saveSourceProfile(LoginedUser user,String shop,String sourceType,String connectorKey,long expectedVersion){request(user,shop,null);throw new IllegalStateException("连接配置仅由平台管理端维护");}
 static boolean validPair(String source,String connector){return "SHOPIFY".equals(source)&&"SHOPIFY_NATIVE".equals(connector)||"SHOPLINE".equals(source)&&"SHOPLINE_PENDING".equals(connector)||"CUSTOM".equals(source)&&Set.of("NONE","AUW_V2").contains(connector==null?"":connector);}
 public static JSONObject profileUnavailable(String shop){var v=new JSONObject();v.put("available",false);v.put("shopDomain",shop);v.put("sourceType","UNKNOWN");v.put("sourceLabel","来源待确认");v.put("connectorKey","NONE");v.put("connectorLabel","连接信息暂不可用");v.put("connectorStatus","UNAVAILABLE");v.put("profileVersion",0);v.put("selectionAvailable",false);v.put("canSelect",false);return v;}
 private static void transferView(JSONObject raw,JSONObject view){
  if(!(raw.get("storeTransfer") instanceof Map<?,?> item))return;
  var safe=new JSONObject();
  for(String field:List.of("state","source","target","platform","id","mode","version","grantVersion","owners",
          "gift","sourceSide","ready","fresh","stalled","products","customers","orders","matched_customers","duplicate_orders","conflicts")){
   Object v=item.get(field);
   if(v instanceof Number || v instanceof Boolean || v instanceof String s && s.length()<=255)safe.put(field,v);
  }
  safe.put("mergeEnabled",Boolean.TRUE.equals(item.get("mergeEnabled")));
  safe.put("full",Boolean.TRUE.equals(item.get("full")));
  if(safe.getBooleanValue("full"))mergeSummary(item,safe);
  if(safe.get("state") instanceof String)view.put("storeTransfer",safe);
 }

 private static void mergeSummary(Map<?,?> input,JSONObject view){
  if(!(input.get("summary") instanceof Map<?,?> values))throw new IllegalStateException();
  var summary=new JSONObject();
  for(String key:List.of("balance","consumed","customers","products","orders","overlap","campaigns","jobs","tags","templates","groups","rules","paused","renamed","rows")){
   if(!(values.get(key) instanceof Number value) || value.longValue()<0)throw new IllegalStateException();
   summary.put(key,value.longValue());
  }
  view.put("summary",summary);
 }
 public JSONObject transfer(LoginedUser user,String shop,String action,Map<String,String> fields){
  if(!Set.of("APPROVE","DECLINE","MERGE_APPROVE").contains(action))throw new IllegalArgumentException();
  var p=new JSONObject();p.put("transferAction",action);
  for(String field:List.of("sourceShop","targetShop","confirmSource","confirmTarget","review","transferId")){
   String value=fields.get(field);
   if(value!=null && value.length()<=255)p.put(field,value.trim());
  }
  p.put("expectedVersion",Long.parseLong(fields.getOrDefault("expectedVersion","0")));
  p.put("grantVersion",Long.parseLong(fields.getOrDefault("grantVersion","0")));
  p.put("acknowledged","yes".equals(fields.get("acknowledged")));
  var result=remote.saveSourceProfile(request(user,shop,p));
  if(result!=null && result.get("transferRejected") instanceof String message && message.length()<=160){
   var error=new JSONObject();error.put("rejected",message);return error;
  }
  if(result==null || !action.equals(result.get("result")) || !shop.equals(result.get("source"))
          || !shop(fields.get("sourceShop")).equals(result.get("source")))throw new IllegalStateException();
  var safe=new JSONObject();
  safe.put("source",result.getString("source"));safe.put("target",result.getString("target"));
  if("CHECK".equals(action)){
   if(result.getString("review")==null || !result.getString("review").matches("[a-f0-9]{64}"))throw new IllegalStateException();
   safe.put("review",result.getString("review"));safe.put("gift",result.getLongValue("gift"));
   safe.put("owners",result.getIntValue("owners"));safe.put("mode",result.getString("mode"));
  }
  if("AUTHORIZE".equals(action)){
   var uri=java.net.URI.create(result.getString("authorizationUrl"));
   if(!"https".equals(uri.getScheme()) || uri.getUserInfo()!=null || uri.getPort()!=-1 ||
           !safe.getString("source").equals(uri.getHost()) ||
           !Set.of("/admin/oauth/authorize","/admin/oauth-web/").contains(uri.getPath()))throw new IllegalArgumentException();
   safe.put("url",uri.toASCIIString());
  }
  return safe;
 }
 public String marketInvite(LoginedUser user,String shop,String action,String external,String binding,long version) {
  if (!java.util.Set.of("ISSUE","REVOKE").contains(action)) throw new IllegalArgumentException();
  var payload=new JSONObject();
  payload.put("marketInvitation",action);
  payload.put("externalDomain",external);
  payload.put("binding",binding);
  payload.put("expectedVersion",version);
  var result=remote.saveSourceProfile(request(user,shop,payload));
  if(result==null || !action.equals(result.get("result")) || !shop.equals(result.get("shopDomain"))
          || !external.equals(result.get("externalDomain"))) throw new IllegalStateException();
  if("REVOKE".equals(action))return "";
  String code=result.getString("code");
  if(code==null || !code.matches("[a-f0-9]{32}"))throw new IllegalStateException();
  return code;
 }
 private static void marketInviteView(JSONObject raw,JSONObject view) {
  if(!(raw.get("marketInvitation") instanceof Map<?,?> data)
          || !(data.get("platform") instanceof String platform) || !Set.of("SHOPIFY","SHOPLINE").contains(platform)
          || !(data.get("binding") instanceof String binding) || !binding.matches("primary|[a-f0-9]{32}")
          || !(data.get("externalDomain") instanceof String external) || !external.matches("[a-z0-9][a-z0-9-]{0,62}[.]my"+platform.toLowerCase(java.util.Locale.ROOT)+"[.]com")
          || !(data.get("version") instanceof Number version) || version.longValue()<0) return;
  var item=new JSONObject();
  item.put("platform",platform);item.put("binding",binding);item.put("externalDomain",external);item.put("version",version.longValue());
  view.put("marketInvitation",item);
 }
 static JSONObject profileView(JSONObject raw,String shop){
  if(raw==null||raw.containsKey("errorCode")||Boolean.FALSE.equals(raw.get("success"))||!Integer.valueOf(1).equals(raw.get("schemaVersion"))||!shop.equals(raw.getString("shopDomain"))||!validPair(raw.getString("sourceType"),raw.getString("connectorKey")))return profileUnavailable(shop);
  Object version=raw.get("profileVersion");if(!(version instanceof Number n)||n.longValue()<0||n.longValue()==Long.MAX_VALUE||n.doubleValue()!=n.longValue())return profileUnavailable(shop);
  String source=raw.getString("sourceType"),connector=raw.getString("connectorKey");String status="NONE".equals(connector)?"UNSELECTED":"SHOPLINE_PENDING".equals(connector)?"PLANNED":"READY";
  if(!status.equals(raw.getString("connectorStatus")))return profileUnavailable(shop);
  for(String field:List.of("selectionAvailable","canSelect","legacy"))if(!(raw.get(field) instanceof Boolean))return profileUnavailable(shop);
  var v=new JSONObject();v.put("available",true);v.put("shopDomain",shop);v.put("sourceType",source);v.put("connectorKey",connector);v.put("sourceLabel",Map.of("SHOPIFY","Shopify","SHOPLINE","SHOPLINE","CUSTOM","自建站").get(source));v.put("connectorLabel",Map.of("SHOPIFY_NATIVE","Shopify 原生连接","SHOPLINE_PENDING","SHOPLINE 连接器","NONE","未选择连接器","AUW_V2","AUW v2").get(connector));v.put("connectorStatus",status);v.put("profileVersion",n.longValue());v.put("selectionAvailable",raw.getBooleanValue("selectionAvailable"));v.put("canSelect",false);v.put("legacy",raw.getBooleanValue("legacy"));v.put("bindingRequired",Boolean.TRUE.equals(raw.get("bindingRequired")));
  marketInviteView(raw,v);transferView(raw,v);return v;
 }
 /** Merchant sessions may submit only the incremental action. */
 public void startIncrementalSync(LoginedUser user,String shop,long version,String batchId){
  if(version<1 || !canonicalUuid(batchId))throw new IllegalArgumentException("同步状态已变化，请刷新页面后重试。");
  var payload=new JSONObject();
  payload.put("action","INCREMENTAL");
  payload.put("expectedVersion",version);
  payload.put("expectedBatchId",batchId);
  var request=request(user,shop,payload);
  JSONObject raw;
  try { raw=remote.commandSync(request); }
  catch(RuntimeException unavailable){throw new IllegalStateException("同步服务暂不可用，请刷新进度后重试。");}
  if(raw!=null && Boolean.FALSE.equals(raw.get("success"))){
   String code=raw.getString("errorCode");
   if("CUSTOM_SYNC_BATCH_CHANGED".equals(code)||"CUSTOM_SYNC_BATCH_ACTIVE".equals(code))
    throw new IllegalStateException("同步进度刚刚更新，请查看当前批次后再试。");
   if("CUSTOM_PERMISSION_DENIED".equals(code))throw new SecurityException("当前账号没有该店铺的同步权限。");
  }
  var result=syncView(raw,request.getString("shopDomain"));
  String newBatch=result.getString("batchId");
  if(!result.getBooleanValue("available") || result.getLongValue("configVersion")!=version
     || !"INCREMENTAL".equals(result.getString("mode")) || !canonicalUuid(newBatch) || batchId.equals(newBatch))
   throw new IllegalStateException("未确认增量任务已受理，请查看当前同步进度。");
 }
 public JSONObject syncStatus(LoginedUser user,String shop){var r=request(user,shop,null);try{return syncView(remote.getSyncStatus(r),r.getString("shopDomain"));}catch(RuntimeException unavailable){return unavailableSync(r.getString("shopDomain"));}}
 private static boolean canonicalUuid(String s){try{return s!=null&&UUID.fromString(s).toString().equals(s);}catch(RuntimeException invalid){return false;}}
 public static JSONObject unavailableSync(String shop){var v=new JSONObject();v.put("available",false);v.put("shopDomain",shop);v.put("featureEnabled",false);v.put("canManage",false);v.put("configVersion",0L);v.put("signatureState","NOT_VERIFIED");v.put("syncState","NOT_VERIFIED");v.put("resources",new com.alibaba.fastjson.JSONArray());v.put("environment","TEST");v.put("effectPolicy","SUPPRESS");return v;}
 static JSONObject syncView(JSONObject raw,String shop){
  try{
   if(raw==null||raw.containsKey("errorCode")||Boolean.FALSE.equals(raw.get("success"))||!Integer.valueOf(1).equals(raw.get("schemaVersion"))||!shop.equals(raw.getString("shopDomain"))||!Boolean.TRUE.equals(raw.get("available")))return unavailableSync(shop);
   for(String field:List.of("featureEnabled","canManage"))if(!(raw.get(field) instanceof Boolean))return unavailableSync(shop);
   String signature=raw.getString("signatureState"),state=raw.getString("syncState");
   if(signature==null||!Set.of("NOT_VERIFIED","VERIFIED","STALE").contains(signature)||state==null||!Set.of("NOT_VERIFIED","IDLE","ACTIVE","PAUSED","FAILED","DEGRADED","CANCELLED","COMPLETED").contains(state))return unavailableSync(shop);
   long version=syncCount(raw.get("configVersion"));if(version==Long.MAX_VALUE)return unavailableSync(shop);
   if(raw.containsKey("environment")&&!"TEST".equals(raw.getString("environment"))||raw.containsKey("effectPolicy")&&!"SUPPRESS".equals(raw.getString("effectPolicy")))return unavailableSync(shop);
   var v=new JSONObject();v.put("available",true);v.put("shopDomain",shop);v.put("configVersion",version);v.put("featureEnabled",raw.getBooleanValue("featureEnabled"));v.put("canManage",false);v.put("signatureState",signature);v.put("syncState",state);v.put("environment","TEST");v.put("effectPolicy","SUPPRESS");
   String batch=raw.getString("batchId");if(batch!=null&&!batch.isEmpty()){if(!canonicalUuid(batch))return unavailableSync(shop);v.put("batchId",batch);}
   v.put("canStartIncremental",Boolean.TRUE.equals(raw.get("canStartIncremental"))
           && "VERIFIED".equals(signature) && "COMPLETED".equals(state)
           && raw.getBooleanValue("featureEnabled") && canonicalUuid(batch));
   String mode=raw.getString("mode");if(mode!=null){if(!Set.of("FULL","INCREMENTAL").contains(mode))return unavailableSync(shop);v.put("mode",mode);}
   for(String field:List.of("lastCompletedAt","nextAttemptAt")){Object value=raw.get(field);if(value!=null){if(!(value instanceof String s)||s.length()>64)return unavailableSync(shop);v.put(field,java.time.Instant.parse(s).toString());}}
   safeSyncCode(raw,v,"lastErrorCode");
   if(!(raw.get("resources") instanceof com.alibaba.fastjson.JSONArray rows)||rows.size()>3)return unavailableSync(shop);
   var resources=new com.alibaba.fastjson.JSONArray();var seen=new HashSet<String>();
   for(Object item:rows){if(!(item instanceof JSONObject row))return unavailableSync(shop);String resource=row.getString("resource"),status=row.getString("status"),phase=row.getString("phase");if(resource==null||!Set.of("CUSTOMER","PRODUCT","ORDER").contains(resource)||!seen.add(resource)||status==null||!Set.of("PENDING","WAITING","QUEUED","IDLE","ACTIVE","PAUSED","FAILED","DEGRADED","CANCELLED","COMPLETED","READY").contains(status)||phase!=null&&!Set.of("BASELINE","FEED","DONE","DETAIL","WAITING","QUEUED").contains(phase))return unavailableSync(shop);
    var target=new JSONObject();target.put("resource",resource);target.put("resourceLabel",Map.of("CUSTOMER","客户","PRODUCT","商品","ORDER","订单").get(resource));target.put("status",status);target.put("phase",phase);
    String runId=row.getString("runId");if(runId!=null){if(!canonicalUuid(runId))return unavailableSync(shop);target.put("runId",runId);}
    for(String field:List.of("receivedPages","appliedPages","receivedRecords","appliedRecords"))target.put(field,syncCount(row.get(field)));
    if(target.getLongValue("appliedPages")>target.getLongValue("receivedPages")||target.getLongValue("appliedRecords")>target.getLongValue("receivedRecords"))return unavailableSync(shop);
    safeSyncCode(row,target,"errorCode");resources.add(target);
   }
   v.put("resources",resources);return v;
  }catch(RuntimeException malformed){return unavailableSync(shop);}
 }
 private static long syncCount(Object value){if(!(value instanceof Number n)||n.longValue()<0||n.doubleValue()!=n.longValue())throw new IllegalArgumentException();return n.longValue();}
 private static void safeSyncCode(JSONObject raw,JSONObject target,String key){Object value=raw.get(key);if(value==null)return;if(!(value instanceof String s)||!s.matches("[A-Z][A-Z0-9_]{0,63}"))throw new IllegalArgumentException();target.put(key,value);}

 public JSONObject automationStatus(LoginedUser user,String shop){var r=request(user,shop,null);try{return automationView(remote.getAutomationStatus(r),r.getString("shopDomain"));}catch(RuntimeException unavailable){return unavailableAutomation(r.getString("shopDomain"));}}
 public JSONObject identityStatus(LoginedUser user,String shop){var p=new JSONObject();p.put("size",20);p.put("q","");var r=request(user,shop,p);try{var raw=remote.getImportedIdentityCandidates(r);if(!t15Base(raw,r.getString("shopDomain"))||!(raw.get("candidates") instanceof com.alibaba.fastjson.JSONArray rows)||rows.size()>20)return unavailableIdentities(r.getString("shopDomain"));int linked=0;for(Object item:rows){if(!(item instanceof JSONObject row)||!(row.get("linked") instanceof Boolean))return unavailableIdentities(r.getString("shopDomain"));if(row.getBooleanValue("linked"))linked++;}var v=unavailableIdentities(r.getString("shopDomain"));v.remove("candidates");v.put("available",true);v.put("featureEnabled",raw.getBooleanValue("featureEnabled"));v.put("configVersion",syncCount(raw.get("configVersion")));v.put("linkedOnPage",linked);v.put("candidateCount",rows.size());return v;}catch(RuntimeException unavailable){return unavailableIdentities(r.getString("shopDomain"));}}

 public static JSONObject unavailableAutomation(String shop){var v=new JSONObject();v.put("available",false);v.put("shopDomain",shop);v.put("featureEnabled",false);v.put("canManage",false);v.put("configVersion",0L);v.put("automationVersion",0L);v.put("pollEnabled",false);v.put("callbackEnabled",false);v.put("pollIntervalSeconds",300);v.put("baselineReady",false);v.put("awaitingBaseline",false);v.put("hasPendingCallback",false);v.put("environment","TEST");v.put("effectPolicy","SUPPRESS");return v;}
 static boolean t15Base(JSONObject raw,String shop){return raw!=null&&!raw.containsKey("errorCode")&&!Boolean.FALSE.equals(raw.get("success"))&&Integer.valueOf(1).equals(raw.get("schemaVersion"))&&shop.equals(raw.getString("shopDomain"))&&Boolean.TRUE.equals(raw.get("available"))&&raw.get("featureEnabled") instanceof Boolean&&raw.get("canManage") instanceof Boolean&&"TEST".equals(raw.getString("environment"))&&"SUPPRESS".equals(raw.getString("effectPolicy"));}
 static JSONObject automationView(JSONObject raw,String shop){
  try{
   if(!t15Base(raw,shop))return unavailableAutomation(shop);
   for(String key:List.of("pollEnabled","callbackEnabled","baselineReady","awaitingBaseline","hasPendingCallback"))if(!(raw.get(key) instanceof Boolean))return unavailableAutomation(shop);
   var v=unavailableAutomation(shop);v.put("available",true);v.put("featureEnabled",raw.getBooleanValue("featureEnabled"));v.put("canManage",false);
   for(String key:List.of("configVersion","automationVersion")){long version=syncCount(raw.get(key));if(version==Long.MAX_VALUE)return unavailableAutomation(shop);v.put(key,version);}
   long interval=syncCount(raw.get("pollIntervalSeconds"));if(interval<60||interval>86400)return unavailableAutomation(shop);v.put("pollIntervalSeconds",interval);
   for(String key:List.of("pollEnabled","callbackEnabled","baselineReady","awaitingBaseline","hasPendingCallback"))v.put(key,raw.getBooleanValue(key));
   if(raw.getBooleanValue("baselineReady")&&raw.getBooleanValue("awaitingBaseline"))return unavailableAutomation(shop);
   for(String key:List.of("nextPollAt","lastAttemptAt","lastSuccessAt")){Object value=raw.get(key);if(value!=null){if(!(value instanceof String text)||text.length()>64)return unavailableAutomation(shop);v.put(key,java.time.Instant.parse(text).toString());}}
   safeSyncCode(raw,v,"lastErrorCode");
   Object callback=raw.get("callbackUrl");if(callback!=null){if(!(callback instanceof String url)||url.length()>2048||url.chars().anyMatch(c->c<=32||c==127))return unavailableAutomation(shop);if(!url.isEmpty()){var uri=java.net.URI.create(url);if(!"https".equalsIgnoreCase(uri.getScheme())||uri.getHost()==null||uri.getRawUserInfo()!=null||uri.getRawQuery()!=null||uri.getRawFragment()!=null||uri.getPort()==0||uri.getPort()>65535)return unavailableAutomation(shop);/* Callback endpoint is managed only by the platform admin. */}}
   return v;
  }catch(RuntimeException malformed){return unavailableAutomation(shop);}
 }
 public static JSONObject unavailableIdentities(String shop){var v=new JSONObject();v.put("available",false);v.put("shopDomain",shop);v.put("featureEnabled",false);v.put("canManage",false);v.put("configVersion",0L);v.put("candidates",new com.alibaba.fastjson.JSONArray());v.put("environment","TEST");v.put("effectPolicy","SUPPRESS");return v;}
 private static String identityId(Object value,int maximum){if(!(value instanceof String s)||s.isBlank()||s.length()>maximum||!s.equals(s.strip())||s.chars().anyMatch(c->c<32||c==127))throw new IllegalArgumentException("客户标识无效");return s;}
 private static void identityText(JSONObject row,JSONObject target,String key,int maximum){Object value=row.get(key);if(value==null)return;if(!(value instanceof String s)||s.length()>maximum||s.chars().anyMatch(c->c<32||c==127))throw new IllegalArgumentException();target.put(key,s);}
}
