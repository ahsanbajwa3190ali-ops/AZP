export type VideoCategory =
  | 'Cinema'
  | 'Music & Audio'
  | 'Technology'
  | 'Travel & Drone'
  | 'Culinary'
  | 'Action & Sports'
  | 'Education'
  | 'Gaming';

export const VIDEO_CATEGORIES: VideoCategory[] = [
  'Cinema',
  'Music & Audio',
  'Technology',
  'Travel & Drone',
  'Culinary',
  'Action & Sports',
  'Education',
  'Gaming',
];

export type VideoFormat = 'video' | 'short';
export type VideoVisibility = 'public' | 'unlisted' | 'private';
export type ModerationStatus = 'approved' | 'flagged' | 'removed';
export type AccountStatus = 'active' | 'suspended' | 'banned';
export type MonetizationStatus = 'not_applied' | 'pending' | 'approved' | 'rejected' | 'demonetized';
export type MonetizationTrack = 'none' | 'video_5_levels' | 'shorts_365d';

export type AppSection = 'website' | 'studio' | 'admin';
export type WebsiteTab = 'home' | 'trending' | 'shorts' | 'subscriptions' | 'library' | 'channel';

export const MAX_TITLE_LENGTH = 140;
export const MAX_DESCRIPTION_LENGTH = 2500;
export const MAX_COMMENT_LENGTH = 1000;
export const MAX_TAGS_COUNT = 8;
export const MAX_BIO_LENGTH = 500;
export const MAX_REPORT_DETAILS_LENGTH = 500;

export const VIDEO_MONETIZATION_LEVELS = {
  level1Views: 5000,
  level2Likes: 1000,
  level3WatchHours: 4700,
  level4Followers: 910,
  level5Comments: 200,
} as const;

export const SHORTS_MONETIZATION_TARGETS = {
  windowDays: 365,
  views: 90000,
  likes: 1000,
  comments: 1900,
} as const;

export const MAX_COPYRIGHT_STRIKES = 3;

export const AD_PAYOUT_DEFAULTS = {
  fullAdPayoutRs: 0.005, // 0.5 paise
  skip5sAdPayoutRs: 0.5, // 0.5 Rs
  usdRate: 280, // 280 Rs per 1 USD
} as const;

export const REPORT_REASONS = [
  'Spam or misleading',
  'Copyright claim',
  'Harassment',
  'Unsafe content',
  'Other',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export interface VideoItem {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerHandle: string;
  ownerAvatar: string;
  title: string;
  description: string;
  category: VideoCategory;
  format: VideoFormat;
  visibility: VideoVisibility;
  moderationStatus: ModerationStatus;
  videoUrl: string;
  thumbnailUrl: string;
  durationSec: number;
  tags: string[];
  viewsCount: number;
  likesCount: number;
  dislikesCount: number;
  commentsCount: number;
  contentHash?: string;
  copyrightClaim?: boolean;
  copyrightOriginalVideoId?: string;
  copyrightOriginalOwnerName?: string;
  createdAtMs: number;
  updatedAtMs: number;
  publishedLabel?: string;
  isShowcaseFallback?: boolean;
}

export interface ChannelProfile {
  uid: string;
  displayName: string;
  handle: string;
  photoURL: string;
  bannerStyle: string;
  bio: string;
  subscribersCount: number;
  totalViews: number;
  status: AccountStatus;
  banReason?: string;
  watchTimeSeconds?: number;
  adImpressionsFull?: number;
  adImpressionsSkip5s?: number;
  adsEarningsRs?: number;
  adsEarningsUsd?: number;
  copyrightStrikes?: number;
  monetizationStatus?: MonetizationStatus;
  monetizationTrack?: MonetizationTrack;
  monetizationNote?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdEventRecord {
  id: string;
  creatorId: string;
  creatorName: string;
  videoId: string;
  videoTitle: string;
  viewerId: string;
  eventType: 'full_watch' | 'skip_5s';
  amountRs: number;
  amountUsd: number;
  watchedSec: number;
  createdAtMs: number;
}

export interface CopyrightClaimRecord {
  id: string;
  infringingVideoId: string;
  infringingVideoTitle: string;
  infringingOwnerId: string;
  infringingOwnerName: string;
  originalVideoId: string;
  originalVideoTitle: string;
  originalOwnerId: string;
  originalOwnerName: string;
  matchType: 'binary_hash' | 'source_url' | 'title_signature';
  strikeNumber: number;
  status: 'active_strike' | 'cleared';
  createdAtMs: number;
}

export interface MonetizationApplication {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorHandle: string;
  track: MonetizationTrack;
  status: 'pending' | 'approved' | 'rejected' | 'demonetized';
  algorithmSummary: string;
  copyrightStrikesAtApply: number;
  totalViews: number;
  totalLikes: number;
  watchTimeHours: number;
  followersCount: number;
  totalComments: number;
  shorts365Views: number;
  shortsLikes: number;
  shortsComments: number;
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MonetizationSettings {
  fullAdPayoutRs: number;
  skip5sAdPayoutRs: number;
  usdRate: number;
  updatedAtMs: number;
}

export interface CommentItem {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  likesCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SubscriptionItem {
  channelId: string;
  subscriberId: string;
  channelName: string;
  channelAvatar: string;
  createdAtMs: number;
}

export interface WatchHistoryEntry {
  userId: string;
  videoId: string;
  title: string;
  thumbnailUrl: string;
  ownerName: string;
  durationSec: number;
  progressSec: number;
  watchedAtMs: number;
}

export interface PlaylistItem {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  visibility: 'public' | 'private';
  videoIds: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ModerationReport {
  id: string;
  videoId: string;
  videoTitle: string;
  reporterId: string;
  reason: ReportReason;
  details: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorName: string;
  message: string;
  videoId: string;
  read: boolean;
  createdAtMs: number;
}

export interface BackendKeySlotState {
  slot: number;
  envName: string;
  configured: boolean;
  usageCount: number;
  lastUsedAt: number | null;
}

export interface BackendKeyPoolStatus {
  totalSlots: number;
  configuredCount: number;
  geminiFallbackConfigured: boolean;
  slots: BackendKeySlotState[];
}
