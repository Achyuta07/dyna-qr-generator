/**
 * Dashboard Page: Lists all QR codes for the authenticated user
 * Server Component - fetches data directly from Supabase
 */
import { createServerClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import QRCodeList from './QRCodeList';
import { CreateQRDialog } from './CreateQRDialog';

export default async function DashboardPage() {
  const supabase = await createServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect('/login');
  }

  const { data: qrCodes } = await supabase
    .from('qr_codes')
    .select('id, name, slug, mode, root_url, active, scan_count, created_at, updated_at, client_id, subscription_status, subscription_expires_at, fallback_url, reassignment_count')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-4 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-500 text-sm">Manage your dynamic QR codes</p>
          </div>
          <div className="flex items-center gap-4">
            <CreateQRDialog />
            <Link
              href="/api/auth/logout"
              className="text-sm text-gray-600 hover:text-gray-900"
            >
              Sign Out
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        <QRCodeList qrCodes={qrCodes || []} appUrl={appUrl} />
      </main>
    </div>
  );
}