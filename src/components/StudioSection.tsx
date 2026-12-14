import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Award,
  Ban,
  Check,
  CheckCircle2,
  Coins,
  Edit3,
  Film,
  LogIn,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { apiUrl } from '../lib/apiConfig';
import {
  applyForMonetizationWithAlgorithm,
  deleteVideoDoc,
  evaluateCreatorMonetizationAlgorithm,
  publishVideoToFirestore,
  updateChannelProfile,
  updateStudioVideo,
} from '../lib/azpService';
import { formatCompactCount } from '../lib/formatters';
import {
  MAX_BIO_LENGTH,
  MAX_COPYRIGHT_STRIKES,
  MAX_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
  SHORTS_MONETIZATION_TARGETS,
  VIDEO_CATEGORIES,
  VIDEO_MONETIZATION_LEVELS,
  type ChannelProfile,
  type VideoCategory,
  type VideoFormat,
  type VideoItem,
  type VideoVisibility,
} from '../types/azp';

interface StudioSectionProps {
  currentUser: User | null;
  channel: ChannelProfile | null;
  studioVideos: VideoItem[];
  onRequireSignIn: () => void;
  onRefreshStudio: () => Promise<void>;
  onWatchVideo: (video: VideoItem) => void;
}

const THUMBNAIL_PRESETS = [
  { label: 'Tokyo Neon', url: '/src/assets/images/azp_cinema_neon_street_1797166709181.jpg' },
  { label: 'Modular Studio', url: '/src/assets/images/azp_sound_design_studio_1797166711502.jpg' },
  { label: 'Alpine Ridge', url: '/src/assets/images/azp_alpine_drone_flight_1797166709491.jpg' },
  { label: 'Robotics Lab', url: '/src/assets/images/azp_robotics_workshop_1797166711026.jpg' },
  { label: 'Hearth Kitchen', url: '/src/assets/images/azp_culinary_fire_craft_1797166710394.jpg' },
  { label: 'Urban Skate', url: '/src/assets/images/azp_short_urban_skate_1797166709982.jpg' },
];

