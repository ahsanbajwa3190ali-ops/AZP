import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Bookmark, Check, Film, Play } from 'lucide-react';
import { formatCompactCount, formatDuration, formatRelativeTime } from '../lib/formatters';
import type { VideoItem } from '../types/azp';

interface VideoCardProps {
  video: VideoItem;
  onSelect: (video: VideoItem) => void;
  onOpenChannel?: (channelId: string) => void;
  onSaveWatchLater?: (video: VideoItem) => void;
  isSavedWatchLater?: boolean;
  compact?: boolean;
}

export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  onSelect,
  onOpenChannel,
  onSaveWatchLater,
  isSavedWatchLater = false,
  compact = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const [hoverTilt, setHoverTilt] = useState({ x: 50, y: 50, active: false });

  return (
    <motion.article
      whileHover={{ y: -2 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const w = rect.width || 1;
        const h = rect.height || 1;
        setHoverTilt({
          x: ((e.clientX - rect.left) / w) * 100,
          y: ((e.clientY - rect.top) / h) * 100,
          active: true,
        });
      }}
      onPointerLeave={() => setHoverTilt((p) => ({ ...p, active: false }))}
      className={`group relative rounded-2xl transition-colors ${
        compact ? 'flex gap-3 items-start' : 'flex flex-col'
      }`}
    >
      {/* Thumbnail Container */}
      <button
        type="button"
        onClick={() => onSelect(video)}
        className={`relative overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 text-left shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
          compact ? 'w-40 aspect-video' : video.format === 'short' ? 'w-full aspect-[9/16]' : 'w-full aspect-video'
        }`}
      >
        {!imgError && video.thumbnailUrl ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-zinc-800 to-zinc-950 text-zinc-400 p-4">
            <Film className="w-7 h-7 text-amber-400" />
            <span className="text-xs font-medium text-center line-clamp-2 text-zinc-300">{video.title}</span>
          </div>
        )}

        {/* Mouse-reactive sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: hoverTilt.active ? 0.32 : 0,
            background: `radial-gradient(240px circle at ${hoverTilt.x}% ${hoverTilt.y}%, rgb(var(--azp-glow-rgb) / 0.36), transparent 70%)`,
          }}
        />

        {/* Subtle bottom scrim & duration */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 to-transparent" />
        <span className="pointer-events-none absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/80 text-white text-[11px] font-mono tabular-nums">
          {video.format === 'short' ? 'Short' : formatDuration(video.durationSec)}
        </span>

        {/* Center play hint on hover */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150">
          <span className="w-10 h-10 rounded-full bg-amber-500/95 text-zinc-950 flex items-center justify-center shadow-lg">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </div>
      </button>

      {/* Details Row (Zero-pill clean metadata) */}
      <div className={`flex items-start justify-between gap-2 min-w-0 ${compact ? 'flex-1 pt-0.5' : 'mt-3 px-0.5'}`}>
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {!compact && (
            <button
              type="button"
              onClick={() => onOpenChannel?.(video.ownerId)}
              aria-label={`Open ${video.ownerName} channel`}
              className="w-9 h-9 rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 shrink-0 mt-0.5"
            >
              {video.ownerAvatar ? (
                <img
                  src={video.ownerAvatar}
                  alt={video.ownerName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="w-full h-full flex items-center justify-center text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  {video.ownerName.slice(0, 2).toUpperCase()}
                </span>
              )}
            </button>
          )}

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onSelect(video)}
              className="text-left w-full focus:outline-none"
            >
              <h3
                className={`font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors leading-snug ${
                  compact ? 'text-sm line-clamp-2' : 'text-[15px] line-clamp-2'
                }`}
              >
                {video.title}
              </h3>
            </button>

            <button
              type="button"
              onClick={() => onOpenChannel?.(video.ownerId)}
              className="text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors mt-1 truncate block text-left"
            >
              {video.ownerName}
            </button>

            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums truncate">
              <span>{formatCompactCount(video.viewsCount)} views</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeTime(video.createdAtMs, video.publishedLabel)}</span>
              {!compact && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans truncate">{video.category}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {onSaveWatchLater && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSaveWatchLater(video);
            }}
            aria-label={isSavedWatchLater ? 'Remove from Watch Later' : 'Save to Watch Later'}
            title={isSavedWatchLater ? 'Saved to Watch Later' : 'Save to Watch Later'}
            className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors shrink-0 ${
              isSavedWatchLater
                ? 'text-amber-500 bg-amber-500/10'
                : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
            }`}
          >
            {isSavedWatchLater ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
          </button>
        )}
      </div>
    </motion.article>
  );
};
