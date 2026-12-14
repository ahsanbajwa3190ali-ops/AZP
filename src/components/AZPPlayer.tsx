import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FastForward,
  Maximize,
  Minimize,
  MonitorPlay,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  Repeat,
  Rewind,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '../lib/formatters';

interface AZPPlayerProps {
  src: string;
  poster?: string;
  title: string;
  initialTime?: number;
  autoPlay?: boolean;
  isShort?: boolean;
  theaterMode?: boolean;
  showAdBreak?: boolean;
  adDurationSec?: number;
  adRateLabels?: { fullWatchRs: number; skip5sRs: number };
  onAdEvent?: (eventType: 'full_watch' | 'skip_5s', watchedSec: number) => void;
  onToggleTheater?: () => void;
  onMinimize?: () => void;
  onProgress?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const QUALITY_OPTIONS = ['Auto (1080p)', '720p HD', '480p Fast'];

export const AZPPlayer: React.FC<AZPPlayerProps> = ({
  src,
  poster,
  title,
  initialTime = 0,
  autoPlay = true,
  isShort = false,
  theaterMode = false,
  showAdBreak = false,
  adDurationSec = 8,
  adRateLabels = { fullWatchRs: 0.005, skip5sRs: 0.5 },
  onAdEvent,
  onToggleTheater,
  onMinimize,
  onProgress,
  onEnded,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [quality, setQuality] = useState('Auto (1080p)');
  const [isLooping, setIsLooping] = useState(isShort);
  const [ambientGlow, setAmbientGlow] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Pre-roll Ad state
  const [adActive, setAdActive] = useState(showAdBreak);
  const [adElapsed, setAdElapsed] = useState(0);
  const [adToast, setAdToast] = useState<string | null>(null);
  const adCompletedRef = useRef(false);

  // Mouse-reactive state
  const [pointerPos, setPointerPos] = useState({ x: 50, y: 50, active: false });
  const [hoverScrub, setHoverScrub] = useState<{ pct: number; time: number; leftPx: number } | null>(null);
  const [seekPulse, setSeekPulse] = useState<{ dir: 'back' | 'forward'; key: number } | null>(null);

  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused && !settingsOpen) {
        setControlsVisible(false);
      }
    }, 2400);
  }, [settingsOpen]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const finishAd = useCallback(
    (eventType: 'full_watch' | 'skip_5s', watchedSec: number) => {
      if (adCompletedRef.current) return;
      adCompletedRef.current = true;
      setAdActive(false);
      onAdEvent?.(eventType, watchedSec);
      const label =
        eventType === 'full_watch'
          ? `Full ad watched (+${adRateLabels.fullWatchRs * 100} paise / Rs ${adRateLabels.fullWatchRs})`
          : `Ad skipped at ${watchedSec}s (+Rs ${adRateLabels.skip5sRs})`;
      setAdToast(label);
      window.setTimeout(() => setAdToast(null), 3200);

      const vid = videoRef.current;
      if (vid && autoPlay) {
        vid.play().catch(() => {
          vid.muted = true;
          setIsMuted(true);
          vid.play().catch(() => {});
        });
      }
    },
    [adRateLabels.fullWatchRs, adRateLabels.skip5sRs, autoPlay, onAdEvent],
  );

  useEffect(() => {
    adCompletedRef.current = false;
    setAdElapsed(0);
    setAdActive(showAdBreak);
  }, [src, showAdBreak]);

  useEffect(() => {
    if (!adActive) return;
    const timer = window.setInterval(() => {
      setAdElapsed((prev) => {
        const next = prev + 1;
        if (next >= adDurationSec) {
          window.clearInterval(timer);
          finishAd('full_watch', adDurationSec);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [adActive, adDurationSec, finishAd]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    setIsBuffering(true);
    setCurrentTime(0);
    vid.playbackRate = playbackRate;
    vid.volume = volume;
    vid.muted = isMuted;
    vid.loop = isLooping;
    if (showAdBreak) {
      vid.pause();
      return;
    }
    if (autoPlay) {
      vid.play().catch(() => {
        // Browser may require gesture before unmuted autoplay
        vid.muted = true;
        setIsMuted(true);
        vid.play().catch(() => {});
      });
    }
  }, [src, autoPlay, showAdBreak]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
    wakeControls();
  }, [wakeControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const vid = videoRef.current;
      if (!vid) return;
      const max = vid.duration || duration || 12;
      vid.currentTime = Math.max(0, Math.min(max, vid.currentTime + delta));
      setCurrentTime(vid.currentTime);
      setSeekPulse({ dir: delta < 0 ? 'back' : 'forward', key: Date.now() });
      window.setTimeout(() => setSeekPulse(null), 550);
      wakeControls();
    },
    [duration, wakeControls],
  );

  const toggleMute = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const next = !isMuted;
    vid.muted = next;
    setIsMuted(next);
    wakeControls();
  }, [isMuted, wakeControls]);

  const handleVolumeChange = (nextVol: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const clamped = Math.max(0, Math.min(1, nextVol));
    vid.volume = clamped;
    vid.muted = clamped === 0;
    setVolume(clamped);
    setIsMuted(clamped === 0);
  };

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  }, []);

  const togglePiP = async () => {
    const vid = videoRef.current;
    if (!vid || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await vid.requestPictureInPicture();
      }
    } catch {
      // PiP not supported in current frame
    }
  };

  // Keyboard shortcuts when player is focused
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
      e.preventDefault();
      seekBy(-10);
    } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
      e.preventDefault();
      seekBy(10);
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      toggleMute();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFullscreen();
    } else if (e.key.toLowerCase() === 't' && onToggleTheater) {
      e.preventDefault();
      onToggleTheater();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const w = rect.width || 1;
    const h = rect.height || 1;
    const x = ((e.clientX - rect.left) / w) * 100;
    const y = ((e.clientY - rect.top) / h) * 100;
    setPointerPos({ x, y, active: true });
    wakeControls();
  };

  const handleProgressHover = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = progressBarRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const w = rect.width || 1;
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / w));
    const total = duration || 12;
    setHoverScrub({
      pct: pct * 100,
      time: pct * total,
      leftPx: e.clientX - rect.left,
    });
  };

  const handleProgressSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = progressBarRef.current;
    const vid = videoRef.current;
    if (!bar || !vid) return;
    const rect = bar.getBoundingClientRect();
    const w = rect.width || 1;
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / w));
    const total = vid.duration || duration || 12;
    vid.currentTime = pct * total;
    setCurrentTime(vid.currentTime);
    wakeControls();
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="relative group select-none">
      {/* Mouse-reactive ambient cinema halo */}
      {ambientGlow && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-3xl opacity-45 dark:opacity-65 blur-2xl transition-opacity duration-500"
          style={{
            background: `radial-gradient(circle at ${pointerPos.x}% ${pointerPos.y}%, rgb(var(--azp-glow-rgb) / 0.38), rgba(24, 24, 27, 0) 65%)`,
          }}
        />
      )}

      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          setPointerPos((p) => ({ ...p, active: false }));
          if (isPlaying && !settingsOpen) setControlsVisible(false);
        }}
        className={`relative overflow-hidden rounded-2xl bg-zinc-950 border border-zinc-800/80 shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
          isShort ? 'aspect-[9/16] max-h-[78vh] mx-auto' : theaterMode ? 'aspect-video max-h-[80vh] w-full' : 'aspect-video w-full'
        }`}
      >
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          preload="auto"
          playsInline
          loop={isLooping}
          onClick={togglePlay}
          onDoubleClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const isLeft = e.clientX - rect.left < rect.width / 2;
            seekBy(isLeft ? -10 : 10);
          }}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget;
            setDuration(vid.duration || 12);
            if (initialTime > 0 && initialTime < (vid.duration || 12) - 1) {
              vid.currentTime = initialTime;
            }
          }}
          onCanPlay={() => setIsBuffering(false)}
          onWaiting={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsPlaying(true);
            setIsBuffering(false);
            wakeControls();
          }}
          onPause={() => {
            setIsPlaying(false);
            setControlsVisible(true);
          }}
          onTimeUpdate={(e) => {
            const vid = e.currentTarget;
            setCurrentTime(vid.currentTime);
            if (vid.duration) {
              setDuration(vid.duration);
              if (vid.buffered.length > 0) {
                const end = vid.buffered.end(vid.buffered.length - 1);
                setBufferedPct(Math.min(100, (end / vid.duration) * 100));
              }
              onProgress?.(vid.currentTime, vid.duration);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            setControlsVisible(true);
            onEnded?.();
          }}
          className="w-full h-full object-contain bg-black cursor-pointer"
        />

        {/* Mouse-reactive spotlight sheen over viewport edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: pointerPos.active ? 0.18 : 0,
            background: `radial-gradient(420px circle at ${pointerPos.x}% ${pointerPos.y}%, rgb(var(--azp-glow-rgb) / 0.28), transparent 70%)`,
          }}
        />

        {/* Buffering indicator */}
        <AnimatePresence>
          {isBuffering && !adActive && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25"
            >
              <div className="w-11 h-11 rounded-full border-2 border-amber-500/30 border-t-amber-400 animate-spin" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Double-tap / Seek ripple animation */}
        <AnimatePresence>
          {seekPulse && !adActive && (
            <motion.div
              key={seekPulse.key}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.08 }}
              transition={{ duration: 0.25 }}
              className={`pointer-events-none absolute top-1/2 -translate-y-1/2 flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black/75 text-white text-xs font-semibold backdrop-blur-md ${
                seekPulse.dir === 'back' ? 'left-8' : 'right-8'
              }`}
            >
              {seekPulse.dir === 'back' ? (
                <>
                  <Rewind className="w-4 h-4 text-amber-400" />
                  <span>-10s</span>
                </>
              ) : (
                <>
                  <span>+10s</span>
                  <FastForward className="w-4 h-4 text-amber-400" />
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center Play overlay when paused */}
        <AnimatePresence>
          {!isPlaying && !isBuffering && !adActive && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.16 }}
              onClick={togglePlay}
              aria-label={`Play ${title}`}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-amber-500 text-zinc-950 flex items-center justify-center shadow-xl hover:bg-amber-400 active:scale-95 transition-all cursor-pointer"
            >
              <Play className="w-7 h-7 fill-current ml-0.5" />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Sponsored Pre-Roll Ad Overlay */}
        <AnimatePresence>
          {adActive && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex flex-col justify-between bg-zinc-950/92 backdrop-blur-sm p-4 sm:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                    Sponsored Ad Break
                  </p>
                  <p className="text-xs text-zinc-300 font-mono tabular-nums">
                    Ad ends in {Math.max(0, adDurationSec - adElapsed)}s · Full watch earns{' '}
                    {Number((adRateLabels.fullWatchRs * 100).toFixed(2))} paise
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-zinc-400">
                  {adElapsed}s / {adDurationSec}s
                </span>
              </div>

              <div className="max-w-lg mx-auto text-center space-y-2">
                <p className="text-xs font-mono uppercase tracking-widest text-zinc-400">AZP Creator Partner Ad</p>
                <h3 className="text-lg sm:text-2xl font-bold text-white leading-tight">
                  Supporting creators on {title}
                </h3>
                <p className="text-xs text-zinc-400">
                  Watch full ad for {Number((adRateLabels.fullWatchRs * 100).toFixed(2))} paise or skip after 5s for Rs{' '}
                  {adRateLabels.skip5sRs}
                </p>
              </div>

              <div className="space-y-3">
                <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-[width] duration-700"
                    style={{ width: `${Math.min(100, (adElapsed / adDurationSec) * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                    Creator ad payout active
                  </span>
                  {adElapsed >= 5 ? (
                    <button
                      type="button"
                      onClick={() => finishAd('skip_5s', adElapsed)}
                      className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold hover:bg-amber-400 transition-colors whitespace-nowrap"
                    >
                      Skip Ad (Rs {adRateLabels.skip5sRs})
                    </button>
                  ) : (
                    <span className="px-3.5 py-2 rounded-xl border border-zinc-700 bg-zinc-900/90 text-zinc-300 text-xs font-mono tabular-nums whitespace-nowrap">
                      Skip Ad in {5 - adElapsed}s
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Ad payout notification toast */}
        <AnimatePresence>
          {adToast && !adActive && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="pointer-events-none absolute top-3 right-3 z-20 px-3 py-1.5 rounded-lg bg-zinc-900/90 border border-amber-500/40 text-amber-300 text-xs font-mono tabular-nums shadow-lg"
            >
              {adToast}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Custom Control Deck */}
        <motion.div
          initial={false}
          animate={{ opacity: controlsVisible && !adActive ? 1 : 0, y: controlsVisible && !adActive ? 0 : 8 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className={`absolute inset-x-0 bottom-0 pt-14 pb-3 px-3 sm:px-4 bg-gradient-to-t from-black/90 via-black/55 to-transparent ${
            controlsVisible && !adActive ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {/* Mouse-reactive Scrub Timeline */}
          <div
            ref={progressBarRef}
            onMouseMove={handleProgressHover}
            onMouseLeave={() => setHoverScrub(null)}
            onClick={handleProgressSeek}
            role="slider"
            aria-label="Seek video timeline"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration || 12)}
            aria-valuenow={Math.round(currentTime)}
            className="relative h-5 flex items-center cursor-pointer group/bar"
          >
            {hoverScrub && (
              <div
                style={{ left: `${Math.max(36, Math.min(hoverScrub.leftPx, (progressBarRef.current?.clientWidth ?? 300) - 36))}px` }}
                className="pointer-events-none absolute -top-9 -translate-x-1/2 px-2 py-1 rounded-md bg-zinc-900/95 border border-zinc-700 text-zinc-100 text-[11px] font-mono tabular-nums shadow-lg whitespace-nowrap"
              >
                {formatDuration(hoverScrub.time)}
              </div>
            )}
            <div className="w-full h-1.5 group-hover/bar:h-2 rounded-full bg-white/20 overflow-hidden transition-all relative">
              <div
                className="absolute inset-y-0 left-0 bg-white/30 transition-all"
                style={{ width: `${bufferedPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-amber-400 transition-[width] duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div
              className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-amber-400 shadow-md -translate-x-1/2 scale-0 group-hover/bar:scale-100 transition-transform"
              style={{ left: `${progressPct}%` }}
            />
          </div>

          {/* Controls Row */}
          <div className="flex items-center justify-between gap-2 mt-1">
            <div className="flex items-center gap-1 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-white hover:bg-white/10 transition-colors"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              </button>

              <button
                type="button"
                onClick={() => seekBy(-10)}
                aria-label="Rewind 10 seconds"
                className="hidden sm:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Rewind className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => seekBy(10)}
                aria-label="Forward 10 seconds"
                className="hidden sm:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                <FastForward className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 group/vol">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-white hover:bg-white/10 transition-colors"
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="hidden sm:block w-16 accent-amber-400 cursor-pointer"
                />
              </div>

              <span className="text-xs font-mono tabular-nums text-zinc-200 ml-1 whitespace-nowrap">
                {formatDuration(currentTime)} / {formatDuration(duration)}
              </span>
            </div>

            <div className="flex items-center gap-1 relative shrink-0">
              <button
                type="button"
                onClick={() => setIsLooping((l) => !l)}
                aria-label="Toggle loop"
                title="Loop playback"
                className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors ${
                  isLooping ? 'text-amber-400 bg-white/10' : 'text-zinc-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Repeat className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setAmbientGlow((g) => !g)}
                aria-label="Toggle ambient glow"
                title="Mouse-reactive ambient glow"
                className={`hidden md:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg transition-colors ${
                  ambientGlow ? 'text-amber-400 bg-white/10' : 'text-zinc-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </button>

              {/* Settings Popover (Speed + Quality) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSettingsOpen((o) => !o)}
                  aria-label="Playback settings"
                  className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg transition-colors ${
                    settingsOpen ? 'text-amber-400 bg-white/15' : 'text-zinc-200 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </button>

                <AnimatePresence>
                  {settingsOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      className="absolute right-0 bottom-12 w-56 rounded-xl bg-zinc-900/95 border border-zinc-700/80 p-3 shadow-2xl backdrop-blur-md z-30 space-y-3"
                    >
                      <div>
                        <p className="text-[11px] font-medium text-zinc-400 mb-1.5">Playback Speed</p>
                        <div className="grid grid-cols-3 gap-1">
                          {SPEED_OPTIONS.map((rate) => (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => {
                                setPlaybackRate(rate);
                                if (videoRef.current) videoRef.current.playbackRate = rate;
                              }}
                              className={`py-1.5 rounded-lg text-xs font-mono tabular-nums transition-colors ${
                                playbackRate === rate
                                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                                  : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                              }`}
                            >
                              {rate}x
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="text-[11px] font-medium text-zinc-400 mb-1.5">Stream Quality</p>
                        <div className="space-y-1">
                          {QUALITY_OPTIONS.map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => {
                                setQuality(q);
                                setSettingsOpen(false);
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                quality === q
                                  ? 'bg-amber-500/20 text-amber-300 font-medium'
                                  : 'text-zinc-300 hover:bg-zinc-800'
                              }`}
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {onMinimize && (
                <button
                  type="button"
                  onClick={onMinimize}
                  aria-label="Minimize to mini-player"
                  title="Mini-player"
                  className="hidden sm:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <MonitorPlay className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={togglePiP}
                aria-label="Picture in Picture"
                title="Picture in Picture"
                className="hidden md:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>

              {onToggleTheater && !isShort && (
                <button
                  type="button"
                  onClick={onToggleTheater}
                  aria-label="Toggle theater mode"
                  title="Theater mode (T)"
                  className={`hidden lg:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg transition-colors ${
                    theaterMode ? 'text-amber-400 bg-white/10' : 'text-zinc-200 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <RectangleHorizontal className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                title="Fullscreen (F)"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-white hover:bg-white/10 transition-colors"
              >
                {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
