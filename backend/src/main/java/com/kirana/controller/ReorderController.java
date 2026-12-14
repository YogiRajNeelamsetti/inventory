package com.kirana.controller;
import com.kirana.dto.*;
import com.kirana.security.TenantContext;
import com.kirana.service.ReorderService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController @RequestMapping("/api/reorders") @RequiredArgsConstructor
public class ReorderController {
 private final ReorderService service;
 public record DraftRequest(String requestKey,Integer version,PurchaseOrderDto order){}
 public record Confirmation(String review){}
 @GetMapping public ApiResponse<?> suggestions(@RequestParam(defaultValue="14") int days,Authentication auth){return ApiResponse.success(Map.of("items",service.suggestions(TenantContext.getRetailerId(auth),days),"calculated_at",java.time.Instant.now().toString()));}
 @GetMapping("/drafts") public ApiResponse<?> list(Authentication auth){return ApiResponse.success(service.list(TenantContext.getRetailerId(auth)));}
 @GetMapping("/drafts/{id}") public ApiResponse<?> detail(@PathVariable Long id,Authentication auth){return ApiResponse.success(service.detail(TenantContext.getRetailerId(auth),id));}
 @PostMapping("/drafts") public ApiResponse<?> create(@RequestBody DraftRequest request,Authentication auth){return ApiResponse.success(service.save(TenantContext.getRetailerId(auth),request.requestKey(),request.order(),null,null));}
 @PatchMapping("/drafts/{id}") public ApiResponse<?> update(@PathVariable Long id,@RequestBody DraftRequest request,Authentication auth){return ApiResponse.success(service.save(TenantContext.getRetailerId(auth),null,request.order(),id,request.version()));}
 @PostMapping("/drafts/{id}/confirm") public ApiResponse<?> confirm(@PathVariable Long id,@RequestBody Confirmation request,Authentication auth){return ApiResponse.success(Map.of("order_id",service.confirm(TenantContext.getRetailerId(auth),id,request.review())));}
}
