'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';

interface QRCodeEditorProps {
  qrCode: {
    id: string;
    name: string;
    slug: string;
    mode: 'redirect';
    root_url: string;
    active: boolean;
    scan_count: number;
    created_at: string;
    updated_at: string;
    client_id: string | null;
    subscription_status: string;
    subscription_expires_at: string | null;
    fallback_url: string | null;
    reassignment_count: number;
    last_destination_change: string | null;
    client?: { id: string; name: string; email: string; company: string } | null;
    destinationHistory?: Array<{ id: string; old_destination: string; new_destination: string; changed_at: string; change_reason: string | null }>;
  };
  appUrl: string;
}

export default function QRCodeEditor({ qrCode, appUrl }: QRCodeEditorProps) {
  const router = useRouter();
  const [name, setName] = useState(qrCode.name);
  const [active, setActive] = useState(qrCode.active);
  const [rootUrl, setRootUrl] = useState(qrCode.root_url);
  const [fallbackUrl, setFallbackUrl] = useState(qrCode.fallback_url || '');
  const [subscriptionStatus, setSubscriptionStatus] = useState(qrCode.subscription_status);
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState(qrCode.subscription_expires_at ? qrCode.subscription_expires_at.split('T')[0] : '');
  const [qrImage, setQrImage] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  // Generate QR code preview
  useEffect(() => {
    const generateQR = async () => {
      const url = `${appUrl}/r/${qrCode.slug}`;
      try {
        const dataUrl = await QRCode.toDataURL(url, {
          width: 256,
          margin: 2,
          color: { dark: '#000000', light: '#FFFFFF' },
        });
        setQrImage(dataUrl);
      } catch (err) {
        console.error('QR generation failed:', err);
      }
    };
    generateQR();
  }, [qrCode.slug, appUrl]);

  // Save basic info (name, active, root_url, fallback_url, subscription)
  async function handleSaveBasic() {
    setSaving(true);
    setError('');
    setSuccess('');
    
    try {
      const res = await fetch(`/api/qr/${qrCode.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          name, 
          active, 
          root_url: rootUrl,
          fallback_url: fallbackUrl,
          subscription_status: subscriptionStatus,
          subscription_expires_at: subscriptionExpiresAt || null,
        }),
      });

      if (!res.ok) throw new Error('Failed to save');
      
      setSuccess('Saved!');
      setTimeout(() => setSuccess(''), 2000);
      
      // Refresh to get updated data including history
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  // Handle delete QR code
  async function handleDelete() {
    if (!confirm('Delete this QR code permanently? This cannot be undone.')) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/qr/${qrCode.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete');
      router.push('/dashboard');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to delete');
    } finally {
      setLoading(false);
    }
  }

  // Test destination
  function handleTestDestination() {
    if (rootUrl) {
      window.open(rootUrl, '_blank', 'noopener,noreferrer');
    } else {
      alert('No destination URL set');
    }
  }

  function handleTestFallback() {
    if (fallbackUrl) {
      window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
    } else {
      alert('No fallback URL set');
    }
  }

  const qrUrl = `${appUrl}/r/${qrCode.slug}`;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-4 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="text-gray-500 hover:text-gray-700">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </Link>
            <div>
              <h1 className="text-xl font-bold text-gray-900">{name || 'Untitled'}</h1>
              <p className="text-sm text-gray-500">Slug: {qrCode.slug} • {qrCode.scan_count} scans • Reassigned: {qrCode.reassignment_count} times</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleTestDestination}
              className="px-3 py-1.5 text-sm bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors"
            >
              Test Destination
            </button>
            {fallbackUrl && (
              <button
                onClick={handleTestFallback}
                className="px-3 py-1.5 text-sm bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 transition-colors"
              >
                Test Fallback
              </button>
            )}
            <button
              onClick={handleDelete}
              disabled={loading}
              className="px-3 py-1.5 text-sm bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left: Settings + History */}
          <div className="lg:col-span-2 space-y-6">
            {/* Basic Settings */}
            <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Basic Settings</h2>
              
              <div className="space-y-4">
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                  <input
                    id="name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    <span className="ml-3 text-sm font-medium text-gray-700">Active</span>
                  </label>
                </div>

                <div>
                  <label htmlFor="rootUrl" className="block text-sm font-medium text-gray-700 mb-1">
                    Target URL (Destination)
                  </label>
                  <input
                    id="rootUrl"
                    type="url"
                    placeholder="https://example.com"
                    value={rootUrl}
                    onChange={(e) => setRootUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <p className="mt-1 text-xs text-gray-500">Changes apply immediately to ALL printed QR codes with this slug.</p>
                </div>

                <div>
                  <label htmlFor="fallbackUrl" className="block text-sm font-medium text-gray-700 mb-1">
                    Fallback URL (when inactive/expired)
                  </label>
                  <input
                    id="fallbackUrl"
                    type="url"
                    placeholder="https://fallback.example.com"
                    value={fallbackUrl}
                    onChange={(e) => setFallbackUrl(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <p className="mt-1 text-xs text-gray-500">Used when QR is deactivated or subscription expires.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="subscriptionStatus" className="block text-sm font-medium text-gray-700 mb-1">
                      Subscription Status
                    </label>
                    <select
                      id="subscriptionStatus"
                      value={subscriptionStatus}
                      onChange={(e) => setSubscriptionStatus(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="pending">Pending</option>
                      <option value="active">Active</option>
                      <option value="expired">Expired</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="subscriptionExpiresAt" className="block text-sm font-medium text-gray-700 mb-1">
                      Expires At (Optional)
                    </label>
                    <input
                      id="subscriptionExpiresAt"
                      type="date"
                      value={subscriptionExpiresAt}
                      onChange={(e) => setSubscriptionExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-gray-200">
                  <button
                    onClick={handleSaveBasic}
                    disabled={saving}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                  {success && <span className="flex items-center text-sm text-green-600">{success}</span>}
                  {error && <span className="flex items-center text-sm text-red-600">{error}</span>}
                </div>
              </div>
            </section>

            {/* Client Assignment */}
            <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Client Assignment</h2>
              <div className="space-y-4">
                {qrCode.client ? (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-green-900">Assigned to: {qrCode.client.name}</p>
                        <p className="text-sm text-green-700">{qrCode.client.email || 'No email'} • {qrCode.client.company || 'No company'}</p>
                      </div>
                      <span className="text-sm text-green-600">Client owns this QR code</span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                    <p className="text-yellow-800">No client assigned — Available for reassignment</p>
                    <p className="text-sm text-yellow-600 mt-1">Assign a client to track ownership and enable reassignment workflow.</p>
                  </div>
                )}
              </div>
            </section>

            {/* Destination History */}
            <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900">Destination Change History</h2>
                <button
                  onClick={() => setShowHistory(!showHistory)}
                  className="text-sm text-blue-600 hover:text-blue-500"
                >
                  {showHistory ? 'Hide' : 'Show'} History ({qrCode.destinationHistory?.length || 0})
                </button>
              </div>
              
              {showHistory && (
                <div className="space-y-2">
                  {qrCode.destinationHistory && qrCode.destinationHistory.length > 0 ? (
                    qrCode.destinationHistory.map((change) => (
                      <div key={change.id} className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                              <span className="font-mono">{new Date(change.changed_at).toLocaleString()}</span>
                              {change.change_reason && <span className="text-yellow-600">{change.change_reason}</span>}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                              <div>
                                <span className="text-gray-500">From:</span>
                                <code className="block mt-1 text-xs bg-white p-2 rounded border break-all">{change.old_destination || '(empty)'}</code>
                              </div>
                              <div>
                                <span className="text-gray-500">To:</span>
                                <code className="block mt-1 text-xs bg-white p-2 rounded border break-all">{change.new_destination || '(empty)'}</code>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      <p>No destination changes recorded yet.</p>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Right: Live QR Preview */}
          <div className="lg:col-span-1">
            <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 sticky top-24">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Live QR Preview</h2>
              
              <div className="text-center mb-4">
                {qrImage ? (
                  <img
                    src={qrImage}
                    alt={`QR code for ${qrCode.slug}`}
                    className="mx-auto border border-gray-200 rounded"
                    width={256}
                    height={256}
                  />
                ) : (
                  <div className="w-64 h-64 mx-auto border border-gray-200 rounded flex items-center justify-center text-gray-400">
                    Generating...
                  </div>
                )}
              </div>

              <div className="space-y-2 text-sm text-gray-600 mb-4">
                <p><strong>Permanent QR URL:</strong></p>
                <code className="block mt-1 text-xs bg-gray-100 p-2 rounded break-all">{qrUrl}</code>
                <p className="mt-2 text-xs text-gray-500">This URL never changes. Print this QR code.</p>
              </div>

              <div className="space-y-2 text-sm text-gray-600 mb-4">
                <p><strong>Current Destination:</strong></p>
                <code className="block mt-1 text-xs bg-gray-100 p-2 rounded break-all text-blue-600">{qrCode.root_url || '(none set)'}</code>
              </div>

              {fallbackUrl && (
                <div className="space-y-2 text-sm text-gray-600 mb-4">
                  <p><strong>Fallback Destination:</strong></p>
                  <code className="block mt-1 text-xs bg-gray-100 p-2 rounded break-all text-purple-600">{fallbackUrl}</code>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 mb-4">
                <Link
                  href={`/api/qr/${qrCode.id}/download?format=png`}
                  className="px-3 py-2 bg-gray-900 text-white text-sm rounded-lg hover:bg-gray-700 transition-colors text-center"
                >
                  Download PNG
                </Link>
                <Link
                  href={`/api/qr/${qrCode.id}/download?format=svg`}
                  className="px-3 py-2 bg-gray-100 text-gray-900 text-sm rounded-lg hover:bg-gray-200 transition-colors text-center"
                >
                  Download SVG
                </Link>
              </div>

              <button
                onClick={() => navigator.clipboard.writeText(qrUrl)}
                className="w-full px-3 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Copy QR Link
              </button>

              <div className="mt-4 pt-4 border-t border-gray-200 text-xs text-gray-500 space-y-1">
                <p>Mode: Redirect Only</p>
                <p>Created: {new Date(qrCode.created_at).toLocaleDateString()}</p>
                <p>Last Modified: {new Date(qrCode.updated_at).toLocaleDateString()}</p>
                {qrCode.last_destination_change && (
                  <p>Last Destination Change: {new Date(qrCode.last_destination_change).toLocaleDateString()}</p>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}