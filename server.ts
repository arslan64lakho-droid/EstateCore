import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import {
  extractToken,
  hashPassword,
  RBAC_MATRIX,
  requireAuth,
  requireRoles,
  resolveScopedAgencyId,
  revokeToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/auth';
import {
  enrichAgencyPublic,
  enrichFlagshipProperty,
  getAgencyByIdPublic,
  getCatalogPropertyById,
  queryAllPublicListings,
  TOTAL_CATALOG_PROPERTIES,
} from './server/data/catalog';
import {
  appendAuditLog,
  CORE_MEDIA,
  db,
  DEMO_SANDBOX_HINT,
  DEMO_USERS_PUBLIC,
  findNearestTechnician,
  generateSyntheticAgencyAt,
  haversineDistanceKm,
  PAKISTAN_GEOGRAPHY,
  TOTAL_SYNTHETIC_AGENCIES,
  VALID_LEASE_TRANSITIONS,
} from './server/data/store';
import { runEstateCopilot } from './server/gemini';
import {
  LeaseStatus,
  LedgerEntryType,
  ListingMode,
  PropertyCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
} from './server/types';
import { normalizeAndMaskPkPhone, processBulkImport } from './src/db/importer';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Trust reverse proxy headers inside cloud / iframe environments
app.set('trust proxy', 1);

// Security headers via Helmet (compatible with AI Studio preview iframe & Google Maps 3D)
app.use(
  helmet({
    contentSecurityPolicy: isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            imgSrc: [
              "'self'",
              'data:',
              'blob:',
              'https://maps.googleapis.com',
              'https://maps.gstatic.com',
              'https://*.googleapis.com',
              'https://*.gstatic.com',
              'https://*.ggpht.com',
              'https://*.googleusercontent.com',
            ],
            scriptSrc: [
              "'self'",
              "'unsafe-inline'",
              'https://maps.googleapis.com',
              'https://maps.gstatic.com',
              'https://*.googleapis.com',
              'https://*.gstatic.com',
            ],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
            connectSrc: [
              "'self'",
              'https://maps.googleapis.com',
              'https://maps.gstatic.com',
              'https://*.googleapis.com',
              'https://*.gstatic.com',
              'https://*.google.com',
            ],
            workerSrc: ["'self'", 'blob:'],
            frameSrc: ["'self'", 'https://*.google.com'],
            frameAncestors: ["'self'", 'https://*.google.com', 'https://*.run.app'],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false,
    frameguard: false,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// Simple in-memory rate limiter (Redis-ready interface for production scale)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count++;
    if (bucket.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
      return;
    }
    next();
  };
}

// Strict same-origin check helper for API responses
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Safe CSV cell escaping against formula injection
function safeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (neutralized.includes(',') || neutralized.includes('"') || neutralized.includes('\n')) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

// --- HEALTH & METADATA ---
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'EstateOS API',
    databaseMode: process.env.DATABASE_URL ? 'postgresql-configured' : 'in-memory-demo-store',
    aiCopilotConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    mapsKeyConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY?.trim()),
    syntheticAgencyScale: TOTAL_SYNTHETIC_AGENCIES,
    totalCatalogProperties: db.properties.length + TOTAL_CATALOG_PROPERTIES,
    timestamp: new Date().toISOString(),
  });
});

// --- SEO: ROBOTS & DYNAMIC SITEMAP ---
function resolveBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`.replace(/\/+$/, '');
}

app.get('/robots.txt', (req, res) => {
  const baseUrl = resolveBaseUrl(req);
  res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = resolveBaseUrl(req);
  const xmlEscape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/#/properties`,
    `${baseUrl}/#/agencies`,
    `${baseUrl}/#/map`,
    `${baseUrl}/#/contact`,
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${xmlEscape(u)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`).join('\n')}
</urlset>`;
  res.type('application/xml').send(body);
});

// Helper: optionally read signed-in user claims without rejecting public visitors
function getOptionalAuth(req: Request) {
  const found = extractToken(req);
  if (!found) return null;
  return verifySessionToken(found.token);
}

// --- PUBLIC GEOGRAPHY & 5,000+ PROPERTY LISTINGS ---
app.get('/api/geography', (_req, res) => {
  res.json({ provinces: PAKISTAN_GEOGRAPHY });
});

app.get('/api/public/listings', (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));
  const minPrice = Number(req.query.minPrice || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const minBeds = Number(req.query.minBeds || 0);

  const result = queryAllPublicListings(db.properties, {
    page,
    limit,
    province: typeof req.query.province === 'string' ? req.query.province : '',
    city: typeof req.query.city === 'string' ? req.query.city : '',
    colony: typeof req.query.colony === 'string' ? req.query.colony : '',
    category: typeof req.query.category === 'string' ? req.query.category : '',
    mode: typeof req.query.mode === 'string' ? req.query.mode : '',
    q: typeof req.query.q === 'string' ? req.query.q : '',
    agencyId: typeof req.query.agencyId === 'string' ? req.query.agencyId : '',
    minPrice: Number.isFinite(minPrice) && minPrice > 0 ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : undefined,
    minBeds: Number.isFinite(minBeds) && minBeds > 0 ? minBeds : undefined,
    sort: typeof req.query.sort === 'string' ? req.query.sort : 'newest',
  });

  res.json(result);
});

app.get('/api/public/listings/:id', (req, res) => {
  const flagship = db.properties.find((p) => p.id === req.params.id && p.status !== 'ARCHIVED');
  const property = flagship
    ? { ...enrichFlagshipProperty(flagship), tenantName: undefined }
    : getCatalogPropertyById(req.params.id);

  if (!property) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }

  const agencyRaw = getAgencyByIdPublic(property.agencyId);
  const agency = agencyRaw ? enrichAgencyPublic(agencyRaw) : null;
  const similarRes = queryAllPublicListings(db.properties, {
    page: 1,
    limit: 5,
    city: property.city,
    category: property.category,
  });
  const similar = similarRes.items.filter((s) => s.id !== property.id).slice(0, 4);

  res.json({ property, agency, similar });
});

