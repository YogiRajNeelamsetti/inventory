CREATE TABLE IF NOT EXISTS reorder_drafts (
 id BIGSERIAL PRIMARY KEY,
 retailer_id BIGINT NOT NULL REFERENCES retailers(id),
 request_key VARCHAR(64) NOT NULL,
 original_payload TEXT NOT NULL,
 payload TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,
 order_id BIGINT REFERENCES purchase_orders(id),
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(retailer_id, request_key)
);
