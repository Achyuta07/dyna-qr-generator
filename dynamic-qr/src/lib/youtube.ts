/**
 * YouTube URL parsing and validation
 * Supports: youtube.com/watch?v=, youtu.be/, youtube.com/shorts/
 */

export interface YouTubeVideo {
  id: string;
  title: string;
  url: string;
  embedUrl: string;
  thumbnailUrl: string;
}

const YOUTUBE_REGEXES = [
  // youtube.com/watch?v=VIDEO_ID
  /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  // youtube.com/embed/VIDEO_ID
  /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
  // youtube.com/v/VIDEO_ID
  /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
];

export function extractVideoId(url: string): string | null {
  for (const regex of YOUTUBE_REGEXES) {
    const match = url.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function isValidYouTubeUrl(url: string): boolean {
  return extractVideoId(url) !== null;
}

export function getEmbedUrl(videoId: string): string {
  return `https://www.youtube.com/embed/${videoId}`;
}

export function getThumbnailUrl(videoId: string, quality: 'default' | 'hq' | 'mq' | 'sd' | 'maxres' = 'hq'): string {
  const qualityMap: Record<string, string> = {
    default: 'default',
    hq: 'hqdefault',
    mq: 'mqdefault',
    sd: 'sddefault',
    maxres: 'maxresdefault',
  };
  return `https://img.youtube.com/vi/${videoId}/${qualityMap[quality]}.jpg`;
}

export function parseYouTubeUrl(url: string): YouTubeVideo | null {
  const videoId = extractVideoId(url);
  if (!videoId) return null;
  
  return {
    id: videoId,
    title: '', // Will be fetched or user-provided
    url: `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: getEmbedUrl(videoId),
    thumbnailUrl: getThumbnailUrl(videoId),
  };
}

export function validateYouTubeUrls(urls: string[]): { valid: YouTubeVideo[]; invalid: string[] } {
  const valid: YouTubeVideo[] = [];
  const invalid: string[] = [];
  
  for (const url of urls) {
    const parsed = parseYouTubeUrl(url.trim());
    if (parsed) {
      valid.push(parsed);
    } else {
      invalid.push(url);
    }
  }
  
  return { valid, invalid };
}