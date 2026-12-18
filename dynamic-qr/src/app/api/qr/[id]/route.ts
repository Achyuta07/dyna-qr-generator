/**
 * Single QR Code API: GET, PATCH, DELETE
 * Protected - requires authentication and ownership
 * Production-ready: validates URLs, records destination changes
 */
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { validateDestinationUrl } from '@/lib/url';

const updateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  active: z.boolean().optional(),
  root_url: z.string().optional().or(z.literal('')).optional(),
  fallback_url: z.string().optional().or(z.literal('')).optional(),
  client_id: z.string().uuid().optional().nullable().optional(),
  subscription_status: z.enum(['active', 'expired', 'cancelled', 'pending']).optional(),
  subscription_expires_at: z.string().datetime().optional().nullable().optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: qrCode, error } = await supabase
    .from('qr_codes')
    .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at, client_id, subscription_status, subscription_expires_at, fallback_url, reassignment_count, last_destination_change')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (error || !qrCode) {
    return NextResponse.json({ error: 'QR code not found' }, { status: 404 });
  }

  // Fetch destination history
  const { data: history } = await supabase
    .from('destination_history')
    .select('id, old_destination, new_destination, changed_at, change_reason')
    .eq('qr_code_id', id)
    .order('changed_at', { ascending: false })
    .limit(50);

  // Fetch client info if assigned
  let client = null;
  if (qrCode.client_id) {
    const { data: clientData } = await supabase
      .from('clients')
      .select('id, name, email, company')
      .eq('id', qrCode.client_id)
      .single();
    client = clientData;
  }

  return NextResponse.json({ 
    qrCode: { ...qrCode, client, destinationHistory: history || [] } 
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createServerClient();
  const adminSupabase = createAdminClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const updates = parsed.data;

    // Verify ownership
    const { data: existing } = await supabase
      .from('qr_codes')
      .select('id, root_url, client_id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (!existing) {
      return NextResponse.json({ error: 'QR code not found' }, { status: 404 });
    }

    // Validate root_url if provided
    let validatedRootUrl = existing.root_url;
    if (updates.root_url !== undefined) {
      if (updates.root_url) {
        const validation = validateDestinationUrl(updates.root_url);
        if (!validation.valid) {
          return NextResponse.json({ error: validation.error }, { status: 400 });
        }
        validatedRootUrl = validation.normalized;
      } else {
        validatedRootUrl = '';
      }
    }

    // Validate fallback_url if provided
    let validatedFallbackUrl = null;
    if (updates.fallback_url !== undefined) {
      if (updates.fallback_url) {
        const validation = validateDestinationUrl(updates.fallback_url);
        if (!validation.valid) {
          return NextResponse.json({ error: `Fallback URL: ${validation.error}` }, { status: 400 });
        }
        validatedFallbackUrl = validation.normalized;
      } else {
        validatedFallbackUrl = '';
      }
    }

    // Verify client ownership if client_id is being changed
    if (updates.client_id !== undefined) {
      if (updates.client_id) {
        const { data: client } = await supabase
          .from('clients')
          .select('id')
          .eq('id', updates.client_id)
          .eq('user_id', user.id)
          .single();
        
        if (!client) {
          return NextResponse.json({ error: 'Client not found or access denied' }, { status: 404 });
        }
      }
    }

    // Prepare update object
    const updateData: Record<string, unknown> = {};
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.active !== undefined) updateData.active = updates.active;
    if (updates.root_url !== undefined) updateData.root_url = validatedRootUrl;
    if (updates.fallback_url !== undefined) updateData.fallback_url = validatedFallbackUrl;
    if (updates.client_id !== undefined) updateData.client_id = updates.client_id;
    if (updates.subscription_status !== undefined) updateData.subscription_status = updates.subscription_status;
    if (updates.subscription_expires_at !== undefined) updateData.subscription_expires_at = updates.subscription_expires_at;

    // Check if destination actually changed
    const destinationChanged = updates.root_url !== undefined && validatedRootUrl !== existing.root_url;

    const { data: qrCode, error } = await supabase
      .from('qr_codes')
      .update(updateData)
      .eq('id', id)
      .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at, client_id, subscription_status, subscription_expires_at, fallback_url')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Record destination change in history if changed
    if (destinationChanged) {
      await adminSupabase.rpc('record_destination_change', {
        p_qr_code_id: id,
        p_slug: qrCode.slug,
        p_old_destination: existing.root_url || '',
        p_new_destination: validatedRootUrl || '',
        p_changed_by: user.id,
        p_change_reason: 'Admin updated destination',
      });
    }

    return NextResponse.json({ qrCode });
  } catch (err) {
    console.error('Update QR error:', err);
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Verify ownership
  const { data: existing } = await supabase
    .from('qr_codes')
    .select('id')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: 'QR code not found' }, { status: 404 });
  }

  const { error } = await supabase
    .from('qr_codes')
    .delete()
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}