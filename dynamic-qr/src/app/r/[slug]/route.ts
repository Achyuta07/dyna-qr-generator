/**
 * Public Redirect Engine: /r/[slug]
 * - No caching (force-dynamic, revalidate=0)
 * - Increments scan_count via RPC
 * - 302 redirect to root_url or /s/[slug]
 * - Blocks self-redirect loops
 */
import { createServerClient } from '@/lib/supabase/server';
import { getRedirectUrl } from '@/lib/url';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  const supabase = await createServerClient();

  // Fetch QR code by slug (public read policy allows this)
  const { data: qrCode, error } = await supabase
    .from('qr_codes')
    .select('id, mode, root_url, slug, active')
    .eq('slug', slug)
    .single();

  // If not found or inactive, redirect to 404 or home
  if (error || !qrCode || !qrCode.active) {
    return NextResponse.redirect(new URL('/', request.url), 302);
  }

  // Increment scan count (fire-and-forget, non-blocking)
  void supabase.rpc('increment_qr_scan', { p_slug: slug }).then(
    () => {},
    (err: Error) => console.error(err)
  );

  // Determine redirect URL
  const redirectUrl = getRedirectUrl(qrCode, appUrl);

  // Extra safety: ensure we're not redirecting to ourselves
  try {
    const redirectUrlObj = new URL(redirectUrl);
    const requestUrlObj = new URL(request.url);
    if (redirectUrlObj.host === requestUrlObj.host && redirectUrlObj.pathname.startsWith(`/r/${slug}`)) {
      return NextResponse.redirect(new URL('/', request.url), 302);
    }
  } catch {
    // If URL parsing fails, go home
    return NextResponse.redirect(new URL('/', request.url), 302);
  }

  // 302 redirect with no-cache headers
  const response = NextResponse.redirect(redirectUrl, 302);
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Expires', '0');
  
  return response;
}