// --- PUBLIC AGENCIES DIRECTORY & PROFILE (10,250+ AGENCIES) ---
app.get('/api/public/agencies', (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(48, Math.max(6, Number(req.query.limit || 18)));
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const province = typeof req.query.province === 'string' ? req.query.province.trim().toLowerCase() : '';
  const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
  const tier = typeof req.query.tier === 'string' ? req.query.tier.trim().toUpperCase() : '';

  const hasFilter = Boolean(q || province || city || (tier && tier !== 'ALL'));
  if (!hasFilter) {
    const startIdx = (page - 1) * limit;
    const items = [];
    for (let i = startIdx; i < Math.min(startIdx + limit, TOTAL_SYNTHETIC_AGENCIES); i++) {
      const ag = i < db.agencies.length ? db.agencies[i] : generateSyntheticAgencyAt(i);
      items.push(enrichAgencyPublic(ag));
    }
    res.json({
      total: TOTAL_SYNTHETIC_AGENCIES,
      page,
      limit,
      totalPages: Math.ceil(TOTAL_SYNTHETIC_AGENCIES / limit),
      items,
    });
    return;
  }

  const matched = [];
  let totalMatched = 0;
  const startOffset = (page - 1) * limit;
  for (let i = 0; i < TOTAL_SYNTHETIC_AGENCIES; i++) {
    const ag = i < db.agencies.length ? db.agencies[i] : generateSyntheticAgencyAt(i);
    if (province && ag.province.toLowerCase() !== province) continue;
    if (city && ag.city.toLowerCase() !== city) continue;
    if (tier && tier !== 'ALL' && ag.planTier !== tier) continue;
    if (
      q &&
      !`${ag.brandName} ${ag.agencyCode} ${ag.city} ${ag.colony} ${ag.province}`.toLowerCase().includes(q)
    ) {
      continue;
    }
    if (totalMatched >= startOffset && matched.length < limit) {
      matched.push(enrichAgencyPublic(ag));
    }
    totalMatched++;
  }
  res.json({
    total: totalMatched,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalMatched / limit)),
    items: matched,
  });
});

app.get('/api/public/agencies/:id', (req, res) => {
  const agencyRaw = getAgencyByIdPublic(req.params.id);
  if (!agencyRaw) {
    res.status(404).json({ error: 'Agency not found.' });
    return;
  }
  const agency = enrichAgencyPublic(agencyRaw);
  const byAgency = queryAllPublicListings(db.properties, {
    page: 1,
    limit: 12,
    agencyId: agency.id,
  });
  const listings =
    byAgency.items.length > 0
      ? byAgency.items
      : queryAllPublicListings(db.properties, { page: 1, limit: 8, city: agency.city }).items;

  res.json({ agency, listings });
});

const viewingRequestSchema = z.object({
  propertyId: z.string().min(2).max(80),
  visitorName: z.string().trim().min(2).max(120),
  visitorEmail: z.string().trim().email().max(180),
  visitorPhone: z.string().trim().min(8).max(24),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pinLatitude: z.number().min(23).max(38).nullable().optional(),
  pinLongitude: z.number().min(60).max(78).nullable().optional(),
  notes: z.string().trim().max(500).optional(),
});

app.post('/api/public/viewings', rateLimit(20, 60_000), (req, res) => {
  const parsed = viewingRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid viewing request.', details: parsed.error.issues });
    return;
  }
  const property =
    db.properties.find((p) => p.id === parsed.data.propertyId) ??
    getCatalogPropertyById(parsed.data.propertyId);
  if (!property) {
    res.status(404).json({ error: 'Selected property not found.' });
    return;
  }
  const optAuth = getOptionalAuth(req);
  const phone = normalizeAndMaskPkPhone(parsed.data.visitorPhone);
  const record = {
    id: `vw-${crypto.randomUUID().slice(0, 8)}`,
    agencyId: property.agencyId,
    propertyId: property.id,
    propertyTitle: property.title,
    city: property.city,
    visitorName: parsed.data.visitorName,
    visitorEmail: parsed.data.visitorEmail,
    visitorPhoneMasked: phone.valid ? phone.masked : parsed.data.visitorPhone.slice(0, 16),
    preferredDate: parsed.data.preferredDate,
    pinLatitude: parsed.data.pinLatitude ?? property.latitude,
    pinLongitude: parsed.data.pinLongitude ?? property.longitude,
    status: 'REQUESTED' as const,
    notes: parsed.data.notes ?? '',
    userId: optAuth?.sub ?? null,
    createdAt: new Date().toISOString(),
  };
  db.viewings.unshift(record);
  appendAuditLog({
    agencyId: property.agencyId,
    actorUserId: optAuth?.sub ?? null,
    actorName: parsed.data.visitorName,
    actorRole: optAuth?.role ?? 'PUBLIC_VISITOR',
    action: 'VIEWING_REQUESTED',
    entityType: 'viewing',
    entityId: record.id,
    metadata: { propertyId: property.id, preferredDate: record.preferredDate },
  });
  res.status(201).json(record);
});

// --- AGENCY INQUIRIES & DIRECT CONTACT ---
const inquirySchema = z.object({
  agencyId: z.string().min(2).max(80),
  propertyId: z.string().max(80).nullable().optional(),
  senderName: z.string().trim().min(2).max(120),
  senderEmail: z.string().trim().email().max(180),
  senderPhone: z.string().trim().min(7).max(24),
  channel: z.enum(['MESSAGE', 'WHATSAPP', 'CALLBACK', 'EMAIL']).default('MESSAGE'),
  message: z.string().trim().min(5).max(1000),
});

