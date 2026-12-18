-- =============================================================================
-- COMPLETE SUPABASE SCHEMA FOR DYNAMIC QR CODE SAAS
-- Run this ONCE in Supabase Dashboard → SQL Editor → New Query
-- Handles both fresh installs AND existing databases (adds missing columns)
-- =============================================================================

-- =============================================================================
-- 1. EXTENSIONS
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 2. QR_CODES TABLE (base table)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.qr_codes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name text NOT NULL,
    slug text NOT NULL UNIQUE,
    mode text NOT NULL CHECK (mode IN ('redirect', 'youtube_stack')) DEFAULT 'redirect',
    root_url text NOT NULL DEFAULT '',
    active boolean NOT NULL DEFAULT true,
    scan_count bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---- ADD ENHANCED COLUMNS (safe for existing tables) ----
ALTER TABLE public.qr_codes ADD COLUMN IF NOT EXISTS client_id uuid;
ALTER TABLE public.qr_codes ADD COLUMN IF NOT EXISTS subscription_status text CHECK (subscription_status IN ('active', 'expired', 'cancelled', 'pending')) DEFAULT 'pending';
ALTER TABLE public.qr_codes ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz;
ALTER TABLE public.qr_codes ADD COLUMN IF NOT EXISTS fallback_url text;
ALTER TABLE public.qr_codes ADD COLUMN IF NOT EXISTS last_destination_change timestamptz;
ALTER TABLE public.qr_codes ADD COLUMN IF NOT EXISTS reassignment_count integer DEFAULT 0;

-- Indexes for qr_codes
CREATE INDEX IF NOT EXISTS idx_qr_codes_slug ON public.qr_codes(slug);
CREATE INDEX IF NOT EXISTS idx_qr_codes_user_id ON public.qr_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_client_id ON public.qr_codes(client_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_subscription_status ON public.qr_codes(subscription_status);
CREATE INDEX IF NOT EXISTS idx_qr_codes_user_id_active ON public.qr_codes(user_id, active);

-- =============================================================================
-- 3. YOUTUBE_ITEMS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.youtube_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    qr_code_id uuid NOT NULL REFERENCES public.qr_codes(id) ON DELETE CASCADE,
    title text NOT NULL,
    url text NOT NULL,
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_youtube_items_qr_code_id_position
    ON public.youtube_items(qr_code_id, position);

-- =============================================================================
-- 4. CLIENTS TABLE
-- =============================================================================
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

CREATE INDEX IF NOT EXISTS idx_clients_user_id ON public.clients(user_id);

-- =============================================================================
-- 5. SCAN_ANALYTICS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.scan_analytics (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    qr_code_id uuid NOT NULL REFERENCES public.qr_codes(id) ON DELETE CASCADE,
    slug text NOT NULL,
    scanned_at timestamptz NOT NULL DEFAULT now(),
    ip_hash text,
    user_agent text,
    referer text,
    country text,
    city text,
    device_type text,
    os text,
    browser text
);

CREATE INDEX IF NOT EXISTS idx_scan_analytics_qr_code_id ON public.scan_analytics(qr_code_id);
CREATE INDEX IF NOT EXISTS idx_scan_analytics_slug ON public.scan_analytics(slug);
CREATE INDEX IF NOT EXISTS idx_scan_analytics_scanned_at ON public.scan_analytics(scanned_at DESC);

-- =============================================================================
-- 6. DESTINATION_HISTORY TABLE
-- =============================================================================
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

CREATE INDEX IF NOT EXISTS idx_destination_history_qr_code_id ON public.destination_history(qr_code_id);
CREATE INDEX IF NOT EXISTS idx_destination_history_slug ON public.destination_history(slug);

-- =============================================================================
-- 7. ADD FOREIGN KEY (after both tables exist)
-- =============================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'fk_qr_codes_client_id' 
        AND table_name = 'qr_codes'
    ) THEN
        ALTER TABLE public.qr_codes
        ADD CONSTRAINT fk_qr_codes_client_id
        FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;
    END IF;
