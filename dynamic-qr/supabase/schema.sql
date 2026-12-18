-- supabase/schema.sql
-- Run this in Supabase Dashboard → SQL Editor → New Query

-- 1. qr_codes table
create table if not exists public.qr_codes (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null,
    slug text not null unique,
    mode text not null check (mode in ('redirect', 'youtube_stack')),
    root_url text not null default '',
    active boolean not null default true,
    scan_count bigint not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 2. youtube_items table
create table if not exists public.youtube_items (
    id uuid primary key default gen_random_uuid(),
    qr_code_id uuid not null references public.qr_codes(id) on delete cascade,
    title text not null,
    url text not null,
    position integer not null default 0,
    created_at timestamptz not null default now()
);

-- 3. Index for fast slug lookups (public redirect)
create index if not exists idx_qr_codes_slug on public.qr_codes(slug);

-- 4. Index for YouTube items ordering
create index if not exists idx_youtube_items_qr_code_id_position
    on public.youtube_items(qr_code_id, position);

-- 5. Updated_at trigger
create or replace function public.handle_updated_at()
returns trigger language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end $$;

drop trigger if exists trigger_qr_codes_updated_at on public.qr_codes;
create trigger trigger_qr_codes_updated_at
    before update on public.qr_codes
    for each row execute function public.handle_updated_at();

-- 6. RPC: increment_qr_scan (called by /r/[slug] route)
create or replace function public.increment_qr_scan(p_slug text)
returns void language plpgsql security definer as $$
begin
    update public.qr_codes
    set scan_count = scan_count + 1
    where slug = p_slug;
end $$;

-- 6b. RPC: shift_youtube_items (reorder YouTube items on insert/delete/move)
create or replace function public.shift_youtube_items(
    p_qr_code_id uuid,
    p_from_position integer,
    p_to_position integer,
    p_direction integer
)
returns void language plpgsql security definer as $$
begin
    update public.youtube_items
    set position = position + p_direction
    where qr_code_id = p_qr_code_id
    and position >= p_from_position
    and position <= p_to_position;
end $$;

-- 7. Row Level Security (RLS)
alter table public.qr_codes enable row level security;
alter table public.youtube_items enable row level security;

-- qr_codes policies
create policy "Users can view their own QR codes"
    on public.qr_codes for select
    using (auth.uid() = user_id);

create policy "Users can insert their own QR codes"
    on public.qr_codes for insert
    with check (auth.uid() = user_id);

create policy "Users can update their own QR codes"
    on public.qr_codes for update
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

create policy "Users can delete their own QR codes"
    on public.qr_codes for delete
    using (auth.uid() = user_id);

-- Public read access for redirect engine (by slug only, no user_id exposed)
create policy "Public can read QR code by slug for redirect"
    on public.qr_codes for select
    using (true);

-- youtube_items policies
create policy "Users can view their own YouTube items"
    on public.youtube_items for select
    using (
        exists (
            select 1 from public.qr_codes
            where qr_codes.id = youtube_items.qr_code_id
            and qr_codes.user_id = auth.uid()
        )
    );

create policy "Users can insert their own YouTube items"
    on public.youtube_items for insert
    with check (
        exists (
            select 1 from public.qr_codes
            where qr_codes.id = youtube_items.qr_code_id
            and qr_codes.user_id = auth.uid()
        )
    );

create policy "Users can update their own YouTube items"
    on public.youtube_items for update
    using (
        exists (
            select 1 from public.qr_codes
            where qr_codes.id = youtube_items.qr_code_id
            and qr_codes.user_id = auth.uid()
        )
    )
    with check (
        exists (
            select 1 from public.qr_codes
            where qr_codes.id = youtube_items.qr_code_id
            and qr_codes.user_id = auth.uid()
        )
    );

create policy "Users can delete their own YouTube items"
    on public.youtube_items for delete
    using (
        exists (
            select 1 from public.qr_codes
            where qr_codes.id = youtube_items.qr_code_id
            and qr_codes.user_id = auth.uid()
        )
    );

-- Public read access for /s/[slug] page
create policy "Public can read YouTube items by QR code slug"
    on public.youtube_items for select
    using (
        exists (
            select 1 from public.qr_codes
            where qr_codes.id = youtube_items.qr_code_id
        )
    );