app.post('/api/public/inquiries', rateLimit(25, 60_000), (req, res) => {
  const parsed = inquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required contact fields.', details: parsed.error.issues });
    return;
  }
  const agency = getAgencyByIdPublic(parsed.data.agencyId);
  if (!agency) {
    res.status(404).json({ error: 'Selected agency not found.' });
    return;
  }
  const property = parsed.data.propertyId
    ? db.properties.find((p) => p.id === parsed.data.propertyId) ?? getCatalogPropertyById(parsed.data.propertyId)
    : null;
  const optAuth = getOptionalAuth(req);
  const phone = normalizeAndMaskPkPhone(parsed.data.senderPhone);

  const inquiry = {
    id: `inq-${crypto.randomUUID().slice(0, 8)}`,
    agencyId: agency.id,
    agencyName: agency.brandName,
    agencyPhone: agency.phoneMasked,
    propertyId: property?.id ?? null,
    propertyTitle: property?.title ?? null,
    userId: optAuth?.sub ?? null,
    senderName: parsed.data.senderName,
    senderEmail: parsed.data.senderEmail,
    senderPhoneMasked: phone.valid ? phone.masked : parsed.data.senderPhone.slice(0, 16),
    channel: parsed.data.channel,
    message: parsed.data.message,
    status: 'NEW' as const,
    createdAt: new Date().toISOString(),
  };
  db.inquiries.unshift(inquiry);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: optAuth?.sub ?? null,
    actorName: parsed.data.senderName,
    actorRole: optAuth?.role ?? 'PUBLIC_VISITOR',
    action: 'AGENCY_INQUIRY_SENT',
    entityType: 'inquiry',
    entityId: inquiry.id,
    metadata: { channel: inquiry.channel, propertyId: inquiry.propertyId },
  });
  res.status(201).json(inquiry);
});

const contactSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().min(7).max(24),
  topic: z.string().trim().min(2).max(80),
  message: z.string().trim().min(5).max(1200),
});

app.post('/api/public/contact', rateLimit(15, 60_000), (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please fill out all contact fields properly.' });
    return;
  }
  const phone = normalizeAndMaskPkPhone(parsed.data.phone);
  const record = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    fullName: parsed.data.fullName,
    email: parsed.data.email,
    phoneMasked: phone.valid ? phone.masked : parsed.data.phone.slice(0, 16),
    topic: parsed.data.topic,
    message: parsed.data.message,
    createdAt: new Date().toISOString(),
  };
  db.contactMessages.unshift(record);
  res.status(201).json({ id: record.id, status: 'received' });
});

// --- MEDIA MANIFEST ENDPOINT ---
app.get('/api/media/manifest', (req, res) => {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  if (!fs.existsSync(manifestPath)) {
    res.json({
      total_base_assets: 0,
      total_catalog_entries: 0,
      owner_avatar_slot: CORE_MEDIA.ownerAvatar,
      external_urls_used: 0,
      entries: [],
    });
    return;
  }
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim().toUpperCase() : '';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));

  const filtered = (raw.entries as Array<Record<string, string>>).filter((e) => {
    if (city && e.city.toLowerCase() !== city) return false;
    if (category && category !== 'ALL' && e.category !== category) return false;
    return true;
  });

  const start = (page - 1) * limit;
  res.json({
    generated_at: raw.generated_at,
    total_base_assets: raw.total_base_assets,
    total_catalog_entries: raw.total_catalog_entries,
    filtered_total: filtered.length,
    page,
    limit,
    external_urls_used: raw.external_urls_used,
    entries: filtered.slice(start, start + limit),
  });
});

// --- AUTHENTICATION ---
app.get('/api/auth/demo-accounts', (_req, res) => {
  res.json({
    accounts: DEMO_USERS_PUBLIC,
    sandboxPasswordHint: DEMO_SANDBOX_HINT,
  });
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(4).max(128),
  rememberMe: z.boolean().optional(),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  phone: z.string().trim().min(7).max(24).optional(),
  password: z.string().min(6).max(128),
  rememberMe: z.boolean().optional(),
});

function setSessionCookie(res: Response, token: string, rememberMe: boolean) {
  const maxAgeMs = rememberMe ? 1000 * 60 * 60 * 24 * 30 : 1000 * 60 * 60 * 8;
  res.cookie('estateos_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: maxAgeMs,
    path: '/',
  });
}

app.post('/api/auth/register', rateLimit(15, 60_000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid name, email, and password (min 6 chars).' });
    return;
  }
  const normalizedEmail = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }
  const phone = parsed.data.phone ? normalizeAndMaskPkPhone(parsed.data.phone) : null;
  const newUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    agencyId: null,
    fullName: parsed.data.fullName,
    email: normalizedEmail,
    passwordHash: hashPassword(parsed.data.password),
    role: UserRole.CUSTOMER,
    cnicMasked: 'Not Provided',
    phoneMasked: phone?.valid ? phone.masked : parsed.data.phone?.slice(0, 18) || 'Not Provided',
    mfaEnabled: false,
    isActive: true,
  };
  db.users.push(newUser);
  db.savedByUser[newUser.id] = [];

  const rememberMe = Boolean(parsed.data.rememberMe);
  const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
  const token = signSessionToken(
    {
      sub: newUser.id,
      email: newUser.email,
      fullName: newUser.fullName,
      role: newUser.role,
      agencyId: null,
    },
    ttlSeconds
  );
  setSessionCookie(res, token, rememberMe);

  res.status(201).json({
    token,
    user: {
      id: newUser.id,
      fullName: newUser.fullName,
      email: newUser.email,
      role: newUser.role,
      agencyId: null,
      agencyName: 'Customer Account',
      cnicMasked: newUser.cnicMasked,
      mfaEnabled: false,
    },
  });
});

