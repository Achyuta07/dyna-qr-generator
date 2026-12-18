'use client';

import { Suspense } from 'react';
import ErrorPageContent from './ErrorPageContent';

export default function ErrorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">Loading...</div>}>
      <ErrorPageContent />
    </Suspense>
  );
}