import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildModuleZip, type ExportModuleName } from './server/moduleExporter.ts';

const execFileAsync = promisify(execFile);

const PORT = 3000;
const ROOT_DIR = process.cwd();
const STREAM_CACHE_DIR = path.resolve('/tmp', 'azp-streams');
const UPLOAD_DIR = path.resolve('/tmp', 'azp-uploads');
const FIREBASE_CONFIG_PATH = path.resolve(ROOT_DIR, 'firebase-applet-config.json');

fs.mkdirSync(STREAM_CACHE_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

let cachedFirebaseProjectId = '';
try {
  if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8')) as { projectId?: string };
    cachedFirebaseProjectId = parsed.projectId ?? '';
  }
} catch {
  cachedFirebaseProjectId = '';
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  if (!resp.ok) {
    throw new Error('Unable to fetch token signing certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') ?? '';
  const maxAgeMatch = /max-age=(\d+)/.exec(cc);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

interface VerifiedUser {
  uid: string;
  email?: string;
}

async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<VerifiedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3 || !cachedFirebaseProjectId) {
    return null;
  }

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as { alg?: string; kid?: string };
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== cachedFirebaseProjectId ||
      payload.iss !== `https://securetoken.google.com/${cachedFirebaseProjectId}` ||
      !payload.sub ||
      !payload.exp ||
      payload.exp <= nowSec ||
      payload.email_verified !== true
    ) {
      return null;
    }

    const certs = await getGoogleCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const ok = verifier.verify(cert, Buffer.from(parts[2], 'base64url'));
    if (!ok) return null;

    return { uid: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

async function requireVerifiedAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Verified Google sign-in required.' });
    return;
  }
  (req as Request & { verifiedUser?: VerifiedUser }).verifiedUser = user;
  next();
}

// ---------------------------------------------------------------------------
// 12-Slot Backend API Key Pool (server-side only, never exposed to client UI)
// ---------------------------------------------------------------------------
interface KeySlotState {
  slot: number;
  envName: string;
  configured: boolean;
  usageCount: number;
  lastUsedAt: number | null;
}

const BACKEND_KEY_COUNT = 12;
const keyUsageMap = new Map<number, { usageCount: number; lastUsedAt: number | null }>();
let roundRobinCursor = 0;

function readBackendKeySlots(): Array<{ slot: number; envName: string; value: string }> {
  const slots: Array<{ slot: number; envName: string; value: string }> = [];
  for (let i = 1; i <= BACKEND_KEY_COUNT; i += 1) {
    const envName = `AZP_BACKEND_API_KEY_${i}`;
    const value = (process.env[envName] ?? '').trim();
    slots.push({ slot: i, envName, value });
  }
  return slots;
}

export function getNextBackendApiKey(): { slot: number; key: string } | null {
  const configured = readBackendKeySlots().filter((s) => s.value.length > 0);
  if (configured.length === 0) {
    const geminiFallback = (process.env.GEMINI_API_KEY ?? '').trim();
    if (geminiFallback.length > 0) {
      return { slot: 0, key: geminiFallback };
    }
    return null;
  }
  const picked = configured[roundRobinCursor % configured.length];
  roundRobinCursor = (roundRobinCursor + 1) % configured.length;
  const prev = keyUsageMap.get(picked.slot) ?? { usageCount: 0, lastUsedAt: null };
  keyUsageMap.set(picked.slot, {
    usageCount: prev.usageCount + 1,
    lastUsedAt: Date.now(),
  });
  return { slot: picked.slot, key: picked.value };
}

function getBackendKeyPoolStatus(): {
  totalSlots: number;
  configuredCount: number;
  geminiFallbackConfigured: boolean;
  slots: KeySlotState[];
} {
  const rawSlots = readBackendKeySlots();
  const slots: KeySlotState[] = rawSlots.map((s) => {
    const stats = keyUsageMap.get(s.slot) ?? { usageCount: 0, lastUsedAt: null };
    return {
      slot: s.slot,
      envName: s.envName,
      configured: s.value.length > 0,
      usageCount: stats.usageCount,
      lastUsedAt: stats.lastUsedAt,
    };
  });
  return {
    totalSlots: BACKEND_KEY_COUNT,
    configuredCount: slots.filter((s) => s.configured).length,
    geminiFallbackConfigured: (process.env.GEMINI_API_KEY ?? '').trim().length > 0,
    slots,
  };
}

