/**
 * Single YouTube Stack Item API: PATCH (update), DELETE
 * Protected - requires authentication and QR code ownership
 */
import { createServerClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isValidYouTubeUrl } from '@/lib/youtube';

const updateItemSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  url: z.string().min(1).optional(),
  position: z.number().int().min(0).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  const { id, itemId } = await params;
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

  try {
    const body = await request.json();
    const parsed = updateItemSchema.safeParse(body);
    
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const updates = parsed.data;

    // Validate YouTube URL if provided
    if (updates.url && !isValidYouTubeUrl(updates.url)) {
      return NextResponse.json({ error: 'Invalid YouTube URL' }, { status: 400 });
    }

    // Handle position change (reorder)
    if (typeof updates.position === 'number') {
      // Get current item
      const { data: currentItem } = await supabase
        .from('youtube_items')
        .select('position')
        .eq('id', itemId)
        .eq('qr_code_id', id)
        .single();

      if (!currentItem) {
        return NextResponse.json({ error: 'Item not found' }, { status: 404 });
      }

      const oldPosition = currentItem.position;
      const newPosition = updates.position;

      if (oldPosition !== newPosition) {
        // Shift other items
        if (newPosition > oldPosition) {
          // Moving down: shift items between old and new up by 1
          await supabase.rpc('shift_youtube_items', {
            p_qr_code_id: id,
            p_from_position: oldPosition + 1,
            p_to_position: newPosition,
            p_direction: -1,
          });
        } else {
          // Moving up: shift items between new and old down by 1
          await supabase.rpc('shift_youtube_items', {
            p_qr_code_id: id,
            p_from_position: newPosition,
            p_to_position: oldPosition - 1,
            p_direction: 1,
          });
        }
      }
    }

    const { data: item, error } = await supabase
      .from('youtube_items')
      .update(updates)
      .eq('id', itemId)
      .eq('qr_code_id', id)
      .select('id, title, url, position, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    return NextResponse.json({ item });
  } catch (err) {
    console.error('Update YouTube item error:', err);
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> }
) {
  const { id, itemId } = await params;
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

  // Get item position before deleting
  const { data: item } = await supabase
    .from('youtube_items')
    .select('position')
    .eq('id', itemId)
    .eq('qr_code_id', id)
    .single();

  if (!item) {
    return NextResponse.json({ error: 'Item not found' }, { status: 404 });
  }

  const deletedPosition = item.position;

  // Delete the item
  const { error } = await supabase
    .from('youtube_items')
    .delete()
    .eq('id', itemId)
    .eq('qr_code_id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Shift remaining items down to fill gap
  await supabase.rpc('shift_youtube_items', {
    p_qr_code_id: id,
    p_from_position: deletedPosition + 1,
    p_to_position: 999999,
    p_direction: -1,
  });

  return NextResponse.json({ success: true });
}