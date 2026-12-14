import React, { useState } from 'react';
import { Download, FolderArchive } from 'lucide-react';
import { MODULE_URLS, apiUrl } from '../lib/apiConfig';
import { ExportsModal } from './ExportsModal';

interface ModuleFooterProps {
  activeModule: 'website' | 'studio' | 'admin' | 'all';
}

export const ModuleFooter: React.FC<ModuleFooterProps> = ({ activeModule }) => {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <footer className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white/60 dark:bg-zinc-950/60 mt-10 pb-20 md:pb-6">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-display font-bold text-zinc-900 dark:text-zinc-100">AZP</span>
            <span aria-hidden="true">·</span>
            <a
              href={MODULE_URLS.website}
              className={activeModule === 'website' || activeModule === 'all' ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'hover:text-zinc-900 dark:hover:text-zinc-100'}
            >
              All-in-One (/index.html)
            </a>
            <a
              href={MODULE_URLS.studio}
              className={activeModule === 'studio' ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'hover:text-zinc-900 dark:hover:text-zinc-100'}
            >
              Creator Studio (/studio/index.html)
            </a>
            <a
              href={MODULE_URLS.admin}
              className={activeModule === 'admin' ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'hover:text-zinc-900 dark:hover:text-zinc-100'}
            >
              Admin Panel (/admin/index.html)
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors font-semibold"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>All ZIPs Guide</span>
            </button>
            <a
              href={apiUrl('/api/exports/azp-all-in-one.zip')}
              download="azp-all-in-one.zip"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 transition-colors font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>All-in-One .zip</span>
            </a>
            <a
              href={apiUrl('/api/exports/azp-admin.zip')}
              download="azp-admin.zip"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-amber-500 transition-colors font-medium"
            >
              <Download className="w-3.5 h-3.5 text-amber-500" />
              <span>Admin .zip</span>
            </a>
            <a
              href={apiUrl('/api/exports/azp-studio.zip')}
              download="azp-studio.zip"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-amber-500 transition-colors font-medium"
            >
              <Download className="w-3.5 h-3.5 text-amber-500" />
              <span>Studio .zip</span>
            </a>
            <a
              href={apiUrl('/api/exports/azp-website.zip')}
              download="azp-website.zip"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-amber-500 transition-colors font-medium"
            >
              <Download className="w-3.5 h-3.5 text-amber-500" />
              <span>Website .zip</span>
            </a>
          </div>
        </div>
      </footer>

      <ExportsModal open={modalOpen} activeModule={activeModule} onClose={() => setModalOpen(false)} />
    </>
  );
};