// ---------------------------------------------------------------------------
// Curated AZP Showcase Catalog & Fast-Start H.264 Stream Engine
// ---------------------------------------------------------------------------
interface ShowcaseItem {
  id: string;
  title: string;
  description: string;
  category:
    | 'Cinema'
    | 'Music & Audio'
    | 'Technology'
    | 'Travel & Drone'
    | 'Culinary'
    | 'Action & Sports'
    | 'Education'
    | 'Gaming';
  format: 'video' | 'short';
  ownerId: string;
  ownerName: string;
  ownerHandle: string;
  ownerAvatar: string;
  thumbnailUrl: string;
  videoUrl: string;
  durationSec: number;
  tags: string[];
  viewsCount: number;
  likesCount: number;
  dislikesCount: number;
  commentsCount: number;
  publishedLabel: string;
  freqHz: number;
}

const SHOWCASE_CATALOG: ShowcaseItem[] = [
  {
    id: 'azp-rain-tokyo',
    title: 'Shinjuku After Midnight — 35mm Rain & Neon Reflections',
    description:
      'Shot handheld on 35mm cinema glass through a late-autumn downpour in Tokyo. Explore the natural interplay of wet asphalt reflections, tungsten signage, and spatial street acoustics.',
    category: 'Cinema',
    format: 'video',
    ownerId: 'showcase_studio_kino',
    ownerName: 'Kino Meridian',
    ownerHandle: 'kinomeridian',
    ownerAvatar: '/src/assets/images/azp_cinema_neon_street_1797166709181.jpg',
    thumbnailUrl: '/src/assets/images/azp_cinema_neon_street_1797166709181.jpg',
    videoUrl: '/api/stream/azp-rain-tokyo',
    durationSec: 12,
    tags: ['cinema', 'tokyo', '35mm', 'nightwalk'],
    viewsCount: 184200,
    likesCount: 14200,
    dislikesCount: 92,
    commentsCount: 418,
    publishedLabel: '2 days ago',
    freqHz: 220,
  },
  {
    id: 'azp-modular-synth',
    title: 'Patching Warm Analog Harmonics in a Timber Studio',
    description:
      'Inside an all-wood acoustic control room building evolving stereo textures from Eurorack oscillators, spring reverbs, and large-diaphragm condenser ribbon mics.',
    category: 'Music & Audio',
    format: 'video',
    ownerId: 'showcase_studio_waveform',
    ownerName: 'Waveform Archive',
    ownerHandle: 'waveformarchive',
    ownerAvatar: '/src/assets/images/azp_sound_design_studio_1797166711502.jpg',
    thumbnailUrl: '/src/assets/images/azp_sound_design_studio_1797166711502.jpg',
    videoUrl: '/api/stream/azp-modular-synth',
    durationSec: 12,
    tags: ['synth', 'audio', 'studio', 'modular'],
    viewsCount: 96400,
    likesCount: 8340,
    dislikesCount: 41,
    commentsCount: 204,
    publishedLabel: '5 days ago',
    freqHz: 261.63,
  },
  {
    id: 'azp-alpine-ridge',
    title: 'Above the Sea of Mist: Golden Hour Alpine Traverse',
    description:
      'Uninterrupted stabilized aerial flight sweeping across granite ridgelines at 3,800 meters as valley cloud inversions break under first light.',
    category: 'Travel & Drone',
    format: 'video',
    ownerId: 'showcase_studio_altitude',
    ownerName: 'Altitude Press',
    ownerHandle: 'altitudepress',
    ownerAvatar: '/src/assets/images/azp_alpine_drone_flight_1797166709491.jpg',
    thumbnailUrl: '/src/assets/images/azp_alpine_drone_flight_1797166709491.jpg',
    videoUrl: '/api/stream/azp-alpine-ridge',
    durationSec: 12,
    tags: ['alps', 'drone', 'aerial', 'goldenhour'],
    viewsCount: 312900,
    likesCount: 27800,
    dislikesCount: 118,
    commentsCount: 642,
    publishedLabel: '1 week ago',
    freqHz: 196,
  },
  {
    id: 'azp-precision-robotics',
    title: 'Sub-Millimeter Calibration: Building a 6-Axis Benchtop Arm',
    description:
      'A deep engineering walkthrough covering harmonic drive backlash tuning, brushless encoder calibration, and real-time inverse kinematics on a custom steel chassis.',
    category: 'Technology',
    format: 'video',
    ownerId: 'showcase_studio_axon',
    ownerName: 'Axon Mechanisms',
    ownerHandle: 'axonmechanisms',
    ownerAvatar: '/src/assets/images/azp_robotics_workshop_1797166711026.jpg',
    thumbnailUrl: '/src/assets/images/azp_robotics_workshop_1797166711026.jpg',
    videoUrl: '/api/stream/azp-precision-robotics',
    durationSec: 12,
    tags: ['robotics', 'engineering', 'hardware', 'cnc'],
    viewsCount: 141500,
    likesCount: 11900,
    dislikesCount: 64,
    commentsCount: 315,
    publishedLabel: '3 days ago',
    freqHz: 293.66,
  },
  {
    id: 'azp-hearth-craft',
    title: 'Open Wood-Fire Gastronomy — Embers, Cast Iron & Timing',
    description:
      'Step inside a nocturnal kitchen built around white oak embers. Learn how radiant heat zones transform wild mushrooms, aged cuts, and charred seasonal vegetables.',
    category: 'Culinary',
    format: 'video',
    ownerId: 'showcase_studio_hearth',
    ownerName: 'Orta Kitchen',
    ownerHandle: 'ortakitchen',
    ownerAvatar: '/src/assets/images/azp_culinary_fire_craft_1797166710394.jpg',
    thumbnailUrl: '/src/assets/images/azp_culinary_fire_craft_1797166710394.jpg',
    videoUrl: '/api/stream/azp-hearth-craft',
    durationSec: 12,
    tags: ['culinary', 'woodfire', 'chef', 'documentary'],
    viewsCount: 229800,
    likesCount: 19400,
    dislikesCount: 77,
    commentsCount: 511,
    publishedLabel: '6 days ago',
    freqHz: 174.61,
  },
  {
    id: 'azp-plaza-carve-short',
    title: 'Concrete Bowl Line — Sunset Plaza Session',
    description:
      'One-take low-angle vertical tracking line across brutalist architectural curves at golden hour.',
    category: 'Action & Sports',
    format: 'short',
    ownerId: 'showcase_studio_kinetic',
    ownerName: 'Kinetic Frame',
    ownerHandle: 'kineticframe',
    ownerAvatar: '/src/assets/images/azp_short_urban_skate_1797166709982.jpg',
    thumbnailUrl: '/src/assets/images/azp_short_urban_skate_1797166709982.jpg',
    videoUrl: '/api/stream/azp-plaza-carve-short',
    durationSec: 10,
    tags: ['skate', 'shorts', 'architecture', 'tracking'],
    viewsCount: 418000,
    likesCount: 36500,
    dislikesCount: 210,
    commentsCount: 890,
    publishedLabel: '12 hours ago',
    freqHz: 329.63,
  },
];