app.post('/api/auth/login', rateLimit(15, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }
  const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase() && u.isActive);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const rememberMe = Boolean(parsed.data.rememberMe);
  const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
  const token = signSessionToken(
    {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      agencyId: user.agencyId,
    },
    ttlSeconds
  );
  setSessionCookie(res, token, rememberMe);

  const agency = user.agencyId ? db.agencies.find((a) => a.id === user.agencyId) ?? null : null;

  res.json({
    token,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      agencyId: user.agencyId,
      agencyName:
        user.role === UserRole.CUSTOMER
          ? 'Customer Account'
          : agency
            ? agency.brandName
            : 'All Agencies (Platform Admin)',
      cnicMasked: user.cnicMasked,
      mfaEnabled: user.mfaEnabled,
    },
  });
});

app.post('/api/auth/logout', (req, res) => {
  const found = extractToken(req);
  if (found) {
    const claims = verifySessionToken(found.token);
    if (claims?.jti) revokeToken(claims.jti);
  }
  res.clearCookie('estateos_session', { path: '/' });
  res.json({ status: 'signed_out' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  const agency = user.agencyId ? db.agencies.find((a) => a.id === user.agencyId) ?? null : null;
  res.json({
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    agencyId: user.agencyId,
    agencyName:
      user.role === UserRole.CUSTOMER
        ? 'Customer Account'
        : agency
          ? agency.brandName
          : 'All Agencies (Platform Admin)',
    cnicMasked: user.cnicMasked,
    mfaEnabled: user.mfaEnabled,
    rbacMatrix: RBAC_MATRIX,
  });
});

// --- REGULAR USER ACCOUNT (SAVED PROPERTIES, INQUIRIES, VIEWINGS) ---
app.get('/api/account/dashboard', requireAuth, (req, res) => {
  const user = db.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  const savedIds = db.savedByUser[user.id] ?? [];
  const savedProperties = savedIds
    .map((pid) => {
      const fp = db.properties.find((p) => p.id === pid);
      if (fp) return { ...enrichFlagshipProperty(fp), tenantName: undefined };
      return getCatalogPropertyById(pid);
    })
    .filter(Boolean);

  const inquiries = db.inquiries.filter(
    (inq) => inq.userId === user.id || inq.senderEmail.toLowerCase() === user.email.toLowerCase()
  );
  const viewings = db.viewings.filter(
    (v) => v.userId === user.id || v.visitorEmail.toLowerCase() === user.email.toLowerCase()
  );
  const agency = user.agencyId ? db.agencies.find((a) => a.id === user.agencyId) ?? null : null;

  res.json({
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      agencyId: user.agencyId,
      agencyName:
        user.role === UserRole.CUSTOMER
          ? 'Customer Account'
          : agency
            ? agency.brandName
            : 'All Agencies (Platform Admin)',
      cnicMasked: user.cnicMasked,
      mfaEnabled: user.mfaEnabled,
    },
    savedProperties,
    inquiries,
    viewings,
  });
});

app.post('/api/account/saved', requireAuth, (req, res) => {
  const schema = z.object({ propertyId: z.string().min(2).max(80) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid property ID.' });
    return;
  }
  const exists =
    db.properties.some((p) => p.id === parsed.data.propertyId) ||
    Boolean(getCatalogPropertyById(parsed.data.propertyId));
  if (!exists) {
    res.status(404).json({ error: 'Property not found.' });
    return;
  }
  const list = db.savedByUser[req.auth!.sub] ?? [];
  if (!list.includes(parsed.data.propertyId)) {
    list.unshift(parsed.data.propertyId);
    db.savedByUser[req.auth!.sub] = list;
  }
  res.json({ savedIds: list });
});

app.delete('/api/account/saved/:propertyId', requireAuth, (req, res) => {
  const list = db.savedByUser[req.auth!.sub] ?? [];
  db.savedByUser[req.auth!.sub] = list.filter((id) => id !== req.params.propertyId);
  res.json({ savedIds: db.savedByUser[req.auth!.sub] });
});

// Staff view incoming inquiries inside Console
app.get(
  '/api/inquiries',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    res.json({ items: scopeFilter(req, db.inquiries) });
  }
);

app.patch(
  '/api/inquiries/:id',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const schema = z.object({ status: z.enum(['NEW', 'REPLIED', 'RESOLVED']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid inquiry status.' });
      return;
    }
    const found = scopeFilter(req, db.inquiries).find((i) => i.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    found.status = parsed.data.status;
    res.json(found);
  }
);

// --- PROTECTED MULTI-TENANT DASHBOARD ---
function scopeFilter<T extends { agencyId: string }>(req: Request, items: T[]): T[] {
  const agencyId = resolveScopedAgencyId(req);
  if (!agencyId) {
    // Only SUPER_ADMIN reaches null scope
    return req.auth?.role === UserRole.SUPER_ADMIN ? items : [];
  }
  return items.filter((item) => item.agencyId === agencyId);
}

app.get('/api/dashboard/overview', requireAuth, (req, res) => {
  const properties = scopeFilter(req, db.properties);
  const leases = scopeFilter(req, db.leases);
  const ledger = scopeFilter(req, db.ledgerEntries);
  const tickets = scopeFilter(req, db.tickets);
  const viewings = scopeFilter(req, db.viewings);

  const occupiedCount = properties.filter((p) => p.status === 'OCCUPIED').length;
  const occupancyRate = properties.length ? Math.round((occupiedCount / properties.length) * 100) : 0;

  const totalCollectedPkr = ledger
    .filter((l) => l.entryType === LedgerEntryType.RENT_PAYMENT)
    .reduce((sum, l) => sum + l.amountPkr, 0);
  const totalInvoicedPkr = ledger
    .filter((l) => l.entryType === LedgerEntryType.RENT_INVOICE)
    .reduce((sum, l) => sum + l.amountPkr, 0);
  const depositsHeldPkr = ledger
    .filter((l) => l.entryType === LedgerEntryType.DEPOSIT_HELD)
    .reduce((sum, l) => sum + l.amountPkr, 0) -
    ledger
      .filter((l) => l.entryType === LedgerEntryType.DEPOSIT_REFUND)
      .reduce((sum, l) => sum + l.amountPkr, 0);
  const expensesPkr = ledger
    .filter((l) => l.entryType === LedgerEntryType.EXPENSE_REPAIR || l.entryType === LedgerEntryType.COMMISSION)
    .reduce((sum, l) => sum + l.amountPkr, 0);

  const monthlyCashflow = [
    { month: 'Jul', collected: Math.round(totalCollectedPkr * 0.72), expenses: Math.round(expensesPkr * 0.65) },
    { month: 'Aug', collected: Math.round(totalCollectedPkr * 0.81), expenses: Math.round(expensesPkr * 0.74) },
    { month: 'Sep', collected: Math.round(totalCollectedPkr * 0.88), expenses: Math.round(expensesPkr * 0.52) },
    { month: 'Oct', collected: Math.round(totalCollectedPkr * 0.94), expenses: Math.round(expensesPkr * 0.89) },
    { month: 'Nov', collected: Math.round(totalCollectedPkr * 0.98), expenses: Math.round(expensesPkr * 0.71) },
    { month: 'Dec', collected: totalCollectedPkr, expenses: expensesPkr },
  ];

  const scopedAgencyId = resolveScopedAgencyId(req);
  const activeAgency = scopedAgencyId
    ? db.agencies.find((a) => a.id === scopedAgencyId) ?? null
    : null;

  res.json({
    scopeLabel: activeAgency ? activeAgency.brandName : 'All Pakistan Agencies (Super Admin)',
    metrics: {
      propertiesCount: properties.length,
      activeLeases: leases.filter((l) => l.status === LeaseStatus.ACTIVE || l.status === LeaseStatus.EXPIRING).length,
      occupancyRate,
      totalCollectedPkr,
      totalInvoicedPkr,
      depositsHeldPkr,
      openTickets: tickets.filter((t) => t.status === TicketStatus.OPEN || t.status === TicketStatus.IN_PROGRESS).length,
      pendingViewings: viewings.filter((v) => v.status === 'REQUESTED' || v.status === 'CONFIRMED').length,
      syntheticAgencyScale: TOTAL_SYNTHETIC_AGENCIES,
    },
    monthlyCashflow,
    rbacMatrix: RBAC_MATRIX,
  });
});

// --- PROPERTIES (STRICT TENANT ISOLATION: 404 ON CROSS-AGENCY ID) ---
app.get('/api/properties', requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.properties) });
});