export const StudioSection: React.FC<StudioSectionProps> = ({
  currentUser,
  channel,
  studioVideos,
  onRequireSignIn,
  onRefreshStudio,
  onWatchVideo,
}) => {
  const [studioTab, setStudioTab] = useState<'content' | 'upload' | 'monetization' | 'channel'>('content');

  // Upload state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<VideoCategory>('Cinema');
  const [format, setFormat] = useState<VideoFormat>('video');
  const [visibility, setVisibility] = useState<VideoVisibility>('public');
  const [thumbnailUrl, setThumbnailUrl] = useState(THUMBNAIL_PRESETS[0].url);
  const [videoUrl, setVideoUrl] = useState('/api/stream/azp-rain-tokyo');
  const [contentHash, setContentHash] = useState('');
  const [tagsInput, setTagsInput] = useState('cinema, azp');
  const [durationSec, setDurationSec] = useState(12);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [studioNotice, setStudioNotice] = useState<{ tone: 'info' | 'warning' | 'danger'; text: string } | null>(null);
  const [applyingMonetization, setApplyingMonetization] = useState(false);

  // Inline edit state
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editVisibility, setEditVisibility] = useState<VideoVisibility>('public');
  const [editCategory, setEditCategory] = useState<VideoCategory>('Cinema');

  // Channel edit state
  const [chanName, setChanName] = useState(channel?.displayName ?? '');
  const [chanHandle, setChanHandle] = useState(channel?.handle ?? '');
  const [chanBio, setChanBio] = useState(channel?.bio ?? '');
  const [chanBanner, setChanBanner] = useState(channel?.bannerStyle ?? 'amber-obsidian');
  const [savingChannel, setSavingChannel] = useState(false);
  const [channelSaved, setChannelSaved] = useState(false);

  React.useEffect(() => {
    if (channel) {
      setChanName(channel.displayName);
      setChanHandle(channel.handle);
      setChanBio(channel.bio);
      setChanBanner(channel.bannerStyle);
    }
  }, [channel]);

  if (!currentUser || !channel) {
    return (
      <div className="max-w-xl mx-auto my-12 px-6 py-10 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-4">
        <Film className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">AZP Creator Studio</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Sign in with your Google account to upload videos and Shorts, customize your channel, and manage your library.
        </p>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 transition-colors min-h-[44px]"
        >
          <LogIn className="w-4 h-4" />
          <span>Sign in with Google</span>
        </button>
      </div>
    );
  }

  const totalViews = Math.max(
    channel.totalViews,
    studioVideos.reduce((acc, v) => acc + v.viewsCount, 0),
  );
  const totalLikes = studioVideos.reduce((acc, v) => acc + v.likesCount, 0);
  const monetAudit = evaluateCreatorMonetizationAlgorithm(channel, studioVideos);
  const isBanned = channel.status === 'banned';

  const handleVideoFileUpload = async (file: File) => {
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      setUploadStatus('File exceeds 50 MB limit.');
      return;
    }
    setUploadingFile(true);
    setUploadStatus('Uploading video stream...');
    try {
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch(apiUrl('/api/upload'), {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'video/mp4',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: file,
      });
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Upload failed.');
      }
      const data = (await resp.json()) as { videoUrl: string; contentHash?: string };
      setVideoUrl(data.videoUrl);
      setContentHash(data.contentHash ?? '');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, MAX_TITLE_LENGTH));
      }
      // Read duration from browser video element
      const tempVideo = document.createElement('video');
      tempVideo.preload = 'metadata';
      tempVideo.src = URL.createObjectURL(file);
      tempVideo.onloadedmetadata = () => {
        if (tempVideo.duration && Number.isFinite(tempVideo.duration)) {
          setDurationSec(Math.max(1, Math.round(tempVideo.duration)));
        }
        URL.revokeObjectURL(tempVideo.src);
      };
      setUploadStatus('Video stream ready for publishing.');
    } catch (error) {
      setUploadStatus(error instanceof Error ? error.message : 'Upload failed.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSuggestMetadata = async () => {
    if (!title.trim()) {
      setUploadStatus('Enter a title first to generate metadata.');
      return;
    }
    setSuggesting(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const resp = await fetch(apiUrl('/api/studio/suggest-metadata'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ title, category }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { description?: string; tags?: string[] };
        if (data.description) setDescription(data.description.slice(0, MAX_DESCRIPTION_LENGTH));
        if (data.tags && data.tags.length > 0) setTagsInput(data.tags.join(', '));
      }
    } finally {
      setSuggesting(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !videoUrl.trim() || isBanned) return;
    setPublishing(true);
    setUploadStatus('');
    setStudioNotice(null);
    try {
      const parsedTags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const result = await publishVideoToFirestore(channel, {
        title,
        description,
        category,
        format,
        visibility,
        videoUrl,
        thumbnailUrl,
        durationSec,
        tags: parsedTags,
        contentHash: contentHash || undefined,
      });
      setTitle('');
      setDescription('');
      setContentHash('');
      setTagsInput('azp');
      if (result.copyrightDetected) {
        setStudioNotice({
          tone: result.demonetized ? 'danger' : 'warning',
          text: result.demonetized
            ? `Copyright Claim Detected! Video matched ${result.originalOwnerName ?? 'another creator'}. Strike ${result.strikeNumber}/${MAX_COPYRIGHT_STRIKES} issued — your account is now Demonetized.`
            : `Copyright Claim Detected! Video matched ${result.originalOwnerName ?? 'another creator'}. Strike ${result.strikeNumber}/${MAX_COPYRIGHT_STRIKES} issued and upload flagged.`,
        });
        setUploadStatus(`Flagged for copyright (${result.strikeNumber}/${MAX_COPYRIGHT_STRIKES} strikes).`);
      } else {
        setStudioNotice({ tone: 'info', text: 'Published cleanly with zero copyright matches.' });
        setUploadStatus('Published to AZP.');
      }
      await onRefreshStudio();
      setStudioTab('content');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Publish failed.';
      setUploadStatus(msg);
      setStudioNotice({ tone: 'danger', text: msg });
    } finally {
      setPublishing(false);
    }
  };

  const handleApplyMonetization = async () => {
    setApplyingMonetization(true);
    setStudioNotice(null);
    try {
      const audit = await applyForMonetizationWithAlgorithm(channel, studioVideos);
      await onRefreshStudio();
      if (audit.demonetizedByStrikes) {
        setStudioNotice({
          tone: 'danger',
          text: `Cannot apply: ${audit.copyrightStrikes}/${MAX_COPYRIGHT_STRIKES} copyright strikes reached (Account Demonetized).`,
        });
      } else if (audit.eligibleForReview) {
        setStudioNotice({
          tone: 'info',
          text: 'Algorithm check passed! Your application is now Pending in the Admin Panel for approval.',
        });
      } else {
        setStudioNotice({
          tone: 'warning',
          text: audit.algorithmSummary,
        });
      }
    } catch (error) {
      setStudioNotice({
        tone: 'danger',
        text: error instanceof Error ? error.message : 'Could not run monetization check.',
      });
    } finally {
      setApplyingMonetization(false);
    }
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingChannel(true);
    try {
      await updateChannelProfile(channel.uid, {
        displayName: chanName,
        handle: chanHandle,
        bannerStyle: chanBanner,
        bio: chanBio,
      });
      await onRefreshStudio();
      setChannelSaved(true);
      window.setTimeout(() => setChannelSaved(false), 2000);
    } finally {
      setSavingChannel(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-24 lg:pb-12 space-y-6">
      {/* Studio Header & Sub-navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">Creator Studio</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {channel.displayName} · @{channel.handle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 self-start">
          <button
            type="button"
            onClick={() => setStudioTab('content')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              studioTab === 'content'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            My Videos
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('upload')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              studioTab === 'upload'
                ? 'bg-amber-500 text-zinc-950 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Upload Video</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('monetization')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              studioTab === 'monetization'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>Monetization</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('channel')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              studioTab === 'channel'
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <UserCog className="w-3.5 h-3.5" />
            <span>Channel</span>
          </button>
        </div>
      </div>

      {isBanned && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 flex items-start gap-3">
          <Ban className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div className="text-sm space-y-0.5">
            <p className="font-semibold text-red-500">Account Banned (Policy Violation)</p>
            <p className="text-xs text-zinc-700 dark:text-zinc-300">
              Reason: {channel.banReason || 'Violated AZP community policy'}. Video publishing and monetization are disabled.
            </p>
          </div>
        </div>
      )}

      {studioNotice && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 text-xs font-medium ${
            studioNotice.tone === 'danger'
              ? 'border-red-500/40 bg-red-500/10 text-red-500'
              : studioNotice.tone === 'warning'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{studioNotice.text}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Subscribers</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-zinc-50 mt-1">
            {formatCompactCount(channel.subscribersCount)}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Published Items</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-zinc-50 mt-1">
            {studioVideos.length}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Channel Views</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-zinc-50 mt-1">
            {formatCompactCount(totalViews)}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Likes</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-zinc-50 mt-1">
            {formatCompactCount(totalLikes)}
          </p>
        </div>
      </div>

      {/* Tab: My Videos */}
      {studioTab === 'content' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {studioVideos.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Film className="w-8 h-8 text-amber-500 mx-auto" />
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">No uploads yet</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Publish your first video or Short to appear on AZP.
              </p>
              <button
                type="button"
                onClick={() => setStudioTab('upload')}
                className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-semibold hover:bg-amber-400"
              >
                Upload First Video
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                    <th className="py-3 px-4 font-medium">Video</th>
                    <th className="py-3 px-4 font-medium">Visibility</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Views</th>
                    <th className="py-3 px-4 font-medium text-right">Likes</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                  {studioVideos.map((vid) => {
                    const isEditing = editingVideoId === vid.id;
                    return (
                      <tr key={vid.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="py-3 px-4">
                          {isEditing ? (
                            <div className="space-y-2 max-w-md">
                              <input
                                type="text"
                                maxLength={MAX_TITLE_LENGTH}
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-sm"
                              />
                              <textarea
                                rows={2}
                                maxLength={MAX_DESCRIPTION_LENGTH}
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onWatchVideo(vid)}
                              className="flex items-center gap-3 text-left group"
                            >
                              <img
                                src={vid.thumbnailUrl}
                                alt={vid.title}
                                referrerPolicy="no-referrer"
                                className="w-20 aspect-video rounded-lg object-cover bg-zinc-800 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-amber-500 truncate max-w-xs">
                                  {vid.title}
                                </p>
                                <p className="text-xs text-zinc-500">
                                  {vid.format === 'short' ? 'Short' : 'Video'} · {vid.category}
                                </p>
                              </div>
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {isEditing ? (
                            <div className="flex flex-col gap-1.5">
                              <select
                                value={editVisibility}
                                onChange={(e) => setEditVisibility(e.target.value as VideoVisibility)}
                                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 text-xs"
                              >
                                <option value="public">Public</option>
                                <option value="unlisted">Unlisted</option>
                                <option value="private">Private</option>
                              </select>
                              <select
                                value={editCategory}
                                onChange={(e) => setEditCategory(e.target.value as VideoCategory)}
                                className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2 py-1 text-xs"
                              >
                                {VIDEO_CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <span className="text-xs capitalize text-zinc-700 dark:text-zinc-300">{vid.visibility}</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-0.5">
                            <span
                              className={`text-xs font-medium capitalize block ${
                                vid.moderationStatus === 'approved'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : vid.moderationStatus === 'flagged'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-red-500'
                              }`}
                            >
                              {vid.moderationStatus}
                            </span>
                            {vid.copyrightClaim && (
                              <span className="text-[11px] font-medium text-red-500 block">
                                Copyright Claim
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {formatCompactCount(vid.viewsCount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {formatCompactCount(vid.likesCount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {isEditing ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await updateStudioVideo(vid.id, {
                                    title: editTitle,
                                    description: editDescription,
                                    category: editCategory,
                                    format: vid.format,
                                    visibility: editVisibility,
                                    thumbnailUrl: vid.thumbnailUrl,
                                    tags: vid.tags,
                                  });
                                  setEditingVideoId(null);
                                  await onRefreshStudio();
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold"
                              >
                                Save
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVideoId(vid.id);
                                  setEditTitle(vid.title);
                                  setEditDescription(vid.description);
                                  setEditVisibility(vid.visibility);
                                  setEditCategory(vid.category);
                                }}
                                aria-label="Edit video"
                                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteVideoDoc(vid.id);
                                await onRefreshStudio();
                              }}
                              aria-label="Delete video"
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Upload Video / Short */}
      {studioTab === 'upload' && (
        <form
          onSubmit={handlePublish}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6"
        >
          <div className="lg:col-span-7 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Upload Video File (MP4 / WebM up to 50 MB)
              </label>
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-5 cursor-pointer hover:border-amber-500 transition-colors">
                <Upload className="w-5 h-5 text-amber-500" />
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  {uploadingFile ? 'Uploading stream...' : 'Choose an MP4 or WebM file, or use a showcase stream below'}
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleVideoFileUpload(file);
                  }}
                />
              </label>
              {uploadStatus && <p className="text-xs text-amber-500 mt-1.5">{uploadStatus}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Title</label>
                <button
                  type="button"
                  onClick={handleSuggestMetadata}
                  disabled={suggesting}
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{suggesting ? 'Generating...' : 'Auto-suggest description & tags'}</span>
                </button>
              </div>
              <input
                type="text"
                required
                maxLength={MAX_TITLE_LENGTH}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Give your video a compelling title..."
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Description</label>
              <textarea
                rows={4}
                maxLength={MAX_DESCRIPTION_LENGTH}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell viewers what your video covers..."
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VideoCategory)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm"
                >
                  {VIDEO_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as VideoFormat)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm"
                >
                  <option value="video">Standard Video (16:9)</option>
                  <option value="short">Short (9:16)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Visibility</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as VideoVisibility)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm"
                >
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="private">Private</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Tags (comma-separated, up to 8)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="cinema, design, tutorial"
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Video Stream Source
              </label>
              <input
                type="text"
                required
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
                Choose Thumbnail Frame
              </label>
              <div className="grid grid-cols-3 gap-2">
                {THUMBNAIL_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setThumbnailUrl(preset.url)}
                    className={`relative rounded-xl overflow-hidden aspect-video border-2 transition-all ${
                      thumbnailUrl === preset.url
                        ? 'border-amber-500 ring-2 ring-amber-500/30'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950 aspect-video">
              <img src={thumbnailUrl} alt="Selected thumbnail preview" className="w-full h-full object-cover" />
            </div>

            <button
              type="submit"
              disabled={isBanned || publishing || uploadingFile || !title.trim()}
              className="w-full py-3 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 disabled:opacity-50 transition-colors min-h-[44px]"
            >
              {isBanned ? 'Publishing Disabled (Banned)' : publishing ? 'Publishing to AZP...' : 'Publish Video'}
            </button>
          </div>
        </form>
      )}

      {/* Tab: Monetization & Copyright */}
      {studioTab === 'monetization' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Monetization Status</span>
                <Award className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-xl font-bold capitalize text-zinc-950 dark:text-zinc-50">
                {(channel.monetizationStatus ?? 'not_applied').replace('_', ' ')}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {channel.monetizationNote || monetAudit.algorithmSummary}
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Ad Revenue (Rs &amp; USD)</span>
                <Coins className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-zinc-950 dark:text-zinc-50">
                Rs {(channel.adsEarningsRs ?? 0).toFixed(3)}{' '}
                <span className="text-sm font-normal text-zinc-500">
                  (${(channel.adsEarningsUsd ?? 0).toFixed(4)})
                </span>
              </p>
              <p className="text-xs text-zinc-500 font-mono tabular-nums">
                Full Ads: {channel.adImpressionsFull ?? 0} · 5s Skips: {channel.adImpressionsSkip5s ?? 0}
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Copyright Strikes</span>
                <ShieldAlert
                  className={`w-4 h-4 ${(channel.copyrightStrikes ?? 0) >= MAX_COPYRIGHT_STRIKES ? 'text-red-500' : 'text-amber-500'}`}
                />
              </div>
              <p
                className={`text-xl font-bold font-mono tabular-nums ${
                  (channel.copyrightStrikes ?? 0) >= MAX_COPYRIGHT_STRIKES
                    ? 'text-red-500'
                    : 'text-zinc-950 dark:text-zinc-50'
                }`}
              >
                {channel.copyrightStrikes ?? 0} / {MAX_COPYRIGHT_STRIKES}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {(channel.copyrightStrikes ?? 0) >= MAX_COPYRIGHT_STRIKES
                  ? '3 strikes reached — account automatically demonetized.'
                  : 'Re-uploading another creator video triggers a copyright claim.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Video Monetization 5 Levels */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                    Video Monetization (5 Levels)
                  </h3>
                  <p className="text-xs text-zinc-500">Complete all 5 creator milestones</p>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    monetAudit.all5VideoLevelsMet ? 'text-emerald-500' : 'text-amber-500'
                  }`}
                >
                  {monetAudit.all5VideoLevelsMet ? 'All 5 Levels Met' : 'In Progress'}
                </span>
              </div>

              {(
                [
                  {
                    label: 'Level 1 — 5K Views',
                    current: monetAudit.videoTotalViews,
                    target: VIDEO_MONETIZATION_LEVELS.level1Views,
                    met: monetAudit.levels.level1ViewsMet,
                    suffix: 'views',
                  },
                  {
                    label: 'Level 2 — 1K Likes',
                    current: monetAudit.videoTotalLikes,
                    target: VIDEO_MONETIZATION_LEVELS.level2Likes,
                    met: monetAudit.levels.level2LikesMet,
                    suffix: 'likes',
                  },
                  {
                    label: 'Level 3 — 4,700 Watch Time',
                    current: monetAudit.watchTimeHours,
                    target: VIDEO_MONETIZATION_LEVELS.level3WatchHours,
                    met: monetAudit.levels.level3WatchMet,
                    suffix: 'hrs',
                  },
                  {
                    label: 'Level 4 — 910 Followers',
                    current: monetAudit.followersCount,
                    target: VIDEO_MONETIZATION_LEVELS.level4Followers,
                    met: monetAudit.levels.level4FollowersMet,
                    suffix: 'followers',
                  },
                  {
                    label: 'Level 5 — 200 Comments',
                    current: monetAudit.videoTotalComments,
                    target: VIDEO_MONETIZATION_LEVELS.level5Comments,
                    met: monetAudit.levels.level5CommentsMet,
                    suffix: 'comments',
                  },
                ] as const
              ).map((lvl) => {
                const pct = Math.min(100, Math.round((lvl.current / lvl.target) * 100));
                return (
                  <div key={lvl.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
                        <CheckCircle2 className={`w-3.5 h-3.5 ${lvl.met ? 'text-emerald-500' : 'text-zinc-400'}`} />
                        {lvl.label}
                      </span>
                      <span className="font-mono tabular-nums text-zinc-500">
                        {lvl.current.toLocaleString()} / {lvl.target.toLocaleString()} {lvl.suffix}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full transition-all ${lvl.met ? 'bg-emerald-500' : 'bg-amber-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Shorts Monetization 365 Days */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                      Shorts Monetization (365 Days)
                    </h3>
                    <p className="text-xs text-zinc-50">Rolling 365-day Shorts performance</p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${monetAudit.shorts365Met ? 'text-emerald-500' : 'text-amber-500'}`}
                  >
                    {monetAudit.shorts365Met ? 'Shorts Target Met' : 'In Progress'}
                  </span>
                </div>

                {(
                  [
                    {
                      label: '365d Shorts — 90K Views',
                      current: monetAudit.shorts365Views,
                      target: SHORTS_MONETIZATION_TARGETS.views,
                      suffix: 'views',
                    },
                    {
                      label: 'Shorts — 1K Likes',
                      current: monetAudit.shorts365Likes,
                      target: SHORTS_MONETIZATION_TARGETS.likes,
                      suffix: 'likes',
                    },
                    {
                      label: 'Shorts — 1,900 Comments',
                      current: monetAudit.shorts365Comments,
                      target: SHORTS_MONETIZATION_TARGETS.comments,
                      suffix: 'comments',
                    },
                  ] as const
                ).map((item) => {
                  const met = item.current >= item.target;
                  const pct = Math.min(100, Math.round((item.current / item.target) * 100));
                  return (
                    <div key={item.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
                          <CheckCircle2 className={`w-3.5 h-3.5 ${met ? 'text-emerald-500' : 'text-zinc-400'}`} />
                          {item.label}
                        </span>
                        <span className="font-mono tabular-nums text-zinc-500">
                          {item.current.toLocaleString()} / {item.target.toLocaleString()} {item.suffix}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${met ? 'bg-emerald-500' : 'bg-amber-500'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Once either the 5-Level Video track or 365-Day Shorts track completes with fewer than 3 copyright
                  strikes, the AZP Algorithm sends your channel to the Admin Panel Pending queue for final approval.
                </p>
                <button
                  type="button"
                  disabled={isBanned || applyingMonetization || channel.monetizationStatus === 'approved'}
                  onClick={() => void handleApplyMonetization()}
                  className="w-full py-3 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 disabled:opacity-50 transition-colors min-h-[44px]"
                >
                  {channel.monetizationStatus === 'approved'
                    ? 'Monetization Approved'
                    : channel.monetizationStatus === 'pending'
                      ? 'Pending Admin Panel Review (Re-run Algorithm Check)'
                      : applyingMonetization
                        ? 'Checking Algorithm...'
                        : 'Run Algorithm Check & Apply for Monetization'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Channel Settings */}
      {studioTab === 'channel' && (
        <form
          onSubmit={handleSaveChannel}
          className="max-w-2xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Channel Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={chanName}
              onChange={(e) => setChanName(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Handle</label>
            <input
              type="text"
              required
              maxLength={40}
              value={chanHandle}
              onChange={(e) => setChanHandle(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Banner Theme</label>
            <select
              value={chanBanner}
              onChange={(e) => setChanBanner(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
            >
              <option value="amber-obsidian">Amber &amp; Obsidian</option>
              <option value="slate-horizon">Slate Horizon</option>
              <option value="emerald-nocturne">Emerald Nocturne</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Channel Bio</label>
            <textarea
              rows={3}
              maxLength={MAX_BIO_LENGTH}
              value={chanBio}
              onChange={(e) => setChanBio(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={savingChannel}
              className="px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 min-h-[44px]"
            >
              {savingChannel ? 'Saving...' : 'Save Channel'}
            </button>
            {channelSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
                <Check className="w-4 h-4" />
                Channel updated
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
};
