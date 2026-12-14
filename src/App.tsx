import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  Clapperboard,
  Flame,
  FolderArchive,
  Home,
  Library,
  LogIn,
  LogOut,
  Maximize2,
  Search,
  ShieldCheck,
  Smartphone,
  Tv,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WebsiteSection } from './components/WebsiteSection';
import { WatchView } from './components/WatchView';
import { StudioSection } from './components/StudioSection';
import { AdminSection } from './components/AdminSection';
import { ModuleFooter } from './components/ModuleFooter';
import { ThemeControl } from './components/ThemeControl';
import { ExportsModal } from './components/ExportsModal';
import { apiUrl } from './lib/apiConfig';
import {
  applyThemeToDocument,
  readStoredAccentTheme,
  readStoredDarkMode,
  type AZPAccentTheme,
} from './lib/theme';
import { auth, signInWithGoogleOnly, signOutAccount } from './lib/firebase';
import {
  checkIsAdmin,
  ensureUserAccountAndChannel,
  fetchAllChannels,
  fetchNotifications,
  fetchPublicVideos,
  fetchStudioVideos,
  fetchUserPlaylists,
  fetchUserReactions,
  fetchUserSubscriptions,
  fetchWatchHistory,
  markNotificationRead,
  toggleChannelSubscription,
  toggleVideoReaction,
  upsertPlaylist,
} from './lib/azpService';
import type {
  AppSection,
  ChannelProfile,
  NotificationItem,
  PlaylistItem,
  SubscriptionItem,
  VideoCategory,
  VideoItem,
  WatchHistoryEntry,
  WebsiteTab,
} from './types/azp';

const WATCH_LATER_PLAYLIST_ID_PREFIX = 'watchlater_';

function resolveMediaUrl(raw: string): string {
  if (!raw) return raw;
  if (raw.startsWith('/api/')) return apiUrl(raw);
  return raw;
}

