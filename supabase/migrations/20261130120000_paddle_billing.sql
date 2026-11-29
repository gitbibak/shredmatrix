-- Full Balance Pro (Paddle Billing). Ported from the Subly entitlement + paddle_billing migrations.
--
-- account_entitlements: one row per member who is not on the plain free plan. No row = free.
--   plan 'founder': accounts created before the Pro launch keep Pro features free forever.
--   plan 'pro':     written only by the paddle-webhook edge function (service role).
-- Members can read their own row; nobody but the service role can write it.

CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS public.account_entitlements (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'founder')),
  paddle_customer_id TEXT UNIQUE,
  paddle_subscription_id TEXT UNIQUE,
  paddle_price_id TEXT,
  subscription_status TEXT CHECK (subscription_status IS NULL OR subscription_status IN ('trialing', 'active', 'past_due', 'paused', 'canceled')),
  current_period_ends_at TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  last_paddle_event_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.account_entitlements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS account_entitlements_select_own ON public.account_entitlements;
CREATE POLICY account_entitlements_select_own
  ON public.account_entitlements FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON public.account_entitlements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.account_entitlements TO authenticated;

CREATE OR REPLACE FUNCTION private.touch_account_entitlement()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.touch_account_entitlement() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS touch_account_entitlement ON public.account_entitlements;
CREATE TRIGGER touch_account_entitlement
  BEFORE UPDATE ON public.account_entitlements
  FOR EACH ROW EXECUTE FUNCTION private.touch_account_entitlement();

-- Founding members: every profile that exists when this migration runs. New signups get no row.
INSERT INTO public.account_entitlements (user_id, plan)
SELECT profiles.id, 'founder'
FROM public.profiles
JOIN auth.users ON users.id = profiles.id
WHERE profiles.created_at < now()
ON CONFLICT (user_id) DO NOTHING;

-- Private idempotency ledger for verified Paddle webhook events (no member data).
CREATE TABLE IF NOT EXISTS public.paddle_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.paddle_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paddle_webhook_events FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.paddle_webhook_events IS 'Private idempotency ledger for verified Paddle webhook events.';

-- Per-member, per-UTC-day meal photo analysis counter. Written only by consume_meal_photo().
CREATE TABLE IF NOT EXISTS public.meal_photo_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  analyses INTEGER NOT NULL DEFAULT 0 CHECK (analyses >= 0),
  PRIMARY KEY (user_id, usage_date)
);
ALTER TABLE public.meal_photo_usage ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS meal_photo_usage_select_own ON public.meal_photo_usage;
CREATE POLICY meal_photo_usage_select_own
  ON public.meal_photo_usage FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON public.meal_photo_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.meal_photo_usage TO authenticated;

-- Same rule as hasProAccess() in supabase/functions/_shared/paddle.js and src/lib/entitlement.js.
CREATE OR REPLACE FUNCTION private.has_pro_access(target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.account_entitlements AS entitlement
    WHERE entitlement.user_id = target_user_id
      AND (
        entitlement.plan = 'founder'
        OR (
          entitlement.plan = 'pro'
          AND (
            entitlement.subscription_status IN ('active', 'trialing', 'past_due')
            OR (entitlement.subscription_status = 'canceled' AND entitlement.current_period_ends_at > now())
          )
        )
      )
  );
$$;
REVOKE ALL ON FUNCTION private.has_pro_access(UUID) FROM PUBLIC, anon, authenticated;

-- Called by the Cloudflare worker with the member's own JWT before a meal photo analysis.
-- Pro and founding members are unlimited (nothing is counted). Free members get p_limit
-- analyses per UTC day; the increment and the limit check are one atomic statement.
CREATE OR REPLACE FUNCTION public.consume_meal_photo(p_limit INTEGER)
RETURNS TABLE (allowed BOOLEAN, remaining INTEGER, unlimited BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  member UUID := (SELECT auth.uid());
  day_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 3), 1), 100);
  used INTEGER;
BEGIN
  IF member IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF private.has_pro_access(member) THEN
    RETURN QUERY SELECT true, NULL::INTEGER, true;
    RETURN;
  END IF;

  INSERT INTO public.meal_photo_usage AS usage (user_id, usage_date, analyses)
  VALUES (member, (now() AT TIME ZONE 'utc')::date, 1)
  ON CONFLICT (user_id, usage_date) DO UPDATE
    SET analyses = usage.analyses + 1
    WHERE usage.analyses < day_limit
  RETURNING usage.analyses INTO used;

  IF used IS NULL THEN
    RETURN QUERY SELECT false, 0, false;
  ELSE
    RETURN QUERY SELECT true, GREATEST(day_limit - used, 0), false;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_meal_photo(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_meal_photo(INTEGER) TO authenticated;
