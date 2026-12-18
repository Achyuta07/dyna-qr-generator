/**
 * Public Redirect Engine: /r/[slug]
 * - No caching (force-dynamic, revalidate=0)
 * - Increments scan_count via RPC
 * - 302 redirect to destination URL
 * - Blocks self-redirect loops
 * - Records scan analytics
 */
import { createServerClient } from '@/lib/supabase/server';
import { getRedirectUrl, normalizeUrl, isValidUrl } from '@/lib/url';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  
  // Get the base URL from environment (REQUIRED in production)
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  
  if (!appUrl) {
    console.error('NEXT_PUBLIC_APP_URL not configured');
    return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
  }

  const supabase = await createServerClient();

  // Fetch QR code by slug (public read policy allows this)
  const { data: qrCode, error } = await supabase
    .from('qr_codes')
    .select('id, mode, root_url, slug, active, fallback_url, subscription_status, subscription_expires_at')
    .eq('slug', slug)
    .single();

  // If not found or inactive, redirect to fallback or 404
  if (error || !qrCode) {
    console.warn(`QR code not found: ${slug}`);
    return NextResponse.redirect(new URL('/404', appUrl), 302);
  }

  // Check if QR is active
  if (!qrCode.active) {
    // If there's a fallback URL, use it
    if (qrCode.fallback_url && isValidUrl(qrCode.fallback_url)) {
      const fallbackUrl = normalizeUrl(qrCode.fallback_url);
      const response = NextResponse.redirect(fallbackUrl, 302);
      response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      response.headers.set('Pragma', 'no-cache');
      response.headers.set('Expires', '0');
      return response;
    }
    // Otherwise show inactive page
    return NextResponse.redirect(new URL('/inactive', appUrl), 302);
  }

  // Check subscription status
  if (qrCode.subscription_status === 'expired' || qrCode.subscription_status === 'cancelled') {
    // Check if expired date has passed
    if (qrCode.subscription_expires_at && new Date(qrCode.subscription_expires_at) < new Date()) {
      if (qrCode.fallback_url && isValidUrl(qrCode.fallback_url)) {
        const fallbackUrl = normalizeUrl(qrCode.fallback_url);
        const response = NextResponse.redirect(fallbackUrl, 302);
        response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        response.headers.set('Pragma', 'no-cache');
        response.headers.set('Expires', '0');
        return response;
      }
      return NextResponse.redirect(new URL('/expired', appUrl), 302);
    }
  }

  // Increment scan count and record analytics (fire-and-forget, non-blocking)
  void supabase.rpc('increment_qr_scan_and_log', { 
    p_slug: slug,
    p_ip_hash: request.headers.get('x-forwarded-for') ? 
      Buffer.from(request.headers.get('x-forwarded-for')!.split(',')[0].trim()).toString('base64').slice(0, 32) : 
      null,
    p_user_agent: request.headers.get('user-agent'),
    p_referer: request.headers.get('referer'),
  }).then(
    () => {},
    (err: Error) => console.error('Analytics error:', err)
  );

  // Determine redirect URL
  const redirectUrl = getRedirectUrl(qrCode, appUrl);

  // Extra safety: ensure we're not redirecting to ourselves (prevent loops)
  try {
    const redirectUrlObj = new URL(redirectUrl);
    const requestUrlObj = new URL(request.url);
    if (redirectUrlObj.host === requestUrlObj.host && redirectUrlObj.pathname.startsWith(`/r/${slug}`)) {
      console.warn(`Self-redirect loop detected for slug: ${slug}`);
      return NextResponse.redirect(new URL('/error?code=loop', appUrl), 302);
    }
  } catch {
    console.error('URL parsing failed for redirect:', redirectUrl);
    return NextResponse.redirect(new URL('/error?code=invalid_url', appUrl), 302);
  }

  // 302 redirect with no-cache headers
  const response = NextResponse.redirect(redirectUrl, 302);
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Expires', '0');
  
  return response;
}