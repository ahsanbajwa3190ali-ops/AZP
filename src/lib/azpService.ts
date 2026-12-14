import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebase';
import {
  AD_PAYOUT_DEFAULTS,
  MAX_BIO_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_COPYRIGHT_STRIKES,
  MAX_DESCRIPTION_LENGTH,
  MAX_REPORT_DETAILS_LENGTH,
  MAX_TAGS_COUNT,
  MAX_TITLE_LENGTH,
  SHORTS_MONETIZATION_TARGETS,
  VIDEO_MONETIZATION_LEVELS,
  type AccountStatus,
  type AdEventRecord,
  type ChannelProfile,
  type CommentItem,
  type CopyrightClaimRecord,
  type ModerationReport,
  type ModerationStatus,
  type MonetizationApplication,
  type MonetizationSettings,
  type MonetizationStatus,
  type MonetizationTrack,
  type NotificationItem,
  type PlaylistItem,
  type ReportReason,
  type SubscriptionItem,
  type VideoCategory,
  type VideoFormat,
  type VideoItem,
  type VideoVisibility,
  type WatchHistoryEntry,
} from '../types/azp';

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return Date.now();
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'item';
}

export function sanitizeHandle(raw: string, fallbackUid: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 32);
  if (cleaned.length >= 2) return cleaned;
  return `azp_${fallbackUid.slice(0, 8)}`;
}

