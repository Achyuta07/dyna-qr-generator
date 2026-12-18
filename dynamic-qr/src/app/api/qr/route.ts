/**
 * QR Codes API: GET (list), POST (create)
 * Protected - requires authentication
 * Production-ready: validates URLs, prevents localhost in production
 */
import { createServerClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { validateDestinationUrl } from '@/lib/url';

const createSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(3).max(50).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  root_url: z.string().optional().or(z.literal('')),
  fallback_url: z.string().optional().or(z.literal('')),
  client_id: z.string().uuid().optional().nullable(),
});

export async function GET() {
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: qrCodes, error } = await supabase
    .from('qr_codes')
    .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at, client_id, subscription_status, subscription_expires_at, fallback_url')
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

    const { name, slug, root_url, fallback_url, client_id } = parsed.data;

    // Check slug uniqueness (global, not per user)
    const { data: existing } = await supabase
      .from('qr_codes')
      .select('id')
      .eq('slug', slug)
      .single();

    if (existing) {
      return NextResponse.json({ error: 'Slug already taken' }, { status: 409 });
    }

    // Validate destination URL
    let validatedRootUrl = '';
    if (root_url) {
      const validation = validateDestinationUrl(root_url);
      if (!validation.valid) {
        return NextResponse.json({ error: validation.error }, { status: 400 });
      }
      validatedRootUrl = validation.normalized;
    }

    // Validate fallback URL
    let validatedFallbackUrl = '';
    if (fallback_url) {
      const validation = validateDestinationUrl(fallback_url);
      if (!validation.valid) {
        return NextResponse.json({ error: `Fallback URL: ${validation.error}` }, { status: 400 });
      }
      validatedFallbackUrl = validation.normalized;
    }

    // Verify client ownership if provided
    if (client_id) {
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('id', client_id)
        .eq('user_id', user.id)
        .single();
      
      if (!client) {
        return NextResponse.json({ error: 'Client not found or access denied' }, { status: 404 });
      }
    }

    const { data: qrCode, error } = await supabase
      .from('qr_codes')
      .insert({
        user_id: user.id,
        name,
        slug,
        mode: 'redirect', // Only redirect mode now
        root_url: validatedRootUrl,
        fallback_url: validatedFallbackUrl,
        client_id: client_id || null,
        subscription_status: 'pending',
      })
      .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at, client_id, subscription_status, subscription_expires_at, fallback_url')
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