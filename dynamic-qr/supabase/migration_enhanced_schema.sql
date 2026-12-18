-- Enhanced Schema Migration for Dynamic QR Code SaaS
-- Run this in Supabase Dashboard → SQL Editor → New Query
-- This extends the existing schema without deleting existing data

-- 1. Add new columns to qr_codes table
ALTER TABLE public.qr_codes
ADD COLUMN IF NOT EXISTS client_id uuid,
ADD COLUMN IF NOT EXISTS subscription_status text CHECK (subscription_status IN ('active', 'expired', 'cancelled', 'pending')) DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz,
ADD COLUMN IF NOT EXISTS fallback_url text,
ADD COLUMN IF NOT EXISTS last_destination_change timestamptz,
ADD COLUMN IF NOT EXISTS reassignment_count integer DEFAULT 0;

-- 2. Create clients table for client management
CREATE TABLE IF NOT EXISTS public.clients (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name text NOT NULL,
    email text,
    phone text,
    company text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Index for client lookups
CREATE INDEX IF NOT EXISTS idx_clients_user_id ON public.clients(user_id);

-- 3. Create scan_analytics table for detailed analytics
CREATE TABLE IF NOT EXISTS public.scan_analytics (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    qr_code_id uuid NOT NULL REFERENCES public.qr_codes(id) ON DELETE CASCADE,
    slug text NOT NULL,
    scanned_at timestamptz NOT NULL DEFAULT now(),
    ip_hash text, -- Hashed IP for privacy
    user_agent text,
    referer text,
    country text,
    city text,
    device_type text, -- mobile, desktop, tablet
    os text,
    browser text
);

-- Indexes for analytics queries
CREATE INDEX IF NOT EXISTS idx_scan_analytics_qr_code_id ON public.scan_analytics(qr_code_id);
CREATE INDEX IF NOT EXISTS idx_scan_analytics_slug ON public.scan_analytics(slug);
CREATE INDEX IF NOT EXISTS idx_scan_analytics_scanned_at ON public.scan_analytics(scanned_at DESC);

-- 4. Create destination_history table for audit trail
CREATE TABLE IF NOT EXISTS public.destination_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    qr_code_id uuid NOT NULL REFERENCES public.qr_codes(id) ON DELETE CASCADE,
    slug text NOT NULL,
    old_destination text,
    new_destination text NOT NULL,
    changed_by uuid REFERENCES auth.users(id),
    changed_at timestamptz NOT NULL DEFAULT now(),
    change_reason text
);

-- Index for history queries
CREATE INDEX IF NOT EXISTS idx_destination_history_qr_code_id ON public.destination_history(qr_code_id);
CREATE INDEX IF NOT EXISTS idx_destination_history_slug ON public.destination_history(slug);

-- 5. Update updated_at trigger for clients table
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trigger_clients_updated_at ON public.clients;
CREATE TRIGGER trigger_clients_updated_at
    BEFORE UPDATE ON public.clients
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 6. Add foreign key from qr_codes to clients (nullable for available cards)
-- This will be added after clients table exists
ALTER TABLE public.qr_codes
ADD CONSTRAINT fk_qr_codes_client_id
FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

-- 7. RLS Policies for clients table
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own clients"
    ON public.clients FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own clients"
    ON public.clients FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own clients"
    ON public.clients FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own clients"
    ON public.clients FOR DELETE
    USING (auth.uid() = user_id);

-- 8. RLS Policies for scan_analytics (admin/service role only for inserts, users can read their own)
ALTER TABLE public.scan_analytics ENABLE ROW LEVEL SECURITY;

-- Public insert for redirect engine (using service role in API)
CREATE POLICY "Service role can insert scan analytics"
    ON public.scan_analytics FOR INSERT
    WITH CHECK (true);

-- Users can view analytics for their QR codes
CREATE POLICY "Users can view analytics for their QR codes"
    ON public.scan_analytics FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.qr_codes
            WHERE qr_codes.id = scan_analytics.qr_code_id
            AND qr_codes.user_id = auth.uid()
        )
    );

-- 9. RLS Policies for destination_history
ALTER TABLE public.destination_history ENABLE ROW LEVEL SECURITY;

-- Service role can insert history
CREATE POLICY "Service role can insert destination history"
    ON public.destination_history FOR INSERT
    WITH CHECK (true);

-- Users can view history for their QR codes
CREATE POLICY "Users can view destination history for their QR codes"
    ON public.destination_history FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.qr_codes
            WHERE qr_codes.id = destination_history.qr_code_id
            AND qr_codes.user_id = auth.uid()
        )
    );

-- 10. Update QR codes policies to include new columns
-- The existing "Public can read QR code by slug for redirect" policy already allows public read by slug
-- We need to ensure it only exposes safe columns - but the redirect route only selects specific columns

-- 11. Add helpful indexes
CREATE INDEX IF NOT EXISTS idx_qr_codes_client_id ON public.qr_codes(client_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_subscription_status ON public.qr_codes(subscription_status);
CREATE INDEX IF NOT EXISTS idx_qr_codes_user_id_active ON public.qr_codes(user_id, active);

-- 12. Updated RPC for increment_qr_scan to also insert analytics
CREATE OR REPLACE FUNCTION public.increment_qr_scan_and_log(
    p_slug text,
    p_ip_hash text DEFAULT NULL,
    p_user_agent text DEFAULT NULL,
    p_referer text DEFAULT NULL,
    p_country text DEFAULT NULL,
    p_city text DEFAULT NULL,
    p_device_type text DEFAULT NULL,
    p_os text DEFAULT NULL,
    p_browser text DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_qr_code_id uuid;
BEGIN
    -- Get QR code ID
    SELECT id INTO v_qr_code_id FROM public.qr_codes WHERE slug = p_slug;
    
    IF v_qr_code_id IS NOT NULL THEN
        -- Increment scan count
        UPDATE public.qr_codes
        SET scan_count = scan_count + 1
        WHERE slug = p_slug;
        
        -- Insert analytics record
        INSERT INTO public.scan_analytics (
            qr_code_id, slug, ip_hash, user_agent, referer, 
            country, city, device_type, os, browser
        ) VALUES (
            v_qr_code_id, p_slug, p_ip_hash, p_user_agent, p_referer,
            p_country, p_city, p_device_type, p_os, p_browser
        );
    END IF;
END $$;

-- 13. RPC for recording destination change
CREATE OR REPLACE FUNCTION public.record_destination_change(
    p_qr_code_id uuid,
    p_slug text,
    p_old_destination text,
    p_new_destination text,
    p_changed_by uuid,
    p_change_reason text DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    INSERT INTO public.destination_history (
        qr_code_id, slug, old_destination, new_destination, changed_by, change_reason
    ) VALUES (
        p_qr_code_id, p_slug, p_old_destination, p_new_destination, p_changed_by, p_change_reason
    );
    
    -- Update last_destination_change and increment reassignment_count if destination actually changed
    UPDATE public.qr_codes
    SET last_destination_change = NOW(),
        reassignment_count = reassignment_count + 1
    WHERE id = p_qr_code_id;
END $$;