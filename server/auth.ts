import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { ActiveSessionRecord, UserRole } from './types';

// Keep signing secret exclusively in server memory / process.env (never hardcoded literal secrets)
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

const TOKEN_TTL_SECONDS = 60 * 60 * 2; // 2 hours short-lived token

export interface SessionClaims {
  sub: string;
  email: string;
  fullName: string;
  role: UserRole;
  agencyId: string | null;
  iat: number;
  exp: number;
  jti: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: SessionClaims;
      authSource?: 'bearer' | 'cookie';
    }
  }
}

const revokedTokenIds = new Set<string>();
const activeSessions = new Map<string, ActiveSessionRecord>();

type UserStatusResolver = (userId: string) => {
  isActive: boolean;
  role: UserRole;
  agencyId: string | null;
  fullName: string;
} | null;

let userStatusResolver: UserStatusResolver | null = null;

export function setUserStatusResolver(resolver: UserStatusResolver): void {
  userStatusResolver = resolver;
}

export function maskIp(rawIp: string | undefined | null): string {
  if (!rawIp) return '0.0.0.x';
  const cleaned = rawIp.split(',')[0].trim().replace(/^::ffff:/i, '');
  if (cleaned === '::1' || cleaned === '127.0.0.1') return '127.0.0.x';
  if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
    }
  }
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':');
    return `${parts.slice(0, 3).join(':')}:xxxx`;
  }
  return 'masked';
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const pad = (4 - (input.length % 4)) % 4;
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(pad);
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

export function signSessionToken(
  payload: Omit<SessionClaims, 'iat' | 'exp' | 'jti'>,
  ttlSeconds: number = TOKEN_TTL_SECONDS,
  meta?: { userAgent?: string; ip?: string }
): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: SessionClaims = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
    jti: crypto.randomUUID(),
  };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(claims));
  const signature = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest();

  registerSession(claims, meta);

  return `${header}.${body}.${base64UrlEncode(signature)}`;
}

export function registerSession(
  claims: SessionClaims,
  meta?: { userAgent?: string; ip?: string }
): ActiveSessionRecord {
  const record: ActiveSessionRecord = {
    jti: claims.jti,
    userId: claims.sub,
    email: claims.email,
    fullName: claims.fullName,
    role: claims.role,
    agencyId: claims.agencyId,
    userAgent: (meta?.userAgent || 'EstateOS Client').slice(0, 140),
    ipMasked: maskIp(meta?.ip),
    createdAt: new Date(claims.iat * 1000).toISOString(),
    expiresAt: new Date(claims.exp * 1000).toISOString(),
    revokedAt: null,
  };
  activeSessions.set(claims.jti, record);
  return record;
}

export function listActiveSessions(): ActiveSessionRecord[] {
  const nowMs = Date.now();
  return Array.from(activeSessions.values())
    .filter((s) => new Date(s.expiresAt).getTime() > nowMs)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function verifySessionToken(token: string): SessionClaims | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, bodyB64, sigB64] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', getJwtSecret()).update(`${headerB64}.${bodyB64}`).digest()
    );
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(base64UrlDecode(bodyB64)) as SessionClaims;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    if (revokedTokenIds.has(decoded.jti)) return null;
    const tracked = activeSessions.get(decoded.jti);
    if (tracked?.revokedAt) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function revokeToken(jti: string): boolean {
  revokedTokenIds.add(jti);
  const tracked = activeSessions.get(jti);
  if (tracked) {
    tracked.revokedAt = new Date().toISOString();
    return true;
  }
  return false;
}

export function revokeSessionByJti(jti: string): ActiveSessionRecord | null {
  revokedTokenIds.add(jti);
  const tracked = activeSessions.get(jti);
  if (!tracked) return null;
  tracked.revokedAt = new Date().toISOString();
  return tracked;
}

export function revokeAllUserSessions(userId: string): number {
  let count = 0;
  const nowIso = new Date().toISOString();
  for (const session of activeSessions.values()) {
    if (session.userId === userId && !session.revokedAt) {
      session.revokedAt = nowIso;
      revokedTokenIds.add(session.jti);
      count++;
    }
  }
  return count;
}