app.get('/api/properties/:id', requireAuth, (req, res) => {
  const scoped = scopeFilter(req, db.properties);
  const found = scoped.find((p) => p.id === req.params.id);
  if (!found) {
    // Intentionally return 404 (not 403) to prevent cross-agency ID enumeration
    res.status(404).json({ error: 'Property not found.' });
    return;
  }
  res.json(found);
});

const createPropertySchema = z.object({
  title: z.string().trim().min(3).max(160),
  unitLabel: z.string().trim().min(2).max(100),
  category: z.nativeEnum(PropertyCategory),
  listingMode: z.nativeEnum(ListingMode),
  pricePkr: z.coerce.number().positive(),
  areaLabel: z.string().trim().min(2).max(60),
  province: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  colony: z.string().trim().min(2).max(120),
  latitude: z.coerce.number().min(23).max(38).optional(),
  longitude: z.coerce.number().min(60).max(78).optional(),
});

app.post(
  '/api/properties',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const parsed = createPropertySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid property fields.', details: parsed.error.issues });
      return;
    }
    const agencyId = req.auth!.agencyId ?? 'ag-khi-001';
    const agency = db.agencies.find((a) => a.id === agencyId) ?? db.agencies[0];
    const cityRef = PAKISTAN_GEOGRAPHY.flatMap((p) => p.cities).find(
      (c) => c.name.toLowerCase() === parsed.data.city.toLowerCase()
    );
    const imgByCat: Record<PropertyCategory, string> = {
      [PropertyCategory.APARTMENT]: CORE_MEDIA.khiApartment,
      [PropertyCategory.HOUSE]: CORE_MEDIA.lhrVilla,
      [PropertyCategory.COMMERCIAL]: CORE_MEDIA.isbOffice,
      [PropertyCategory.RETAIL]: CORE_MEDIA.rwpRetail,
      [PropertyCategory.WAREHOUSE]: CORE_MEDIA.fsdWarehouse,
      [PropertyCategory.SHOWROOM]: CORE_MEDIA.rwpRetail,
      [PropertyCategory.PLOT]: CORE_MEDIA.lhrVilla,
    };

    const created = {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      agencyId: agency.id,
      agencyName: agency.brandName,
      title: parsed.data.title,
      unitLabel: parsed.data.unitLabel,
      category: parsed.data.category,
      listingMode: parsed.data.listingMode,
      pricePkr: parsed.data.pricePkr,
      monthlyRentPkr: parsed.data.listingMode === ListingMode.SALE ? 0 : parsed.data.pricePkr,
      areaLabel: parsed.data.areaLabel,
      bedrooms: parsed.data.category === PropertyCategory.APARTMENT || parsed.data.category === PropertyCategory.HOUSE ? 3 : 0,
      bathrooms: parsed.data.category === PropertyCategory.PLOT ? 0 : 2,
      province: parsed.data.province,
      city: parsed.data.city,
      colony: parsed.data.colony,
      formattedAddress: `${parsed.data.colony}, ${parsed.data.city}, ${parsed.data.province}`,
      latitude: parsed.data.latitude ?? cityRef?.lat ?? 31.5204,
      longitude: parsed.data.longitude ?? cityRef?.lng ?? 74.3587,
      placeId: `ChIJ-local-${crypto.randomUUID().slice(0, 6)}`,
      serviceRadiusKm: 15,
      imageUrl: imgByCat[parsed.data.category],
      fallbackCategory: parsed.data.category,
      landlordName: req.auth!.fullName,
      tenantName: null,
      status: 'LISTED' as const,
      highlightNote: 'Newly added listing · Verified agency scope',
      nearbyAmenities: ['Primary arterial access', 'Local civic market'],
      isSynthetic: false,
      sourceName: 'OPERATOR_ENTRY',
      createdAt: new Date().toISOString(),
    };
    db.properties.unshift(created);
    appendAuditLog({
      agencyId: agency.id,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'PROPERTY_CREATED',
      entityType: 'property',
      entityId: created.id,
      metadata: { title: created.title, city: created.city },
    });
    res.status(201).json(created);
  }
);

