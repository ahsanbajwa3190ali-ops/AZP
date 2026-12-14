import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Ban,
  CheckCircle2,
  Coins,
  Download,
  KeyRound,
  LogIn,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { apiUrl } from '../lib/apiConfig';
import {
  adminClearCopyrightStrike,
  adminModerateVideo,
  adminReviewMonetization,
  adminUpdateChannelStatus,
  deleteVideoDoc,
  fetchAdEventsAdmin,
  fetchAllChannelsAdmin,
  fetchAllReportsAdmin,
  fetchAllVideosAdmin,
  fetchCopyrightClaimsAdmin,
  fetchMonetizationApplicationsAdmin,
  fetchMonetizationSettings,
  resolveReportAdmin,
  saveMonetizationSettingsAdmin,
} from '../lib/azpService';
import { formatCompactCount, formatRelativeTime } from '../lib/formatters';
import {
  AD_PAYOUT_DEFAULTS,
  MAX_COPYRIGHT_STRIKES,
  type AdEventRecord,
  type BackendKeyPoolStatus,
  type ChannelProfile,
  type CopyrightClaimRecord,
  type ModerationReport,
  type MonetizationApplication,
  type MonetizationSettings,
  type VideoItem,
} from '../types/azp';

interface AdminSectionProps {
  currentUser: User | null;
  isAdmin: boolean;
  onRequireSignIn: () => void;
  onRefreshPublic: () => Promise<void>;
}

type AdminTab = 'channels' | 'monetization' | 'ads' | 'copyright' | 'videos' | 'keys';

