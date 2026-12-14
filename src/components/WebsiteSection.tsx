import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bookmark,
  Clock,
  Flame,
  FolderPlus,
  History,
  ListVideo,
  LogIn,
  Play,
  ThumbsUp,
  Tv,
  Users,
} from 'lucide-react';
import { VideoCard } from './VideoCard';
import { ShortsView } from './ShortsView';
import { formatCompactCount, formatDuration } from '../lib/formatters';
import {
  VIDEO_CATEGORIES,
  type ChannelProfile,
  type PlaylistItem,
  type SubscriptionItem,
  type VideoCategory,
  type VideoItem,
  type WatchHistoryEntry,
  type WebsiteTab,
} from '../types/azp';

interface WebsiteSectionProps {
  tab: WebsiteTab;
  searchQuery: string;
  selectedCategory: VideoCategory | 'All';
  videos: VideoItem[];
  channels: ChannelProfile[];
  selectedChannelId: string | null;
  currentUser: User | null;
  reactions: Record<string, 'like' | 'dislike'>;
  subscriptions: SubscriptionItem[];
  watchHistory: WatchHistoryEntry[];
  playlists: PlaylistItem[];
  watchLaterIds: Set<string>;
  onSelectCategory: (cat: VideoCategory | 'All') => void;
  onSelectTab: (tab: WebsiteTab) => void;
  onSelectVideo: (video: VideoItem, resumeSec?: number) => void;
  onOpenChannel: (channelId: string) => void;
  onToggleWatchLater: (video: VideoItem) => Promise<void>;
  onReact: (video: VideoItem, type: 'like' | 'dislike') => Promise<void>;
  onToggleSubscribe: (video: VideoItem) => Promise<void>;
  onCreatePlaylist: (title: string, description: string) => Promise<void>;
  onRequireSignIn: () => void;
}