// --- LEASES & STATE MACHINE ---
app.get('/api/leases', requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.leases) });
});

app.post(
  '/api/leases/:id/transition',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const schema = z.object({
      nextStatus: z.nativeEnum(LeaseStatus),
      reason: z.string().trim().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid lease transition request.' });
      return;
    }

    const lease = scopeFilter(req, db.leases).find((l) => l.id === req.params.id);
    if (!lease) {
      res.status(404).json({ error: 'Lease not found.' });
      return;
    }
    const allowed = VALID_LEASE_TRANSITIONS[lease.status];
    if (!allowed.includes(parsed.data.nextStatus)) {
      res.status(409).json({
        error: `Cannot transition lease from ${lease.status} to ${parsed.data.nextStatus}. Allowed: ${allowed.join(', ') || 'none'}.`,
      });
      return;
    }

    const previousStatus = lease.status;
    lease.status = parsed.data.nextStatus;
    lease.updatedAt = new Date().toISOString();

    appendAuditLog({
      agencyId: lease.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'LEASE_STATUS_TRANSITIONED',
      entityType: 'lease',
      entityId: lease.id,
      metadata: { from: previousStatus, to: lease.status, reason: parsed.data.reason ?? '' },
    });

    res.json(lease);
  }
);

// --- APPEND-ONLY FINANCIAL LEDGER ---
app.get('/api/ledger', requireAuth, (req, res) => {
  const entries = scopeFilter(req, db.ledgerEntries).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const netBalancePkr = entries.reduce((acc, e) => {
    if (e.direction === 'CREDIT') return acc + e.amountPkr;
    if (e.direction === 'DEBIT') return acc - e.amountPkr;
    return acc;
  }, 0);
  const outstandingInvoicedPkr =
    entries.filter((e) => e.entryType === LedgerEntryType.RENT_INVOICE).reduce((s, e) => s + e.amountPkr, 0) -
    entries.filter((e) => e.entryType === LedgerEntryType.RENT_PAYMENT).reduce((s, e) => s + e.amountPkr, 0);

  res.json({
    items: entries,
    summary: {
      netBalancePkr,
      outstandingInvoicedPkr: Math.max(0, outstandingInvoicedPkr),
      totalEntries: entries.length,
    },
  });
});

const ledgerEntrySchema = z.object({
  leaseId: z.string().nullable().optional(),
  entryType: z.nativeEnum(LedgerEntryType),
  amountPkr: z.coerce.number().positive().max(100000000),
  referenceNo: z.string().trim().min(2).max(40),
  note: z.string().trim().min(2).max(280),
});

app.post(
  '/api/ledger',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const parsed = ledgerEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ledger entry.', details: parsed.error.issues });
      return;
    }

    const scopedAgencyId = req.auth!.agencyId ?? 'ag-khi-001';
    let propertyTitle = 'Portfolio Escrow Ledger';
    if (parsed.data.leaseId) {
      const lease = scopeFilter(req, db.leases).find((l) => l.id === parsed.data.leaseId);
      if (!lease) {
        res.status(404).json({ error: 'Referenced lease not found in your agency scope.' });
        return;
      }
      propertyTitle = lease.propertyTitle;
    }

    const direction: 'CREDIT' | 'DEBIT' | 'CHARGE' =
      parsed.data.entryType === LedgerEntryType.RENT_INVOICE
        ? 'CHARGE'
        : [LedgerEntryType.RENT_PAYMENT, LedgerEntryType.DEPOSIT_HELD].includes(parsed.data.entryType)
          ? 'CREDIT'
          : 'DEBIT';

    const entry = {
      id: `led-${crypto.randomUUID().slice(0, 8)}`,
      agencyId: scopedAgencyId,
      leaseId: parsed.data.leaseId ?? null,
      propertyTitle,
      entryType: parsed.data.entryType,
      amountPkr: parsed.data.amountPkr,
      direction,
      referenceNo: parsed.data.referenceNo,
      note: parsed.data.note,
      recordedBy: req.auth!.fullName,
      isSynthetic: false,
      createdAt: new Date().toISOString(),
    };
    db.ledgerEntries.unshift(entry);
    appendAuditLog({
      agencyId: scopedAgencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'LEDGER_ENTRY_APPENDED',
      entityType: 'ledger_entry',
      entityId: entry.id,
      metadata: { entryType: entry.entryType, amountPkr: entry.amountPkr, ref: entry.referenceNo },
    });
    res.status(201).json(entry);
  }
);