function getInitialSection(): AppSection {
  if (typeof window === 'undefined') return 'website';
  const sec = new URLSearchParams(window.location.search).get('section');
  if (sec === 'studio' || sec === 'admin') return sec;
  return 'website';
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => readStoredDarkMode());
  const [accentTheme, setAccentTheme] = useState<AZPAccentTheme>(() => readStoredAccentTheme());
  const [exportsModalOpen, setExportsModalOpen] = useState(false);

  const [activeSection, setActiveSection] = useState<AppSection>(getInitialSection);
  const [websiteTab, setWebsiteTab] = useState<WebsiteTab>('home');
  const [selectedCategory, setSelectedCategory] = useState<VideoCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [myChannel, setMyChannel] = useState<ChannelProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState('');

  const [showcaseVideos, setShowcaseVideos] = useState<VideoItem[]>([]);
  const [firestoreVideos, setFirestoreVideos] = useState<VideoItem[]>([]);
  const [studioVideos, setStudioVideos] = useState<VideoItem[]>([]);
  const [channels, setChannels] = useState<ChannelProfile[]>([]);
  const [reactions, setReactions] = useState<Record<string, 'like' | 'dislike'>>({});
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [watchHistory, setWatchHistory] = useState<WatchHistoryEntry[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [activeWatchVideo, setActiveWatchVideo] = useState<VideoItem | null>(null);
  const [resumeTimeSec, setResumeTimeSec] = useState(0);
  const [miniPlayerVideo, setMiniPlayerVideo] = useState<VideoItem | null>(null);
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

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

  const loadPublicCatalog = useCallback(async () => {
    const [showcaseResp, pubVideos, pubChannels] = await Promise.all([
      fetch(apiUrl('/api/showcase'))
        .then((r) => (r.ok ? (r.json() as Promise<{ items?: Array<Record<string, unknown>> }>) : { items: [] }))
        .catch(() => ({ items: [] })),
      fetchPublicVideos().catch(() => []),
      fetchAllChannels().catch(() => []),
    ]);

    const mappedShowcase: VideoItem[] = (showcaseResp.items ?? []).map((item) => ({
      id: String(item.id ?? ''),
      ownerId: String(item.ownerId ?? 'showcase'),
      ownerName: String(item.ownerName ?? 'AZP'),
      ownerHandle: String(item.ownerHandle ?? 'azp'),
      ownerAvatar: String(item.ownerAvatar ?? ''),
      title: String(item.title ?? ''),
      description: String(item.description ?? ''),
      category: (item.category as VideoCategory) ?? 'Cinema',
      format: item.format === 'short' ? 'short' : 'video',
      visibility: 'public',
      moderationStatus: 'approved',
      videoUrl: resolveMediaUrl(String(item.videoUrl ?? '')),
      thumbnailUrl: String(item.thumbnailUrl ?? ''),
      durationSec: Number(item.durationSec ?? 12),
      tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
      viewsCount: Number(item.viewsCount ?? 0),
      likesCount: Number(item.likesCount ?? 0),
      dislikesCount: Number(item.dislikesCount ?? 0),
      commentsCount: Number(item.commentsCount ?? 0),
      createdAtMs: Date.now() - 86400000,
      updatedAtMs: Date.now() - 86400000,
      publishedLabel: String(item.publishedLabel ?? 'Featured'),
      isShowcaseFallback: true,
    }));

    setShowcaseVideos(mappedShowcase);
    setFirestoreVideos(
      pubVideos.map((v) => ({
        ...v,
        videoUrl: resolveMediaUrl(v.videoUrl),
      })),
    );
    setChannels(pubChannels);
  }, []);

  const loadUserWorkspace = useCallback(async (user: User) => {
    const [channel, adminFlag, myVids, myReacts, mySubs, myHistory, myLists, myNotifs] = await Promise.all([
      ensureUserAccountAndChannel(user),
      checkIsAdmin(user).catch(() => false),
      fetchStudioVideos(user.uid).catch(() => []),
      fetchUserReactions(user.uid).catch(() => ({})),
      fetchUserSubscriptions(user.uid).catch(() => []),
      fetchWatchHistory(user.uid).catch(() => []),
      fetchUserPlaylists(user.uid).catch(() => []),
      fetchNotifications(user.uid).catch(() => []),
    ]);
    setMyChannel(channel);
    setIsAdmin(adminFlag);
    setStudioVideos(
      myVids.map((v) => ({
        ...v,
        videoUrl: resolveMediaUrl(v.videoUrl),
      })),
    );
    setReactions(myReacts);
    setSubscriptions(mySubs);
    setWatchHistory(myHistory);
    setPlaylists(myLists);
    setNotifications(myNotifs);
  }, []);

  useEffect(() => {
    void loadPublicCatalog();
  }, [loadPublicCatalog]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (user) {
        void loadUserWorkspace(user).catch((err) => {
          console.error('Failed loading workspace:', err);
          setAuthError(err instanceof Error ? err.message : 'Unable to load your workspace.');
        });
      } else {
        setMyChannel(null);
        setIsAdmin(false);
        setStudioVideos([]);
        setReactions({});
        setSubscriptions([]);
        setWatchHistory([]);
        setPlaylists([]);
        setNotifications([]);
      }
    });
    return unsub;
  }, [loadUserWorkspace]);

  const allPublicVideos = useMemo(() => {
    const ids = new Set(firestoreVideos.map((v) => v.id));
    return [...firestoreVideos, ...showcaseVideos.filter((v) => !ids.has(v.id))];
  }, [firestoreVideos, showcaseVideos]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const vid = params.get('v');
    if (vid && allPublicVideos.length > 0 && !activeWatchVideo) {
      const found = allPublicVideos.find((v) => v.id === vid);
      if (found) {
        setActiveSection('website');
        setActiveWatchVideo(found);
      }
    }
  }, [allPublicVideos, activeWatchVideo]);

  const switchSection = (next: AppSection) => {
    setActiveSection(next);
    setProfileMenuOpen(false);
    if (next !== 'website') {
      setActiveWatchVideo(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogleOnly();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was canceled.');
    }
  };

  const watchLaterPlaylistId = currentUser ? `${WATCH_LATER_PLAYLIST_ID_PREFIX}${currentUser.uid}` : '';
  const watchLaterPlaylist = playlists.find((p) => p.id === watchLaterPlaylistId);
  const watchLaterIds = useMemo(
    () => new Set(watchLaterPlaylist?.videoIds ?? []),
    [watchLaterPlaylist],
  );

  const handleToggleWatchLater = async (video: VideoItem) => {
    if (!currentUser) {
      void handleGoogleSignIn();
      return;
    }
    const currentIds = watchLaterPlaylist?.videoIds ?? [];
    const exists = currentIds.includes(video.id);
    const nextIds = exists ? currentIds.filter((id) => id !== video.id) : [video.id, ...currentIds];
    await upsertPlaylist(currentUser.uid, {
      id: watchLaterPlaylistId,
      title: 'Watch Later',
      description: 'Saved videos to watch later',
      visibility: 'private',
      videoIds: nextIds,
    });
    setPlaylists(await fetchUserPlaylists(currentUser.uid));
  };

  const handleReact = async (video: VideoItem, type: 'like' | 'dislike') => {
    if (!currentUser) {
      void handleGoogleSignIn();
      return;
    }
    const prevReaction = reactions[video.id];
    if (video.isShowcaseFallback) {
      const next = prevReaction === type ? undefined : type;
      setReactions((r) => {
        const copy = { ...r };
        if (next) copy[video.id] = next;
        else delete copy[video.id];
        return copy;
      });
      return;
    }
    const next = await toggleVideoReaction(video, currentUser.uid, type, prevReaction);
    setReactions((r) => {
      const copy = { ...r };
      if (next) copy[video.id] = next;
      else delete copy[video.id];
      return copy;
    });
    await loadPublicCatalog();
  };

  const handleToggleSubscribe = async (video: VideoItem) => {
    if (!currentUser) {
      void handleGoogleSignIn();
      return;
    }
    const currentlySub = subscriptions.some((s) => s.channelId === video.ownerId);
    if (video.isShowcaseFallback) {
      setSubscriptions((prev) =>
        currentlySub
          ? prev.filter((s) => s.channelId !== video.ownerId)
          : [
              ...prev,
              {
                channelId: video.ownerId,
                subscriberId: currentUser.uid,
                channelName: video.ownerName,
                channelAvatar: video.ownerAvatar,
                createdAtMs: Date.now(),
              },
            ],
      );
      return;
    }
    await toggleChannelSubscription(
      video.ownerId,
      video.ownerName,
      video.ownerAvatar,
      currentUser.uid,
      currentlySub,
    );
    setSubscriptions(await fetchUserSubscriptions(currentUser.uid));
  };

  const handleSelectVideo = (video: VideoItem, resumeSec = 0) => {
    setActiveSection('website');
    setActiveWatchVideo(video);
    setResumeTimeSec(resumeSec);
    setMiniPlayerVideo(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenChannel = (channelId: string) => {
    setActiveSection('website');
    setActiveWatchVideo(null);
    setSelectedChannelId(channelId);
    setWebsiteTab('channel');
  };

  const unreadNotifsCount = notifications.filter((n) => !n.read).length;

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-100 azp-stage-backdrop flex flex-col">
        {/* Top Bar Contract (Website + Studio + Admin inside index.html) */}
        <header className="sticky top-0 z-40 h-14 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => {
                setActiveSection('website');
                setWebsiteTab('home');
                setActiveWatchVideo(null);
              }}
              className="font-display text-xl font-extrabold tracking-tight text-zinc-950 dark:text-amber-400 whitespace-nowrap shrink-0 focus:outline-none"
            >
              AZP
            </button>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => {
                  setActiveSection('website');
                  setWebsiteTab('home');
                  setActiveWatchVideo(null);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeSection === 'website' && websiteTab !== 'shorts' && websiteTab !== 'trending' && !activeWatchVideo
                    ? 'border-amber-500 text-zinc-950 dark:text-zinc-50'
                    : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                Website
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('website');
                  setWebsiteTab('shorts');
                  setActiveWatchVideo(null);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeSection === 'website' && websiteTab === 'shorts'
                    ? 'border-amber-500 text-zinc-950 dark:text-zinc-50'
                    : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                Shorts
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('website');
                  setWebsiteTab('trending');
                  setActiveWatchVideo(null);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeSection === 'website' && websiteTab === 'trending'
                    ? 'border-amber-500 text-zinc-950 dark:text-zinc-50'
                    : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                Trending
              </button>
              <button
                type="button"
                onClick={() => switchSection('studio')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeSection === 'studio'
                    ? 'border-amber-500 text-zinc-950 dark:text-zinc-50'
                    : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                Studio
              </button>
              <button
                type="button"
                onClick={() => switchSection('admin')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  activeSection === 'admin'
                    ? 'border-amber-500 text-zinc-950 dark:text-zinc-50'
                    : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                Admin
              </button>
            </nav>

            <div className="relative shrink-0">
              {!authReady ? (
                <div className="w-24 h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
              ) : currentUser ? (
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors min-h-[40px] whitespace-nowrap shrink-0"
                >
                  {currentUser.photoURL ? (
                    <img
                      src={currentUser.photoURL}
                      alt={currentUser.displayName ?? 'Profile'}
                      className="w-7 h-7 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-amber-500 text-zinc-950 text-xs font-bold flex items-center justify-center">
                      {(currentUser.displayName ?? 'A').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="text-xs font-semibold max-w-[110px] truncate hidden sm:inline">
                    {currentUser.displayName ?? 'Account'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold hover:bg-amber-400 transition-colors min-h-[40px] whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Google Sign In</span>
                </button>
              )}

              {profileMenuOpen && currentUser && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-2 z-50 space-y-1">
                  <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800">
                    <p className="text-xs font-semibold truncate">{currentUser.displayName}</p>
                    <p className="text-[11px] text-zinc-500 truncate">{currentUser.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchSection('studio')}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left"
                  >
                    <Clapperboard className="w-4 h-4 text-amber-500" />
                    <span>Open Creator Studio</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => switchSection('admin')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left"
                    >
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      <span>Open Admin Panel</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileMenuOpen(false);
                      await signOutAccount();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-red-500 hover:bg-red-500/10 text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Unified Workspace Toolbar */}
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {activeSection === 'website' ? (
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeWatchVideo) setActiveWatchVideo(null);
                }}
                placeholder="Search videos, shorts, creators, tags..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          ) : (
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {activeSection === 'studio'
                ? 'Creator Studio · Instant preview inside index.html'
                : 'AZP Admin Panel · Instant preview inside index.html'}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {/* Instant 3-Section Switcher inside index.html */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              {(
                [
                  ['website', 'Website'],
                  ['studio', 'Studio'],
                  ['admin', 'Admin'],
                ] as const
              ).map(([sec, label]) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => switchSection(sec)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeSection === sec
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {currentUser && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Notifications"
                  className="relative min-w-[40px] min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifsCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-bold flex items-center justify-center font-mono tabular-nums">
                      {unreadNotifsCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-3 z-50 space-y-2">
                    <div className="flex items-center justify-between pb-1 border-b border-zinc-200 dark:border-zinc-800">
                      <span className="text-xs font-semibold">Notifications</span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-zinc-400 hover:text-zinc-200"
                      >
                        Close
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-zinc-500 py-3 text-center">You are all caught up.</p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto space-y-2">
                        {notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={async () => {
                              await markNotificationRead(n.id);
                              setNotifications((prev) =>
                                prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
                              );
                              const vid = allPublicVideos.find((v) => v.id === n.videoId);
                              if (vid) handleSelectVideo(vid);
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left p-2 rounded-xl text-xs transition-colors ${
                              n.read ? 'opacity-65 hover:bg-zinc-100 dark:hover:bg-zinc-800' : 'bg-amber-500/10'
                            }`}
                          >
                            <p className="font-semibold text-zinc-900 dark:text-zinc-100">{n.actorName}</p>
                            <p className="text-zinc-600 dark:text-zinc-400 line-clamp-2">{n.message}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setExportsModalOpen(true)}
              aria-label="Download ZIP packages"
              title="Download All-in-One, Website, Studio & Admin ZIPs"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap shrink-0"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ZIP Files</span>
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
          <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 mb-3">
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-500 flex items-center justify-between">
              <span>{authError}</span>
              <button type="button" onClick={() => setAuthError('')}>
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 flex">
          {activeSection === 'website' && !activeWatchVideo && (
            <aside className="hidden lg:flex flex-col w-56 shrink-0 px-4 pb-10 space-y-1">
              {(
                [
                  ['home', 'Home', Home],
                  ['shorts', 'Shorts', Smartphone],
                  ['trending', 'Trending', Flame],
                  ['subscriptions', 'Subscriptions', Tv],
                  ['library', 'Library', Library],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setWebsiteTab(id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                    websiteTab === id
                      ? 'bg-zinc-900 text-white dark:bg-amber-500/15 dark:text-amber-400'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </aside>
          )}

          <main className="flex-1 min-w-0">
            {activeSection === 'studio' ? (
              <StudioSection
                currentUser={currentUser}
                channel={myChannel}
                studioVideos={studioVideos}
                onRequireSignIn={handleGoogleSignIn}
                onRefreshStudio={async () => {
                  if (currentUser) {
                    await loadUserWorkspace(currentUser);
                  }
                  await loadPublicCatalog();
                }}
                onWatchVideo={(vid) => handleSelectVideo(vid)}
              />
            ) : activeSection === 'admin' ? (
              <AdminSection
                currentUser={currentUser}
                isAdmin={isAdmin}
                onRequireSignIn={handleGoogleSignIn}
                onRefreshPublic={loadPublicCatalog}
              />
            ) : activeWatchVideo ? (
              <WatchView
                video={activeWatchVideo}
                upNext={allPublicVideos.filter((v) => v.id !== activeWatchVideo.id)}
                currentUser={currentUser}
                userReaction={reactions[activeWatchVideo.id]}
                isSubscribed={subscriptions.some((s) => s.channelId === activeWatchVideo.ownerId)}
                isSavedWatchLater={watchLaterIds.has(activeWatchVideo.id)}
                playlists={playlists.filter((p) => !p.id.startsWith(WATCH_LATER_PLAYLIST_ID_PREFIX))}
                autoPlayNext={autoPlayNext}
                initialTime={resumeTimeSec}
                onToggleAutoPlayNext={() => setAutoPlayNext((a) => !a)}
                onBack={() => setActiveWatchVideo(null)}
                onSelectVideo={(vid) => handleSelectVideo(vid)}
                onOpenChannel={handleOpenChannel}
                onRequireSignIn={handleGoogleSignIn}
                onReact={handleReact}
                onToggleSubscribe={handleToggleSubscribe}
                onToggleWatchLater={handleToggleWatchLater}
                onAddToPlaylist={async (playlistId, videoId) => {
                  if (!currentUser) return;
                  const target = playlists.find((p) => p.id === playlistId);
                  if (!target) return;
                  const exists = target.videoIds.includes(videoId);
                  const nextIds = exists
                    ? target.videoIds.filter((x) => x !== videoId)
                    : [...target.videoIds, videoId];
                  await upsertPlaylist(currentUser.uid, {
                    id: target.id,
                    title: target.title,
                    description: target.description,
                    visibility: target.visibility,
                    videoIds: nextIds,
                  });
                  setPlaylists(await fetchUserPlaylists(currentUser.uid));
                }}
                onMinimize={() => {
                  setMiniPlayerVideo(activeWatchVideo);
                  setActiveWatchVideo(null);
                }}
                onTagClick={(tag) => {
                  setActiveWatchVideo(null);
                  setSearchQuery(tag);
                }}
              />
            ) : (
              <WebsiteSection
                tab={websiteTab}
                searchQuery={searchQuery}
                selectedCategory={selectedCategory}
                videos={allPublicVideos}
                channels={channels}
                selectedChannelId={selectedChannelId}
                currentUser={currentUser}
                reactions={reactions}
                subscriptions={subscriptions}
                watchHistory={watchHistory}
                playlists={playlists.filter((p) => !p.id.startsWith(WATCH_LATER_PLAYLIST_ID_PREFIX))}
                watchLaterIds={watchLaterIds}
                onSelectCategory={setSelectedCategory}
                onSelectTab={setWebsiteTab}
                onSelectVideo={handleSelectVideo}
                onOpenChannel={handleOpenChannel}
                onToggleWatchLater={handleToggleWatchLater}
                onReact={handleReact}
                onToggleSubscribe={handleToggleSubscribe}
                onCreatePlaylist={async (title, description) => {
                  if (!currentUser) return;
                  await upsertPlaylist(currentUser.uid, {
                    title,
                    description,
                    visibility: 'private',
                    videoIds: [],
                  });
                  setPlaylists(await fetchUserPlaylists(currentUser.uid));
                }}
                onRequireSignIn={handleGoogleSignIn}
              />
            )}
          </main>
        </div>

        <ModuleFooter activeModule="all" />

        <ExportsModal
          open={exportsModalOpen}
          activeModule="all"
          onClose={() => setExportsModalOpen(false)}
        />

        {miniPlayerVideo && !activeWatchVideo && (
          <div className="fixed bottom-16 lg:bottom-5 right-4 z-40 w-72 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden">
            <video
              src={miniPlayerVideo.videoUrl}
              poster={miniPlayerVideo.thumbnailUrl}
              autoPlay
              controls
              playsInline
              className="w-full aspect-video bg-black"
            />
            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <p className="text-xs font-semibold truncate">{miniPlayerVideo.title}</p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelectVideo(miniPlayerVideo)}
                  aria-label="Expand mini-player"
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-amber-500"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMiniPlayerVideo(null)}
                  aria-label="Close mini-player"
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-red-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        <nav
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md grid grid-cols-5 items-center"
        >
          <button
            type="button"
            onClick={() => {
              setActiveSection('website');
              setWebsiteTab('home');
              setActiveWatchVideo(null);
            }}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeSection === 'website' && websiteTab === 'home' ? 'text-amber-500' : 'text-zinc-500'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Home</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSection('website');
              setWebsiteTab('shorts');
              setActiveWatchVideo(null);
            }}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeSection === 'website' && websiteTab === 'shorts' ? 'text-amber-500' : 'text-zinc-500'
            }`}
          >
            <Smartphone className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Shorts</span>
          </button>
          <button
            type="button"
            onClick={() => switchSection('studio')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeSection === 'studio' ? 'text-amber-500' : 'text-zinc-500'
            }`}
          >
            <Clapperboard className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Studio</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSection('website');
              setWebsiteTab('library');
              setActiveWatchVideo(null);
            }}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeSection === 'website' && websiteTab === 'library' ? 'text-amber-500' : 'text-zinc-500'
            }`}
          >
            <Library className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Library</span>
          </button>
          <button
            type="button"
            onClick={() => switchSection('admin')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeSection === 'admin' ? 'text-amber-500' : 'text-zinc-500'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Admin</span>
          </button>
        </nav>
      </div>
    </ErrorBoundary>
  );
}
