-- =====================================================
-- Migration: Add price_per_pax to subscription_plans and custom_price_per_pax to organization_subscriptions
-- =====================================================
-- This migration adds support for variable pricing per pilgrim (pax).
-- 
-- subscription_plans.price_per_pax: Default price per pilgrim for the plan
-- organization_subscriptions.custom_price_per_pax: Optional override price per pilgrim for specific organizations
-- =====================================================

-- Add price_per_pax to subscription_plans
ALTER TABLE public.subscription_plans
ADD COLUMN IF NOT EXISTS price_per_pax NUMERIC(10,2) NOT NULL DEFAULT 0;

-- Add comment
COMMENT ON COLUMN public.subscription_plans.price_per_pax IS 'Standaard prijs per pelgrim voor dit abonnement. Wordt gebruikt als custom_price_per_pax niet is ingesteld voor een organisatie.';

-- Add custom_price_per_pax to organization_subscriptions
ALTER TABLE public.organization_subscriptions
ADD COLUMN IF NOT EXISTS custom_price_per_pax NUMERIC(10,2) NULL;

-- Add comment
COMMENT ON COLUMN public.organization_subscriptions.custom_price_per_pax IS 'Optionele override prijs per pelgrim voor deze specifieke organisatie. Als NULL, wordt de standaard prijs van het plan (price_per_pax) gebruikt.';

-- Update existing subscription_plans to have a default price_per_pax of 0
-- (This ensures existing plans don't break, admins should update these manually)
UPDATE public.subscription_plans
SET price_per_pax = 0
WHERE price_per_pax IS NULL;

