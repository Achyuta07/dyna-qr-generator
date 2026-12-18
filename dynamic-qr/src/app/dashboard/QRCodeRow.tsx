'use client';

import { useState } from 'react';
import Link from 'next/link';

interface QRCodeRowProps {
  qr: {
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
  };
  appUrl: string;
  onDelete: () => void;
  isDeleting: boolean;
}

export function QRCodeRow({ qr, appUrl, onDelete, isDeleting }: QRCodeRowProps) {
  const [copySuccess, setCopySuccess] = useState<string | null>(null);

  const qrUrl = `${appUrl}/r/${qr.slug}`;

  async function handleCopy() {
    await navigator.clipboard.writeText(qrUrl);
    setCopySuccess(qr.id);
    setTimeout(() => setCopySuccess(null), 2000);
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function getSubscriptionBadge(status: string, expiresAt: string | null) {
    switch (status) {
      case 'active':
        return <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">Active</span>;
      case 'expired':
        return <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-800">Expired</span>;
      case 'cancelled':
        return <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-800">Cancelled</span>;
      case 'pending':
        return <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-yellow-100 text-yellow-800">Pending</span>;
      default:
        return <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-800">{status}</span>;
    }
  }

  return (
    <tr className={isDeleting ? 'opacity-50' : ''}>
      <td className="px-4 py-3">
        <Link
          href={`/dashboard/${qr.id}`}
          className="font-medium text-gray-900 hover:text-blue-600"
        >
          {qr.name}
        </Link>
      </td>
      <td className="px-4 py-3">
        <code className="text-sm text-gray-600 font-mono">{qr.slug}</code>
      </td>
      <td className="px-4 py-3 max-w-xs">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600 truncate block" title={qr.root_url || '(empty)'}>
            {qr.root_url || '<span class="text-gray-400">(empty)</span>'}
          </span>
        </div>
      </td>
      <td className="px-4 py-3 text-sm text-gray-900 font-mono tabular-nums">
        {qr.scan_count}
      </td>
      <td className="px-4 py-3">
        {getSubscriptionBadge(qr.subscription_status, qr.subscription_expires_at)}
      </td>
      <td className="px-4 py-3">
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={qr.active}
            onChange={async (e) => {
              try {
                await fetch(`/api/qr/${qr.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ active: e.target.checked }),
                });
                window.location.reload();
              } catch {
                e.target.checked = !e.target.checked;
                alert('Failed to update status');
              }
            }}
            className="sr-only peer"
            disabled={isDeleting}
          />
          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
        </label>
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex items-center justify-end gap-2">
          {/* Copy Link */}
          <button
            onClick={handleCopy}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Copy QR link"
            aria-label="Copy QR link"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
            </svg>
            {copySuccess === qr.id && (
              <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-xs bg-gray-900 text-white px-2 py-1 rounded">Copied!</span>
            )}
          </button>

          {/* Download PNG */}
          <Link
            href={`/api/qr/${qr.id}/download?format=png`}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Download PNG"
            aria-label="Download PNG"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
          </Link>

          {/* Download SVG */}
          <Link
            href={`/api/qr/${qr.id}/download?format=svg`}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Download SVG"
            aria-label="Download SVG"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
          </Link>

          {/* Edit */}
          <Link
            href={`/dashboard/${qr.id}`}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Edit"
            aria-label="Edit"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </Link>

          {/* Delete */}
          <button
            onClick={onDelete}
            disabled={isDeleting}
            className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
            title="Delete"
            aria-label="Delete"
          >
            {isDeleting ? (
              <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            )}
          </button>
        </div>
      </td>
    </tr>
  );
}