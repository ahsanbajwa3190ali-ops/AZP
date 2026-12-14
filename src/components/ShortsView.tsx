import React, { useState } from 'react';
import { Bell, ChevronDown, ChevronUp, Share2, ThumbsUp } from 'lucide-react';
import { AZPPlayer } from './AZPPlayer';
import { formatCompactCount } from '../lib/formatters';
import type { VideoItem } from '../types/azp';

interface ShortsViewProps {
  shorts: VideoItem[];
  likedMap: Record<string, 'like' | 'dislike'>;
  subscribedIds: Set<string>;
  onReact: (video: VideoItem, type: 'like' | 'dislike') => Promise<void>;
  onToggleSubscribe: (video: VideoItem) => Promise<void>;
  onOpenWatch: (video: VideoItem) => void;
}

export const ShortsView: React.FC<ShortsViewProps> = ({
  shorts,
  likedMap,
  subscribedIds,
  onReact,
  onToggleSubscribe,
  onOpenWatch,
}) => {
  const [index, setIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (shorts.length === 0) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-2">
        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">No Shorts yet</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Upload a vertical 9:16 clip in Creator Studio to launch your Shorts feed.
        </p>
      </div>
    );
  }

  const active = shorts[index % shorts.length];
  const isLiked = likedMap[active.id] === 'like';
  const isSub = subscribedIds.has(active.ownerId);

  return (
    <div className="max-w-4xl mx-auto px-4 pb-24 lg:pb-10 flex flex-col items-center">
      <div className="w-full max-w-[440px] flex items-center gap-4">
        <div className="flex-1">
          <AZPPlayer
            src={active.videoUrl}
            poster={active.thumbnailUrl}
            title={active.title}
            isShort
            autoPlay
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">{active.title}</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                @{active.ownerHandle} · {formatCompactCount(active.viewsCount)} views
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenWatch(active)}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
            >
              Details
            </button>
          </div>
        </div>

        {/* Side vertical rail */}
        <div className="flex flex-col items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIndex((i) => (i - 1 + shorts.length) % shorts.length)}
            aria-label="Previous Short"
            className="min-w-[44px] min-h-[44px] rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronUp className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onReact(active, 'like')}
            aria-label="Like Short"
            className={`min-w-[44px] min-h-[44px] rounded-full border flex flex-col items-center justify-center p-2 transition-colors ${
              isLiked
                ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <ThumbsUp className="w-4 h-4" />
            <span className="text-[10px] font-mono tabular-nums mt-0.5">{formatCompactCount(active.likesCount)}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSubscribe(active)}
            aria-label="Subscribe to creator"
            className={`min-w-[44px] min-h-[44px] rounded-full border flex items-center justify-center transition-colors ${
              isSub
                ? 'border-amber-500 bg-amber-500 text-zinc-950'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <Bell className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(`${window.location.origin}/?v=${active.id}`).catch(() => {});
              setCopiedId(active.id);
              window.setTimeout(() => setCopiedId(null), 1500);
            }}
            aria-label="Share Short"
            className="min-w-[44px] min-h-[44px] rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-700 dark:text-zinc-200"
          >
            <Share2 className="w-4 h-4" />
          </button>
          {copiedId === active.id && <span className="text-[10px] text-amber-500 font-medium">Copied</span>}

          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % shorts.length)}
            aria-label="Next Short"
            className="min-w-[44px] min-h-[44px] rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
