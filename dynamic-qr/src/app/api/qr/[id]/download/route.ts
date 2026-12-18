/**
 * QR Code Download API: GET /api/qr/[id]/download?format=png|svg
 * Returns 1024px QR code image for the redirect URL
 * Production-ready: uses NEXT_PUBLIC_APP_URL from environment
 */
import { createServerClient } from '@/lib/supabase/server';
import QRCode from 'qrcode';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') || 'png';
  
  // Get the base URL from environment (REQUIRED in production)
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  
  if (!appUrl) {
    console.error('NEXT_PUBLIC_APP_URL not configured');
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }

  const supabase = await createServerClient();

  // Verify user owns this QR code
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: qrCode, error } = await supabase
    .from('qr_codes')
    .select('slug')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (error || !qrCode) {
    return NextResponse.json({ error: 'QR code not found' }, { status: 404 });
  }

  // QR code always encodes the redirect URL, never the raw root_url
  const qrDataUrl = `${appUrl}/r/${qrCode.slug}`;

  try {
    if (format === 'svg') {
      const svgString = await QRCode.toString(qrDataUrl, {
        type: 'svg',
        width: 1024,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      });

      return new NextResponse(svgString, {
        headers: {
          'Content-Type': 'image/svg+xml',
          'Content-Disposition': `attachment; filename="qr-${qrCode.slug}.svg"`,
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    // PNG (default)
    const pngBuffer = await QRCode.toBuffer(qrDataUrl, {
      width: 1024,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });

    return new NextResponse(new Uint8Array(pngBuffer), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="qr-${qrCode.slug}.png"`,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (err) {
    console.error('QR generation error:', err);
    return NextResponse.json({ error: 'Failed to generate QR code' }, { status: 500 });
  }
}