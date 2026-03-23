-- Subscription Management Schema
-- This script creates tables for managing subscription plans and organization subscriptions

-- Drop existing tables if they exist
DROP TABLE IF EXISTS public.organization_subscriptions CASCADE;
DROP TABLE IF EXISTS public.subscription_plans CASCADE;

-- Create subscription_plans table
CREATE TABLE public.subscription_plans (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    naam VARCHAR(50) NOT NULL UNIQUE,
    prijs DECIMAL(10,2) NOT NULL,
    organisatoren INTEGER NOT NULL, -- -1 for unlimited
    actieve_reizen INTEGER NOT NULL, -- -1 for unlimited
    email_support VARCHAR(100) NOT NULL,
    support_24_7 BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create organization_subscriptions table
CREATE TABLE public.organization_subscriptions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    organisatie_id UUID NOT NULL REFERENCES public.organisaties(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
    start_datum DATE NOT NULL,
    eind_datum DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'actief' CHECK (status IN ('actief', 'inactief', 'verlopen', 'geannuleerd')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(organisatie_id, plan_id, start_datum) -- Prevent duplicate active subscriptions
);

-- Create indexes for better performance
CREATE INDEX idx_subscription_plans_naam ON public.subscription_plans(naam);
CREATE INDEX idx_organization_subscriptions_organisatie_id ON public.organization_subscriptions(organisatie_id);
CREATE INDEX idx_organization_subscriptions_plan_id ON public.organization_subscriptions(plan_id);
CREATE INDEX idx_organization_subscriptions_status ON public.organization_subscriptions(status);
CREATE INDEX idx_organization_subscriptions_dates ON public.organization_subscriptions(start_datum, eind_datum);

-- Create updated_at trigger function if it doesn't exist
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER update_subscription_plans_updated_at
    BEFORE UPDATE ON public.subscription_plans
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_organization_subscriptions_updated_at
    BEFORE UPDATE ON public.organization_subscriptions
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_subscriptions ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for subscription_plans
CREATE POLICY "Anyone can view subscription plans" ON public.subscription_plans
    FOR SELECT USING (true);

CREATE POLICY "Admins can manage subscription plans" ON public.subscription_plans
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin' 
            AND status = 'actief'
        )
    );

-- Create RLS policies for organization_subscriptions
CREATE POLICY "Users can view organization subscriptions" ON public.organization_subscriptions
    FOR SELECT USING (
        -- Admins can view all
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin' 
            AND status = 'actief'
        )
        OR
        -- Organisators can view their own organization's subscription
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND organisatie_id = organization_subscriptions.organisatie_id
            AND status = 'actief'
        )
    );

CREATE POLICY "Admins can manage organization subscriptions" ON public.organization_subscriptions
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.users 
            WHERE auth_user_id = auth.uid() 
            AND role = 'admin' 
            AND status = 'actief'
        )
    );

-- Insert default subscription plans
INSERT INTO public.subscription_plans (naam, prijs, organisatoren, actieve_reizen, email_support, support_24_7) VALUES
('Lite', 99.00, 1, 3, '2 werkdagen', false),
('Boost', 149.00, 3, 10, '1 werkdag', false),
('Max', 199.00, -1, -1, 'Priority', true);

-- Grant permissions
GRANT ALL ON public.subscription_plans TO authenticated;
GRANT ALL ON public.organization_subscriptions TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;
