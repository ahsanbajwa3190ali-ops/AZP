import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  ListPlus,
  MessageSquare,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { AZPPlayer } from './AZPPlayer';
import { VideoCard } from './VideoCard';
import { formatCompactCount, formatRelativeTime } from '../lib/formatters';
import {
  addCommentToVideo,
  deleteCommentFromVideo,
  fetchComments,
  fetchMonetizationSettings,
  recordAdImpression,
  recordCreatorWatchTime,
  recordVideoView,
  saveWatchHistoryEntry,
  submitModerationReport,
} from '../lib/azpService';
import {
  AD_PAYOUT_DEFAULTS,
  MAX_COMMENT_LENGTH,
  MAX_REPORT_DETAILS_LENGTH,
  REPORT_REASONS,
  type CommentItem,
  type MonetizationSettings,
  type PlaylistItem,
  type ReportReason,
  type VideoItem,
} from '../types/azp';

interface WatchViewProps {
  video: VideoItem;
  upNext: VideoItem[];
  currentUser: User | null;
  userReaction?: 'like' | 'dislike';
  isSubscribed: boolean;
  isSavedWatchLater: boolean;
  playlists: PlaylistItem[];
  autoPlayNext: boolean;
  initialTime?: number;
  onToggleAutoPlayNext: () => void;
  onBack: () => void;
  onSelectVideo: (video: VideoItem) => void;
  onOpenChannel: (channelId: string) => void;
  onRequireSignIn: () => void;
  onReact: (video: VideoItem, type: 'like' | 'dislike') => Promise<void>;
  onToggleSubscribe: (video: VideoItem) => Promise<void>;
  onToggleWatchLater: (video: VideoItem) => Promise<void>;
  onAddToPlaylist: (playlistId: string, videoId: string) => Promise<void>;
  onMinimize: () => void;
  onTagClick: (tag: string) => void;
}

