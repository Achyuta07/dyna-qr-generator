/**
 * QR Code Editor Page: /dashboard/[id]
 * Server Component - fetches QR code data, client components handle interactions
 */
import { createServerClient } from '@/lib/supabase/server';
import { redirect, notFound } from 'next/navigation';
import QRCodeEditor from './QRCodeEditor';

interface Props {
  params: Promise<{ id: string }>;
}

export default async function QREditorPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect('/login');
  }

  const { data: qrCode, error } = await supabase
    .from('qr_codes')
    .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (error || !qrCode) {
    notFound();
  }

  // Fetch YouTube items if in youtube_stack mode
  let youtubeItems: Array<{ id: string; title: string; url: string; position: number }> = [];
  if (qrCode.mode === 'youtube_stack') {
    const { data: items } = await supabase
      .from('youtube_items')
      .select('id, title, url, position')
      .eq('qr_code_id', id)
      .order('position', { ascending: true });
    youtubeItems = items || [];
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  return (
    <QRCodeEditor
      qrCode={qrCode}
      youtubeItems={youtubeItems}
      appUrl={appUrl}
    />
  );
}