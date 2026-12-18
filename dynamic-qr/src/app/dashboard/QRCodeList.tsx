'use client';

import { useState } from 'react';
import Link from 'next/link';
import { QRCodeRow } from './QRCodeRow';
import { CreateQRDialog } from './CreateQRDialog';

interface QRCodeListProps {
  qrCodes: Array<{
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
  }>;
  appUrl: string;
}

export default function QRCodeList({ qrCodes, appUrl }: QRCodeListProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    if (!confirm('Delete this QR code? This cannot be undone.')) return;
    
    setDeletingId(id);
    try {
      const res = await fetch(`/api/qr/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete');
      window.location.reload();
    } catch (err) {
      alert('Failed to delete QR code');
      setDeletingId(null);
    }
  }

  if (qrCodes.length === 0) {
    return (
      <div className="text-center py-16">
        <svg className="mx-auto h-16 w-16 text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v16m8-8H4" />
        </svg>
        <h2 className="text-xl font-medium text-gray-900 mb-2">No QR codes yet</h2>
        <p className="text-gray-500 mb-6">Create your first dynamic QR code</p>
        <CreateQRDialog />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full" role="table">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Slug</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Destination</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Scans</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Subscription</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {qrCodes.map((qr) => (
              <QRCodeRow
                key={qr.id}
                qr={qr}
                appUrl={appUrl}
                onDelete={() => handleDelete(qr.id)}
                isDeleting={deletingId === qr.id}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

