ALTER TABLE sales ADD COLUMN IF NOT EXISTS checkout_key VARCHAR(64);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS checkout_hash VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS sales_checkout_unique ON sales(retailer_id, checkout_key);