export const WatchView: React.FC<WatchViewProps> = ({
  video,
  upNext,
  currentUser,
  userReaction,
  isSubscribed,
  isSavedWatchLater,
  playlists,
  autoPlayNext,
  initialTime = 0,
  onToggleAutoPlayNext,
  onBack,
  onSelectVideo,
  onOpenChannel,
  onRequireSignIn,
  onReact,
  onToggleSubscribe,
  onToggleWatchLater,
  onAddToPlaylist,
  onMinimize,
  onTagClick,
}) => {
  const [theaterMode, setTheaterMode] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('Spam or misleading');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [adSettings, setAdSettings] = useState<MonetizationSettings>({
    fullAdPayoutRs: AD_PAYOUT_DEFAULTS.fullAdPayoutRs,
    skip5sAdPayoutRs: AD_PAYOUT_DEFAULTS.skip5sAdPayoutRs,
    usdRate: AD_PAYOUT_DEFAULTS.usdRate,
    updatedAtMs: Date.now(),
  });

  const lastSavedProgressRef = React.useRef(0);

  useEffect(() => {
    void fetchMonetizationSettings().then(setAdSettings).catch(() => {});
  }, []);

  useEffect(() => {
    lastSavedProgressRef.current = 0;
    setDescExpanded(false);
    setReportSubmitted(false);
    void recordVideoView(video);

    if (video.isShowcaseFallback) {
      setComments([
        {
          id: 'showcase-cmt-1',
          videoId: video.id,
          authorId: 'showcase_viewer',
          authorName: 'Maya Lin',
          authorAvatar: '',
          text: 'The color grading and ambient audio depth on this cut look incredible.',
          likesCount: 24,
          createdAtMs: Date.now() - 3600 * 1000 * 4,
          updatedAtMs: Date.now() - 3600 * 1000 * 4,
        },
      ]);
      return;
    }

    let cancelled = false;
    setCommentsLoading(true);
    fetchComments(video.id)
      .then((list) => {
        if (!cancelled) setComments(list);
      })
      .catch(() => {
        if (!cancelled) setComments([]);
      })
      .finally(() => {
        if (!cancelled) setCommentsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [video.id, video.isShowcaseFallback]);

  const handleProgress = (currentTime: number) => {
    if (!currentUser || video.isShowcaseFallback) return;
    if (Math.abs(currentTime - lastSavedProgressRef.current) >= 5) {
      lastSavedProgressRef.current = currentTime;
      void saveWatchHistoryEntry(currentUser.uid, video, currentTime).catch(() => {});
      void recordCreatorWatchTime(video.ownerId, 5).catch(() => {});
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireSignIn();
      return;
    }
    const clean = commentText.trim();
    if (!clean) return;

    if (video.isShowcaseFallback) {
      setComments((prev) => [
        {
          id: `local_${Date.now()}`,
          videoId: video.id,
          authorId: currentUser.uid,
          authorName: currentUser.displayName ?? 'Viewer',
          authorAvatar: currentUser.photoURL ?? '',
          text: clean.slice(0, MAX_COMMENT_LENGTH),
          likesCount: 0,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        },
        ...prev,
      ]);
      setCommentText('');
      return;
    }

    setSubmittingComment(true);
    try {
      const created = await addCommentToVideo(video, currentUser, clean);
      setComments((prev) => [created, ...prev]);
      setCommentText('');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?v=${encodeURIComponent(video.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireSignIn();
      return;
    }
    if (!video.isShowcaseFallback) {
      await submitModerationReport(video, currentUser.uid, reportReason, reportDetails);
    }
    setReportSubmitted(true);
    setReportDetails('');
    window.setTimeout(() => {
      setReportModalOpen(false);
      setReportSubmitted(false);
    }, 1200);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-20 lg:pb-10">
      <div className="mb-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Feed</span>
        </button>
      </div>

      {/* Player Stage */}
      <div className={theaterMode ? 'mb-6' : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'}>
        <div className={theaterMode ? 'w-full' : 'lg:col-span-8 space-y-5'}>
          <AZPPlayer
            src={video.videoUrl}
            poster={video.thumbnailUrl}
            title={video.title}
            initialTime={initialTime}
            isShort={video.format === 'short'}
            theaterMode={theaterMode}
            showAdBreak={video.format === 'video'}
            adRateLabels={{
              fullWatchRs: adSettings.fullAdPayoutRs,
              skip5sRs: adSettings.skip5sAdPayoutRs,
            }}
            onAdEvent={(eventType, watchedSec) => {
              if (!currentUser) return;
              void recordAdImpression({
                video,
                viewerId: currentUser.uid,
                eventType,
                watchedSec,
              }).catch(() => {});
            }}
            onToggleTheater={() => setTheaterMode((t) => !t)}
            onMinimize={onMinimize}
            onProgress={handleProgress}
            onEnded={() => {
              if (autoPlayNext && upNext.length > 0) {
                onSelectVideo(upNext[0]);
              }
            }}
          />

          {video.copyrightClaim && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-500 font-medium">
              Copyright Claim Active: Matched content originally published by{' '}
              {video.copyrightOriginalOwnerName || 'another creator'}.
            </div>
          )}

          {!theaterMode && (
            <VideoDetailsAndComments
              video={video}
              currentUser={currentUser}
              userReaction={userReaction}
              isSubscribed={isSubscribed}
              isSavedWatchLater={isSavedWatchLater}
              shareCopied={shareCopied}
              descExpanded={descExpanded}
              comments={comments}
              commentsLoading={commentsLoading}
              commentText={commentText}
              submittingComment={submittingComment}
              onToggleDesc={() => setDescExpanded((d) => !d)}
              onCommentTextChange={setCommentText}
              onCommentSubmit={handleCommentSubmit}
              onDeleteComment={async (cid) => {
                if (!video.isShowcaseFallback) {
                  await deleteCommentFromVideo(video.id, cid);
                }
                setComments((prev) => prev.filter((c) => c.id !== cid));
              }}
              onOpenChannel={onOpenChannel}
              onReact={onReact}
              onToggleSubscribe={onToggleSubscribe}
              onToggleWatchLater={onToggleWatchLater}
              onOpenPlaylists={() => {
                if (!currentUser) {
                  onRequireSignIn();
                  return;
                }
                setPlaylistModalOpen(true);
              }}
              onOpenReport={() => {
                if (!currentUser) {
                  onRequireSignIn();
                  return;
                }
                setReportModalOpen(true);
              }}
              onShare={handleShare}
              onTagClick={onTagClick}
            />
          )}
        </div>

        {/* Theater mode puts details + queue side by side below player */}
        {theaterMode ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start mt-6">
            <div className="lg:col-span-8">
              <VideoDetailsAndComments
                video={video}
                currentUser={currentUser}
                userReaction={userReaction}
                isSubscribed={isSubscribed}
                isSavedWatchLater={isSavedWatchLater}
                shareCopied={shareCopied}
                descExpanded={descExpanded}
                comments={comments}
                commentsLoading={commentsLoading}
                commentText={commentText}
                submittingComment={submittingComment}
                onToggleDesc={() => setDescExpanded((d) => !d)}
                onCommentTextChange={setCommentText}
                onCommentSubmit={handleCommentSubmit}
                onDeleteComment={async (cid) => {
                  if (!video.isShowcaseFallback) {
                    await deleteCommentFromVideo(video.id, cid);
                  }
                  setComments((prev) => prev.filter((c) => c.id !== cid));
                }}
                onOpenChannel={onOpenChannel}
                onReact={onReact}
                onToggleSubscribe={onToggleSubscribe}
                onToggleWatchLater={onToggleWatchLater}
                onOpenPlaylists={() => {
                  if (!currentUser) {
                    onRequireSignIn();
                    return;
                  }
                  setPlaylistModalOpen(true);
                }}
                onOpenReport={() => {
                  if (!currentUser) {
                    onRequireSignIn();
                    return;
                  }
                  setReportModalOpen(true);
                }}
                onShare={handleShare}
                onTagClick={onTagClick}
              />
            </div>
            <div className="lg:col-span-4 space-y-4">
              <UpNextQueue
                upNext={upNext}
                autoPlayNext={autoPlayNext}
                onToggleAutoPlayNext={onToggleAutoPlayNext}
                onSelectVideo={onSelectVideo}
              />
            </div>
          </div>
        ) : (
          <div className="lg:col-span-4 space-y-4">
            <UpNextQueue
              upNext={upNext}
              autoPlayNext={autoPlayNext}
              onToggleAutoPlayNext={onToggleAutoPlayNext}
              onSelectVideo={onSelectVideo}
            />
          </div>
        )}
      </div>

      {/* Save to Playlist Modal */}
      {playlistModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Save to Playlist</h3>
              <button
                type="button"
                onClick={() => setPlaylistModalOpen(false)}
                aria-label="Close playlist modal"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {playlists.length === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  No custom playlists yet. Create one in Library or use Watch Later.
                </p>
              ) : (
                playlists.map((pl) => {
                  const included = pl.videoIds.includes(video.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => onAddToPlaylist(pl.id, video.id)}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 transition-colors text-left"
                    >
                      <div>
                        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{pl.title}</p>
                        <p className="text-xs text-zinc-500 font-mono tabular-nums">
                          {pl.videoIds.length} videos
                        </p>
                      </div>
                      {included && <Check className="w-4 h-4 text-amber-500" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Report Video</h3>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Close report modal"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {reportSubmitted ? (
              <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium py-4">
                Report submitted to the AZP Moderation Queue.
              </p>
            ) : (
              <>
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Reason</label>
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value as ReportReason)}
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
                  >
                    {REPORT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Additional context (optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={MAX_REPORT_DETAILS_LENGTH}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Describe the issue for the moderation team..."
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400"
                  >
                    Submit Report
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
};

interface DetailsProps {
  video: VideoItem;
  currentUser: User | null;
  userReaction?: 'like' | 'dislike';
  isSubscribed: boolean;
  isSavedWatchLater: boolean;
  shareCopied: boolean;
  descExpanded: boolean;
  comments: CommentItem[];
  commentsLoading: boolean;
  commentText: string;
  submittingComment: boolean;
  onToggleDesc: () => void;
  onCommentTextChange: (val: string) => void;
  onCommentSubmit: (e: React.FormEvent) => void;
  onDeleteComment: (commentId: string) => void;
  onOpenChannel: (channelId: string) => void;
  onReact: (video: VideoItem, type: 'like' | 'dislike') => Promise<void>;
  onToggleSubscribe: (video: VideoItem) => Promise<void>;
  onToggleWatchLater: (video: VideoItem) => Promise<void>;
  onOpenPlaylists: () => void;
  onOpenReport: () => void;
  onShare: () => void;
  onTagClick: (tag: string) => void;
}

const VideoDetailsAndComments: React.FC<DetailsProps> = ({
  video,
  currentUser,
  userReaction,
  isSubscribed,
  isSavedWatchLater,
  shareCopied,
  descExpanded,
  comments,
  commentsLoading,
  commentText,
  submittingComment,
  onToggleDesc,
  onCommentTextChange,
  onCommentSubmit,
  onDeleteComment,
  onOpenChannel,
  onReact,
  onToggleSubscribe,
  onToggleWatchLater,
  onOpenPlaylists,
  onOpenReport,
  onShare,
  onTagClick,
}) => {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 dark:text-zinc-50 leading-snug text-balance">
          {video.title}
        </h1>
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 font-mono tabular-nums">
          <span>{formatCompactCount(video.viewsCount)} views</span>
          <span aria-hidden="true">·</span>
          <span>{formatRelativeTime(video.createdAtMs, video.publishedLabel)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-sans">{video.category}</span>
        </div>
      </div>

      {/* Channel + Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenChannel(video.ownerId)}
            className="w-11 h-11 rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 shrink-0"
          >
            {video.ownerAvatar ? (
              <img
                src={video.ownerAvatar}
                alt={video.ownerName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="w-full h-full flex items-center justify-center text-sm font-semibold">
                {video.ownerName.slice(0, 2).toUpperCase()}
              </span>
            )}
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenChannel(video.ownerId)}
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 hover:text-amber-500 transition-colors truncate block"
            >
              {video.ownerName}
            </button>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">@{video.ownerHandle}</p>
          </div>
          <button
            type="button"
            onClick={() => onToggleSubscribe(video)}
            className={`ml-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[40px] ${
              isSubscribed
                ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300 dark:hover:bg-zinc-700'
                : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{isSubscribed ? 'Subscribed' : 'Subscribe'}</span>
          </button>
        </div>

        {/* Interactive Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 overflow-hidden">
            <button
              type="button"
              onClick={() => onReact(video, 'like')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium min-h-[40px] transition-colors ${
                userReaction === 'like'
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
              <span className="font-mono tabular-nums">{formatCompactCount(video.likesCount)}</span>
            </button>
            <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800" />
            <button
              type="button"
              onClick={() => onReact(video, 'dislike')}
              aria-label="Dislike video"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium min-h-[40px] transition-colors ${
                userReaction === 'dislike'
                  ? 'bg-red-500/15 text-red-500'
                  : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
            >
              <ThumbsDown className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleWatchLater(video)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium min-h-[40px] whitespace-nowrap transition-colors ${
              isSavedWatchLater
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            {isSavedWatchLater ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            <span>{isSavedWatchLater ? 'Saved' : 'Watch Later'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPlaylists}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs font-medium min-h-[40px] whitespace-nowrap transition-colors"
          >
            <ListPlus className="w-4 h-4" />
            <span>Playlist</span>
          </button>

          <button
            type="button"
            onClick={onShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-xs font-medium min-h-[40px] whitespace-nowrap transition-colors"
          >
            {shareCopied ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4" />}
            <span>{shareCopied ? 'Copied' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenReport}
            aria-label="Report video"
            title="Report video"
            className="inline-flex items-center justify-center px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-red-500 min-h-[40px] transition-colors"
          >
            <Flag className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Description Box */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/60 dark:bg-zinc-900/60 p-4 space-y-2">
        <p className={`text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line ${descExpanded ? '' : 'line-clamp-2'}`}>
          {video.description || 'Published on AZP.'}
        </p>
        {video.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-amber-600 dark:text-amber-400">
            {video.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                className="hover:underline"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={onToggleDesc}
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100 pt-1"
        >
          {descExpanded ? (
            <>
              <span>Show less</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              <span>Show more</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>

      {/* Comments Section */}
      <section className="space-y-4 pt-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-zinc-500" />
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Comments <span className="font-mono tabular-nums text-sm text-zinc-500">({comments.length})</span>
          </h2>
        </div>

        <form onSubmit={onCommentSubmit} className="flex gap-3 items-start">
          <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            {currentUser?.photoURL ? (
              <img src={currentUser.photoURL} alt={currentUser.displayName ?? 'You'} className="w-full h-full object-cover" />
            ) : (
              (currentUser?.displayName ?? 'AZ').slice(0, 2).toUpperCase()
            )}
          </div>
          <div className="flex-1 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={MAX_COMMENT_LENGTH}
              value={commentText}
              onChange={(e) => onCommentTextChange(e.target.value)}
              placeholder={currentUser ? 'Add a comment...' : 'Sign in with Google to add a comment'}
              className="flex-1 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              className="px-4 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap min-h-[40px]"
            >
              {submittingComment ? 'Posting...' : 'Comment'}
            </button>
          </div>
        </form>

        {commentsLoading ? (
          <p className="text-xs text-zinc-500">Loading comments...</p>
        ) : comments.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400 py-2">No comments yet. Start the discussion.</p>
        ) : (
          <div className="space-y-4">
            {comments.map((cmt) => {
              const canDelete = currentUser && (currentUser.uid === cmt.authorId || currentUser.uid === video.ownerId);
              return (
                <div key={cmt.id} className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden shrink-0 flex items-center justify-center text-xs font-semibold">
                      {cmt.authorAvatar ? (
                        <img src={cmt.authorAvatar} alt={cmt.authorName} className="w-full h-full object-cover" />
                      ) : (
                        cmt.authorName.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{cmt.authorName}</span>
                        <span className="text-zinc-500 font-mono tabular-nums">{formatRelativeTime(cmt.createdAtMs)}</span>
                      </div>
                      <p className="text-sm text-zinc-700 dark:text-zinc-300 mt-0.5 break-words">{cmt.text}</p>
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteComment(cmt.id)}
                      aria-label="Delete comment"
                      className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

interface UpNextProps {
  upNext: VideoItem[];
  autoPlayNext: boolean;
  onToggleAutoPlayNext: () => void;
  onSelectVideo: (video: VideoItem) => void;
}

const UpNextQueue: React.FC<UpNextProps> = ({
  upNext,
  autoPlayNext,
  onToggleAutoPlayNext,
  onSelectVideo,
}) => (
  <div className="space-y-4">
    <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-800">
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Up Next</h2>
      <button
        type="button"
        onClick={onToggleAutoPlayNext}
        className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400"
      >
        <span>Autoplay</span>
        <span
          className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
            autoPlayNext ? 'bg-amber-500 justify-end' : 'bg-zinc-300 dark:bg-zinc-700 justify-start'
          }`}
        >
          <span className="w-3.5 h-3.5 rounded-full bg-white shadow" />
        </span>
      </button>
    </div>
    <div className="space-y-3">
      {upNext.map((item) => (
        <VideoCard key={item.id} video={item} onSelect={onSelectVideo} compact />
      ))}
    </div>
  </div>
);