export const AdminSection: React.FC<AdminSectionProps> = ({
  currentUser,
  isAdmin,
  onRequireSignIn,
  onRefreshPublic,
}) => {
  const [adminTab, setAdminTab] = useState<AdminTab>('channels');
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [channels, setChannels] = useState<ChannelProfile[]>([]);
  const [adEvents, setAdEvents] = useState<AdEventRecord[]>([]);
  const [copyrightClaims, setCopyrightClaims] = useState<CopyrightClaimRecord[]>([]);
  const [monetApps, setMonetApps] = useState<MonetizationApplication[]>([]);
  const [keyPool, setKeyPool] = useState<BackendKeyPoolStatus | null>(null);

  const [fullAdRs, setFullAdRs] = useState<string>(String(AD_PAYOUT_DEFAULTS.fullAdPayoutRs));
  const [skip5sRs, setSkip5sRs] = useState<string>(String(AD_PAYOUT_DEFAULTS.skip5sAdPayoutRs));
  const [usdRate, setUsdRate] = useState<string>(String(AD_PAYOUT_DEFAULTS.usdRate));
  const [savingRates, setSavingRates] = useState(false);
  const [ratesNotice, setRatesNotice] = useState('');

  const [banTarget, setBanTarget] = useState<ChannelProfile | null>(null);
  const [banReasonInput, setBanReasonInput] = useState('Repeated policy violation');
  const [adminNoteMap, setAdminNoteMap] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(false);
  const [adminSearch, setAdminSearch] = useState('');

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [repList, vidList, chanList, adList, claimList, appList, settings, poolResp] =
        await Promise.all([
          fetchAllReportsAdmin().catch(() => []),
          fetchAllVideosAdmin().catch(() => []),
          fetchAllChannelsAdmin().catch(() => []),
          fetchAdEventsAdmin().catch(() => []),
          fetchCopyrightClaimsAdmin().catch(() => []),
          fetchMonetizationApplicationsAdmin().catch(() => []),
          fetchMonetizationSettings().catch(
            (): MonetizationSettings => ({
              fullAdPayoutRs: AD_PAYOUT_DEFAULTS.fullAdPayoutRs,
              skip5sAdPayoutRs: AD_PAYOUT_DEFAULTS.skip5sAdPayoutRs,
              usdRate: AD_PAYOUT_DEFAULTS.usdRate,
              updatedAtMs: Date.now(),
            }),
          ),
          fetch(apiUrl('/api/system/key-pool'))
            .then((r) => (r.ok ? (r.json() as Promise<BackendKeyPoolStatus>) : null))
            .catch(() => null),
        ]);
      setReports(repList);
      setVideos(vidList);
      setChannels(chanList);
      setAdEvents(adList);
      setCopyrightClaims(claimList);
      setMonetApps(appList);
      setFullAdRs(String(settings.fullAdPayoutRs));
      setSkip5sRs(String(settings.skip5sAdPayoutRs));
      setUsdRate(String(settings.usdRate));
      setKeyPool(poolResp);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser && isAdmin) {
      void loadAdminData();
    }
  }, [currentUser, isAdmin]);

  // Aggregate per-creator videos, views, likes, comments, shorts, and ad revenue
  const creatorStatsMap = useMemo(() => {
    const map = new Map<
      string,
      {
        videosCount: number;
        shortsCount: number;
        views: number;
        likes: number;
        comments: number;
      }
    >();
    for (const v of videos) {
      const cur = map.get(v.ownerId) ?? {
        videosCount: 0,
        shortsCount: 0,
        views: 0,
        likes: 0,
        comments: 0,
      };
      if (v.format === 'short') cur.shortsCount += 1;
      else cur.videosCount += 1;
      cur.views += v.viewsCount;
      cur.likes += v.likesCount;
      cur.comments += v.commentsCount;
      map.set(v.ownerId, cur);
    }
    return map;
  }, [videos]);

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto my-12 px-6 py-10 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-4">
        <ShieldCheck className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">AZP Admin Panel</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Sign in with an authorized Google administrator account to manage users, ad payouts, copyright claims, and
          monetization approvals.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onRequireSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold hover:bg-amber-400 min-h-[44px]"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>
          <a
            href={apiUrl('/api/exports/azp-admin.zip')}
            download="azp-admin.zip"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:border-amber-500 transition-colors min-h-[44px]"
          >
            <Download className="w-4 h-4 text-amber-500" />
            <span>Download Admin .zip</span>
          </a>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-12 px-6 py-10 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-red-500 mx-auto" />
        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Administrator Access Required</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Signed in as {currentUser.email}. Only platform administrators can open the moderation console.
        </p>
      </div>
    );
  }

  const pendingReports = reports.filter((r) => r.status === 'pending').length;
  const activeClaims = copyrightClaims.filter((c) => c.status === 'active_strike').length;
  const pendingMonetApps = monetApps.filter((a) => a.status === 'pending').length;
  const bannedCount = channels.filter((c) => c.status === 'banned').length;
  const totalAdsRs = channels.reduce((acc, c) => acc + (c.adsEarningsRs ?? 0), 0);
  const totalAdsUsd = channels.reduce((acc, c) => acc + (c.adsEarningsUsd ?? 0), 0);

  const query = adminSearch.trim().toLowerCase();
  const filteredVideos = query
    ? videos.filter(
        (v) =>
          v.title.toLowerCase().includes(query) ||
          v.ownerHandle.toLowerCase().includes(query) ||
          v.moderationStatus.toLowerCase().includes(query),
      )
    : videos;
  const filteredChannels = query
    ? channels.filter(
        (c) =>
          c.displayName.toLowerCase().includes(query) ||
          c.handle.toLowerCase().includes(query) ||
          c.status.toLowerCase().includes(query) ||
          (c.monetizationStatus ?? '').toLowerCase().includes(query),
      )
    : channels;

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    setRatesNotice('');
    try {
      await saveMonetizationSettingsAdmin({
        fullAdPayoutRs: Number(fullAdRs) || AD_PAYOUT_DEFAULTS.fullAdPayoutRs,
        skip5sAdPayoutRs: Number(skip5sRs) || AD_PAYOUT_DEFAULTS.skip5sAdPayoutRs,
        usdRate: Number(usdRate) || AD_PAYOUT_DEFAULTS.usdRate,
      });
      setRatesNotice('Ad payout rates saved.');
      window.setTimeout(() => setRatesNotice(''), 2500);
    } finally {
      setSavingRates(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-24 lg:pb-12 space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 dark:text-zinc-50">AZP Admin Command Panel</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Connected users &amp; creators, Rs/$ ad revenue ledger, 5-level &amp; Shorts monetization queue, copyright
            strikes, and policy bans
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={apiUrl('/api/exports/azp-admin.zip')}
            download="azp-admin.zip"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Admin .zip</span>
          </a>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold hover:border-amber-500 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 w-fit max-w-full">
        {(
          [
            ['channels', `Users & Creators (${channels.length})`],
            ['monetization', `Monetization (${pendingMonetApps})`],
            ['ads', `Ad Revenue (${adEvents.length})`],
            ['copyright', `Copyright & Reports (${activeClaims + pendingReports})`],
            ['videos', `Videos (${videos.length})`],
            ['keys', 'Backend Keys (12)'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setAdminTab(id)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              adminTab === id
                ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Connected Users</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-zinc-950 dark:text-zinc-50 mt-1">
            {channels.length}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
            {channels.filter((c) => c.status === 'active').length} active · {bannedCount} banned
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Ad Revenue</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-500 mt-1">
            Rs {totalAdsRs.toFixed(3)}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
            ${totalAdsUsd.toFixed(4)} USD · {adEvents.length} ad events
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Pending Monetization</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-500 mt-1">{pendingMonetApps}</p>
          <p className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
            {channels.filter((c) => c.monetizationStatus === 'approved').length} approved
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Copyright &amp; Reports</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-500 mt-1">
            {activeClaims + pendingReports}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
            {activeClaims} active claims · {pendingReports} reports
          </p>
        </div>
      </div>

      {loading && <p className="text-xs text-zinc-500">Refreshing platform records...</p>}

      {/* Tab 1: Users & Creators */}
      {adminTab === 'channels' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="Search creators by name, handle, status..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <p className="text-xs text-zinc-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Every Google sign-in user automatically links here
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                  <th className="py-3 px-4 font-medium">User / Creator</th>
                  <th className="py-3 px-4 font-medium">Videos / Shorts</th>
                  <th className="py-3 px-4 font-medium text-right">Views / Likes</th>
                  <th className="py-3 px-4 font-medium text-right">Comments / Watch</th>
                  <th className="py-3 px-4 font-medium text-right">Ad Earnings (Rs / $)</th>
                  <th className="py-3 px-4 font-medium">Strikes &amp; Monet.</th>
                  <th className="py-3 px-4 font-medium text-right">Policy Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
                {filteredChannels.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 px-4 text-center text-zinc-500">
                      No connected users match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredChannels.map((c) => {
                    const stats = creatorStatsMap.get(c.uid) ?? {
                      videosCount: 0,
                      shortsCount: 0,
                      views: 0,
                      likes: 0,
                      comments: 0,
                    };
                    const totalViews = Math.max(c.totalViews, stats.views);
                    const watchHrs = ((c.watchTimeSeconds ?? 0) / 3600).toFixed(2);
                    const strikes = c.copyrightStrikes ?? 0;
                    const monStatus = c.monetizationStatus ?? 'not_applied';
                    return (
                      <tr key={c.uid} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 px-4">
                          <div className="space-y-0.5">
                            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{c.displayName}</p>
                            <p className="font-mono text-zinc-500">
                              @{c.handle} ·{' '}
                              <span
                                className={
                                  c.status === 'active'
                                    ? 'text-emerald-500 font-semibold'
                                    : 'text-red-500 font-semibold'
                                }
                              >
                                {c.status}
                              </span>
                            </p>
                            <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                              {formatCompactCount(c.subscribersCount)} followers
                            </p>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          {stats.videosCount} videos · {stats.shortsCount} shorts
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          <div>{formatCompactCount(totalViews)} views</div>
                          <div className="text-zinc-500">{formatCompactCount(stats.likes)} likes</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                          <div>{formatCompactCount(stats.comments)} cmts</div>
                          <div className="text-zinc-500">{watchHrs} hrs</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          <div className="font-semibold text-emerald-500">
                            Rs {(c.adsEarningsRs ?? 0).toFixed(3)}
                          </div>
                          <div className="text-zinc-500">${(c.adsEarningsUsd ?? 0).toFixed(4)}</div>
                          <div className="text-[11px] text-zinc-500">
                            {c.adImpressionsFull ?? 0} full · {c.adImpressionsSkip5s ?? 0} skip
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="space-y-0.5">
                            <p
                              className={`font-mono tabular-nums font-semibold ${
                                strikes >= MAX_COPYRIGHT_STRIKES ? 'text-red-500' : 'text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              {strikes}/{MAX_COPYRIGHT_STRIKES} strikes
                            </p>
                            <p
                              className={`capitalize font-medium ${
                                monStatus === 'approved'
                                  ? 'text-emerald-500'
                                  : monStatus === 'pending'
                                    ? 'text-amber-500'
                                    : monStatus === 'demonetized' || monStatus === 'rejected'
                                      ? 'text-red-500'
                                      : 'text-zinc-500'
                              }`}
                            >
                              {monStatus.replace('_', ' ')}
                            </p>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                            {monStatus === 'pending' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminReviewMonetization(c.uid, 'approved', 'Approved from Creator Table');
                                  await loadAdminData();
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 font-semibold whitespace-nowrap"
                              >
                                Approve Monet.
                              </button>
                            )}
                            {c.status !== 'banned' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setBanTarget(c);
                                  setBanReasonInput('Policy violation');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/15 text-red-500 hover:bg-red-500/25 font-semibold whitespace-nowrap"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Ban Policy</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminUpdateChannelStatus(c.uid, 'active');
                                  await loadAdminData();
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-semibold whitespace-nowrap"
                              >
                                Unban
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Monetization Approval Queue & Ad Rates */}
      {adminTab === 'monetization' && (
        <div className="space-y-6">
          {/* Ad Payout Rates Settings */}
          <form
            onSubmit={handleSaveRates}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Ad Payout Rates Configuration (Rs &amp; USD)
                </h3>
              </div>
              {ratesNotice && <span className="text-xs font-medium text-emerald-500">{ratesNotice}</span>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-zinc-500 mb-1">Full Ad Watch (Rs — 0.005 = 0.5 paise)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={fullAdRs}
                  onChange={(e) => setFullAdRs(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">5s Ad Skip (Rs — 0.5 = 0.5 Rs)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={skip5sRs}
                  onChange={(e) => setSkip5sRs(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-500 mb-1">USD Conversion Rate (Rs per 1 $)</label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={usdRate}
                  onChange={(e) => setUsdRate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingRates}
              className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold hover:bg-amber-400"
            >
              {savingRates ? 'Saving...' : 'Save Ad Rates'}
            </button>
          </form>

          {/* Monetization Applications */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            {monetApps.length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-500">
                No monetization applications submitted yet. Creators appear here automatically when their 5-level Video
                or 365-day Shorts target passes the algorithm check.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {monetApps.map((app) => (
                  <div key={app.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-base font-bold text-zinc-950 dark:text-zinc-50">{app.creatorName}</span>
                        <span className="font-mono text-zinc-500">@{app.creatorHandle}</span>
                        <span
                          className={`font-semibold capitalize ${
                            app.status === 'pending'
                              ? 'text-amber-500'
                              : app.status === 'approved'
                                ? 'text-emerald-500'
                                : 'text-red-500'
                          }`}
                        >
                          {app.status}
                        </span>
                        <span className="text-zinc-500">
                          · Track: {app.track === 'video_5_levels' ? '5-Level Video' : '365d Shorts'} · Strikes:{' '}
                          {app.copyrightStrikesAtApply}/3
                        </span>
                      </div>

                      <p className="text-xs text-zinc-600 dark:text-zinc-400">{app.algorithmSummary}</p>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-zinc-500">
                        <span>Video Views: {app.totalViews.toLocaleString()}</span>
                        <span>Likes: {app.totalLikes.toLocaleString()}</span>
                        <span>Watch: {app.watchTimeHours}h</span>
                        <span>Followers: {app.followersCount.toLocaleString()}</span>
                        <span>Comments: {app.totalComments.toLocaleString()}</span>
                        <span>Shorts 365d: {app.shorts365Views.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={adminNoteMap[app.creatorId] ?? ''}
                        onChange={(e) => setAdminNoteMap((m) => ({ ...m, [app.creatorId]: e.target.value }))}
                        placeholder="Optional review note..."
                        className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await adminReviewMonetization(
                            app.creatorId,
                            'approved',
                            adminNoteMap[app.creatorId] || 'Approved by Admin',
                          );
                          await loadAdminData();
                        }}
                        className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-500 text-zinc-950 text-xs font-bold hover:bg-emerald-400 whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Apply / Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminReviewMonetization(
                            app.creatorId,
                            'rejected',
                            adminNoteMap[app.creatorId] || 'Rejected by Admin',
                          );
                          await loadAdminData();
                        }}
                        className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-red-500/15 text-red-500 hover:bg-red-500/25 text-xs font-semibold whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Ad Revenue Ledger */}
      {adminTab === 'ads' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                <th className="py-3 px-4 font-medium">When</th>
                <th className="py-3 px-4 font-medium">Creator</th>
                <th className="py-3 px-4 font-medium">Video</th>
                <th className="py-3 px-4 font-medium">Ad Event</th>
                <th className="py-3 px-4 font-medium text-right">Amount (Rs)</th>
                <th className="py-3 px-4 font-medium text-right">Amount ($)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-xs">
              {adEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-zinc-500">
                    No ad impressions logged yet. Watch or skip a pre-roll ad in the player to record revenue.
                  </td>
                </tr>
              ) : (
                adEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-3 px-4 font-mono text-zinc-500 whitespace-nowrap">
                      {formatRelativeTime(ev.createdAtMs)}
                    </td>
                    <td className="py-3 px-4 font-medium text-zinc-900 dark:text-zinc-100">{ev.creatorName}</td>
                    <td className="py-3 px-4 text-zinc-600 dark:text-zinc-400 max-w-xs truncate">{ev.videoTitle}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          ev.eventType === 'skip_5s' ? 'text-amber-500' : 'text-emerald-500'
                        }`}
                      >
                        {ev.eventType === 'skip_5s' ? '5s Ad Skip' : 'Full Ad Watched'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                      Rs {ev.amountRs.toFixed(3)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-500">
                      ${ev.amountUsd.toFixed(5)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Copyright Claims & Moderation Reports */}
      {adminTab === 'copyright' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Automated Copyright Claims ({copyrightClaims.length})
              </h3>
              <span className="text-xs text-zinc-500">3 active strikes automatically demonetize the account</span>
            </div>
            {copyrightClaims.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">No copyright duplicate matches detected.</div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {copyrightClaims.map((claim) => (
                  <div key={claim.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            claim.status === 'active_strike' ? 'text-red-500' : 'text-emerald-500'
                          }`}
                        >
                          {claim.status === 'active_strike' ? `Strike ${claim.strikeNumber}/3` : 'Cleared'}
                        </span>
                        <span className="text-zinc-500 font-mono">match: {claim.matchType}</span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Uploaded: &ldquo;{claim.infringingVideoTitle}&rdquo; by {claim.infringingOwnerName}
                      </p>
                      <p className="text-xs text-zinc-500">
                        Matched original video &ldquo;{claim.originalVideoTitle}&rdquo; by {claim.originalOwnerName}
                      </p>
                    </div>
                    {claim.status === 'active_strike' && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminModerateVideo(claim.infringingVideoId, 'removed');
                            await loadAdminData();
                            await onRefreshPublic();
                          }}
                          className="px-3 py-1.5 rounded-xl bg-red-500/15 text-red-500 hover:bg-red-500/25 text-xs font-semibold"
                        >
                          Remove Copy
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminClearCopyrightStrike(claim);
                            await loadAdminData();
                          }}
                          className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Clear Strike
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                User Moderation Reports ({reports.length})
              </h3>
            </div>
            {reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">No moderation reports in the queue.</div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {reports.map((rep) => (
                  <div key={rep.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className={`font-semibold capitalize ${
                            rep.status === 'pending'
                              ? 'text-amber-500'
                              : rep.status === 'resolved'
                                ? 'text-emerald-500'
                                : 'text-zinc-400'
                          }`}
                        >
                          {rep.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-zinc-500">{rep.reason}</span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{rep.videoTitle}</p>
                      {rep.details && <p className="text-xs text-zinc-600 dark:text-zinc-400">{rep.details}</p>}
                    </div>
                    {rep.status === 'pending' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminModerateVideo(rep.videoId, 'removed');
                            await resolveReportAdmin(rep.id, 'resolved');
                            await loadAdminData();
                            await onRefreshPublic();
                          }}
                          className="px-3 py-2 rounded-xl bg-red-500/15 text-red-500 hover:bg-red-500/25 text-xs font-semibold"
                        >
                          Remove Video
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await resolveReportAdmin(rep.id, 'dismissed');
                            await loadAdminData();
                          }}
                          className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: Videos */}
      {adminTab === 'videos' && (
        <div className="space-y-3">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="Filter videos by title, handle, status..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                  <th className="py-3 px-4 font-medium">Title</th>
                  <th className="py-3 px-4 font-medium">Creator</th>
                  <th className="py-3 px-4 font-medium">Moderation</th>
                  <th className="py-3 px-4 font-medium text-right">Views / Likes</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                {filteredVideos.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-xs text-zinc-500">
                      No videos match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredVideos.map((v) => (
                    <tr key={v.id}>
                      <td className="py-3 px-4 font-medium text-zinc-900 dark:text-zinc-100 max-w-xs truncate">
                        {v.title}
                        {v.copyrightClaim && (
                          <span className="block text-[11px] font-medium text-red-500">Copyright Claim</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-500">
                        @{v.ownerHandle} · {v.format}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span
                          className={
                            v.moderationStatus === 'approved'
                              ? 'text-emerald-500 font-medium'
                              : v.moderationStatus === 'flagged'
                                ? 'text-amber-500 font-medium'
                                : 'text-red-500 font-medium'
                          }
                        >
                          {v.moderationStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        {formatCompactCount(v.viewsCount)} / {formatCompactCount(v.likesCount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await adminModerateVideo(v.id, 'approved');
                              await loadAdminData();
                              await onRefreshPublic();
                            }}
                            title="Approve"
                            className="p-1.5 rounded-lg text-emerald-500 hover:bg-emerald-500/10"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await adminModerateVideo(v.id, 'flagged');
                              await loadAdminData();
                              await onRefreshPublic();
                            }}
                            title="Flag"
                            className="p-1.5 rounded-lg text-amber-500 hover:bg-amber-500/10"
                          >
                            <ShieldAlert className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteVideoDoc(v.id);
                              await loadAdminData();
                              await onRefreshPublic();
                            }}
                            title="Delete permanently"
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 6: 12-Slot Backend Key Pool */}
      {adminTab === 'keys' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <KeyRound className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Server-Side 12-Slot API Key Pool
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Configured via server environment secrets (AZP_BACKEND_API_KEY_1 through AZP_BACKEND_API_KEY_12). Keys
                  never leave the server.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
              {keyPool?.configuredCount ?? 0} / {keyPool?.totalSlots ?? 12} active
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(keyPool?.slots ?? []).map((slot) => (
              <div
                key={slot.slot}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-mono text-zinc-900 dark:text-zinc-100 truncate">{slot.envName}</p>
                  <p className="text-[11px] text-zinc-500 font-mono tabular-nums mt-0.5">
                    Requests routed: {slot.usageCount}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    slot.configured ? 'text-emerald-500' : 'text-zinc-400'
                  }`}
                >
                  {slot.configured ? 'Ready' : 'Standby'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Policy Ban Modal */}
      {banTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-red-500">
              <Ban className="w-5 h-5" />
              <h3 className="text-base font-bold">Ban Account for Policy Violation</h3>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Banning <span className="font-semibold text-zinc-900 dark:text-zinc-100">{banTarget.displayName}</span>{' '}
              (@{banTarget.handle}) disables publishing and demonetizes the channel.
            </p>
            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Ban Reason</label>
              <input
                type="text"
                maxLength={240}
                value={banReasonInput}
                onChange={(e) => setBanReasonInput(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminUpdateChannelStatus(banTarget.uid, 'banned', banReasonInput);
                  setBanTarget(null);
                  await loadAdminData();
                }}
                className="px-4 py-2 rounded-xl bg-red-500 text-white text-xs font-bold hover:bg-red-600"
              >
                Confirm Policy Ban
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
