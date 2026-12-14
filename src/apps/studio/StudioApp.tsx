import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Clapperboard, FolderArchive, Home, LogIn, LogOut, ShieldCheck, X } from 'lucide-react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { StudioSection } from '../../components/StudioSection';
import { ModuleFooter } from '../../components/ModuleFooter';
import { ThemeControl } from '../../components/ThemeControl';
import { ExportsModal } from '../../components/ExportsModal';
import { MODULE_URLS } from '../../lib/apiConfig';
import {
  applyThemeToDocument,
  readStoredAccentTheme,
  readStoredDarkMode,
  type AZPAccentTheme,
} from '../../lib/theme';
import { auth, signInWithGoogleOnly, signOutAccount } from '../../lib/firebase';
import { checkIsAdmin, ensureUserAccountAndChannel, fetchStudioVideos } from '../../lib/azpService';
import type { ChannelProfile, VideoItem } from '../../types/azp';

export const StudioApp: React.FC = () => {
  const [darkMode, setDarkMode] = useState<boolean>(() => readStoredDarkMode());
  const [accentTheme, setAccentTheme] = useState<AZPAccentTheme>(() => readStoredAccentTheme());
  const [exportsModalOpen, setExportsModalOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [myChannel, setMyChannel] = useState<ChannelProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [studioVideos, setStudioVideos] = useState<VideoItem[]>([]);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    applyThemeToDocument(darkMode, accentTheme);
  }, [darkMode, accentTheme]);

  useEffect(() => {
    const onStorage = () => {
      setDarkMode(readStoredDarkMode());
      setAccentTheme(readStoredAccentTheme());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const loadStudio = useCallback(async (user: User) => {
    const [channel, adminFlag, myVids] = await Promise.all([
      ensureUserAccountAndChannel(user),
      checkIsAdmin(user).catch(() => false),
      fetchStudioVideos(user.uid).catch(() => []),
    ]);
    setMyChannel(channel);
    setIsAdmin(adminFlag);
    setStudioVideos(myVids);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (user) {
        void loadStudio(user).catch((err) => {
          setAuthError(err instanceof Error ? err.message : 'Unable to load Studio workspace.');
        });
      } else {
        setMyChannel(null);
        setIsAdmin(false);
        setStudioVideos([]);
      }
    });
    return unsub;
  }, [loadStudio]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogleOnly();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was canceled.');
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-100 azp-stage-backdrop flex flex-col">
        {/* Strict 3-Zone Top Bar */}
        <header className="sticky top-0 z-40 h-14 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
            <a
              href={MODULE_URLS.website}
              className="font-display text-xl font-extrabold tracking-tight text-zinc-950 dark:text-amber-400 whitespace-nowrap shrink-0"
            >
              AZP Studio
            </a>

            <nav aria-label="Studio navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
              <a
                href={MODULE_URLS.website}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors"
              >
                Website
              </a>
              <span className="whitespace-nowrap shrink-0 py-1 border-b-2 border-amber-500 text-zinc-950 dark:text-zinc-50">
                Studio
              </span>
              <a
                href={MODULE_URLS.admin}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors"
              >
                Admin
              </a>
            </nav>

            <div className="shrink-0">
              {!authReady ? (
                <div className="w-24 h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
              ) : currentUser ? (
                <button
                  type="button"
                  onClick={() => signOutAccount()}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold hover:bg-amber-400 min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Google Sign In</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Workspace Toolbar */}
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <a
              href={MODULE_URLS.website}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
            >
              Website
            </a>
            <span className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm">
              Studio
            </span>
            <a
              href={MODULE_URLS.admin}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
            >
              Admin
            </a>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExportsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap shrink-0"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>ZIP Files</span>
            </button>

            <ThemeControl
              darkMode={darkMode}
              accentTheme={accentTheme}
              onToggleDark={() => setDarkMode((d) => !d)}
              onSelectAccent={setAccentTheme}
            />
          </div>
        </div>

        {authError && (
          <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 mt-3">
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-500 flex items-center justify-between">
              <span>{authError}</span>
              <button type="button" onClick={() => setAuthError('')}>
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 pt-4">
          <StudioSection
            currentUser={currentUser}
            channel={myChannel}
            studioVideos={studioVideos}
            onRequireSignIn={handleGoogleSignIn}
            onRefreshStudio={async () => {
              if (currentUser) await loadStudio(currentUser);
            }}
            onWatchVideo={(vid) => {
              const sep = MODULE_URLS.website.includes('?') ? '&' : '?';
              window.location.href = `${MODULE_URLS.website}${sep}v=${encodeURIComponent(vid.id)}`;
            }}
          />
        </main>

        <ModuleFooter activeModule="studio" />

        <ExportsModal
          open={exportsModalOpen}
          activeModule="studio"
          onClose={() => setExportsModalOpen(false)}
        />

        <nav
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md grid grid-cols-3 items-center"
        >
          <a href={MODULE_URLS.website} className="flex flex-col items-center justify-center min-h-[44px] text-zinc-500">
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Website</span>
          </a>
          <span className="flex flex-col items-center justify-center min-h-[44px] text-amber-500">
            <Clapperboard className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Studio</span>
          </span>
          <a
            href={MODULE_URLS.admin}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              isAdmin ? 'text-zinc-500' : 'text-zinc-500'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Admin</span>
          </a>
        </nav>
      </div>
    </ErrorBoundary>
  );
};

export default StudioApp;