export const WebsiteSection: React.FC<WebsiteSectionProps> = ({
  tab,
  searchQuery,
  selectedCategory,
  videos,
  channels,
  selectedChannelId,
  currentUser,
  reactions,
  subscriptions,
  watchHistory,
  playlists,
  watchLaterIds,
  onSelectCategory,
  onSelectTab,
  onSelectVideo,
  onOpenChannel,
  onToggleWatchLater,
  onReact,
  onToggleSubscribe,
  onCreatePlaylist,
  onRequireSignIn,
}) => {
  const [librarySubTab, setLibrarySubTab] = useState<'history' | 'watchLater' | 'liked' | 'playlists'>('history');
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredVideos = videos.filter((v) => {
    const matchesCategory = selectedCategory === 'All' || v.category === selectedCategory;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      v.title.toLowerCase().includes(normalizedQuery) ||
      v.ownerName.toLowerCase().includes(normalizedQuery) ||
      v.category.toLowerCase().includes(normalizedQuery) ||
      v.tags.some((t) => t.toLowerCase().includes(normalizedQuery))
    );
  });

  const standardVideos = filteredVideos.filter((v) => v.format === 'video');
  const shortsVideos = filteredVideos.filter((v) => v.format === 'short');
  const subscribedIds = new Set(subscriptions.map((s) => s.channelId));

  // Tab: Shorts
  if (tab === 'shorts') {
    return (
      <ShortsView
        shorts={shortsVideos.length > 0 ? shortsVideos : videos.filter((v) => v.format === 'short')}
        likedMap={reactions}
        subscribedIds={subscribedIds}
        onReact={onReact}
        onToggleSubscribe={onToggleSubscribe}
        onOpenWatch={(v) => onSelectVideo(v)}
      />
    );
  }

  // Tab: Channel Page
  if (tab === 'channel' && selectedChannelId) {
    const channelVideos = videos.filter((v) => v.ownerId === selectedChannelId);
    const channelMeta = channels.find((c) => c.uid === selectedChannelId);
    const fallbackOwner = channelVideos[0];
    const displayName = channelMeta?.displayName ?? fallbackOwner?.ownerName ?? 'AZP Creator';
    const handle = channelMeta?.handle ?? fallbackOwner?.ownerHandle ?? 'creator';
    const avatar = channelMeta?.photoURL ?? fallbackOwner?.ownerAvatar ?? '';
    const bio = channelMeta?.bio ?? 'Independent filmmaker and creator publishing on AZP.';
    const subCount = channelMeta?.subscribersCount ?? 1240;

    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-24 lg:pb-12 space-y-6">
        <div className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <div className="h-32 sm:h-44 bg-gradient-to-r from-zinc-900 via-amber-950/60 to-zinc-900" />
          <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-amber-500 bg-zinc-800 shrink-0">
                {avatar ? (
                  <img src={avatar} alt={displayName} className="w-full h-full object-cover" />
                ) : (
                  <span className="w-full h-full flex items-center justify-center text-lg font-bold text-white">
                    {displayName.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-zinc-50">{displayName}</h1>
                <p className="text-xs text-zinc-500 font-mono tabular-nums mt-0.5">
                  @{handle} · {formatCompactCount(subCount)} subscribers · {channelVideos.length} videos
                </p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5 max-w-2xl">{bio}</p>
              </div>
            </div>
            {fallbackOwner && (
              <button
                type="button"
                onClick={() => onToggleSubscribe(fallbackOwner)}
                className={`px-5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[44px] transition-colors ${
                  subscribedIds.has(selectedChannelId)
                    ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                    : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                }`}
              >
                {subscribedIds.has(selectedChannelId) ? 'Subscribed' : 'Subscribe'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {channelVideos.map((v) => (
            <VideoCard
              key={v.id}
              video={v}
              onSelect={(vid) => onSelectVideo(vid)}
              onOpenChannel={onOpenChannel}
              onSaveWatchLater={onToggleWatchLater}
              isSavedWatchLater={watchLaterIds.has(v.id)}
            />
          ))}
        </div>
      </div>
    );
  }

  // Tab: Trending
  if (tab === 'trending') {
    const trendingSorted = [...filteredVideos].sort((a, b) => b.viewsCount - a.viewsCount);
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-24 lg:pb-12 space-y-6">
        <div className="flex items-center gap-2.5 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <Flame className="w-5 h-5 text-amber-500" />
          <div>
            <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">Trending on AZP</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Most-watched films, sessions, and Shorts</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {trendingSorted.map((v) => (
            <VideoCard
              key={v.id}
              video={v}
              onSelect={(vid) => onSelectVideo(vid)}
              onOpenChannel={onOpenChannel}
              onSaveWatchLater={onToggleWatchLater}
              isSavedWatchLater={watchLaterIds.has(v.id)}
            />
          ))}
        </div>
      </div>
    );
  }

  // Tab: Subscriptions
  if (tab === 'subscriptions') {
    if (!currentUser) {
      return (
        <div className="max-w-lg mx-auto my-12 px-6 py-10 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-4">
          <Users className="w-9 h-9 text-amber-500 mx-auto" />
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Subscriptions Feed</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Sign in with Google to follow your favorite creators and catch every new release.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 min-h-[44px]"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      );
    }

    const subVideos = filteredVideos.filter((v) => subscribedIds.has(v.ownerId));
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-24 lg:pb-12 space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">Subscriptions</h1>
            <p className="text-xs text-zinc-500 font-mono tabular-nums">
              {subscriptions.length} followed channels
            </p>
          </div>
        </div>

        {subscriptions.length > 0 && (
          <div className="flex items-center gap-3 overflow-x-auto pb-2">
            {subscriptions.map((sub) => (
              <button
                key={sub.channelId}
                type="button"
                onClick={() => onOpenChannel(sub.channelId)}
                className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0 w-20"
              >
                <div className="w-12 h-12 rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700">
                  {sub.channelAvatar ? (
                    <img src={sub.channelAvatar} alt={sub.channelName} className="w-full h-full object-cover" />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center text-xs font-semibold">
                      {sub.channelName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 truncate w-full text-center">
                  {sub.channelName}
                </span>
              </button>
            ))}
          </div>
        )}

        {subVideos.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center space-y-2">
            <Tv className="w-8 h-8 text-zinc-400 mx-auto" />
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Subscribe to creators on the Home feed to see their releases here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {subVideos.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                onSelect={(vid) => onSelectVideo(vid)}
                onOpenChannel={onOpenChannel}
                onSaveWatchLater={onToggleWatchLater}
                isSavedWatchLater={watchLaterIds.has(v.id)}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // Tab: Library (Watch History, Watch Later, Liked Videos, Playlists)
  if (tab === 'library') {
    if (!currentUser) {
      return (
        <div className="max-w-lg mx-auto my-12 px-6 py-10 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-4">
          <History className="w-9 h-9 text-amber-500 mx-auto" />
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Your AZP Library</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Sign in with Google to access Watch History, Watch Later, Liked Videos, and custom Playlists.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 min-h-[44px]"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
        </div>
      );
    }

    const watchLaterVideos = videos.filter((v) => watchLaterIds.has(v.id));
    const likedVideos = videos.filter((v) => reactions[v.id] === 'like');

    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-24 lg:pb-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">Library</h1>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 self-start">
            {(
              [
                ['history', 'History', History],
                ['watchLater', 'Watch Later', Clock],
                ['liked', 'Liked', ThumbsUp],
                ['playlists', 'Playlists', ListVideo],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLibrarySubTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  librarySubTab === id
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {librarySubTab === 'history' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {watchHistory.length === 0 ? (
              <p className="text-sm text-zinc-500 col-span-full py-6">
                No watch history yet. Play any video to resume right where you left off.
              </p>
            ) : (
              watchHistory.map((h) => {
                const matched = videos.find((v) => v.id === h.videoId);
                return (
                  <button
                    key={h.videoId}
                    type="button"
                    onClick={() => {
                      if (matched) onSelectVideo(matched, h.progressSec);
                    }}
                    className="group text-left rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
                  >
                    <div className="relative aspect-video bg-zinc-900">
                      <img src={h.thumbnailUrl} alt={h.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${Math.min(100, (h.progressSec / Math.max(1, h.durationSec)) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="p-3">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-amber-500 line-clamp-2">
                        {h.title}
                      </p>
                      <p className="text-xs text-zinc-500 mt-1 font-mono tabular-nums">
                        {h.ownerName} · Resumes at {formatDuration(h.progressSec)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {librarySubTab === 'watchLater' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {watchLaterVideos.length === 0 ? (
              <p className="text-sm text-zinc-500 col-span-full py-6">
                Your Watch Later queue is empty. Click the bookmark icon on any video to save it.
              </p>
            ) : (
              watchLaterVideos.map((v) => (
                <VideoCard
                  key={v.id}
                  video={v}
                  onSelect={(vid) => onSelectVideo(vid)}
                  onOpenChannel={onOpenChannel}
                  onSaveWatchLater={onToggleWatchLater}
                  isSavedWatchLater
                />
              ))
            )}
          </div>
        )}

        {librarySubTab === 'liked' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {likedVideos.length === 0 ? (
              <p className="text-sm text-zinc-500 col-span-full py-6">
                Videos you like will appear here.
              </p>
            ) : (
              likedVideos.map((v) => (
                <VideoCard
                  key={v.id}
                  video={v}
                  onSelect={(vid) => onSelectVideo(vid)}
                  onOpenChannel={onOpenChannel}
                  onSaveWatchLater={onToggleWatchLater}
                  isSavedWatchLater={watchLaterIds.has(v.id)}
                />
              ))
            )}
          </div>
        )}

        {librarySubTab === 'playlists' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newPlaylistTitle.trim()) return;
                setCreatingPlaylist(true);
                try {
                  await onCreatePlaylist(newPlaylistTitle, newPlaylistDesc);
                  setNewPlaylistTitle('');
                  setNewPlaylistDesc('');
                } finally {
                  setCreatingPlaylist(false);
                }
              }}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                required
                maxLength={100}
                value={newPlaylistTitle}
                onChange={(e) => setNewPlaylistTitle(e.target.value)}
                placeholder="New playlist title..."
                className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                maxLength={300}
                value={newPlaylistDesc}
                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={creatingPlaylist || !newPlaylistTitle.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 min-h-[40px] whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Create Playlist</span>
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {playlists.map((pl) => (
                <div
                  key={pl.id}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">{pl.title}</h3>
                    <span className="text-xs font-mono tabular-nums text-zinc-500">{pl.videoIds.length} items</span>
                  </div>
                  {pl.description && <p className="text-xs text-zinc-500">{pl.description}</p>}
                  {pl.videoIds[0] && (
                    <button
                      type="button"
                      onClick={() => {
                        const first = videos.find((v) => v.id === pl.videoIds[0]);
                        if (first) onSelectVideo(first);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-500 hover:underline pt-1"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play first video</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Default Tab: Home Discovery Feed
  const heroVideo = standardVideos[0] ?? filteredVideos[0];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-24 lg:pb-12 space-y-8">
      {/* Category Filter Rail */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(['All', ...VIDEO_CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onSelectCategory(cat)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[38px] ${
              selectedCategory === cat
                ? 'bg-zinc-950 text-white dark:bg-amber-500 dark:text-zinc-950'
                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Hero Spotlight Card (Only when no active search query) */}
      {heroVideo && !normalizedQuery && selectedCategory === 'All' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          <button
            type="button"
            onClick={() => onSelectVideo(heroVideo)}
            className="lg:col-span-7 relative aspect-video lg:aspect-auto lg:min-h-[340px] overflow-hidden bg-zinc-950 group text-left"
          >
            <img
              src={heroVideo.thumbnailUrl}
              alt={heroVideo.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
            <span className="absolute bottom-4 left-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold shadow-lg">
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Watch Featured Film</span>
            </span>
          </button>

          <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 font-medium">
                <span>Featured Premiere</span>
                <span aria-hidden="true">·</span>
                <span>{heroVideo.category}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-50 leading-tight text-balance">
                {heroVideo.title}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-3">
                {heroVideo.description}
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => onOpenChannel(heroVideo.ownerId)}
                className="flex items-center gap-3 text-left min-w-0"
              >
                <img
                  src={heroVideo.ownerAvatar}
                  alt={heroVideo.ownerName}
                  className="w-9 h-9 rounded-full object-cover bg-zinc-800 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {heroVideo.ownerName}
                  </p>
                  <p className="text-xs text-zinc-500 font-mono tabular-nums">
                    {formatCompactCount(heroVideo.viewsCount)} views
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onToggleWatchLater(heroVideo)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold shrink-0 min-h-[40px] ${
                  watchLaterIds.has(heroVideo.id)
                    ? 'border-amber-500 bg-amber-500/10 text-amber-500'
                    : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{watchLaterIds.has(heroVideo.id) ? 'Saved' : 'Save'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Main Videos Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            {normalizedQuery ? `Results for "${searchQuery}"` : 'Latest Releases'}
          </h2>
          <span className="text-xs font-mono tabular-nums text-zinc-500">
            {standardVideos.length} videos
          </span>
        </div>

        {standardVideos.length === 0 && shortsVideos.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              No matching videos found. Try clearing your search or switching category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-5 gap-y-7">
            {standardVideos.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                onSelect={(vid) => onSelectVideo(vid)}
                onOpenChannel={onOpenChannel}
                onSaveWatchLater={onToggleWatchLater}
                isSavedWatchLater={watchLaterIds.has(v.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Shorts Shelf */}
      {shortsVideos.length > 0 && (
        <section className="space-y-4 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">AZP Shorts</h2>
            <button
              type="button"
              onClick={() => onSelectTab('shorts')}
              className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
            >
              Open Shorts Player
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {shortsVideos.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                onSelect={(vid) => onSelectVideo(vid)}
                onOpenChannel={onOpenChannel}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
