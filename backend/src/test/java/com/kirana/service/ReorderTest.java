package com.kirana.service;
import com.kirana.dto.PurchaseOrderDto;
import com.kirana.exception.ValidationException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.*;
import static org.junit.jupiter.api.Assertions.*;
@DataJpaTest(showSql=false,properties={"spring.jpa.hibernate.ddl-auto=none","spring.flyway.enabled=false"})
@ActiveProfiles("dev")
@Import({ReorderService.class,PurchaseOrderService.class,ObjectMapper.class})
@Transactional(propagation=Propagation.NOT_SUPPORTED)
class ReorderTest {
 @Autowired ReorderService service;
 @Autowired PurchaseOrderService purchases;
 @Autowired JdbcTemplate jdbc;
 @Test void draftsAndConcurrentConfirmationDoNotChangeStockUntilReceipt(){
  jdbc.update("insert into retailers(id,business_name,owner_name) values(301,'Reorder shop','Owner')");
  jdbc.update("insert into suppliers(id,retailer_id,company_name) values(302,301,'Supplier')");
  jdbc.update("insert into items(id,retailer_id,name,purchase_price,selling_price,current_stock,reorder_point) values(303,301,'Tea',5,10,1,8)");
  var dto=PurchaseOrderDto.builder().supplierId(302L).items(List.of(PurchaseOrderDto.PurchaseOrderItemDto.builder().itemId(303L).quantity(new BigDecimal("7")).unitPrice(new BigDecimal("5")).build())).build();
  var draft=service.save(301L,"request-one",dto,null,null);
  long id=((Number)draft.get("id")).longValue();
  assertEquals(id,((Number)service.save(301L,"request-one",dto,null,null).get("id")).longValue());
  assertEquals(0,jdbc.queryForObject("select count(*) from purchase_orders where retailer_id=301",Integer.class));
  assertEquals(1,jdbc.queryForObject("select current_stock from items where id=303",Integer.class));
  assertThrows(Exception.class,()->service.detail(999L,id));
  String staleReview=(String)service.detail(301L,id).get("review");
  dto.setNotes("Reviewed quantities with supplier");
  service.save(301L,null,dto,id,1);
  assertThrows(com.kirana.exception.ConflictException.class,()->service.confirm(301L,id,staleReview));
  String review=(String)service.detail(301L,id).get("review");
  var first=CompletableFuture.supplyAsync(()->service.confirm(301L,id,review));
  var second=CompletableFuture.supplyAsync(()->service.confirm(301L,id,review));
  assertEquals(first.join(),second.join());
  long orderId=first.join();
  assertEquals(1,jdbc.queryForObject("select count(*) from purchase_orders where retailer_id=301",Integer.class));
  assertEquals(1,jdbc.queryForObject("select current_stock from items where id=303",Integer.class));
  var r1=CompletableFuture.runAsync(()->purchases.updatePurchaseOrderStatus(orderId,"received",301L));
  var r2=CompletableFuture.runAsync(()->purchases.updatePurchaseOrderStatus(orderId,"received",301L));
  CompletableFuture.allOf(r1,r2).join();
  assertEquals(8,jdbc.queryForObject("select current_stock from items where id=303",Integer.class));
 }
 @Test void quantityIncludesZeroSaleDaysAndInbound(){
  assertEquals(new BigDecimal("5"),ReorderService.quantity(new BigDecimal("30"),new BigDecimal("5"),new BigDecimal("4"),14));
  assertEquals(BigDecimal.ZERO,ReorderService.quantity(BigDecimal.ZERO,BigDecimal.TEN,BigDecimal.ZERO,14));
 }
}
