ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_status_and_cancelled_at_check'
  ) THEN
    ALTER TABLE orders
      ADD CONSTRAINT orders_status_and_cancelled_at_check
      CHECK (
        status IN ('CONFIRMED', 'CANCELLED')
        AND ((status = 'CANCELLED') = (cancelled_at IS NOT NULL))
      );
  END IF;
END;
$$;