const inFlightStreams = new Map<string, Promise<string>>();

async function ensureStreamFile(item: ShowcaseItem): Promise<string> {
  const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const outPath = path.resolve(STREAM_CACHE_DIR, `${safeId}.mp4`);
  if (!outPath.startsWith(STREAM_CACHE_DIR + path.sep)) {
    throw new Error('Invalid stream path');
  }

  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 4096) {
    return outPath;
  }

  const existingPromise = inFlightStreams.get(safeId);
  if (existingPromise) {
    return existingPromise;
  }

  const job = (async () => {
    const imgRel = item.thumbnailUrl.replace(/^\/+/, '');
    const imgPath = path.resolve(ROOT_DIR, imgRel);
    const tmpPath = path.resolve(STREAM_CACHE_DIR, `${safeId}.${crypto.randomUUID()}.tmp.mp4`);

    const isShort = item.format === 'short';
    const width = isShort ? 720 : 1280;
    const height = isShort ? 1280 : 720;
    const fps = 24;
    const totalFrames = item.durationSec * fps;

    // Gentle Ken-Burns zoom + warm ambient harmonic stereo pad
    const videoFilter = `scale=2400:-2,zoompan=z='min(zoom+0.0007,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps},format=yuv420p`;
    const audioExpr = `0.06*sin(2*PI*${item.freqHz}*t)+0.04*sin(2*PI*${item.freqHz * 1.5}*t)`;

    await execFileAsync('ffmpeg', [
      '-y',
      '-loop',
      '1',
      '-i',
      imgPath,
      '-f',
      'lavfi',
      '-i',
      `aevalsrc=${audioExpr}:s=44100:d=${item.durationSec}`,
      '-vf',
      videoFilter,
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-tune',
      'stillimage',
      '-crf',
      '24',
      '-c:a',
      'aac',
      '-b:a',
      '96k',
      '-shortest',
      '-movflags',
      '+faststart',
      tmpPath,
    ]);

    fs.renameSync(tmpPath, outPath);
    return outPath;
  })();

  inFlightStreams.set(safeId, job);
  try {
    return await job;
  } finally {
    inFlightStreams.delete(safeId);
  }
}