export function extractToken(req: Request): { token: string; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookieToken = req.cookies?.estateos_session;
  if (typeof cookieToken === 'string' && cookieToken.length > 10) {
    return { token: cookieToken, source: 'cookie' };
  }
  return null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const found = extractToken(req);
  if (!found) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const claims = verifySessionToken(found.token);
  if (!claims) {
    res.status(401).json({ error: 'Session expired or revoked. Please sign in again.' });
    return;
  }
  // Enforce live user status, role, and agency scope against store
  if (userStatusResolver) {
    const current = userStatusResolver(claims.sub);
    if (!current || !current.isActive) {
      revokeToken(claims.jti);
      res.status(401).json({ error: 'Account is inactive or unavailable. Please sign in again.' });
      return;
    }
    claims.role = current.role;
    claims.agencyId = current.agencyId;
    claims.fullName = current.fullName;
  }
  // CSRF safeguard strictly when cookie-authenticated mutations are used
  if (found.source === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const forwardedHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
    const hasCustomHeader = req.headers['x-requested-with'] === 'EstateOS';
    if (!hasCustomHeader && origin) {
      try {
        const originHost = new URL(origin).host;
        if (forwardedHost && originHost !== forwardedHost) {
          res.status(403).json({ error: 'Origin verification failed.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    }
  }
  req.auth = claims;
  req.authSource = found.source;
  next();
}

export function requireRoles(allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.auth.role)) {
      res.status(403).json({
        error: `Role ${req.auth.role} is not permitted to perform this action.`,
      });
      return;
    }
    next();
  };
}

/**
 * Resolves the authoritative tenant scope strictly from verified session claims.
 * Never trusts agency_id passed via body or query string for tenant users.
 */
export function resolveScopedAgencyId(req: Request): string | null {
  if (!req.auth) return null;
  if (req.auth.role === UserRole.SUPER_ADMIN) {
    // Super Admin may explicitly inspect a specific agency via header/query, or null for platform-wide
    const requested = req.headers['x-inspect-agency-id'];
    return typeof requested === 'string' && requested.trim() ? requested.trim() : null;
  }
  return req.auth.agencyId;
}

export const RBAC_MATRIX: Array<{
  permission: string;
  roles: Record<UserRole, boolean>;
}> = [
  {
    permission: 'View Cross-Agency Directory (10k+)',
    roles: {
      [UserRole.SUPER_ADMIN]: true,
      [UserRole.AGENCY_OWNER]: true,
      [UserRole.PROPERTY_MANAGER]: true,
      [UserRole.LANDLORD]: false,
      [UserRole.TENANT]: false,
      [UserRole.MAINTENANCE_STAFF]: false,
      [UserRole.CUSTOMER]: false,
    },
  },
  {
    permission: 'Create / Edit Properties & Units',
    roles: {
      [UserRole.SUPER_ADMIN]: true,
      [UserRole.AGENCY_OWNER]: true,
      [UserRole.PROPERTY_MANAGER]: true,
      [UserRole.LANDLORD]: false,
      [UserRole.TENANT]: false,
      [UserRole.MAINTENANCE_STAFF]: false,
      [UserRole.CUSTOMER]: false,
    },
  },
  {
    permission: 'Transition Lease State Machine',
    roles: {
      [UserRole.SUPER_ADMIN]: true,
      [UserRole.AGENCY_OWNER]: true,
      [UserRole.PROPERTY_MANAGER]: true,
      [UserRole.LANDLORD]: false,
      [UserRole.TENANT]: false,
      [UserRole.MAINTENANCE_STAFF]: false,
      [UserRole.CUSTOMER]: false,
    },
  },
  {
    permission: 'Append Ledger Entries (Invoices / Payments / Payouts)',
    roles: {
      [UserRole.SUPER_ADMIN]: true,
      [UserRole.AGENCY_OWNER]: true,
      [UserRole.PROPERTY_MANAGER]: true,
      [UserRole.LANDLORD]: false,
      [UserRole.TENANT]: false,
      [UserRole.MAINTENANCE_STAFF]: false,
      [UserRole.CUSTOMER]: false,
    },
  },
  {
    permission: 'Approve Sensitive AI Copilot Actions',
    roles: {
      [UserRole.SUPER_ADMIN]: true,
      [UserRole.AGENCY_OWNER]: true,
      [UserRole.PROPERTY_MANAGER]: false,
      [UserRole.LANDLORD]: false,
      [UserRole.TENANT]: false,
      [UserRole.MAINTENANCE_STAFF]: false,
      [UserRole.CUSTOMER]: false,
    },
  },
  {
    permission: 'Dispatch / Update Maintenance Tickets',
    roles: {
      [UserRole.SUPER_ADMIN]: true,
      [UserRole.AGENCY_OWNER]: true,
      [UserRole.PROPERTY_MANAGER]: true,
      [UserRole.LANDLORD]: false,
      [UserRole.TENANT]: false,
      [UserRole.MAINTENANCE_STAFF]: true,
      [UserRole.CUSTOMER]: false,
    },
  },
  {
    permission: 'View Tenant Invoices & Submit Ticket',
    roles: {
      [UserRole.SUPER_ADMIN]: true,
      [UserRole.AGENCY_OWNER]: true,
      [UserRole.PROPERTY_MANAGER]: true,
      [UserRole.LANDLORD]: true,
      [UserRole.TENANT]: true,
      [UserRole.MAINTENANCE_STAFF]: false,
      [UserRole.CUSTOMER]: false,
    },
  },
  {
    permission: 'View Immutable Audit Trail',
    roles: {
      [UserRole.SUPER_ADMIN]: true,
      [UserRole.AGENCY_OWNER]: true,
      [UserRole.PROPERTY_MANAGER]: true,
      [UserRole.LANDLORD]: false,
      [UserRole.TENANT]: false,
      [UserRole.MAINTENANCE_STAFF]: false,
      [UserRole.CUSTOMER]: false,
    },
  },
];
