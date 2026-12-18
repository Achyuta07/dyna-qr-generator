/**
 * URL normalization and validation utilities
 * Prevents self-redirect loops and ensures valid external URLs
 */

export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  
  // Prepend https:// if no protocol
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  
  try {
    const url = new URL(withProtocol);
    // Only allow http/https
    if (!['http:', 'https:'].includes(url.protocol)) {
      return '';
    }
    return url.toString();
  } catch {
    return '';
  }
}

export function isValidUrl(input: string): boolean {
  return normalizeUrl(input) !== '';
}

export function isSelfRedirect(url: string, appUrl: string, slug: string): boolean {
  try {
    const normalized = normalizeUrl(url);
    if (!normalized) return false;
    
    const urlObj = new URL(normalized);
    const appUrlObj = new URL(appUrl);
    
    // Check if redirecting to same host and /r/[same-slug]
    if (urlObj.host === appUrlObj.host) {
      const redirectPath = urlObj.pathname;
      const selfPath = `/r/${slug}`;
      return redirectPath === selfPath || redirectPath === `${selfPath}/`;
    }
    return false;
  } catch {
    return false;
  }
}

export function getRedirectUrl(qrCode: { mode: string; root_url: string; slug: string }, appUrl: string): string {
  if (qrCode.mode === 'youtube_stack') {
    return `${appUrl}/s/${qrCode.slug}`;
  }
  // redirect mode
  const normalized = normalizeUrl(qrCode.root_url);
  if (!normalized || isSelfRedirect(normalized, appUrl, qrCode.slug)) {
    return `${appUrl}/s/${qrCode.slug}`; // fallback to stack page
  }
  return normalized;
}