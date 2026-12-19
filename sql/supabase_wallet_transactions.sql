-- Atomic Wallet Transaction & Balance Helper Functions

CREATE OR REPLACE FUNCTION apply_wallet_delta(
  p_user_id BIGINT,
  p_delta_cents BIGINT,
  p_tx_type TEXT,
  p_status TEXT,
  p_method TEXT DEFAULT NULL,
  p_reference TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
) RETURNS TABLE(balance_after_cents BIGINT, tx_uuid UUID) AS $$
DECLARE
  v_new_balance BIGINT;
  v_tx_uuid UUID := gen_random_uuid();
BEGIN
  UPDATE "Real_wallets"
  SET balance_cents = balance_cents + p_delta_cents,
      updated_at = NOW()
  WHERE user_id = p_user_id
    AND (balance_cents + p_delta_cents) >= 0
  RETURNING "Real_wallets".balance_cents INTO v_new_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insufficient balance or wallet not found for user %', p_user_id;
  END IF;

  INSERT INTO "Real_transactions"(
    tx_uuid, user_id, tx_type, amount_cents, balance_after_cents, status, method, reference, notes, metadata
  ) VALUES (
    v_tx_uuid, p_user_id, p_tx_type, p_delta_cents, v_new_balance, p_status, p_method, p_reference, p_notes, p_metadata
  );

  RETURN QUERY SELECT v_new_balance, v_tx_uuid;
END;
$$ LANGUAGE plpgsql;
