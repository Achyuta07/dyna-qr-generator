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
    .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at, client_id, subscription_status, subscription_expires_at, fallback_url, reassignment_count, last_destination_change')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (error || !qrCode) {
    notFound();
  }

  // Fetch destination history
  const { data: history } = await supabase
    .from('destination_history')
    .select('id, old_destination, new_destination, changed_at, change_reason')
    .eq('qr_code_id', id)
    .order('changed_at', { ascending: false })
    .limit(50);

  // Fetch client info if assigned
  let client = null;
  if (qrCode.client_id) {
    const { data: clientData } = await supabase
      .from('clients')
      .select('id, name, email, company')
      .eq('id', qrCode.client_id)
      .single();
    client = clientData;
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  return (
    <QRCodeEditor
      qrCode={{ ...qrCode, client, destinationHistory: history || [] }}
      appUrl={appUrl}
    />
  );
}