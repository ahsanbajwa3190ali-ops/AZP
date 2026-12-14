import React, { useEffect } from 'react';
import { Clapperboard, Download, ExternalLink, Globe, Layers, ShieldCheck, X } from 'lucide-react';
import { MODULE_URLS, apiUrl } from '../lib/apiConfig';

interface ExportsModalProps {
  open: boolean;
  activeModule: 'website' | 'studio' | 'admin' | 'all';
  onClose: () => void;
}

const PACKAGES = [
  {
    id: 'all' as const,
    name: 'AZP All-in-One (Main)',
    zipFile: 'azp-all-in-one.zip',
    entryFile: 'index.html',
    summary: 'Complete preview in one root index.html: Website, Shorts, Player Ads, Creator Studio, and Admin Panel.',
    liveUrl: () => MODULE_URLS.website,
    downloadPath: '/api/exports/azp-all-in-one.zip',
    Icon: Layers,
  },
  {
    id: 'admin' as const,
    name: 'AZP Admin Panel',
    zipFile: 'azp-admin.zip',
    entryFile: 'index.html',
    summary: 'Users & creators revenue table, monetization approval queue, copyright claims, policy bans, and 12-key pool.',
    liveUrl: () => MODULE_URLS.admin,
    downloadPath: '/api/exports/azp-admin.zip',
    Icon: ShieldCheck,
  },
  {
    id: 'studio' as const,
    name: 'AZP Creator Studio',
    zipFile: 'azp-studio.zip',
    entryFile: 'index.html',
    summary: 'Video & Shorts uploader, copyright check, 5-level & Shorts monetization tracker, and channel manager.',
    liveUrl: () => MODULE_URLS.studio,
    downloadPath: '/api/exports/azp-studio.zip',
    Icon: Clapperboard,
  },
  {
    id: 'website' as const,
    name: 'AZP Website',
    zipFile: 'azp-website.zip',
    entryFile: 'index.html',
    summary: 'Home feed, Shorts vertical player, Trending, Watch page, Watch Later, Playlists, and pre-roll ad player.',
    liveUrl: () => MODULE_URLS.website,
    downloadPath: '/api/exports/azp-website.zip',
    Icon: Globe,
  },
];

export const ExportsModal: React.FC<ExportsModalProps> = ({ open, activeModule, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="azp-exports-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div>
            <h2 id="azp-exports-title" className="font-display text-lg font-bold text-zinc-950 dark:text-zinc-50">
              Connected Standalone ZIP Packages
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Download the unified <span className="font-mono">azp-all-in-one.zip</span> or individual module packages — each starts from root <span className="font-mono">index.html</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download center"
            className="min-w-[36px] min-h-[36px] rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 overflow-y-auto">
          {PACKAGES.map((pkg) => {
            const Icon = pkg.Icon;
            const isCurrent = activeModule === pkg.id;
            return (
              <div
                key={pkg.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                  isCurrent
                    ? 'border-amber-500/70 bg-amber-500/5'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="w-5 h-5 text-amber-500 shrink-0" />
                    <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                      {pkg.entryFile}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-sm text-zinc-950 dark:text-zinc-100">
                    {pkg.name}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {pkg.summary}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                  <a
                    href={apiUrl(pkg.downloadPath)}
                    download={pkg.zipFile}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold hover:bg-amber-400 transition-colors min-h-[38px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{pkg.zipFile}</span>
                  </a>
                  <a
                    href={pkg.liveUrl()}
                    onClick={onClose}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-amber-500 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isCurrent ? 'Current View' : `Open ${pkg.name}`}</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            After unzipping any folder, run <span className="font-mono text-zinc-900 dark:text-zinc-200">npm install &amp;&amp; npm run dev</span> and configure <span className="font-mono">.env</span> URLs to link deployments.
          </span>
          <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
            Shared Firebase + 12-Key API Pool
          </span>
        </div>
      </div>
    </div>
  );
};
