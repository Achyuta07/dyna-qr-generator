/**
 * Public Stack Page: /s/[slug] - Legacy support
 * Redirect-only mode: Shows QR info and link to destination
 */
import { createServerClient } from '@/lib/supabase/server';
import { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerClient();
  
  const { data: qrCode } = await supabase
    .from('qr_codes')
    .select('name, root_url')
    .eq('slug', slug)
    .single();

  return {
    title: qrCode?.name ? `${qrCode.name} - QR Code` : 'QR Code',
    description: qrCode?.name ? `QR Code: ${qrCode.name}` : 'Dynamic QR Code',
    openGraph: {
      title: qrCode?.name || 'QR Code',
      description: qrCode?.name ? `QR Code: ${qrCode.name}` : 'Dynamic QR Code',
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
    .select('id, name, mode, root_url, active, fallback_url')
    .eq('slug', slug)
    .single();

  if (qrError || !qrCode) {
    notFound();
  }

  // If QR is inactive, redirect to fallback or show inactive page
  if (!qrCode.active) {
    if (qrCode.fallback_url) {
      redirect(qrCode.fallback_url);
    }
    return (
      <main className="min-h-screen bg-gray-50 py-12 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">QR Code Inactive</h1>
          <p className="text-gray-600">This QR code has been deactivated.</p>
        </div>
      </main>
    );
  }

  // For redirect mode, show a simple page with the destination link
  return (
    <main className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <header className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{qrCode.name}</h1>
          <p className="text-gray-600">Dynamic QR Code</p>
        </header>

        {/* Destination */}
        {qrCode.root_url && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
            <div className="text-center mb-4">
              <svg className="mx-auto h-12 w-12 text-blue-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
              <p className="text-lg text-gray-600 mb-2">This QR code redirects to:</p>
              <a 
                href={qrCode.root_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:text-blue-500 underline break-all font-mono text-base"
              >
                {qrCode.root_url}
              </a>
            </div>
            <div className="text-center">
              <a
                href={qrCode.root_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors"
              >
                Continue to Destination →
              </a>
            </div>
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