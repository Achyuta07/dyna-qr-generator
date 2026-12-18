/**
 * QR Codes API: GET (list), POST (create)
 * Protected - requires authentication
 */
import { createServerClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const createSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(3).max(50).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  mode: z.enum(['redirect', 'youtube_stack']),
  root_url: z.string().url().optional().or(z.literal('')),
});

export async function GET() {
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: qrCodes, error } = await supabase
    .from('qr_codes')
    .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ qrCodes: qrCodes || [] });
}

export async function POST(request: NextRequest) {
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createSchema.safeParse(body);
    
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const { name, slug, mode, root_url } = parsed.data;

    // Check slug uniqueness
    const { data: existing } = await supabase
      .from('qr_codes')
      .select('id')
      .eq('slug', slug)
      .single();

    if (existing) {
      return NextResponse.json({ error: 'Slug already taken' }, { status: 409 });
    }

    const { data: qrCode, error } = await supabase
      .from('qr_codes')
      .insert({
        user_id: user.id,
        name,
        slug,
        mode,
        root_url: root_url || '',
      })
      .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ qrCode }, { status: 201 });
  } catch (err) {
    console.error('Create QR error:', err);
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}