END $$;

-- =============================================================================
-- 8. UPDATED_AT TRIGGER
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trigger_qr_codes_updated_at ON public.qr_codes;
CREATE TRIGGER trigger_qr_codes_updated_at
    BEFORE UPDATE ON public.qr_codes
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS trigger_clients_updated_at ON public.clients;
CREATE TRIGGER trigger_clients_updated_at
    BEFORE UPDATE ON public.clients
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- =============================================================================
-- 9. RPC FUNCTIONS
-- =============================================================================

-- Legacy increment
CREATE OR REPLACE FUNCTION public.increment_qr_scan(p_slug text)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    UPDATE public.qr_codes SET scan_count = scan_count + 1 WHERE slug = p_slug;
END $$;

-- New: increment + log analytics
CREATE OR REPLACE FUNCTION public.increment_qr_scan_and_log(
    p_slug text, p_ip_hash text DEFAULT NULL, p_user_agent text DEFAULT NULL,
    p_referer text DEFAULT NULL, p_country text DEFAULT NULL, p_city text DEFAULT NULL,
    p_device_type text DEFAULT NULL, p_os text DEFAULT NULL, p_browser text DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE v_qr_code_id uuid;
BEGIN
    SELECT id INTO v_qr_code_id FROM public.qr_codes WHERE slug = p_slug;
    IF v_qr_code_id IS NOT NULL THEN
        UPDATE public.qr_codes SET scan_count = scan_count + 1 WHERE slug = p_slug;
        INSERT INTO public.scan_analytics (qr_code_id, slug, ip_hash, user_agent, referer, country, city, device_type, os, browser)
        VALUES (v_qr_code_id, p_slug, p_ip_hash, p_user_agent, p_referer, p_country, p_city, p_device_type, p_os, p_browser);
    END IF;
END $$;

-- YouTube reorder
CREATE OR REPLACE FUNCTION public.shift_youtube_items(
    p_qr_code_id uuid, p_from_position integer, p_to_position integer, p_direction integer
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    UPDATE public.youtube_items
    SET position = position + p_direction
    WHERE qr_code_id = p_qr_code_id AND position >= p_from_position AND position <= p_to_position;
END $$;

-- Destination change audit
CREATE OR REPLACE FUNCTION public.record_destination_change(
    p_qr_code_id uuid, p_slug text, p_old_destination text, p_new_destination text,
    p_changed_by uuid, p_change_reason text DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    INSERT INTO public.destination_history (qr_code_id, slug, old_destination, new_destination, changed_by, change_reason)
    VALUES (p_qr_code_id, p_slug, p_old_destination, p_new_destination, p_changed_by, p_change_reason);
    UPDATE public.qr_codes SET last_destination_change = NOW(), reassignment_count = reassignment_count + 1 WHERE id = p_qr_code_id;
END $$;

-- =============================================================================
-- 10. ROW LEVEL SECURITY
-- =============================================================================
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.youtube_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destination_history ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 11. RLS POLICIES (DROP IF EXISTS then CREATE)
-- =============================================================================

-- ---- QR_CODES ----
DROP POLICY IF EXISTS "Users can view their own QR codes" ON public.qr_codes;
CREATE POLICY "Users can view their own QR codes" ON public.qr_codes FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own QR codes" ON public.qr_codes;
CREATE POLICY "Users can insert their own QR codes" ON public.qr_codes FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own QR codes" ON public.qr_codes;
CREATE POLICY "Users can update their own QR codes" ON public.qr_codes FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own QR codes" ON public.qr_codes;
CREATE POLICY "Users can delete their own QR codes" ON public.qr_codes FOR DELETE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public can read QR code by slug for redirect" ON public.qr_codes;
CREATE POLICY "Public can read QR code by slug for redirect" ON public.qr_codes FOR SELECT USING (true);

-- ---- YOUTUBE_ITEMS ----
DROP POLICY IF EXISTS "Users can view their own YouTube items" ON public.youtube_items;
CREATE POLICY "Users can view their own YouTube items" ON public.youtube_items FOR SELECT USING (EXISTS (SELECT 1 FROM public.qr_codes WHERE qr_codes.id = youtube_items.qr_code_id AND qr_codes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can insert their own YouTube items" ON public.youtube_items;
CREATE POLICY "Users can insert their own YouTube items" ON public.youtube_items FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.qr_codes WHERE qr_codes.id = youtube_items.qr_code_id AND qr_codes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can update their own YouTube items" ON public.youtube_items;
CREATE POLICY "Users can update their own YouTube items" ON public.youtube_items FOR UPDATE USING (EXISTS (SELECT 1 FROM public.qr_codes WHERE qr_codes.id = youtube_items.qr_code_id AND qr_codes.user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.qr_codes WHERE qr_codes.id = youtube_items.qr_code_id AND qr_codes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own YouTube items" ON public.youtube_items;
CREATE POLICY "Users can delete their own YouTube items" ON public.youtube_items FOR DELETE USING (EXISTS (SELECT 1 FROM public.qr_codes WHERE qr_codes.id = youtube_items.qr_code_id AND qr_codes.user_id = auth.uid()));

DROP POLICY IF EXISTS "Public can read YouTube items by QR code slug" ON public.youtube_items;
CREATE POLICY "Public can read YouTube items by QR code slug" ON public.youtube_items FOR SELECT USING (EXISTS (SELECT 1 FROM public.qr_codes WHERE qr_codes.id = youtube_items.qr_code_id));

-- ---- CLIENTS ----
DROP POLICY IF EXISTS "Users can view their own clients" ON public.clients;
CREATE POLICY "Users can view their own clients" ON public.clients FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own clients" ON public.clients;
CREATE POLICY "Users can insert their own clients" ON public.clients FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own clients" ON public.clients;
CREATE POLICY "Users can update their own clients" ON public.clients FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own clients" ON public.clients;
CREATE POLICY "Users can delete their own clients" ON public.clients FOR DELETE USING (auth.uid() = user_id);

-- ---- SCAN_ANALYTICS ----
DROP POLICY IF EXISTS "Service role can insert scan analytics" ON public.scan_analytics;
CREATE POLICY "Service role can insert scan analytics" ON public.scan_analytics FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Users can view analytics for their QR codes" ON public.scan_analytics;
CREATE POLICY "Users can view analytics for their QR codes" ON public.scan_analytics FOR SELECT USING (EXISTS (SELECT 1 FROM public.qr_codes WHERE qr_codes.id = scan_analytics.qr_code_id AND qr_codes.user_id = auth.uid()));

-- ---- DESTINATION_HISTORY ----
DROP POLICY IF EXISTS "Service role can insert destination history" ON public.destination_history;
CREATE POLICY "Service role can insert destination history" ON public.destination_history FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Users can view destination history for their QR codes" ON public.destination_history;
CREATE POLICY "Users can view destination history for their QR codes" ON public.destination_history FOR SELECT USING (EXISTS (SELECT 1 FROM public.qr_codes WHERE qr_codes.id = destination_history.qr_code_id AND qr_codes.user_id = auth.uid()));

-- =============================================================================
-- DONE - Verification queries (optional, run separately)
-- =============================================================================
/*
-- Check tables
SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('qr_codes', 'clients', 'scan_analytics', 'destination_history', 'youtube_items');

-- Check RLS enabled
SELECT schemaname, tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('qr_codes', 'youtube_items', 'clients', 'scan_analytics', 'destination_history');

-- Check policies
SELECT schemaname, tablename, policyname, cmd FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;

-- Check qr_codes columns
SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'qr_codes' ORDER BY ordinal_position;
*/