/**
 * YouTube Stack Items API: GET (list), POST (add)
 * Protected - requires authentication and QR code ownership
 */
import { createServerClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isValidYouTubeUrl } from '@/lib/youtube';

const addItemSchema = z.object({
  title: z.string().min(1).max(200),
  url: z.string().min(1),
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

  // Verify QR code ownership
  const { data: qrCode } = await supabase
    .from('qr_codes')
    .select('id, mode')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (!qrCode) {
    return NextResponse.json({ error: 'QR code not found' }, { status: 404 });
  }

  if (qrCode.mode !== 'youtube_stack') {
    return NextResponse.json({ error: 'QR code is not in YouTube Stack mode' }, { status: 400 });
  }

  const { data: items, error } = await supabase
    .from('youtube_items')
    .select('id, title, url, position, created_at')
    .eq('qr_code_id', id)
    .order('position', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ items: items || [] });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Verify QR code ownership and mode
  const { data: qrCode } = await supabase
    .from('qr_codes')
    .select('id, mode')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (!qrCode) {
    return NextResponse.json({ error: 'QR code not found' }, { status: 404 });
  }

  if (qrCode.mode !== 'youtube_stack') {
    return NextResponse.json({ error: 'QR code is not in YouTube Stack mode' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = addItemSchema.safeParse(body);
    
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const { title, url } = parsed.data;

    // Validate YouTube URL
    if (!isValidYouTubeUrl(url)) {
      return NextResponse.json({ error: 'Invalid YouTube URL' }, { status: 400 });
    }

    // Get next position
    const { data: lastItem } = await supabase
      .from('youtube_items')
      .select('position')
      .eq('qr_code_id', id)
      .order('position', { ascending: false })
      .limit(1)
      .single();

    const nextPosition = (lastItem?.position ?? -1) + 1;

    const { data: item, error } = await supabase
      .from('youtube_items')
      .insert({
        qr_code_id: id,
        title,
        url,
        position: nextPosition,
      })
      .select('id, title, url, position, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error('Add YouTube item error:', err);
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}