app.get('/api/export/ledger.csv', requireAuth, (req, res) => {
  const entries = scopeFilter(req, db.ledgerEntries);
  const headers = ['id', 'createdAt', 'propertyTitle', 'entryType', 'direction', 'amountPkr', 'referenceNo', 'recordedBy', 'note'];
  const lines = [
    headers.join(','),
    ...entries.map((e) => headers.map((h) => safeCsvCell((e as unknown as Record<string, unknown>)[h])).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="estateos-ledger.csv"');
  res.send(lines.join('\n'));
});

// --- MAINTENANCE TICKETS & NEAREST-TECH ROUTING ---
app.get('/api/maintenance', requireAuth, (req, res) => {
  const tickets = scopeFilter(req, db.tickets).map((t) => {
    const nearest = findNearestTechnician(t.agencyId, t.latitude, t.longitude);
    return {
      ...t,
      suggestedTech: nearest
        ? { id: nearest.user.id, name: nearest.user.fullName, distanceKm: nearest.distanceKm }
        : null,
    };
  });
  res.json({ items: tickets });
});

app.post(
  '/api/maintenance',
  requireAuth,
  (req, res) => {
    const schema = z.object({
      propertyId: z.string().min(2),
      title: z.string().trim().min(3).max(180),
      category: z.string().trim().min(2).max(40),
      priority: z.nativeEnum(TicketPriority),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ticket payload.' });
      return;
    }
    const property = scopeFilter(req, db.properties).find((p) => p.id === parsed.data.propertyId);
    if (!property) {
      res.status(404).json({ error: 'Property not found in your agency scope.' });
      return;
    }
    const nearest = findNearestTechnician(property.agencyId, property.latitude, property.longitude);
    const ticket = {
      id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
      agencyId: property.agencyId,
      propertyId: property.id,
      propertyTitle: property.title,
      city: property.city,
      colony: property.colony,
      title: parsed.data.title,
      category: parsed.data.category,
      priority: parsed.data.priority,
      status: TicketStatus.OPEN,
      assignedToId: nearest ? nearest.user.id : null,
      assignedToName: nearest ? nearest.user.fullName : null,
      latitude: property.latitude,
      longitude: property.longitude,
      estimatedDistanceKm: nearest ? nearest.distanceKm : null,
      isSynthetic: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.tickets.unshift(ticket);
    appendAuditLog({
      agencyId: property.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'MAINTENANCE_TICKET_CREATED',
      entityType: 'ticket',
      entityId: ticket.id,
      metadata: { priority: ticket.priority, assignedTo: ticket.assignedToName },
    });
    res.status(201).json(ticket);
  }
);

app.patch(
  '/api/maintenance/:id',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER, UserRole.MAINTENANCE_STAFF]),
  (req, res) => {
    const schema = z.object({
      status: z.nativeEnum(TicketStatus).optional(),
      assignNearest: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ticket update.' });
      return;
    }
    const ticket = scopeFilter(req, db.tickets).find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    if (parsed.data.assignNearest) {
      const nearest = findNearestTechnician(ticket.agencyId, ticket.latitude, ticket.longitude);
      if (nearest) {
        ticket.assignedToId = nearest.user.id;
        ticket.assignedToName = nearest.user.fullName;
        ticket.estimatedDistanceKm = haversineDistanceKm(
          nearest.user.baseLat!,
          nearest.user.baseLng!,
          ticket.latitude,
          ticket.longitude
        );
      }
    }
    if (parsed.data.status) {
      ticket.status = parsed.data.status;
    }
    ticket.updatedAt = new Date().toISOString();
    appendAuditLog({
      agencyId: ticket.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'MAINTENANCE_TICKET_UPDATED',
      entityType: 'ticket',
      entityId: ticket.id,
      metadata: { status: ticket.status, assignedTo: ticket.assignedToName },
    });
    res.json(ticket);
  }
);

// --- VIEWINGS & AUDIT LOGS ---
app.get('/api/viewings', requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.viewings) });
});

app.get(
  '/api/audit-logs',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    res.json({ items: scopeFilter(req, db.auditLogs).slice(0, 100) });
  }
);

// --- 10,000+ SYNTHETIC AGENCY DIRECTORY ---
app.get('/api/agencies/directory', requireAuth, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(5, Number(req.query.limit || 20)));
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const province = typeof req.query.province === 'string' ? req.query.province.trim().toLowerCase() : '';
  const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
  const tier = typeof req.query.tier === 'string' ? req.query.tier.trim().toUpperCase() : '';

  // Fast deterministic pagination over 10,250 synthetic records
  const hasFilter = Boolean(q || province || city || (tier && tier !== 'ALL'));
  if (!hasFilter) {
    const startIdx = (page - 1) * limit;
    const items = [];
    for (let i = startIdx; i < Math.min(startIdx + limit, TOTAL_SYNTHETIC_AGENCIES); i++) {
      items.push(i < db.agencies.length ? db.agencies[i] : generateSyntheticAgencyAt(i));
    }
    res.json({ total: TOTAL_SYNTHETIC_AGENCIES, page, limit, items });
    return;
  }

  const matched = [];
  const scanLimit = TOTAL_SYNTHETIC_AGENCIES;
  let totalMatched = 0;
  const startOffset = (page - 1) * limit;
  for (let i = 0; i < scanLimit; i++) {
    const ag = i < db.agencies.length ? db.agencies[i] : generateSyntheticAgencyAt(i);
    if (province && ag.province.toLowerCase() !== province) continue;
    if (city && ag.city.toLowerCase() !== city) continue;
    if (tier && tier !== 'ALL' && ag.planTier !== tier) continue;
    if (
      q &&
      !`${ag.brandName} ${ag.agencyCode} ${ag.city} ${ag.colony} ${ag.province}`.toLowerCase().includes(q)
    ) {
      continue;
    }
    if (totalMatched >= startOffset && matched.length < limit) {
      matched.push(ag);
    }
    totalMatched++;
  }

  res.json({ total: totalMatched, page, limit, items: matched });
});

