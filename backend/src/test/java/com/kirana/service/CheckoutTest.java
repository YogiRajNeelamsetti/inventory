package com.kirana.service;

import com.kirana.dto.SaleDto;
import com.kirana.exception.ConflictException;
import com.kirana.exception.ValidationException;
import java.math.BigDecimal;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest(showSql = false, properties = {"spring.jpa.hibernate.ddl-auto=none", "spring.flyway.enabled=false"})
@ActiveProfiles("dev")
@Import(SaleService.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class CheckoutTest {
    @Autowired SaleService service;
    @Autowired JdbcTemplate jdbc;

    @Test
    void concurrentRetriesOnlySellTheLastUnitOnce() {
        jdbc.update("insert into retailers(id,business_name,owner_name) values(101,'Shop','Owner')");
        jdbc.update("insert into items(id,retailer_id,name,purchase_price,selling_price,current_stock) values(201,101,'Tea',5,10,1)");
        SaleDto request = SaleDto.builder().checkoutKey("cart-1").paymentMethod("cash")
                .totalAmount(BigDecimal.TEN).finalAmount(BigDecimal.TEN)
                .items(List.of(SaleDto.SaleItemDto.builder().itemId(201L)
                        .quantity(BigDecimal.ONE).unitPrice(BigDecimal.TEN).build())).build();
        var first = CompletableFuture.supplyAsync(() -> service.createSale(request, 101L));
        var second = CompletableFuture.supplyAsync(() -> service.createSale(request, 101L));
        assertEquals(first.join().getId(), second.join().getId());
        request.setPaymentMethod("card");
        assertThrows(ConflictException.class, () -> service.createSale(request, 101L));
        request.setCheckoutKey("cart-2");
        assertThrows(ValidationException.class, () -> service.createSale(request, 101L));
        assertEquals(1, jdbc.queryForObject("select count(*) from sales where retailer_id=101", Integer.class));
        assertEquals(1, jdbc.queryForObject("select count(*) from inventory_transactions where item_id=201", Integer.class));
        assertEquals(0, jdbc.queryForObject("select current_stock from items where id=201", Integer.class));
    }
}