function mapVideoDoc(id: string, data: Record<string, unknown>): VideoItem {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    ownerName: String(data.ownerName ?? 'AZP Creator'),
    ownerHandle: String(data.ownerHandle ?? 'creator'),
    ownerAvatar: String(data.ownerAvatar ?? ''),
    title: String(data.title ?? 'Untitled'),
    description: String(data.description ?? ''),
    category: (data.category as VideoCategory) ?? 'Cinema',
    format: (data.format as VideoFormat) ?? 'video',
    visibility: (data.visibility as VideoVisibility) ?? 'public',
    moderationStatus: (data.moderationStatus as ModerationStatus) ?? 'approved',
    videoUrl: String(data.videoUrl ?? ''),
    thumbnailUrl: String(data.thumbnailUrl ?? ''),
    durationSec: Number(data.durationSec ?? 12),
    tags: Array.isArray(data.tags) ? data.tags.map((t) => String(t)).slice(0, MAX_TAGS_COUNT) : [],
    viewsCount: Number(data.viewsCount ?? 0),
    likesCount: Number(data.likesCount ?? 0),
    dislikesCount: Number(data.dislikesCount ?? 0),
    commentsCount: Number(data.commentsCount ?? 0),
    contentHash: data.contentHash ? String(data.contentHash) : undefined,
    copyrightClaim: Boolean(data.copyrightClaim),
    copyrightOriginalVideoId: data.copyrightOriginalVideoId ? String(data.copyrightOriginalVideoId) : undefined,
    copyrightOriginalOwnerName: data.copyrightOriginalOwnerName ? String(data.copyrightOriginalOwnerName) : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapChannelDoc(id: string, data: Record<string, unknown>): ChannelProfile {
  const rawStatus = String(data.status ?? 'active');
  const status: AccountStatus =
    rawStatus === 'banned' ? 'banned' : rawStatus === 'suspended' ? 'suspended' : 'active';
  const rawMonet = String(data.monetizationStatus ?? 'not_applied');
  const monetizationStatus: MonetizationStatus =
    rawMonet === 'pending' || rawMonet === 'approved' || rawMonet === 'rejected' || rawMonet === 'demonetized'
      ? rawMonet
      : 'not_applied';
  const rawTrack = String(data.monetizationTrack ?? 'none');
  const monetizationTrack: MonetizationTrack =
    rawTrack === 'video_5_levels' || rawTrack === 'shorts_365d' ? rawTrack : 'none';

  return {
    uid: String(data.uid ?? id),
    displayName: String(data.displayName ?? 'AZP Creator'),
    handle: String(data.handle ?? 'creator'),
    photoURL: String(data.photoURL ?? ''),
    bannerStyle: String(data.bannerStyle ?? 'amber-obsidian'),
    bio: String(data.bio ?? ''),
    subscribersCount: Number(data.subscribersCount ?? 0),
    totalViews: Number(data.totalViews ?? 0),
    status,
    banReason: data.banReason ? String(data.banReason) : '',
    watchTimeSeconds: Number(data.watchTimeSeconds ?? 0),
    adImpressionsFull: Number(data.adImpressionsFull ?? 0),
    adImpressionsSkip5s: Number(data.adImpressionsSkip5s ?? 0),
    adsEarningsRs: Number(data.adsEarningsRs ?? 0),
    adsEarningsUsd: Number(data.adsEarningsUsd ?? 0),
    copyrightStrikes: Number(data.copyrightStrikes ?? 0),
    monetizationStatus,
    monetizationTrack,
    monetizationNote: data.monetizationNote ? String(data.monetizationNote) : '',
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserAccountAndChannel(user: User): Promise<ChannelProfile> {
  const uid = sanitizeId(user.uid);
  const channelPath = `channels/${uid}`;
  const privatePath = `users/${uid}/private/account`;

  try {
    const privateRef = doc(db, 'users', uid, 'private', 'account');
    const privateSnap = await getDoc(privateRef);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email: (user.email ?? 'user@azp.tv').slice(0, 200),
        themePreference: 'dark',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  try {
    const channelRef = doc(db, 'channels', uid);
    const channelSnap = await getDoc(channelRef);
    if (channelSnap.exists()) {
      return mapChannelDoc(uid, channelSnap.data() as Record<string, unknown>);
    }

    const displayName = (user.displayName ?? user.email?.split('@')[0] ?? 'AZP Creator').trim().slice(0, 80);
    const handle = sanitizeHandle(user.email?.split('@')[0] ?? displayName, uid);
    const photoURL = (user.photoURL ?? '').slice(0, 500);

    await setDoc(channelRef, {
      uid,
      displayName,
      handle,
      photoURL,
      bannerStyle: 'amber-obsidian',
      bio: 'Creating and sharing on AZP.',
      subscribersCount: 0,
      totalViews: 0,
      status: 'active',
      banReason: '',
      watchTimeSeconds: 0,
      adImpressionsFull: 0,
      adImpressionsSkip5s: 0,
      adsEarningsRs: 0,
      adsEarningsUsd: 0,
      copyrightStrikes: 0,
      monetizationStatus: 'not_applied',
      monetizationTrack: 'none',
      monetizationNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const createdSnap = await getDoc(channelRef);
    if (createdSnap.exists()) {
      return mapChannelDoc(uid, createdSnap.data() as Record<string, unknown>);
    }
    return {
      uid,
      displayName,
      handle,
      photoURL,
      bannerStyle: 'amber-obsidian',
      bio: 'Creating and sharing on AZP.',
      subscribersCount: 0,
      totalViews: 0,
      status: 'active',
      banReason: '',
      watchTimeSeconds: 0,
      adImpressionsFull: 0,
      adImpressionsSkip5s: 0,
      adsEarningsRs: 0,
      adsEarningsUsd: 0,
      copyrightStrikes: 0,
      monetizationStatus: 'not_applied',
      monetizationTrack: 'none',
      monetizationNote: '',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, channelPath);
  }
}

export async function updateChannelProfile(
  uid: string,
  updates: { displayName: string; handle: string; bannerStyle: string; bio: string; photoURL?: string },
): Promise<void> {
  const safeUid = sanitizeId(uid);
  const path = `channels/${safeUid}`;
  try {
    await updateDoc(doc(db, 'channels', safeUid), {
      displayName: updates.displayName.trim().slice(0, 80) || 'AZP Creator',
      handle: sanitizeHandle(updates.handle, safeUid),
      bannerStyle: updates.bannerStyle.slice(0, 40) || 'amber-obsidian',
      bio: updates.bio.trim().slice(0, MAX_BIO_LENGTH),
      ...(updates.photoURL !== undefined ? { photoURL: updates.photoURL.slice(0, 500) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublicVideos(): Promise<VideoItem[]> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      where('moderationStatus', '==', 'approved'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapVideoDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStudioVideos(uid: string): Promise<VideoItem[]> {
  const safeUid = sanitizeId(uid);
  const path = 'videos';
  try {
    const q = query(collection(db, path), where('ownerId', '==', safeUid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapVideoDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllVideosAdmin(): Promise<VideoItem[]> {
  const path = 'videos';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapVideoDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllChannels(): Promise<ChannelProfile[]> {
  const path = 'channels';
  try {
    const q = query(collection(db, path), where('status', '==', 'active'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapChannelDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllChannelsAdmin(): Promise<ChannelProfile[]> {
  const path = 'channels';
  try {
    const q = query(collection(db, path), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapChannelDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface PublishVideoResult {
  videoId: string;
  copyrightDetected: boolean;
  originalOwnerName?: string;
  strikeNumber?: number;
  demonetized?: boolean;
}

export async function publishVideoToFirestore(
  channel: ChannelProfile,
  payload: {
    id?: string;
    title: string;
    description: string;
    category: VideoCategory;
    format: VideoFormat;
    visibility: VideoVisibility;
    videoUrl: string;
    thumbnailUrl: string;
    durationSec: number;
    tags: string[];
    contentHash?: string;
  },
): Promise<PublishVideoResult> {
  if (channel.status === 'banned') {
    throw new Error('Your account is banned for policy violations and cannot publish videos.');
  }

  const vid = sanitizeId(payload.id ?? `azp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `videos/${vid}`;
  const cleanTitle = payload.title.trim().slice(0, MAX_TITLE_LENGTH) || 'Untitled Video';
  const cleanUrl = payload.videoUrl.trim().slice(0, 600);
  const cleanHash = (payload.contentHash ?? '').trim().slice(0, 128);
  const cleanTags = payload.tags
    .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32))
    .filter(Boolean)
    .slice(0, MAX_TAGS_COUNT);

  // Automatic Copyright Duplicate Detection against earlier videos from other creators
  let duplicateMatch: {
    video: VideoItem;
    matchType: 'binary_hash' | 'source_url' | 'title_signature';
  } | null = null;

  try {
    const pubQ = query(
      collection(db, 'videos'),
      where('visibility', '==', 'public'),
      where('moderationStatus', '==', 'approved'),
      limit(100),
    );
    const existingSnap = await getDocs(pubQ);
    const otherVideos = existingSnap.docs
      .map((d) => mapVideoDoc(d.id, d.data() as Record<string, unknown>))
      .filter((v) => v.ownerId !== channel.uid);

    if (cleanHash) {
      const hashMatch = otherVideos.find((v) => v.contentHash && v.contentHash === cleanHash);
      if (hashMatch) duplicateMatch = { video: hashMatch, matchType: 'binary_hash' };
    }
    if (!duplicateMatch && !cleanUrl.startsWith('/api/stream/')) {
      const urlMatch = otherVideos.find((v) => v.videoUrl === cleanUrl);
      if (urlMatch) duplicateMatch = { video: urlMatch, matchType: 'source_url' };
    }
    if (!duplicateMatch) {
      const normTitle = cleanTitle.toLowerCase();
      const titleMatch = otherVideos.find((v) => v.title.trim().toLowerCase() === normTitle);
      if (titleMatch) duplicateMatch = { video: titleMatch, matchType: 'title_signature' };
    }
  } catch {
    duplicateMatch = null;
  }

  const copyrightDetected = Boolean(duplicateMatch);

  try {
    await setDoc(doc(db, 'videos', vid), {
      id: vid,
      ownerId: channel.uid,
      ownerName: channel.displayName.slice(0, 80),
      ownerHandle: channel.handle.slice(0, 40),
      ownerAvatar: channel.photoURL.slice(0, 500),
      title: cleanTitle,
      description: payload.description.trim().slice(0, MAX_DESCRIPTION_LENGTH),
      category: payload.category,
      format: payload.format,
      visibility: payload.visibility,
      moderationStatus: copyrightDetected ? 'flagged' : 'approved',
      videoUrl: cleanUrl,
      thumbnailUrl: payload.thumbnailUrl.trim().slice(0, 600),
      durationSec: Math.max(1, Math.min(43200, Math.round(payload.durationSec || 12))),
      tags: cleanTags,
      viewsCount: 0,
      likesCount: 0,
      dislikesCount: 0,
      commentsCount: 0,
      ...(cleanHash ? { contentHash: cleanHash } : {}),
      copyrightClaim: copyrightDetected,
      ...(duplicateMatch
        ? {
            copyrightOriginalVideoId: duplicateMatch.video.id,
            copyrightOriginalOwnerName: duplicateMatch.video.ownerName.slice(0, 80),
          }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (duplicateMatch) {
      const nextStrikes = (channel.copyrightStrikes ?? 0) + 1;
      const autoDemonetize = nextStrikes >= MAX_COPYRIGHT_STRIKES;
      const claimId = sanitizeId(`cpy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);

      await setDoc(doc(db, 'copyrightClaims', claimId), {
        id: claimId,
        infringingVideoId: vid,
        infringingVideoTitle: cleanTitle,
        infringingOwnerId: channel.uid,
        infringingOwnerName: channel.displayName.slice(0, 80),
        originalVideoId: duplicateMatch.video.id,
        originalVideoTitle: duplicateMatch.video.title.slice(0, MAX_TITLE_LENGTH),
        originalOwnerId: duplicateMatch.video.ownerId,
        originalOwnerName: duplicateMatch.video.ownerName.slice(0, 80),
        matchType: duplicateMatch.matchType,
        strikeNumber: nextStrikes,
        status: 'active_strike',
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'channels', channel.uid), {
        copyrightStrikes: nextStrikes,
        ...(autoDemonetize
          ? {
              monetizationStatus: 'demonetized',
              monetizationNote: 'Automatically demonetized after 3 copyright strikes.',
            }
          : {}),
        updatedAt: serverTimestamp(),
      });

      const nid = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      await setDoc(doc(db, 'notifications', nid), {
        id: nid,
        recipientId: channel.uid,
        actorName: 'AZP Copyright Shield',
        message: autoDemonetize
          ? `Strike ${nextStrikes}/3 on "${cleanTitle.slice(0, 50)}" — account automatically demonetized.`
          : `Copyright strike ${nextStrikes}/3 on "${cleanTitle.slice(0, 55)}" (matched ${duplicateMatch.video.ownerName}).`,
        videoId: vid,
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});

      return {
        videoId: vid,
        copyrightDetected: true,
        originalOwnerName: duplicateMatch.video.ownerName,
        strikeNumber: nextStrikes,
        demonetized: autoDemonetize,
      };
    }

    return { videoId: vid, copyrightDetected: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudioVideo(
  videoId: string,
  updates: {
    title: string;
    description: string;
    category: VideoCategory;
    format: VideoFormat;
    visibility: VideoVisibility;
    thumbnailUrl: string;
    tags: string[];
  },
): Promise<void> {
  const vid = sanitizeId(videoId);
  const path = `videos/${vid}`;
  const cleanTags = updates.tags
    .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32))
    .filter(Boolean)
    .slice(0, MAX_TAGS_COUNT);

  try {
    await updateDoc(doc(db, 'videos', vid), {
      title: updates.title.trim().slice(0, MAX_TITLE_LENGTH) || 'Untitled Video',
      description: updates.description.trim().slice(0, MAX_DESCRIPTION_LENGTH),
      category: updates.category,
      format: updates.format,
      visibility: updates.visibility,
      thumbnailUrl: updates.thumbnailUrl.trim().slice(0, 600),
      tags: cleanTags,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVideoDoc(videoId: string): Promise<void> {
  const vid = sanitizeId(videoId);
  const path = `videos/${vid}`;
  try {
    await deleteDoc(doc(db, 'videos', vid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminModerateVideo(videoId: string, moderationStatus: ModerationStatus): Promise<void> {
  const vid = sanitizeId(videoId);
  const path = `videos/${vid}`;
  try {
    await updateDoc(doc(db, 'videos', vid), {
      moderationStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateChannelStatus(
  channelId: string,
  status: AccountStatus,
  banReason = '',
): Promise<void> {
  const cid = sanitizeId(channelId);
  const path = `channels/${cid}`;
  try {
    await updateDoc(doc(db, 'channels', cid), {
      status,
      banReason: status === 'banned' ? banReason.trim().slice(0, 240) || 'Policy violation' : '',
      ...(status === 'banned'
        ? {
            monetizationStatus: 'demonetized',
            monetizationNote: 'Demonetized due to policy ban.',
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordVideoView(video: VideoItem): Promise<void> {
  if (video.isShowcaseFallback || !auth.currentUser) return;
  const vid = sanitizeId(video.id);
  const path = `videos/${vid}`;
  try {
    await updateDoc(doc(db, 'videos', vid), {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (video.ownerId) {
      await updateDoc(doc(db, 'channels', sanitizeId(video.ownerId)), {
        totalViews: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch {
    // Non-blocking telemetry increment
  }
}

export async function recordCreatorWatchTime(creatorId: string, deltaSec: number): Promise<void> {
  if (!auth.currentUser || !creatorId || creatorId.startsWith('showcase_')) return;
  const clamped = Math.max(1, Math.min(60, Math.round(deltaSec)));
  try {
    await updateDoc(doc(db, 'channels', sanitizeId(creatorId)), {
      watchTimeSeconds: increment(clamped),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore non-critical background watch-time ping errors
  }
}

export async function fetchMonetizationSettings(): Promise<MonetizationSettings> {
  const path = 'platformSettings/monetization';
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'monetization'));
    if (!snap.exists()) {
      return {
        fullAdPayoutRs: AD_PAYOUT_DEFAULTS.fullAdPayoutRs,
        skip5sAdPayoutRs: AD_PAYOUT_DEFAULTS.skip5sAdPayoutRs,
        usdRate: AD_PAYOUT_DEFAULTS.usdRate,
        updatedAtMs: Date.now(),
      };
    }
    const data = snap.data() as Record<string, unknown>;
    return {
      fullAdPayoutRs: Number(data.fullAdPayoutRs ?? AD_PAYOUT_DEFAULTS.fullAdPayoutRs),
      skip5sAdPayoutRs: Number(data.skip5sAdPayoutRs ?? AD_PAYOUT_DEFAULTS.skip5sAdPayoutRs),
      usdRate: Math.max(1, Number(data.usdRate ?? AD_PAYOUT_DEFAULTS.usdRate)),
      updatedAtMs: toMillis(data.updatedAt),
    };
  } catch {
    return {
      fullAdPayoutRs: AD_PAYOUT_DEFAULTS.fullAdPayoutRs,
      skip5sAdPayoutRs: AD_PAYOUT_DEFAULTS.skip5sAdPayoutRs,
      usdRate: AD_PAYOUT_DEFAULTS.usdRate,
      updatedAtMs: Date.now(),
    };
  }
}

export async function saveMonetizationSettingsAdmin(settings: {
  fullAdPayoutRs: number;
  skip5sAdPayoutRs: number;
  usdRate: number;
}): Promise<void> {
  const path = 'platformSettings/monetization';
  try {
    await setDoc(doc(db, 'platformSettings', 'monetization'), {
      fullAdPayoutRs: Math.max(0, Math.min(10, Number(settings.fullAdPayoutRs))),
      skip5sAdPayoutRs: Math.max(0, Math.min(10, Number(settings.skip5sAdPayoutRs))),
      usdRate: Math.max(1, Math.min(10000, Number(settings.usdRate))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordAdImpression(params: {
  video: VideoItem;
  viewerId: string;
  eventType: 'full_watch' | 'skip_5s';
  watchedSec: number;
}): Promise<{ amountRs: number; amountUsd: number }> {
  const settings = await fetchMonetizationSettings();
  const amountRs =
    params.eventType === 'full_watch' ? settings.fullAdPayoutRs : settings.skip5sAdPayoutRs;
  const amountUsd = Number((amountRs / (settings.usdRate || 280)).toFixed(6));

  const eid = sanitizeId(`ad_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `adEvents/${eid}`;
  const creatorId = sanitizeId(params.video.ownerId || 'showcase');

  try {
    await setDoc(doc(db, 'adEvents', eid), {
      id: eid,
      creatorId,
      creatorName: params.video.ownerName.slice(0, 80),
      videoId: sanitizeId(params.video.id),
      videoTitle: params.video.title.slice(0, MAX_TITLE_LENGTH),
      viewerId: sanitizeId(params.viewerId),
      eventType: params.eventType,
      amountRs,
      amountUsd,
      watchedSec: Math.max(0, Math.min(300, Math.round(params.watchedSec))),
      createdAt: serverTimestamp(),
    });

    if (!params.video.isShowcaseFallback && params.video.ownerId) {
      await updateDoc(doc(db, 'channels', creatorId), {
        ...(params.eventType === 'full_watch'
          ? { adImpressionsFull: increment(1) }
          : { adImpressionsSkip5s: increment(1) }),
        adsEarningsRs: increment(amountRs),
        adsEarningsUsd: increment(amountUsd),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return { amountRs, amountUsd };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface CreatorMonetizationAudit {
  videoTotalViews: number;
  videoTotalLikes: number;
  watchTimeHours: number;
  followersCount: number;
  videoTotalComments: number;
  shorts365Views: number;
  shorts365Likes: number;
  shorts365Comments: number;
  levels: {
    level1ViewsMet: boolean;
    level2LikesMet: boolean;
    level3WatchMet: boolean;
    level4FollowersMet: boolean;
    level5CommentsMet: boolean;
  };
  all5VideoLevelsMet: boolean;
  anyVideoLevelMet: boolean;
  shorts365Met: boolean;
  copyrightStrikes: number;
  hasActiveFlaggedCopyright: boolean;
  demonetizedByStrikes: boolean;
  eligibleForReview: boolean;
  qualifiedTrack: MonetizationTrack;
  algorithmSummary: string;
}

export function evaluateCreatorMonetizationAlgorithm(
  channel: ChannelProfile,
  creatorVideos: VideoItem[],
): CreatorMonetizationAudit {
  const standardVideos = creatorVideos.filter((v) => v.format === 'video');
  const cutoff365Ms = Date.now() - SHORTS_MONETIZATION_TARGETS.windowDays * 24 * 60 * 60 * 1000;
  const recentShorts = creatorVideos.filter((v) => v.format === 'short' && v.createdAtMs >= cutoff365Ms);

  const videoTotalViews = Math.max(
    channel.totalViews,
    standardVideos.reduce((acc, v) => acc + v.viewsCount, 0),
  );
  const videoTotalLikes = standardVideos.reduce((acc, v) => acc + v.likesCount, 0);
  const watchTimeHours = Number(((channel.watchTimeSeconds ?? 0) / 3600).toFixed(2));
  const followersCount = channel.subscribersCount;
  const videoTotalComments = standardVideos.reduce((acc, v) => acc + v.commentsCount, 0);

  const shorts365Views = recentShorts.reduce((acc, v) => acc + v.viewsCount, 0);
  const shorts365Likes = recentShorts.reduce((acc, v) => acc + v.likesCount, 0);
  const shorts365Comments = recentShorts.reduce((acc, v) => acc + v.commentsCount, 0);

  const level1ViewsMet = videoTotalViews >= VIDEO_MONETIZATION_LEVELS.level1Views;
  const level2LikesMet = videoTotalLikes >= VIDEO_MONETIZATION_LEVELS.level2Likes;
  const level3WatchMet = watchTimeHours >= VIDEO_MONETIZATION_LEVELS.level3WatchHours;
  const level4FollowersMet = followersCount >= VIDEO_MONETIZATION_LEVELS.level4Followers;
  const level5CommentsMet = videoTotalComments >= VIDEO_MONETIZATION_LEVELS.level5Comments;

  const all5VideoLevelsMet =
    level1ViewsMet && level2LikesMet && level3WatchMet && level4FollowersMet && level5CommentsMet;
  const anyVideoLevelMet =
    level1ViewsMet || level2LikesMet || level3WatchMet || level4FollowersMet || level5CommentsMet;

  const shorts365Met =
    shorts365Views >= SHORTS_MONETIZATION_TARGETS.views &&
    shorts365Likes >= SHORTS_MONETIZATION_TARGETS.likes &&
    shorts365Comments >= SHORTS_MONETIZATION_TARGETS.comments;

  const copyrightStrikes = channel.copyrightStrikes ?? 0;
  const hasActiveFlaggedCopyright = creatorVideos.some((v) => v.copyrightClaim);
  const demonetizedByStrikes = copyrightStrikes >= MAX_COPYRIGHT_STRIKES;

  const qualifiedTrack: MonetizationTrack = all5VideoLevelsMet
    ? 'video_5_levels'
    : shorts365Met
      ? 'shorts_365d'
      : 'none';

  const eligibleForReview = !demonetizedByStrikes && (all5VideoLevelsMet || shorts365Met);

  let algorithmSummary = 'Requirements in progress — reach all 5 Video levels or the 365-day Shorts target.';
  if (demonetizedByStrikes) {
    algorithmSummary = `Demonetized: ${copyrightStrikes}/3 copyright strikes reached.`;
  } else if (eligibleForReview) {
    algorithmSummary =
      qualifiedTrack === 'video_5_levels'
        ? `Passed algorithm check via 5-Level Video Track (${copyrightStrikes}/3 strikes). Ready for Admin approval.`
        : `Passed algorithm check via 365-Day Shorts Track (${copyrightStrikes}/3 strikes). Ready for Admin approval.`;
  } else if (anyVideoLevelMet) {
    algorithmSummary = `Partial Video milestones unlocked; complete remaining levels or Shorts 365d target (${copyrightStrikes}/3 strikes).`;
  }

  return {
    videoTotalViews,
    videoTotalLikes,
    watchTimeHours,
    followersCount,
    videoTotalComments,
    shorts365Views,
    shorts365Likes,
    shorts365Comments,
    levels: {
      level1ViewsMet,
      level2LikesMet,
      level3WatchMet,
      level4FollowersMet,
      level5CommentsMet,
    },
    all5VideoLevelsMet,
    anyVideoLevelMet,
    shorts365Met,
    copyrightStrikes,
    hasActiveFlaggedCopyright,
    demonetizedByStrikes,
    eligibleForReview,
    qualifiedTrack,
    algorithmSummary,
  };
}

export async function applyForMonetizationWithAlgorithm(
  channel: ChannelProfile,
  creatorVideos: VideoItem[],
): Promise<CreatorMonetizationAudit> {
  if (channel.status === 'banned') {
    throw new Error('Banned accounts cannot apply for monetization.');
  }

  const audit = evaluateCreatorMonetizationAlgorithm(channel, creatorVideos);
  const nextStatus = audit.demonetizedByStrikes
    ? 'demonetized'
    : audit.eligibleForReview
      ? 'pending'
      : 'not_applied';

  if (nextStatus === 'not_applied') {
    return audit;
  }

  const appId = sanitizeId(channel.uid);
  const appPath = `monetizationApplications/${appId}`;
  try {
    const existingApp = await getDoc(doc(db, 'monetizationApplications', appId));
    const basePayload = {
      id: appId,
      creatorId: channel.uid,
      creatorName: channel.displayName.slice(0, 80),
      creatorHandle: channel.handle.slice(0, 40),
      track: audit.qualifiedTrack,
      status: nextStatus,
      algorithmSummary: audit.algorithmSummary.slice(0, 400),
      copyrightStrikesAtApply: audit.copyrightStrikes,
      totalViews: audit.videoTotalViews,
      totalLikes: audit.videoTotalLikes,
      watchTimeHours: audit.watchTimeHours,
      followersCount: audit.followersCount,
      totalComments: audit.videoTotalComments,
      shorts365Views: audit.shorts365Views,
      shortsLikes: audit.shorts365Likes,
      shortsComments: audit.shorts365Comments,
      adminNote: existingApp.exists()
        ? String((existingApp.data() as Record<string, unknown>).adminNote ?? '')
        : '',
      updatedAt: serverTimestamp(),
    };

    if (existingApp.exists()) {
      await updateDoc(doc(db, 'monetizationApplications', appId), basePayload);
    } else {
      await setDoc(doc(db, 'monetizationApplications', appId), {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'channels', channel.uid), {
      monetizationStatus: nextStatus,
      monetizationTrack: audit.qualifiedTrack,
      monetizationNote: audit.algorithmSummary.slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    return audit;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, appPath);
  }
}

export async function fetchAdEventsAdmin(): Promise<AdEventRecord[]> {
  const path = 'adEvents';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        creatorId: String(data.creatorId ?? ''),
        creatorName: String(data.creatorName ?? 'Creator'),
        videoId: String(data.videoId ?? ''),
        videoTitle: String(data.videoTitle ?? ''),
        viewerId: String(data.viewerId ?? ''),
        eventType: data.eventType === 'skip_5s' ? 'skip_5s' : 'full_watch',
        amountRs: Number(data.amountRs ?? 0),
        amountUsd: Number(data.amountUsd ?? 0),
        watchedSec: Number(data.watchedSec ?? 0),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCopyrightClaimsAdmin(): Promise<CopyrightClaimRecord[]> {
  const path = 'copyrightClaims';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        infringingVideoId: String(data.infringingVideoId ?? ''),
        infringingVideoTitle: String(data.infringingVideoTitle ?? ''),
        infringingOwnerId: String(data.infringingOwnerId ?? ''),
        infringingOwnerName: String(data.infringingOwnerName ?? ''),
        originalVideoId: String(data.originalVideoId ?? ''),
        originalVideoTitle: String(data.originalVideoTitle ?? ''),
        originalOwnerId: String(data.originalOwnerId ?? ''),
        originalOwnerName: String(data.originalOwnerName ?? ''),
        matchType:
          data.matchType === 'binary_hash'
            ? 'binary_hash'
            : data.matchType === 'source_url'
              ? 'source_url'
              : 'title_signature',
        strikeNumber: Number(data.strikeNumber ?? 1),
        status: data.status === 'cleared' ? 'cleared' : 'active_strike',
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminClearCopyrightStrike(claim: CopyrightClaimRecord): Promise<void> {
  const cid = sanitizeId(claim.id);
  const path = `copyrightClaims/${cid}`;
  try {
    await updateDoc(doc(db, 'copyrightClaims', cid), { status: 'cleared' });
    const ownerId = sanitizeId(claim.infringingOwnerId);
    const chSnap = await getDoc(doc(db, 'channels', ownerId));
    if (chSnap.exists()) {
      const curStrikes = Number((chSnap.data() as Record<string, unknown>).copyrightStrikes ?? 0);
      await updateDoc(doc(db, 'channels', ownerId), {
        copyrightStrikes: Math.max(0, curStrikes - 1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchMonetizationApplicationsAdmin(): Promise<MonetizationApplication[]> {
  const path = 'monetizationApplications';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        creatorId: String(data.creatorId ?? d.id),
        creatorName: String(data.creatorName ?? 'Creator'),
        creatorHandle: String(data.creatorHandle ?? 'creator'),
        track: (data.track as MonetizationTrack) ?? 'none',
        status:
          data.status === 'approved' || data.status === 'rejected' || data.status === 'demonetized'
            ? data.status
            : 'pending',
        algorithmSummary: String(data.algorithmSummary ?? ''),
        copyrightStrikesAtApply: Number(data.copyrightStrikesAtApply ?? 0),
        totalViews: Number(data.totalViews ?? 0),
        totalLikes: Number(data.totalLikes ?? 0),
        watchTimeHours: Number(data.watchTimeHours ?? 0),
        followersCount: Number(data.followersCount ?? 0),
        totalComments: Number(data.totalComments ?? 0),
        shorts365Views: Number(data.shorts365Views ?? 0),
        shortsLikes: Number(data.shortsLikes ?? 0),
        shortsComments: Number(data.shortsComments ?? 0),
        adminNote: String(data.adminNote ?? ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminReviewMonetization(
  creatorId: string,
  decision: 'approved' | 'rejected' | 'demonetized',
  adminNote = '',
): Promise<void> {
  const cid = sanitizeId(creatorId);
  const note = adminNote.trim().slice(0, 300) || `Reviewed by AZP Admin (${decision})`;
  try {
    const appSnap = await getDoc(doc(db, 'monetizationApplications', cid));
    if (appSnap.exists()) {
      await updateDoc(doc(db, 'monetizationApplications', cid), {
        status: decision,
        adminNote: note,
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'channels', cid), {
      monetizationStatus: decision,
      monetizationNote: note,
      updatedAt: serverTimestamp(),
    });

    const nid = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    await setDoc(doc(db, 'notifications', nid), {
      id: nid,
      recipientId: cid,
      actorName: 'AZP Monetization Team',
      message:
        decision === 'approved'
          ? 'Your monetization application was approved by Admin!'
          : decision === 'demonetized'
            ? `Your monetization was disabled: ${note}`
            : `Monetization application rejected: ${note}`,
      videoId: cid,
      read: false,
      createdAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `channels/${cid}`);
  }
}

export async function fetchComments(videoId: string): Promise<CommentItem[]> {
  const vid = sanitizeId(videoId);
  const path = `videos/${vid}/comments`;
  try {
    const q = query(collection(db, 'videos', vid, 'comments'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        videoId: String(data.videoId ?? vid),
        authorId: String(data.authorId ?? ''),
        authorName: String(data.authorName ?? 'Viewer'),
        authorAvatar: String(data.authorAvatar ?? ''),
        text: String(data.text ?? ''),
        likesCount: Number(data.likesCount ?? 0),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addCommentToVideo(
  video: VideoItem,
  user: User,
  text: string,
): Promise<CommentItem> {
  const vid = sanitizeId(video.id);
  const cid = sanitizeId(`cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `videos/${vid}/comments/${cid}`;
  const cleanText = text.trim().slice(0, MAX_COMMENT_LENGTH);

  try {
    await setDoc(doc(db, 'videos', vid, 'comments', cid), {
      id: cid,
      videoId: vid,
      authorId: user.uid,
      authorName: (user.displayName ?? user.email?.split('@')[0] ?? 'Viewer').slice(0, 80),
      authorAvatar: (user.photoURL ?? '').slice(0, 500),
      text: cleanText,
      likesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'videos', vid), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    if (video.ownerId && video.ownerId !== user.uid) {
      const nid = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      await setDoc(doc(db, 'notifications', nid), {
        id: nid,
        recipientId: video.ownerId,
        actorName: (user.displayName ?? 'A viewer').slice(0, 80),
        message: `Commented on "${video.title.slice(0, 90)}"`,
        videoId: vid,
        read: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }

    return {
      id: cid,
      videoId: vid,
      authorId: user.uid,
      authorName: user.displayName ?? 'Viewer',
      authorAvatar: user.photoURL ?? '',
      text: cleanText,
      likesCount: 0,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommentFromVideo(videoId: string, commentId: string): Promise<void> {
  const vid = sanitizeId(videoId);
  const cid = sanitizeId(commentId);
  const path = `videos/${vid}/comments/${cid}`;
  try {
    await deleteDoc(doc(db, 'videos', vid, 'comments', cid));
    await updateDoc(doc(db, 'videos', vid), {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserReactions(uid: string): Promise<Record<string, 'like' | 'dislike'>> {
  const safeUid = sanitizeId(uid);
  const path = 'videoReactions';
  try {
    const q = query(collection(db, path), where('userId', '==', safeUid), limit(100));
    const snap = await getDocs(q);
    const map: Record<string, 'like' | 'dislike'> = {};
    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const videoId = String(data.videoId ?? '');
      const type = data.type === 'dislike' ? 'dislike' : 'like';
      if (videoId) map[videoId] = type;
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleVideoReaction(
  video: VideoItem,
  uid: string,
  nextType: 'like' | 'dislike',
  currentReaction: 'like' | 'dislike' | undefined,
): Promise<'like' | 'dislike' | undefined> {
  const vid = sanitizeId(video.id);
  const safeUid = sanitizeId(uid);
  const docId = `${vid}_${safeUid}`;
  const path = `videoReactions/${docId}`;

  try {
    const ref = doc(db, 'videoReactions', docId);
    const videoRef = doc(db, 'videos', vid);

    if (currentReaction === nextType) {
      await deleteDoc(ref);
      await updateDoc(videoRef, {
        [nextType === 'like' ? 'likesCount' : 'dislikesCount']: increment(-1),
        updatedAt: serverTimestamp(),
      });
      return undefined;
    }

    if (!currentReaction) {
      await setDoc(ref, {
        videoId: vid,
        userId: safeUid,
        type: nextType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(videoRef, {
        [nextType === 'like' ? 'likesCount' : 'dislikesCount']: increment(1),
        updatedAt: serverTimestamp(),
      });
      return nextType;
    }

    await updateDoc(ref, {
      type: nextType,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(videoRef, {
      likesCount: increment(nextType === 'like' ? 1 : -1),
      dislikesCount: increment(nextType === 'dislike' ? 1 : -1),
      updatedAt: serverTimestamp(),
    });
    return nextType;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserSubscriptions(uid: string): Promise<SubscriptionItem[]> {
  const safeUid = sanitizeId(uid);
  const path = 'subscriptions';
  try {
    const q = query(collection(db, path), where('subscriberId', '==', safeUid), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        channelId: String(data.channelId ?? ''),
        subscriberId: String(data.subscriberId ?? safeUid),
        channelName: String(data.channelName ?? 'Creator'),
        channelAvatar: String(data.channelAvatar ?? ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleChannelSubscription(
  channelId: string,
  channelName: string,
  channelAvatar: string,
  subscriberId: string,
  currentlySubscribed: boolean,
): Promise<boolean> {
  const cid = sanitizeId(channelId);
  const sid = sanitizeId(subscriberId);
  const docId = `${cid}_${sid}`;
  const path = `subscriptions/${docId}`;

  try {
    const ref = doc(db, 'subscriptions', docId);
    const channelRef = doc(db, 'channels', cid);

    if (currentlySubscribed) {
      await deleteDoc(ref);
      await updateDoc(channelRef, {
        subscribersCount: increment(-1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      return false;
    }

    await setDoc(ref, {
      channelId: cid,
      subscriberId: sid,
      channelName: channelName.slice(0, 80),
      channelAvatar: channelAvatar.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await updateDoc(channelRef, {
      subscribersCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchWatchHistory(uid: string): Promise<WatchHistoryEntry[]> {
  const safeUid = sanitizeId(uid);
  const path = 'watchHistory';
  try {
    const q = query(collection(db, path), where('userId', '==', safeUid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          userId: String(data.userId ?? safeUid),
          videoId: String(data.videoId ?? ''),
          title: String(data.title ?? 'Untitled'),
          thumbnailUrl: String(data.thumbnailUrl ?? ''),
          ownerName: String(data.ownerName ?? 'Creator'),
          durationSec: Number(data.durationSec ?? 12),
          progressSec: Number(data.progressSec ?? 0),
          watchedAtMs: toMillis(data.watchedAt),
        };
      })
      .sort((a, b) => b.watchedAtMs - a.watchedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveWatchHistoryEntry(uid: string, video: VideoItem, progressSec: number): Promise<void> {
  const safeUid = sanitizeId(uid);
  const vid = sanitizeId(video.id);
  const docId = `${safeUid}_${vid}`;
  const path = `watchHistory/${docId}`;
  try {
    await setDoc(doc(db, 'watchHistory', docId), {
      userId: safeUid,
      videoId: vid,
      title: video.title.slice(0, MAX_TITLE_LENGTH),
      thumbnailUrl: video.thumbnailUrl.slice(0, 600),
      ownerName: video.ownerName.slice(0, 80),
      durationSec: Math.max(1, Math.round(video.durationSec)),
      progressSec: Math.max(0, Math.round(progressSec)),
      watchedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserPlaylists(uid: string): Promise<PlaylistItem[]> {
  const safeUid = sanitizeId(uid);
  const path = 'playlists';
  try {
    const q = query(collection(db, path), where('ownerId', '==', safeUid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? safeUid),
        title: String(data.title ?? 'Playlist'),
        description: String(data.description ?? ''),
        visibility: data.visibility === 'public' ? 'public' : 'private',
        videoIds: Array.isArray(data.videoIds) ? data.videoIds.map((v) => String(v)).slice(0, 50) : [],
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertPlaylist(
  uid: string,
  playlist: { id?: string; title: string; description: string; visibility: 'public' | 'private'; videoIds: string[] },
): Promise<string> {
  const safeUid = sanitizeId(uid);
  const pid = sanitizeId(playlist.id ?? `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `playlists/${pid}`;
  const cleanIds = Array.from(new Set(playlist.videoIds.map((v) => sanitizeId(v)))).slice(0, 50);

  try {
    const existingSnap = await getDoc(doc(db, 'playlists', pid));
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'playlists', pid), {
        title: playlist.title.trim().slice(0, 100) || 'Playlist',
        description: playlist.description.trim().slice(0, 500),
        visibility: playlist.visibility,
        videoIds: cleanIds,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'playlists', pid), {
        id: pid,
        ownerId: safeUid,
        title: playlist.title.trim().slice(0, 100) || 'Playlist',
        description: playlist.description.trim().slice(0, 500),
        visibility: playlist.visibility,
        videoIds: cleanIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return pid;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitModerationReport(
  video: VideoItem,
  reporterId: string,
  reason: ReportReason,
  details: string,
): Promise<void> {
  const rid = sanitizeId(`rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `reports/${rid}`;
  try {
    await setDoc(doc(db, 'reports', rid), {
      id: rid,
      videoId: sanitizeId(video.id),
      videoTitle: video.title.slice(0, MAX_TITLE_LENGTH),
      reporterId: sanitizeId(reporterId),
      reason,
      details: details.trim().slice(0, MAX_REPORT_DETAILS_LENGTH),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllReportsAdmin(): Promise<ModerationReport[]> {
  const path = 'reports';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        videoId: String(data.videoId ?? ''),
        videoTitle: String(data.videoTitle ?? ''),
        reporterId: String(data.reporterId ?? ''),
        reason: (data.reason as ReportReason) ?? 'Other',
        details: String(data.details ?? ''),
        status: (data.status as 'pending' | 'resolved' | 'dismissed') ?? 'pending',
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function resolveReportAdmin(reportId: string, status: 'resolved' | 'dismissed'): Promise<void> {
  const rid = sanitizeId(reportId);
  const path = `reports/${rid}`;
  try {
    await updateDoc(doc(db, 'reports', rid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchNotifications(uid: string): Promise<NotificationItem[]> {
  const safeUid = sanitizeId(uid);
  const path = 'notifications';
  try {
    const q = query(collection(db, path), where('recipientId', '==', safeUid), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          recipientId: String(data.recipientId ?? safeUid),
          actorName: String(data.actorName ?? 'AZP'),
          message: String(data.message ?? ''),
          videoId: String(data.videoId ?? ''),
          read: Boolean(data.read),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const nid = sanitizeId(notificationId);
  const path = `notifications/${nid}`;
  try {
    await updateDoc(doc(db, 'notifications', nid), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