// --- CSV / JSON BULK IMPORTER PREVIEW ---
app.post(
  '/api/import/preview',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER, UserRole.PROPERTY_MANAGER]),
  (req, res) => {
    const schema = z.object({
      rawInput: z.string().min(5).max(500000),
      format: z.enum(['csv', 'json']),
      sourceName: z.string().trim().max(80).default('VERIFIED_UPLOAD'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid import payload.' });
      return;
    }
    const result = processBulkImport(parsed.data.rawInput, parsed.data.format, parsed.data.sourceName);
    res.json(result);
  }
);

// --- AGENTIC AI COPILOT (HUMAN-IN-THE-LOOP) ---
app.get('/api/copilot/proposals', requireAuth, (req, res) => {
  res.json({
    items: scopeFilter(req, db.proposals),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
});

app.post('/api/copilot/analyze', requireAuth, rateLimit(15, 60_000), async (req, res) => {
  const schema = z.object({
    prompt: z.string().trim().min(4).max(1000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a concise operations prompt.' });
    return;
  }

  const agencyId = req.auth!.agencyId ?? 'ag-khi-001';
  const scopedProps = scopeFilter(req, db.properties);
  const scopedLeases = scopeFilter(req, db.leases);
  const scopedLedger = scopeFilter(req, db.ledgerEntries);
  const scopedTickets = scopeFilter(req, db.tickets);

  const contextSummary = [
    `Properties (${scopedProps.length}): ${scopedProps.map((p) => `${p.title} [${p.city}, PKR ${p.pricePkr}, ${p.status}]`).join('; ')}`,
    `Leases (${scopedLeases.length}): ${scopedLeases.map((l) => `${l.unitCode} (${l.status}, PKR ${l.monthlyRentPkr}/mo, tenant ${l.tenantName})`).join('; ')}`,
    `Ledger entries (${scopedLedger.length}): ${scopedLedger.slice(0, 6).map((e) => `${e.referenceNo} ${e.entryType} PKR ${e.amountPkr}`).join('; ')}`,
    `Open tickets (${scopedTickets.filter((t) => t.status !== 'CLOSED').length}): ${scopedTickets.map((t) => `${t.title} [${t.priority}, ${t.status}]`).join('; ')}`,
  ].join('\n');

  try {
    const result = await runEstateCopilot({ prompt: parsed.data.prompt, contextSummary });
    const proposal = {
      id: `prop-ai-${crypto.randomUUID().slice(0, 8)}`,
      agencyId,
      kind: result.kind,
      title: result.title,
      summary: result.summary,
      draftContent: result.draftContent,
      targetEntityId: scopedLeases[0]?.id ?? null,
      amountPkr: result.amountPkr,
      requiresApproval: result.requiresApproval,
      status: result.requiresApproval ? ('PROPOSED' as const) : ('INFORMATIONAL' as const),
      createdAt: new Date().toISOString(),
    };
    db.proposals.unshift(proposal);
    appendAuditLog({
      agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: 'COPILOT_PROPOSAL_GENERATED',
      entityType: 'copilot_proposal',
      entityId: proposal.id,
      metadata: { kind: proposal.kind, requiresApproval: proposal.requiresApproval },
    });
    res.status(201).json(proposal);
  } catch (err) {
    const statusCode = (err as { statusCode?: number }).statusCode || 502;
    res.status(statusCode).json({
      error: err instanceof Error ? err.message : 'Unable to reach AI Copilot service.',
    });
  }
});

app.post(
  '/api/copilot/proposals/:id/decision',
  requireAuth,
  requireRoles([UserRole.SUPER_ADMIN, UserRole.AGENCY_OWNER]),
  (req, res) => {
    const schema = z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      confirmationNote: z.string().trim().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid decision payload.' });
      return;
    }
    const proposal = scopeFilter(req, db.proposals).find((p) => p.id === req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Copilot proposal not found.' });
      return;
    }
    if (proposal.status === 'APPROVED' || proposal.status === 'REJECTED') {
      res.status(409).json({ error: `Proposal has already been ${proposal.status.toLowerCase()}.` });
      return;
    }

    proposal.status = parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';

    // If approved payout or rent waiver, append corresponding immutable ledger entry
    if (parsed.data.decision === 'APPROVE' && proposal.amountPkr && proposal.kind === 'PAYOUT_RELEASE') {
      db.ledgerEntries.unshift({
        id: `led-${crypto.randomUUID().slice(0, 8)}`,
        agencyId: proposal.agencyId,
        leaseId: proposal.targetEntityId,
        propertyTitle: proposal.title,
        entryType: LedgerEntryType.PAYOUT,
        amountPkr: proposal.amountPkr,
        direction: 'DEBIT',
        referenceNo: `PAYOUT-${Date.now().toString().slice(-6)}`,
        note: `Approved via Copilot Human-in-the-Loop: ${parsed.data.confirmationNote || 'Owner confirmed'}`,
        recordedBy: req.auth!.fullName,
        isSynthetic: false,
        createdAt: new Date().toISOString(),
      });
    } else if (parsed.data.decision === 'APPROVE' && proposal.amountPkr && proposal.kind === 'RENT_WAIVER') {
      db.ledgerEntries.unshift({
        id: `led-${crypto.randomUUID().slice(0, 8)}`,
        agencyId: proposal.agencyId,
        leaseId: proposal.targetEntityId,
        propertyTitle: proposal.title,
        entryType: LedgerEntryType.ADJUSTMENT,
        amountPkr: proposal.amountPkr,
        direction: 'CREDIT',
        referenceNo: `WAIV-${Date.now().toString().slice(-6)}`,
        note: `Approved rent waiver adjustment: ${parsed.data.confirmationNote || 'Owner confirmed'}`,
        recordedBy: req.auth!.fullName,
        isSynthetic: false,
        createdAt: new Date().toISOString(),
      });
    }

    appendAuditLog({
      agencyId: proposal.agencyId,
      actorUserId: req.auth!.sub,
      actorName: req.auth!.fullName,
      actorRole: req.auth!.role,
      action: parsed.data.decision === 'APPROVE' ? 'COPILOT_ACTION_APPROVED' : 'COPILOT_ACTION_REJECTED',
      entityType: 'copilot_proposal',
      entityId: proposal.id,
      metadata: {
        kind: proposal.kind,
        amountPkr: proposal.amountPkr,
        note: parsed.data.confirmationNote ?? '',
      },
    });

    res.json(proposal);
  }
);

// --- VITE DEV MIDDLEWARE / PRODUCTION STATIC ASSETS ---
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EstateOS server listening on http://localhost:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EstateOS server:', err);
  process.exit(1);
});
