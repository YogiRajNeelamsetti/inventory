package com.kirana.service;
import com.kirana.dto.PurchaseOrderDto;
import com.kirana.exception.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.*;
import java.time.*;
import java.util.*;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;

@Service
@RequiredArgsConstructor
public class ReorderService {
 private final JdbcTemplate jdbc;
 private final ObjectMapper json;
 private final PurchaseOrderService purchases;
 public static BigDecimal quantity(BigDecimal sold,BigDecimal stock,BigDecimal inbound,int days){
  return sold.multiply(BigDecimal.valueOf(days)).divide(BigDecimal.valueOf(30),8,RoundingMode.HALF_UP).subtract(stock).subtract(inbound).max(BigDecimal.ZERO).setScale(0,RoundingMode.CEILING);
 }
 private BigDecimal number(Object value){return value==null?BigDecimal.ZERO:new BigDecimal(value.toString());}
 @Transactional(readOnly=true)
 public List<Map<String,Object>> suggestions(Long tenant,int days){
  if(days<1||days>90)throw new ValidationException("Coverage must be between 1 and 90 days");
  var rows=jdbc.queryForList("""
   SELECT i.id,i.name,i.unit,i.current_stock,i.purchase_price,i.reorder_point,i.min_stock_threshold,i.created_at,
   COALESCE((SELECT SUM(si.quantity) FROM sale_items si JOIN sales s ON s.id=si.sale_id
    WHERE si.item_id=i.id AND s.retailer_id=? AND s.deleted_at IS NULL AND s.sale_date>=? AND s.sale_date<?),0) AS sold,
   COALESCE((SELECT SUM(pi.quantity) FROM purchase_order_items pi JOIN purchase_orders po ON po.id=pi.purchase_order_id
    WHERE pi.item_id=i.id AND po.retailer_id=? AND po.status='pending' AND po.deleted_at IS NULL),0) AS inbound
   FROM items i WHERE i.retailer_id=? AND i.deleted_at IS NULL AND i.is_active=true ORDER BY i.name,i.id
   """,tenant,LocalDate.now().minusDays(30).atStartOfDay(),LocalDate.now().atStartOfDay(),tenant,tenant);
  return rows.stream().map(row->{
   Map<String,Object> r=new LinkedHashMap<>();
   var stock=number(row.get("current_stock"));var inbound=number(row.get("inbound"));var sold=number(row.get("sold"));
   var threshold=number(row.get("reorder_point")).max(number(row.get("min_stock_threshold")));
   Object created=row.get("created_at");
   boolean history=created instanceof java.sql.Timestamp stamp && stamp.toLocalDateTime().isBefore(LocalDate.now().minusDays(30).atStartOfDay());
   BigDecimal suggested=history?quantity(sold,stock,inbound,days):threshold.subtract(stock).subtract(inbound).max(BigDecimal.ZERO).setScale(0,RoundingMode.CEILING);
   for(String k:List.of("id","name","unit","purchase_price"))r.put(k,row.get(k));
   r.put("current_stock",stock);r.put("inbound",inbound);r.put("sold",sold);r.put("suggested",suggested);
   r.put("basis",history?"30 calendar days of sales":threshold.signum()>0?"Configured stock threshold":"Manual quantity needed");
   r.put("coverage_days",days);return r;
  }).toList();
 }
 private void lock(Long tenant){
  if(jdbc.queryForList("select id from retailers where id=? for update",tenant).isEmpty())throw new NotFoundException("Shop unavailable");
 }
 private String encode(Object value){try{return json.writeValueAsString(value);}catch(Exception e){throw new ValidationException("Invalid draft");}}
 private PurchaseOrderDto decode(String value){try{return json.readValue(value,PurchaseOrderDto.class);}catch(Exception e){throw new ValidationException("Draft could not be read");}}
 private PurchaseOrderDto validate(Long tenant,PurchaseOrderDto dto){
  if(dto==null)throw new ValidationException("Missing purchase details");
  if(dto.getSupplierId()==null||jdbc.queryForObject("select count(*) from suppliers where id=? and retailer_id=? and deleted_at is null",Integer.class,dto.getSupplierId(),tenant)==0)throw new ValidationException("Choose one of your suppliers");
  if(dto.getItems()==null||dto.getItems().isEmpty()||dto.getItems().size()>100)throw new ValidationException("Choose between 1 and 100 items");
  BigDecimal total=BigDecimal.ZERO;
  Set<Long> ids=new HashSet<>();
  for(var line:dto.getItems()){
   if(line.getItemId()==null||!ids.add(line.getItemId())||jdbc.queryForObject("select count(*) from items where id=? and retailer_id=? and deleted_at is null",Integer.class,line.getItemId(),tenant)==0)throw new ValidationException("Invalid or duplicate item");
   if(line.getQuantity()==null||line.getQuantity().signum()<=0||line.getQuantity().scale()>2||line.getQuantity().compareTo(new BigDecimal("1000000"))>0)throw new ValidationException("Quantity must be positive with at most two decimals");
   if(line.getUnitPrice()==null||line.getUnitPrice().signum()<=0||line.getUnitPrice().scale()>2||line.getUnitPrice().compareTo(new BigDecimal("1000000"))>0)throw new ValidationException("Unit cost must be positive with at most two decimals");
   total=total.add(line.getQuantity().multiply(line.getUnitPrice()));
  }
  if(total.compareTo(new BigDecimal("9999999999.99"))>0)throw new ValidationException("Order total is too large");
  dto.setTotalAmount(total);return dto;
 }
 @Transactional
 public Map<String,Object> save(Long tenant,String requestKey,PurchaseOrderDto dto,Long id,Integer version){
  lock(tenant);dto=validate(tenant,dto);String payload=encode(dto);
  if(id==null){
   if(requestKey==null||!requestKey.matches("[a-zA-Z0-9_-]{1,64}"))throw new ValidationException("Missing request ID");
   var existing=jdbc.queryForList("select id,original_payload from reorder_drafts where retailer_id=? and request_key=?",tenant,requestKey);
   if(!existing.isEmpty()){
    if(!payload.equals(existing.getFirst().get("original_payload")))throw new ConflictException("This request was already used. Reload the draft.");
    return detail(tenant,((Number)existing.getFirst().get("id")).longValue());
   }
   jdbc.update("insert into reorder_drafts(retailer_id,request_key,original_payload,payload) values(?,?,?,?)",tenant,requestKey,payload,payload);
   id=jdbc.queryForObject("select id from reorder_drafts where retailer_id=? and request_key=?",Long.class,tenant,requestKey);
  }else{
   int changed=jdbc.update("update reorder_drafts set payload=?,version=version+1,updated_at=CURRENT_TIMESTAMP where id=? and retailer_id=? and version=? and order_id is null",payload,id,tenant,version);
   if(changed!=1)throw new ConflictException("Draft changed or was confirmed. Reload before editing.");
  }
  return detail(tenant,id);
 }
 @Transactional(readOnly=true)
 public List<Map<String,Object>> list(Long tenant){
  return jdbc.queryForList("select id,version,order_id,updated_at from reorder_drafts where retailer_id=? order by updated_at desc limit 100",tenant);
 }
 @Transactional(readOnly=true)
 public Map<String,Object> detail(Long tenant,Long id){
  var rows=jdbc.queryForList("select * from reorder_drafts where id=? and retailer_id=?",id,tenant);
  if(rows.isEmpty())throw new NotFoundException("Draft unavailable");
  var row=rows.getFirst();var dto=decode((String)row.get("payload"));var result=new LinkedHashMap<String,Object>();
  result.put("id",id);result.put("version",row.get("version"));result.put("order_id",row.get("order_id"));result.put("order",dto);
  result.put("review",review(tenant,dto));return result;
 }
 private String review(Long tenant,PurchaseOrderDto dto){
  var ids=dto.getItems().stream().map(PurchaseOrderDto.PurchaseOrderItemDto::getItemId).toList();
  var state=suggestions(tenant,14).stream().filter(r->ids.contains(((Number)r.get("id")).longValue())).toList();
  try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(encode(java.util.List.of(dto,state)).getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}
 }
 @Transactional
 public Long confirm(Long tenant,Long id,String expected){
  lock(tenant);
  var draft=detail(tenant,id);
  if(draft.get("order_id")!=null)return ((Number)draft.get("order_id")).longValue();
  var dto=(PurchaseOrderDto)draft.get("order");
  if(!Objects.equals(draft.get("review"),expected))throw new ConflictException("Stock or inbound orders changed. Reload and review the quantities.");
  var order=purchases.createPurchaseOrder(validate(tenant,dto),tenant);
  jdbc.update("update reorder_drafts set order_id=?,version=version+1,updated_at=CURRENT_TIMESTAMP where id=? and retailer_id=?",order.getId(),id,tenant);
  return order.getId();
 }
}
