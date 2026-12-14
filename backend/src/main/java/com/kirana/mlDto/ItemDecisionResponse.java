package com.kirana.mlDto;

import lombok.Data;
import lombok.Getter;
import lombok.Setter;

@Data
@Getter
@Setter
public class ItemDecisionResponse {
    private Boolean available;
    private Integer horizon;
    @com.fasterxml.jackson.annotation.JsonProperty("data_through")
    private String dataThrough;
    private java.util.List<Double> history;

    private String unit;
    private java.util.List<Double> predictions;
    private Long itemId;
    private String itemName;

    private double dailySale;
    private double stock;
    private double daysLeft;

    private String action;
    private String message;
}
