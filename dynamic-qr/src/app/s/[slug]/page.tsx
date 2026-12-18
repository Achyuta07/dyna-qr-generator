/**
 * Public YouTube Stack Page: /s/[slug]
 * Mobile-first, clean layout showing QR name and embedded YouTube videos
 */
import { createServerClient } from '@/lib/supabase/server';
import { getEmbedUrl, getThumbnailUrl } from '@/lib/youtube';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerClient();
  
  const { data: qrCode } = await supabase
    .from('qr_codes')
    .select('name')
    .eq('slug', slug)
    .single();

  return {
    title: qrCode?.name ? `${qrCode.name} - YouTube Stack` : 'YouTube Stack',
    description: qrCode?.name ? `Watch the YouTube stack: ${qrCode.name}` : 'YouTube video collection',
    openGraph: {
      title: qrCode?.name || 'YouTube Stack',
      description: qrCode?.name ? `Watch the YouTube stack: ${qrCode.name}` : 'YouTube video collection',
      type: 'website',
    },
  };
}

export default async function StackPage({ params }: Props) {
  const { slug } = await params;
  const supabase = await createServerClient();

  // Fetch QR code
  const { data: qrCode, error: qrError } = await supabase
    .from('qr_codes')
    .select('id, name, mode')
    .eq('slug', slug)
    .single();

  if (qrError || !qrCode || qrCode.mode !== 'youtube_stack') {
    notFound();
  }

  // Fetch YouTube items ordered by position
  const { data: items, error: itemsError } = await supabase
    .from('youtube_items')
    .select('id, title, url, position')
    .eq('qr_code_id', qrCode.id)
    .order('position', { ascending: true });

  if (itemsError) {
    console.error('Error fetching YouTube items:', itemsError);
    notFound();
  }

  return (
    <main className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <header className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{qrCode.name}</h1>
          <p className="text-gray-600">YouTube Video Stack</p>
        </header>

        {/* Video List */}
        {items && items.length > 0 ? (
          <div className="space-y-6" role="list" aria-label="YouTube videos">
            {items.map((item, index) => {
              const videoId = item.url.match(/(?:v=|youtu\.be\/|shorts\/)([a-zA-Z0-9_-]{11})/)?.[1];
              const embedUrl = videoId ? getEmbedUrl(videoId) : '';
              const thumbnailUrl = videoId ? getThumbnailUrl(videoId, 'maxres') : '';

              return (
                <article
                  key={item.id}
                  className="bg-white rounded-xl shadow-sm overflow-hidden transition-shadow hover:shadow-md"
                  role="listitem"
                >
                  {embedUrl && (
                    <div className="relative aspect-video w-full bg-gray-100">
                      <iframe
                        src={embedUrl}
                        title={item.title || `Video ${index + 1}`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        className="absolute inset-0 w-full h-full"
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="p-4">
                    <h2 className="text-lg font-semibold text-gray-900 mb-1">
                      {item.title || `Video ${index + 1}`}
                    </h2>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-blue-600 hover:text-blue-500 underline"
                    >
                      Watch on YouTube →
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-12 text-gray-500">
            <svg className="mx-auto h-12 w-12 text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <p className="text-lg">No videos in this stack yet.</p>
          </div>
        )}

        {/* Footer */}
        <footer className="mt-12 text-center text-sm text-gray-400">
          <p>Generated with Dynamic QR Code Manager</p>
        </footer>
      </div>
    </main>
  );
}