function sendRangeFile(req: Request, res: Response, filePath: string, contentType: string): void {
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  if (range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(range);
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const start = Number(match[1]);
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : Math.min(start + 1024 * 1024 - 1, fileSize - 1);
    if (start >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': fileSize,
    'Content-Type': contentType,
  });
  fs.createReadStream(filePath).pipe(res);
}

// Pre-warm showcase streams sequentially in background so first play is instant
async function prewarmShowcaseStreams(): Promise<void> {
  for (const item of SHOWCASE_CATALOG) {
    try {
      await ensureStreamFile(item);
    } catch (err) {
      console.error(`Failed prewarming stream ${item.id}:`, err);
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);

  // Origin-allowlisted CORS for connected standalone module packages
  const allowedOrigins = new Set<string>(
    (process.env.AZP_ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  );
  if (process.env.APP_URL) {
    allowedOrigins.add(process.env.APP_URL.trim().replace(/\/+$/, ''));
  }
  if (process.env.NODE_ENV !== 'production') {
    for (const devPort of [3000, 5173, 5174, 5175]) {
      allowedOrigins.add(`http://localhost:${devPort}`);
      allowedOrigins.add(`http://127.0.0.1:${devPort}`);
    }
  }

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = (req.headers.origin ?? '').replace(/\/+$/, '');
    const selfOrigin = `${req.protocol}://${req.get('host') ?? ''}`.replace(/\/+$/, '');
    if (origin && (origin === selfOrigin || allowedOrigins.has(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Standalone connected module ZIP exports (each with root index.html)
  const EXPORT_BUNDLES: Record<string, ExportModuleName> = {
    'azp-all-in-one.zip': 'all',
    'azp-website.zip': 'website',
    'azp-studio.zip': 'studio',
    'azp-admin.zip': 'admin',
  };

  app.get('/api/exports/:bundleName', (req: Request, res: Response) => {
    const bundleName = String(req.params.bundleName || '');
    const moduleName = EXPORT_BUNDLES[bundleName];
    if (!moduleName) {
      res.status(404).json({ error: 'Export bundle not found.' });
      return;
    }
    const configuredAppUrl = (process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
    const host = req.get('host') ?? `localhost:${PORT}`;
    const backendBaseUrl = configuredAppUrl || `${req.protocol}://${host}`;
    const { filename, buffer } = buildModuleZip(ROOT_DIR, moduleName, backendBaseUrl);

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  });

  // Showcase catalog API
  app.get('/api/showcase', (_req: Request, res: Response) => {
    res.json({ items: SHOWCASE_CATALOG });
  });

  // Masked backend API key pool status (never exposes key strings)
  app.get('/api/system/key-pool', (_req: Request, res: Response) => {
    res.json(getBackendKeyPoolStatus());
  });

  // Optional AI metadata helper utilizing the 12-slot backend key pool
  app.post('/api/studio/suggest-metadata', requireVerifiedAuth, express.json({ limit: '64kb' }), async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { title?: unknown; category?: unknown };
    const rawTitle: string = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
    const rawCategory: string = typeof body.category === 'string' ? body.category.trim().slice(0, 40) : 'Cinema';
    if (!rawTitle) {
      res.status(400).json({ error: 'Title is required.' });
      return;
    }

    const pickedKey = getNextBackendApiKey();
    if (!pickedKey) {
      // Deterministic clean fallback when backend keys are not configured yet
      const words = rawTitle
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .split(/\s+/)
        .filter((w: string) => w.length > 2)
        .slice(0, 4);
      res.json({
        tags: Array.from(new Set([...words, rawCategory.toLowerCase().replace(/[^a-z0-9]/g, '')])).slice(0, 6),
        description: `${rawTitle} — Produced for AZP in ${rawCategory}. Watch in crisp adaptive playback with custom controls.`,
        poolSlotUsed: null,
      });
      return;
    }

    try {
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: pickedKey.key });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Write a crisp 2-sentence video description and 5 lowercase single-word tags (comma-separated on last line starting with TAGS:) for a video titled "${rawTitle}" in category "${rawCategory}".`,
      });
      const text = response.text ?? '';
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const tagLine = lines.find((l) => l.toUpperCase().startsWith('TAGS:'));
      const tags = tagLine
        ? tagLine
            .replace(/^TAGS:/i, '')
            .split(',')
            .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9_-]/g, ''))
            .filter(Boolean)
            .slice(0, 6)
        : ['azp', rawCategory.toLowerCase().replace(/[^a-z0-9]/g, '')];
      const description = lines.filter((l) => !l.toUpperCase().startsWith('TAGS:')).join(' ').slice(0, 500);
      res.json({
        tags,
        description: description || `${rawTitle} — Featured in ${rawCategory} on AZP.`,
        poolSlotUsed: pickedKey.slot,
      });
    } catch {
      res.json({
        tags: ['azp', rawCategory.toLowerCase().replace(/[^a-z0-9]/g, '')],
        description: `${rawTitle} — Featured in ${rawCategory} on AZP.`,
        poolSlotUsed: pickedKey.slot,
      });
    }
  });

  // Range-enabled showcase video streaming
  app.get('/api/stream/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const item = SHOWCASE_CATALOG.find((v) => v.id === id);
    if (!item) {
      res.status(404).json({ error: 'Stream not found.' });
      return;
    }
    try {
      const filePath = await ensureStreamFile(item);
      sendRangeFile(req, res, filePath, 'video/mp4');
    } catch (err) {
      console.error('Stream generation error:', err);
      res.status(500).json({ error: 'Unable to prepare stream.' });
    }
  });

  // Creator Studio direct video upload endpoint (50MB max, binary stream)
  app.post(
    '/api/upload',
    requireVerifiedAuth,
    express.raw({ type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'], limit: '50mb' }),
    (req: Request, res: Response) => {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length < 128) {
        res.status(400).json({ error: 'Invalid or empty video file.' });
        return;
      }

      const rawType = String(req.headers['content-type'] || 'video/mp4').toLowerCase();
      const ext = rawType.includes('webm') ? 'webm' : 'mp4';
      const id = `up_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const filePath = path.resolve(UPLOAD_DIR, `${id}.${ext}`);
      if (!filePath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }

      const contentHash = crypto.createHash('sha256').update(body).digest('hex');
      fs.writeFileSync(filePath, body);
      res.status(201).json({
        id,
        videoUrl: `/api/media/${id}.${ext}`,
        sizeBytes: body.length,
        contentHash,
      });
    },
  );

  // Range-enabled uploaded media streaming
  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(mp4|webm)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }
    const filePath = path.resolve(UPLOAD_DIR, filename);
    if (!filePath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }
    const contentType = filename.endsWith('.webm') ? 'video/webm' : 'video/mp4';
    sendRangeFile(req, res, filePath, contentType);
  });

  // Trailing-slash redirects so Studio & Admin resolve their dedicated index.html cleanly
  app.get('/studio', (req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/studio') {
      res.redirect(302, '/studio/');
      return;
    }
    next();
  });
  app.get('/admin', (req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/admin') {
      res.redirect(302, '/admin/');
      return;
    }
    next();
  });

  // Serve Vite dev middleware in development or static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);

    // Fallback for subpaths within each module in dev mode
    app.get('*', async (req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || !req.accepts('html')) {
        next();
        return;
      }
      try {
        const htmlRel = req.path.startsWith('/studio/')
          ? 'studio/index.html'
          : req.path.startsWith('/admin/')
            ? 'admin/index.html'
            : 'index.html';
        const template = fs.readFileSync(path.resolve(ROOT_DIR, htmlRel), 'utf8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).setHeader('Content-Type', 'text/html').end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('/studio/*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'studio/index.html'));
    });
    app.get('/admin/*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'admin/index.html'));
    });
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AZP server listening on http://0.0.0.0:${PORT}`);
    void prewarmShowcaseStreams();
  });
}

void startServer();
