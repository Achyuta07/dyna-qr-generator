'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { extractVideoId, getEmbedUrl, getThumbnailUrl } from '@/lib/youtube';

interface QRCodeEditorProps {
  qrCode: {
    id: string;
    name: string;
    slug: string;
    mode: 'redirect' | 'youtube_stack';
    root_url: string;
    active: boolean;
    scan_count: number;
    created_at: string;
    updated_at: string;
  };
  youtubeItems: Array<{ id: string; title: string; url: string; position: number }>;
  appUrl: string;
}

export default function QRCodeEditor({ qrCode, youtubeItems, appUrl }: QRCodeEditorProps) {
  const router = useRouter();
  const [name, setName] = useState(qrCode.name);
  const [active, setActive] = useState(qrCode.active);
  const [mode, setMode] = useState(qrCode.mode);
  const [rootUrl, setRootUrl] = useState(qrCode.root_url);
  const [items, setItems] = useState(youtubeItems);
  const [qrImage, setQrImage] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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

  // Save basic info (name, active, mode, root_url)
  async function handleSaveBasic() {
    setSaving(true);
    setError('');
    setSuccess('');
    
    try {
      const res = await fetch(`/api/qr/${qrCode.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, active, mode, root_url: rootUrl }),
      });

      if (!res.ok) throw new Error('Failed to save');
      
      setSuccess('Saved!');
      setTimeout(() => setSuccess(''), 2000);
      
      // If mode changed, reload to fetch YouTube items
      if (mode !== qrCode.mode) {
        router.refresh();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  // YouTube item management
  async function fetchItems() {
    const res = await fetch(`/api/qr/${qrCode.id}/youtube`);
    if (res.ok) {
      const data = await res.json();
      setItems(data.items || []);
    }
  }

  async function addItem(title: string, url: string) {
    setError('');
    const res = await fetch(`/api/qr/${qrCode.id}/youtube`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, url }),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error?.message || 'Failed to add');
    }
    await fetchItems();
  }

  async function updateItem(itemId: string, updates: { title?: string; url?: string; position?: number }) {
    const res = await fetch(`/api/qr/${qrCode.id}/youtube/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error?.message || 'Failed to update');
    }
    await fetchItems();
  }

  async function deleteItem(itemId: string) {
    if (!confirm('Delete this video?')) return;
    const res = await fetch(`/api/qr/${qrCode.id}/youtube/${itemId}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete');
    await fetchItems();
  }

  function moveItem(itemId: string, direction: 'up' | 'down') {
    const item = items.find(i => i.id === itemId);
    if (!item) return;
    
    const currentIndex = items.findIndex(i => i.id === itemId);
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const newPosition = items[targetIndex].position;
    updateItem(itemId, { position: newPosition });
  }

  // Handle delete QR code
  async function handleDelete() {
    if (!confirm('Delete this QR code permanently?')) return;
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

  const qrUrl = `${appUrl}/r/${qrCode.slug}`;
  const stackUrl = `${appUrl}/s/${qrCode.slug}`;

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
              <p className="text-sm text-gray-500">Slug: {qrCode.slug} • {qrCode.scan_count} scans</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={stackUrl}
              target="_blank"
              className="px-3 py-1.5 text-sm bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 transition-colors"
            >
              View Stack Page
            </Link>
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
          {/* Left: Settings + YouTube Stack */}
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
                  <label className="block text-sm font-medium text-gray-700 mb-2">Mode</label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="mode"
                        value="redirect"
                        checked={mode === 'redirect'}
                        onChange={() => setMode('redirect')}
                        className="h-4 w-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700">Redirect Link</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="mode"
                        value="youtube_stack"
                        checked={mode === 'youtube_stack'}
                        onChange={() => setMode('youtube_stack')}
                        className="h-4 w-4 text-purple-600 border-gray-300 focus:ring-purple-500"
                      />
                      <span className="text-sm text-gray-700">YouTube Stack</span>
                    </label>
                  </div>
                </div>

                {mode === 'redirect' && (
                  <div>
                    <label htmlFor="rootUrl" className="block text-sm font-medium text-gray-700 mb-1">
                      Target URL
                    </label>
                    <input
                      id="rootUrl"
                      type="url"
                      placeholder="https://example.com"
                      value={rootUrl}
                      onChange={(e) => setRootUrl(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <p className="mt-1 text-xs text-gray-500">Changes apply immediately to printed QR codes</p>
                  </div>
                )}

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

            {/* YouTube Stack Editor */}
            {mode === 'youtube_stack' && (
              <section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">YouTube Stack Editor</h2>
                
                <YouTubeStackEditor
                  items={items}
                  onAdd={addItem}
                  onUpdate={updateItem}
                  onDelete={deleteItem}
                  onMove={moveItem}
                />
              </section>
            )}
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
                <p><strong>Redirect URL:</strong> <code className="block mt-1 text-xs bg-gray-100 p-2 rounded break-all">{qrUrl}</code></p>
                {mode === 'youtube_stack' && (
                  <p><strong>Stack Page:</strong> <code className="block mt-1 text-xs bg-gray-100 p-2 rounded break-all">{stackUrl}</code></p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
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
                className="w-full mt-3 px-3 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Copy Link
              </button>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

// YouTube Stack Editor Sub-component
function YouTubeStackEditor({
  items,
  onAdd,
  onUpdate,
  onDelete,
  onMove,
}: {
  items: Array<{ id: string; title: string; url: string; position: number }>;
  onAdd: (title: string, url: string) => Promise<void>;
  onUpdate: (id: string, updates: { title?: string; url?: string; position?: number }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onMove: (id: string, direction: 'up' | 'down') => void;
}) {
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');

  async function handleAdd() {
    if (!newTitle.trim() || !newUrl.trim()) return;
    setAdding(true);
    try {
      await onAdd(newTitle.trim(), newUrl.trim());
      setNewTitle('');
      setNewUrl('');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to add');
    } finally {
      setAdding(false);
    }
  }

  function startEdit(item: { id: string; title: string; url: string }) {
    setEditId(item.id);
    setEditTitle(item.title);
    setEditUrl(item.url);
  }

  async function saveEdit() {
    if (!editId) return;
    try {
      await onUpdate(editId, { title: editTitle.trim(), url: editUrl.trim() });
      setEditId(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to update');
    }
  }

  function getVideoId(url: string) {
    return extractVideoId(url);
  }

  return (
    <div className="space-y-4">
      {/* Add New Item */}
      <div className="bg-gray-50 rounded-lg p-4 space-y-3">
        <h3 className="font-medium text-gray-900">Add YouTube Video</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            placeholder="Video title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          />
          <input
            type="url"
            placeholder="YouTube URL (watch, youtu.be, shorts)"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          />
        </div>
        <button
          onClick={handleAdd}
          disabled={adding || !newTitle.trim() || !newUrl.trim()}
          className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50"
        >
          {adding ? 'Adding...' : 'Add Video'}
        </button>
      </div>

      {/* Items List */}
      {items.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <svg className="mx-auto h-12 w-12 text-gray-300 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          <p>No videos added yet</p>
        </div>
      ) : (
        <div className="space-y-3" role="list">
          {items.map((item, index) => {
            const videoId = getVideoId(item.url);
            const isEditing = editId === item.id;
            
            return (
              <div
                key={item.id}
                className="bg-gray-50 rounded-lg border border-gray-200 p-4 space-y-3"
                role="listitem"
              >
                <div className="flex items-start gap-3">
                  <div className="flex flex-col items-center gap-1 text-gray-400">
                    <button
                      onClick={() => onMove(item.id, 'up')}
                      disabled={index === 0}
                      className="p-1 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed"
                      aria-label="Move up"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                      </svg>
                    </button>
                    <span className="text-sm font-mono text-gray-600">{index + 1}</span>
                    <button
                      onClick={() => onMove(item.id, 'down')}
                      disabled={index === items.length - 1}
                      className="p-1 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed"
                      aria-label="Move down"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7v-18" />
                      </svg>
                    </button>
                  </div>

                  {videoId && (
                    <div className="relative w-24 h-13.5 bg-gray-200 rounded flex-shrink-0 overflow-hidden">
                      <img
                        src={getThumbnailUrl(videoId, 'mq')}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full px-3 py-2 border border-purple-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        />
                        <input
                          type="url"
                          value={editUrl}
                          onChange={(e) => setEditUrl(e.target.value)}
                          className="w-full px-3 py-2 border border-purple-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={saveEdit}
                            className="px-3 py-1.5 text-sm bg-purple-600 text-white rounded hover:bg-purple-700"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditId(null)}
                            className="px-3 py-1.5 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="font-medium text-gray-900 truncate">{item.title}</p>
                        <p className="text-sm text-gray-500 truncate font-mono">{item.url}</p>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {isEditing ? null : (
                      <>
                        <button
                          onClick={() => startEdit(item)}
                          className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-200 rounded transition-colors"
                          aria-label="Edit"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => onDelete(item.id)}
                          className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                          aria-label="Delete"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}