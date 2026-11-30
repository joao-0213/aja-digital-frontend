'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { videoSource } from '@/lib/material-video';

export function MaterialVideo({ url, title }: { url?: string; title: string }) {
  const source = videoSource(url ?? '');
  const [failed, setFailed] = useState(false);

  if (!source) {
    return (
      <section
        aria-label="Vídeo de apoio"
        className="border-b border-slate-200 bg-slate-50 px-6 py-4"
      >
        <p role="status" className="text-sm text-slate-500">
          Vídeo indisponível.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Vídeo de apoio" className="border-b border-slate-200 bg-slate-50">
      {source.embed && !failed && (
        <div className="bg-slate-950">
          <iframe
            title={`Vídeo: ${title}`}
            src={source.embed}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onError={() => setFailed(true)}
            className="block aspect-video w-full border-0"
          />
        </div>
      )}
      <div className="flex items-center justify-end px-4 py-2.5 sm:px-6">
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-200 hover:bg-brand-50/40 hover:text-brand-700"
        >
          <ExternalLink aria-hidden="true" className="size-3.5" />
          Abrir em outra aba
        </a>
      </div>
    </section>
  );
}
