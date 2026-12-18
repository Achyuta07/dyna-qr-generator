/**
 * URL normalization and validation utilities
 * Prevents self-redirect loops and ensures valid external URLs
 * Production-ready: blocks localhost, private IPs, and dangerous URLs
 */

const PRIVATE_IP_RANGES = [
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,           // 10.0.0.0/8
  /^172\.(1[6-9]|2[0-9]|3[0-1])\.\d{1,3}\.\d{1,3}$/, // 172.16.0.0/12
  /^192\.168\.\d{1,3}\.\d{1,3}$/,              // 192.168.0.0/16
  /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,          // 127.0.0.0/8 (localhost)
  /^169\.254\.\d{1,3}\.\d{1,3}$/,              // 169.254.0.0/16 (link-local)
  /^::1$/,                                      // IPv6 localhost
  /^fe80::/i,                                   // IPv6 link-local
  /^fc00::/i,                                   // IPv6 unique local
  /^fd00::/i,                                   // IPv6 unique local
];

const BLOCKED_HOSTS = [
  'localhost',
  'localhost.localdomain',
  'local',
  'test',
  'internal',
  'intranet',
];

const ALLOWED_PROTOCOLS = ['http:', 'https:'];

export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  
  // Prepend https:// if no protocol
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  
  try {
    const url = new URL(withProtocol);
    
    // Only allow http/https protocols
    if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
      return '';
    }
    
    // Block private IP addresses
    const hostname = url.hostname.toLowerCase();
    if (isPrivateIp(hostname)) {
      return '';
    }
    
    // Block known local/private hostnames
    if (BLOCKED_HOSTS.includes(hostname)) {
      return '';
    }
    
    // Block localhost variations
    if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
      return '';
    }
    
    return url.toString();
  } catch {
    return '';
  }
}

function isPrivateIp(hostname: string): boolean {
  // Check if it's an IP address
  const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
  const ipv6Regex = /^\[?([0-9a-fA-F:]+)\]?$/;
  
  if (ipv4Regex.test(hostname)) {
    return PRIVATE_IP_RANGES.some(regex => regex.test(hostname));
  }
  
  if (ipv6Regex.test(hostname)) {
    // For IPv6, check if it starts with private prefixes
    const cleanIp = hostname.replace(/^\[|\]$/g, '');
    return PRIVATE_IP_RANGES.some(regex => regex.test(cleanIp));
  }
  
  return false;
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

export function getRedirectUrl(qrCode: { 
  mode: string; 
  root_url: string; 
  slug: string; 
  fallback_url?: string | null;
  subscription_status?: string;
  subscription_expires_at?: string | null;
}, appUrl: string): string {
  // Only support redirect mode now
  const normalized = normalizeUrl(qrCode.root_url || '');
  
  if (!normalized || isSelfRedirect(normalized, appUrl, qrCode.slug)) {
    // If no valid destination, use fallback or stack page
    if (qrCode.fallback_url && isValidUrl(qrCode.fallback_url)) {
      return normalizeUrl(qrCode.fallback_url)!;
    }
    return `${appUrl}/s/${qrCode.slug}`;
  }
  
  return normalized;
}

// Validate URL for admin input (stricter)
export function validateDestinationUrl(input: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeUrl(input);
  
  if (!normalized) {
    return { 
      valid: false, 
      normalized: '', 
      error: 'Invalid URL format. Must be a valid HTTP/HTTPS URL.' 
    };
  }
  
  try {
    const url = new URL(normalized);
    
    // Must have a valid hostname
    if (!url.hostname || url.hostname.length > 253) {
      return { 
        valid: false, 
        normalized: '', 
        error: 'Invalid hostname' 
      };
    }
    
    // Block localhost and private IPs in production
    if (process.env.NODE_ENV === 'production') {
      const hostname = url.hostname.toLowerCase();
      if (hostname === 'localhost' || 
          hostname.endsWith('.localhost') ||
          BLOCKED_HOSTS.includes(hostname) ||
          isPrivateIp(hostname)) {
        return { 
          valid: false, 
          normalized: '', 
          error: 'Localhost and private IP addresses are not allowed in production' 
        };
      }
    }
    
    // Warn about HTTP (but allow it for compatibility)
    if (url.protocol === 'http:') {
      console.warn(`HTTP destination used: ${normalized}`);
    }
    
    return { valid: true, normalized };
  } catch {
    return { 
      valid: false, 
      normalized: '', 
      error: 'Invalid URL format' 
    };
  }
}