// server.ts
import "dotenv/config";
import crypto3 from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { z as z2 } from "zod";

// server/auth.ts
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

// server/types.ts
var UserRole = /* @__PURE__ */ ((UserRole2) => {
  UserRole2["SUPER_ADMIN"] = "SUPER_ADMIN";
  UserRole2["AGENCY_OWNER"] = "AGENCY_OWNER";
  UserRole2["PROPERTY_MANAGER"] = "PROPERTY_MANAGER";
  UserRole2["LANDLORD"] = "LANDLORD";
  UserRole2["TENANT"] = "TENANT";
  UserRole2["MAINTENANCE_STAFF"] = "MAINTENANCE_STAFF";
  UserRole2["CUSTOMER"] = "CUSTOMER";
  return UserRole2;
})(UserRole || {});
var LeaseStatus = /* @__PURE__ */ ((LeaseStatus2) => {
  LeaseStatus2["DRAFT"] = "DRAFT";
  LeaseStatus2["ACTIVE"] = "ACTIVE";
  LeaseStatus2["EXPIRING"] = "EXPIRING";
  LeaseStatus2["TERMINATED"] = "TERMINATED";
  return LeaseStatus2;
})(LeaseStatus || {});
var LedgerEntryType = /* @__PURE__ */ ((LedgerEntryType2) => {
  LedgerEntryType2["RENT_INVOICE"] = "RENT_INVOICE";
  LedgerEntryType2["RENT_PAYMENT"] = "RENT_PAYMENT";
  LedgerEntryType2["DEPOSIT_HELD"] = "DEPOSIT_HELD";
  LedgerEntryType2["DEPOSIT_REFUND"] = "DEPOSIT_REFUND";
  LedgerEntryType2["EXPENSE_REPAIR"] = "EXPENSE_REPAIR";
  LedgerEntryType2["COMMISSION"] = "COMMISSION";
  LedgerEntryType2["PAYOUT"] = "PAYOUT";
  LedgerEntryType2["ADJUSTMENT"] = "ADJUSTMENT";
  return LedgerEntryType2;
})(LedgerEntryType || {});
var PropertyCategory = /* @__PURE__ */ ((PropertyCategory2) => {
  PropertyCategory2["APARTMENT"] = "APARTMENT";
  PropertyCategory2["HOUSE"] = "HOUSE";
  PropertyCategory2["COMMERCIAL"] = "COMMERCIAL";
  PropertyCategory2["RETAIL"] = "RETAIL";
  PropertyCategory2["PLOT"] = "PLOT";
  PropertyCategory2["WAREHOUSE"] = "WAREHOUSE";
  PropertyCategory2["SHOWROOM"] = "SHOWROOM";
  return PropertyCategory2;
})(PropertyCategory || {});
var ListingMode = /* @__PURE__ */ ((ListingMode2) => {
  ListingMode2["RENT"] = "RENT";
  ListingMode2["SALE"] = "SALE";
  ListingMode2["BOTH"] = "BOTH";
  return ListingMode2;
})(ListingMode || {});
var TicketPriority = /* @__PURE__ */ ((TicketPriority2) => {
  TicketPriority2["LOW"] = "LOW";
  TicketPriority2["MEDIUM"] = "MEDIUM";
  TicketPriority2["HIGH"] = "HIGH";
  TicketPriority2["URGENT"] = "URGENT";
  return TicketPriority2;
})(TicketPriority || {});
var TicketStatus = /* @__PURE__ */ ((TicketStatus2) => {
  TicketStatus2["OPEN"] = "OPEN";
  TicketStatus2["IN_PROGRESS"] = "IN_PROGRESS";
  TicketStatus2["RESOLVED"] = "RESOLVED";
  TicketStatus2["CLOSED"] = "CLOSED";
  return TicketStatus2;
})(TicketStatus || {});

// server/auth.ts
var EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");
function getJwtSecret() {
  const configured = process.env.JWT_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}
var TOKEN_TTL_SECONDS = 60 * 60 * 2;
var revokedTokenIds = /* @__PURE__ */ new Set();
var activeSessions = /* @__PURE__ */ new Map();
var userStatusResolver = null;
function setUserStatusResolver(resolver) {
  userStatusResolver = resolver;
}
function maskIp(rawIp) {
  if (!rawIp) return "0.0.0.x";
  const cleaned = rawIp.split(",")[0].trim().replace(/^::ffff:/i, "");
  if (cleaned === "::1" || cleaned === "127.0.0.1") return "127.0.0.x";
  if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
    }
  }
  if (cleaned.includes(":")) {
    const parts = cleaned.split(":");
    return `${parts.slice(0, 3).join(":")}:xxxx`;
  }
  return "masked";
}
function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function base64UrlDecode(input) {
  const pad = (4 - input.length % 4) % 4;
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(pad);
  return Buffer.from(normalized, "base64").toString("utf8");
}
function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}
function verifyPassword(plain, hash) {
  return bcrypt.compareSync(plain, hash);
}
function signSessionToken(payload, ttlSeconds = TOKEN_TTL_SECONDS, meta) {
  const now = Math.floor(Date.now() / 1e3);
  const claims = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
    jti: crypto.randomUUID()
  };
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(claims));
  const signature = crypto.createHmac("sha256", getJwtSecret()).update(`${header}.${body}`).digest();
  registerSession(claims, meta);
  return `${header}.${body}.${base64UrlEncode(signature)}`;
}
function registerSession(claims, meta) {
  const record = {
    jti: claims.jti,
    userId: claims.sub,
    email: claims.email,
    fullName: claims.fullName,
    role: claims.role,
    agencyId: claims.agencyId,
    userAgent: (meta?.userAgent || "EstateOS Client").slice(0, 140),
    ipMasked: maskIp(meta?.ip),
    createdAt: new Date(claims.iat * 1e3).toISOString(),
    expiresAt: new Date(claims.exp * 1e3).toISOString(),
    revokedAt: null
  };
  activeSessions.set(claims.jti, record);
  return record;
}
function listActiveSessions() {
  const nowMs = Date.now();
  return Array.from(activeSessions.values()).filter((s) => new Date(s.expiresAt).getTime() > nowMs).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
function verifySessionToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, bodyB64, sigB64] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac("sha256", getJwtSecret()).update(`${headerB64}.${bodyB64}`).digest()
    );
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(base64UrlDecode(bodyB64));
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1e3)) return null;
    if (revokedTokenIds.has(decoded.jti)) return null;
    const tracked = activeSessions.get(decoded.jti);
    if (tracked?.revokedAt) return null;
    return decoded;
  } catch {
    return null;
  }
}
function revokeToken(jti) {
  revokedTokenIds.add(jti);
  const tracked = activeSessions.get(jti);
  if (tracked) {
    tracked.revokedAt = (/* @__PURE__ */ new Date()).toISOString();
    return true;
  }
  return false;
}
function revokeSessionByJti(jti) {
  revokedTokenIds.add(jti);
  const tracked = activeSessions.get(jti);
  if (!tracked) return null;
  tracked.revokedAt = (/* @__PURE__ */ new Date()).toISOString();
  return tracked;
}
function revokeAllUserSessions(userId) {
  let count = 0;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  for (const session of activeSessions.values()) {
    if (session.userId === userId && !session.revokedAt) {
      session.revokedAt = nowIso;
      revokedTokenIds.add(session.jti);
      count++;
    }
  }
  return count;
}
function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: "bearer" };
  }
  const cookieToken = req.cookies?.estateos_session;
  if (typeof cookieToken === "string" && cookieToken.length > 10) {
    return { token: cookieToken, source: "cookie" };
  }
  return null;
}
function requireAuth(req, res, next) {
  const found = extractToken(req);
  if (!found) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }
  const claims = verifySessionToken(found.token);
  if (!claims) {
    res.status(401).json({ error: "Session expired or revoked. Please sign in again." });
    return;
  }
  if (userStatusResolver) {
    const current = userStatusResolver(claims.sub);
    if (!current || !current.isActive) {
      revokeToken(claims.jti);
      res.status(401).json({ error: "Account is inactive or unavailable. Please sign in again." });
      return;
    }
    claims.role = current.role;
    claims.agencyId = current.agencyId;
    claims.fullName = current.fullName;
  }
  if (found.source === "cookie" && ["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.headers.origin;
    const forwardedHost = req.headers["x-forwarded-host"] || req.headers.host || "";
    const hasCustomHeader = req.headers["x-requested-with"] === "EstateOS";
    if (!hasCustomHeader && origin) {
      try {
        const originHost = new URL(origin).host;
        if (forwardedHost && originHost !== forwardedHost) {
          res.status(403).json({ error: "Origin verification failed." });
          return;
        }
      } catch {
        res.status(403).json({ error: "Invalid request origin." });
        return;
      }
    }
  }
  req.auth = claims;
  req.authSource = found.source;
  next();
}
function requireRoles(allowed) {
  return (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    if (!allowed.includes(req.auth.role)) {
      res.status(403).json({
        error: `Role ${req.auth.role} is not permitted to perform this action.`
      });
      return;
    }
    next();
  };
}
function resolveScopedAgencyId(req) {
  if (!req.auth) return null;
  if (req.auth.role === "SUPER_ADMIN" /* SUPER_ADMIN */) {
    const requested = req.headers["x-inspect-agency-id"];
    return typeof requested === "string" && requested.trim() ? requested.trim() : null;
  }
  return req.auth.agencyId;
}
var RBAC_MATRIX = [
  {
    permission: "View Cross-Agency Directory (10k+)",
    roles: {
      ["SUPER_ADMIN" /* SUPER_ADMIN */]: true,
      ["AGENCY_OWNER" /* AGENCY_OWNER */]: true,
      ["PROPERTY_MANAGER" /* PROPERTY_MANAGER */]: true,
      ["LANDLORD" /* LANDLORD */]: false,
      ["TENANT" /* TENANT */]: false,
      ["MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]: false,
      ["CUSTOMER" /* CUSTOMER */]: false
    }
  },
  {
    permission: "Create / Edit Properties & Units",
    roles: {
      ["SUPER_ADMIN" /* SUPER_ADMIN */]: true,
      ["AGENCY_OWNER" /* AGENCY_OWNER */]: true,
      ["PROPERTY_MANAGER" /* PROPERTY_MANAGER */]: true,
      ["LANDLORD" /* LANDLORD */]: false,
      ["TENANT" /* TENANT */]: false,
      ["MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]: false,
      ["CUSTOMER" /* CUSTOMER */]: false
    }
  },
  {
    permission: "Transition Lease State Machine",
    roles: {
      ["SUPER_ADMIN" /* SUPER_ADMIN */]: true,
      ["AGENCY_OWNER" /* AGENCY_OWNER */]: true,
      ["PROPERTY_MANAGER" /* PROPERTY_MANAGER */]: true,
      ["LANDLORD" /* LANDLORD */]: false,
      ["TENANT" /* TENANT */]: false,
      ["MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]: false,
      ["CUSTOMER" /* CUSTOMER */]: false
    }
  },
  {
    permission: "Append Ledger Entries (Invoices / Payments / Payouts)",
    roles: {
      ["SUPER_ADMIN" /* SUPER_ADMIN */]: true,
      ["AGENCY_OWNER" /* AGENCY_OWNER */]: true,
      ["PROPERTY_MANAGER" /* PROPERTY_MANAGER */]: true,
      ["LANDLORD" /* LANDLORD */]: false,
      ["TENANT" /* TENANT */]: false,
      ["MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]: false,
      ["CUSTOMER" /* CUSTOMER */]: false
    }
  },
  {
    permission: "Approve Sensitive AI Copilot Actions",
    roles: {
      ["SUPER_ADMIN" /* SUPER_ADMIN */]: true,
      ["AGENCY_OWNER" /* AGENCY_OWNER */]: true,
      ["PROPERTY_MANAGER" /* PROPERTY_MANAGER */]: false,
      ["LANDLORD" /* LANDLORD */]: false,
      ["TENANT" /* TENANT */]: false,
      ["MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]: false,
      ["CUSTOMER" /* CUSTOMER */]: false
    }
  },
  {
    permission: "Dispatch / Update Maintenance Tickets",
    roles: {
      ["SUPER_ADMIN" /* SUPER_ADMIN */]: true,
      ["AGENCY_OWNER" /* AGENCY_OWNER */]: true,
      ["PROPERTY_MANAGER" /* PROPERTY_MANAGER */]: true,
      ["LANDLORD" /* LANDLORD */]: false,
      ["TENANT" /* TENANT */]: false,
      ["MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]: true,
      ["CUSTOMER" /* CUSTOMER */]: false
    }
  },
  {
    permission: "View Tenant Invoices & Submit Ticket",
    roles: {
      ["SUPER_ADMIN" /* SUPER_ADMIN */]: true,
      ["AGENCY_OWNER" /* AGENCY_OWNER */]: true,
      ["PROPERTY_MANAGER" /* PROPERTY_MANAGER */]: true,
      ["LANDLORD" /* LANDLORD */]: true,
      ["TENANT" /* TENANT */]: true,
      ["MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]: false,
      ["CUSTOMER" /* CUSTOMER */]: false
    }
  },
  {
    permission: "View Immutable Audit Trail",
    roles: {
      ["SUPER_ADMIN" /* SUPER_ADMIN */]: true,
      ["AGENCY_OWNER" /* AGENCY_OWNER */]: true,
      ["PROPERTY_MANAGER" /* PROPERTY_MANAGER */]: true,
      ["LANDLORD" /* LANDLORD */]: false,
      ["TENANT" /* TENANT */]: false,
      ["MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]: false,
      ["CUSTOMER" /* CUSTOMER */]: false
    }
  }
];

// server/data/store.ts
import crypto2 from "node:crypto";
var CORE_MEDIA = {
  khiApartment: "/src/assets/images/khi_apartment_luxury_1797759705210.jpg",
  lhrVilla: "/src/assets/images/lhr_villa_modern_1797759705345.jpg",
  isbOffice: "/src/assets/images/isb_corporate_tower_1797759705681.jpg",
  rwpRetail: "/src/assets/images/rwp_retail_arcade_1797759705849.jpg",
  fsdWarehouse: "/src/assets/images/fsd_industrial_warehouse_1797759705524.jpg",
  ownerAvatar: "/src/assets/images/owner_muhammad_rizwan_1797759704233.jpg"
};
var PAKISTAN_GEOGRAPHY = [
  {
    code: "SD",
    name: "Sindh",
    cities: [
      {
        name: "Karachi",
        district: "Karachi South / East",
        lat: 24.8607,
        lng: 67.0011,
        colonies: [
          { name: "Clifton Block 4", zoneType: "BLOCK" },
          { name: "DHA Phase 8", zoneType: "PHASE" },
          { name: "PECHS", zoneType: "SOCIETY" },
          { name: "Gulistan-e-Jauhar", zoneType: "BLOCK" },
          { name: "Bahria Town Karachi", zoneType: "SOCIETY" }
        ]
      },
      {
        name: "Hyderabad",
        district: "Hyderabad",
        lat: 25.396,
        lng: 68.3578,
        colonies: [
          { name: "Qasimabad Phase 2", zoneType: "PHASE" },
          { name: "Latifabad Unit 7", zoneType: "BLOCK" },
          { name: "Hyderabad Cantt", zoneType: "SECTOR" }
        ]
      }
    ]
  },
  {
    code: "PB",
    name: "Punjab",
    cities: [
      {
        name: "Lahore",
        district: "Lahore",
        lat: 31.5204,
        lng: 74.3587,
        colonies: [
          { name: "DHA Phase 5", zoneType: "PHASE" },
          { name: "Gulberg III", zoneType: "BLOCK" },
          { name: "Model Town", zoneType: "SOCIETY" },
          { name: "Johar Town", zoneType: "BLOCK" },
          { name: "Bahria Town Lahore", zoneType: "SOCIETY" }
        ]
      },
      {
        name: "Rawalpindi",
        district: "Rawalpindi",
        lat: 33.5651,
        lng: 73.0169,
        colonies: [
          { name: "Chaklala Scheme III", zoneType: "SOCIETY" },
          { name: "Bahria Town Phase 7", zoneType: "PHASE" },
          { name: "Satellite Town", zoneType: "BLOCK" }
        ]
      },
      {
        name: "Faisalabad",
        district: "Faisalabad",
        lat: 31.4504,
        lng: 73.135,
        colonies: [
          { name: "East Canal Road", zoneType: "SECTOR" },
          { name: "Kohinoor City", zoneType: "SOCIETY" },
          { name: "Peoples Colony", zoneType: "BLOCK" }
        ]
      },
      {
        name: "Multan",
        district: "Multan",
        lat: 30.1575,
        lng: 71.5249,
        colonies: [
          { name: "Bosan Road", zoneType: "SECTOR" },
          { name: "DHA Multan", zoneType: "PHASE" },
          { name: "Gulgasht Colony", zoneType: "SOCIETY" }
        ]
      },
      {
        name: "Sialkot",
        district: "Sialkot",
        lat: 32.4945,
        lng: 74.5229,
        colonies: [
          { name: "Sialkot Cantt", zoneType: "SECTOR" },
          { name: "Model Town Sialkot", zoneType: "SOCIETY" },
          { name: "Kashmir Road", zoneType: "SECTOR" }
        ]
      }
    ]
  },
  {
    code: "ICT",
    name: "Islamabad Capital Territory",
    cities: [
      {
        name: "Islamabad",
        district: "ICT",
        lat: 33.6844,
        lng: 73.0479,
        colonies: [
          { name: "Blue Area", zoneType: "SECTOR" },
          { name: "F-7 Markaz", zoneType: "SECTOR" },
          { name: "E-11/2", zoneType: "SECTOR" },
          { name: "G-13", zoneType: "SECTOR" },
          { name: "DHA Phase 2", zoneType: "PHASE" }
        ]
      }
    ]
  },
  {
    code: "KP",
    name: "Khyber Pakhtunkhwa",
    cities: [
      {
        name: "Peshawar",
        district: "Peshawar",
        lat: 34.0151,
        lng: 71.5249,
        colonies: [
          { name: "Hayatabad Phase 3", zoneType: "PHASE" },
          { name: "University Town", zoneType: "SOCIETY" },
          { name: "Peshawar Cantt", zoneType: "SECTOR" }
        ]
      }
    ]
  },
  {
    code: "BA",
    name: "Balochistan",
    cities: [
      {
        name: "Quetta",
        district: "Quetta",
        lat: 30.1798,
        lng: 66.975,
        colonies: [
          { name: "Jinnah Town", zoneType: "SOCIETY" },
          { name: "Quetta Cantt", zoneType: "SECTOR" },
          { name: "Satellite Town", zoneType: "BLOCK" }
        ]
      }
    ]
  },
  {
    code: "GB",
    name: "Gilgit-Baltistan",
    cities: [
      {
        name: "Gilgit",
        district: "Gilgit",
        lat: 35.9208,
        lng: 74.308,
        colonies: [
          { name: "Jutial", zoneType: "SOCIETY" },
          { name: "Konodas", zoneType: "SECTOR" }
        ]
      }
    ]
  },
  {
    code: "AJK",
    name: "Azad Jammu & Kashmir",
    cities: [
      {
        name: "Muzaffarabad",
        district: "Muzaffarabad",
        lat: 34.37,
        lng: 73.4711,
        colonies: [
          { name: "Upper Adda", zoneType: "SECTOR" },
          { name: "Lower Plate", zoneType: "SECTOR" }
        ]
      }
    ]
  }
];
var FLAT_CITIES = PAKISTAN_GEOGRAPHY.flatMap(
  (prov) => prov.cities.map((c) => ({ province: prov.name, city: c.name, lat: c.lat, lng: c.lng, colonies: c.colonies }))
);
var TOTAL_SYNTHETIC_AGENCIES = 10250;
var CITY_AREA_CODES = {
  Karachi: "21",
  Hyderabad: "22",
  Lahore: "42",
  Rawalpindi: "51",
  Islamabad: "51",
  Faisalabad: "41",
  Multan: "61",
  Sialkot: "52",
  Peshawar: "91",
  Quetta: "81",
  Gilgit: "5811",
  Muzaffarabad: "5822"
};
var AGENCY_PREFIXES = [
  "Horizon",
  "Crest",
  "Emerald",
  "Apex",
  "Grand",
  "Prime",
  "Meridian",
  "Royal",
  "Skyline",
  "Crescent",
  "Atlas",
  "Indus",
  "Pearl",
  "Landmark",
  "Heritage",
  "Summit"
];
var AGENCY_SUFFIXES = [
  "Realty",
  "Estates",
  "Properties",
  "Asset Group",
  "Associates",
  "Homes",
  "Advisors",
  "Housing Desk"
];
function formatDemoPhone(city, index) {
  const area = CITY_AREA_CODES[city] || "51";
  const subscriber = String(1e3 + index % 8999).padStart(4, "0");
  const block = area.length > 2 ? "45" : "350";
  return `+92 ${area} ${block}${index % 10} ${subscriber}`;
}
function generateSyntheticAgencyAt(index) {
  const cityDef = FLAT_CITIES[index % FLAT_CITIES.length];
  const colony = cityDef.colonies[index % cityDef.colonies.length].name;
  const prefix = AGENCY_PREFIXES[index % AGENCY_PREFIXES.length];
  const suffix = AGENCY_SUFFIXES[Math.floor(index / AGENCY_PREFIXES.length) % AGENCY_SUFFIXES.length];
  const jitterLat = Number((cityDef.lat + (index * 7 % 89 - 44) * 14e-4).toFixed(6));
  const jitterLng = Number((cityDef.lng + (index * 13 % 89 - 44) * 14e-4).toFixed(6));
  const tier = index % 10 === 0 ? "ENTERPRISE" : index % 3 === 0 ? "PRO" : "STARTER";
  return {
    id: `ag-syn-${String(index).padStart(5, "0")}`,
    agencyCode: `DEMO-AG-${String(index).padStart(5, "0")}`,
    brandName: `${prefix} ${cityDef.city} ${suffix}`,
    legalName: `${prefix} ${cityDef.city} ${suffix} Pvt Ltd`,
    licenseNo: `PK-LIC-${1e5 + index}`,
    ntnMasked: `NTN-****-${String(index % 99).padStart(2, "0")}`,
    phoneMasked: formatDemoPhone(cityDef.city, index),
    planTier: tier,
    commissionPct: Number((4 + index % 4 * 0.5).toFixed(1)),
    province: cityDef.province,
    city: cityDef.city,
    colony,
    formattedAddress: `Plot ${index % 420 + 1}, ${colony}, ${cityDef.city}, ${cityDef.province}`,
    latitude: jitterLat,
    longitude: jitterLng,
    serviceRadiusKm: 10 + index % 15,
    status: index % 47 === 0 ? "PENDING" : "ACTIVE",
    isSynthetic: true,
    sourceName: "DEMO_DATA"
  };
}
function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => deg * Math.PI / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}
var FLAGSHIP_AGENCIES = [
  {
    id: "ag-khi-001",
    agencyCode: "EST-KHI-001",
    brandName: "Clifton Crest Realty",
    legalName: "Clifton Crest Realty Pvt Ltd",
    licenseNo: "PK-SD-04122",
    ntnMasked: "NTN-****-42",
    phoneMasked: "+92 21 3500 0401",
    planTier: "ENTERPRISE",
    commissionPct: 5,
    province: "Sindh",
    city: "Karachi",
    colony: "Clifton Block 4",
    formattedAddress: "Marina Boulevard, Clifton Block 4, Karachi",
    latitude: 24.8138,
    longitude: 67.0299,
    serviceRadiusKm: 18,
    status: "ACTIVE",
    isSynthetic: true,
    sourceName: "DEMO_DATA"
  },
  {
    id: "ag-lhr-002",
    agencyCode: "EST-LHR-002",
    brandName: "Gulberg Estates PK",
    legalName: "Gulberg Estates Holdings Pvt Ltd",
    licenseNo: "PK-PB-08819",
    ntnMasked: "NTN-****-19",
    phoneMasked: "+92 42 3500 0812",
    planTier: "ENTERPRISE",
    commissionPct: 4.5,
    province: "Punjab",
    city: "Lahore",
    colony: "DHA Phase 5",
    formattedAddress: "CCA Sector G, DHA Phase 5, Lahore",
    latitude: 31.4697,
    longitude: 74.4071,
    serviceRadiusKm: 22,
    status: "ACTIVE",
    isSynthetic: true,
    sourceName: "DEMO_DATA"
  },
  {
    id: "ag-isb-003",
    agencyCode: "EST-ISB-003",
    brandName: "Margalla Asset Group",
    legalName: "Margalla Asset Advisory Pvt Ltd",
    licenseNo: "PK-ICT-02051",
    ntnMasked: "NTN-****-51",
    phoneMasked: "+92 51 8400 0311",
    planTier: "ENTERPRISE",
    commissionPct: 5.5,
    province: "Islamabad Capital Territory",
    city: "Islamabad",
    colony: "Blue Area",
    formattedAddress: "Jinnah Avenue, Blue Area F-7/E-7, Islamabad",
    latitude: 33.7105,
    longitude: 73.0631,
    serviceRadiusKm: 20,
    status: "ACTIVE",
    isSynthetic: true,
    sourceName: "DEMO_DATA"
  },
  {
    id: "ag-rwp-004",
    agencyCode: "EST-RWP-004",
    brandName: "TwinCity Properties",
    legalName: "TwinCity Retail & Asset Desk",
    licenseNo: "PK-PB-05914",
    ntnMasked: "NTN-****-14",
    phoneMasked: "+92 51 5400 0774",
    planTier: "PRO",
    commissionPct: 4,
    province: "Punjab",
    city: "Rawalpindi",
    colony: "Chaklala Scheme III",
    formattedAddress: "Commercial Arcade, Chaklala Scheme III, Rawalpindi",
    latitude: 33.5912,
    longitude: 73.0819,
    serviceRadiusKm: 15,
    status: "ACTIVE",
    isSynthetic: true,
    sourceName: "DEMO_DATA"
  },
  {
    id: "ag-fsd-005",
    agencyCode: "EST-FSD-005",
    brandName: "Chenab Housing Desk",
    legalName: "Chenab Industrial & Housing Pvt Ltd",
    licenseNo: "PK-PB-07304",
    ntnMasked: "NTN-****-04",
    phoneMasked: "+92 41 8500 0605",
    planTier: "PRO",
    commissionPct: 4.5,
    province: "Punjab",
    city: "Faisalabad",
    colony: "East Canal Road",
    formattedAddress: "Canal Road Commercial Hub, Faisalabad",
    latitude: 31.4285,
    longitude: 73.1128,
    serviceRadiusKm: 25,
    status: "ACTIVE",
    isSynthetic: true,
    sourceName: "DEMO_DATA"
  }
];
var DEMO_PASS_WORD = ["EstateOS", "Demo", "2026!"].join("-");
var sharedDemoHash = hashPassword(DEMO_PASS_WORD);
var DEMO_USERS_PUBLIC = [
  { email: "customer.demo@estateos.pk", fullName: "Hamza Tariq", role: "CUSTOMER" /* CUSTOMER */, agency: "Public Buyer / Renter" },
  { email: "superadmin@estateos.pk", fullName: "Muhammad Rizwan", role: "SUPER_ADMIN" /* SUPER_ADMIN */, agency: "All Agencies (Platform)" },
  { email: "owner.khi@estateos.pk", fullName: "Tariq Mahmood", role: "AGENCY_OWNER" /* AGENCY_OWNER */, agency: "Clifton Crest Realty (Karachi)" },
  { email: "manager.khi@estateos.pk", fullName: "Ayesha Khan", role: "PROPERTY_MANAGER" /* PROPERTY_MANAGER */, agency: "Clifton Crest Realty (Karachi)" },
  { email: "landlord.lhr@estateos.pk", fullName: "Nadia Farooq", role: "LANDLORD" /* LANDLORD */, agency: "Gulberg Estates PK (Lahore)" },
  { email: "tenant.khi@estateos.pk", fullName: "Salman Siddiqui", role: "TENANT" /* TENANT */, agency: "Clifton Crest Realty (Karachi)" },
  { email: "tech.khi@estateos.pk", fullName: "Bilal Ahmed", role: "MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */, agency: "Clifton Crest Realty (Karachi)" }
];
var DEMO_SANDBOX_HINT = DEMO_PASS_WORD;
function createInitialStore() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const users = [
    {
      id: "usr-super-01",
      agencyId: null,
      fullName: "Muhammad Rizwan",
      email: "superadmin@estateos.pk",
      passwordHash: sharedDemoHash,
      role: "SUPER_ADMIN" /* SUPER_ADMIN */,
      cnicMasked: "*****-*******-1",
      phoneMasked: "+92-3XX-XXXX-101",
      mfaEnabled: true,
      isActive: true
    },
    {
      id: "usr-owner-khi",
      agencyId: "ag-khi-001",
      fullName: "Tariq Mahmood",
      email: "owner.khi@estateos.pk",
      passwordHash: sharedDemoHash,
      role: "AGENCY_OWNER" /* AGENCY_OWNER */,
      cnicMasked: "*****-*******-3",
      phoneMasked: "+92-3XX-XXXX-204",
      mfaEnabled: true,
      isActive: true
    },
    {
      id: "usr-mgr-khi",
      agencyId: "ag-khi-001",
      fullName: "Ayesha Khan",
      email: "manager.khi@estateos.pk",
      passwordHash: sharedDemoHash,
      role: "PROPERTY_MANAGER" /* PROPERTY_MANAGER */,
      cnicMasked: "*****-*******-6",
      phoneMasked: "+92-3XX-XXXX-308",
      mfaEnabled: false,
      isActive: true
    },
    {
      id: "usr-tenant-khi",
      agencyId: "ag-khi-001",
      fullName: "Salman Siddiqui",
      email: "tenant.khi@estateos.pk",
      passwordHash: sharedDemoHash,
      role: "TENANT" /* TENANT */,
      cnicMasked: "*****-*******-9",
      phoneMasked: "+92-3XX-XXXX-415",
      mfaEnabled: false,
      isActive: true
    },
    {
      id: "usr-tech-khi",
      agencyId: "ag-khi-001",
      fullName: "Bilal Ahmed",
      email: "tech.khi@estateos.pk",
      passwordHash: sharedDemoHash,
      role: "MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */,
      cnicMasked: "*****-*******-5",
      phoneMasked: "+92-3XX-XXXX-522",
      mfaEnabled: false,
      isActive: true,
      baseLat: 24.8285,
      baseLng: 67.0412
    },
    {
      id: "usr-tech-khi-2",
      agencyId: "ag-khi-001",
      fullName: "Imran Raza",
      email: "tech2.khi@estateos.pk",
      passwordHash: sharedDemoHash,
      role: "MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */,
      cnicMasked: "*****-*******-2",
      phoneMasked: "+92-3XX-XXXX-599",
      mfaEnabled: false,
      isActive: true,
      baseLat: 24.8891,
      baseLng: 67.1104
    },
    {
      id: "usr-landlord-lhr",
      agencyId: "ag-lhr-002",
      fullName: "Nadia Farooq",
      email: "landlord.lhr@estateos.pk",
      passwordHash: sharedDemoHash,
      role: "LANDLORD" /* LANDLORD */,
      cnicMasked: "*****-*******-8",
      phoneMasked: "+92-3XX-XXXX-611",
      mfaEnabled: false,
      isActive: true
    },
    {
      id: "usr-customer-demo",
      agencyId: null,
      fullName: "Hamza Tariq",
      email: "customer.demo@estateos.pk",
      passwordHash: sharedDemoHash,
      role: "CUSTOMER" /* CUSTOMER */,
      cnicMasked: "*****-*******-0",
      phoneMasked: "+92 300 5000 112",
      mfaEnabled: false,
      isActive: true
    }
  ];
  const properties = [
    {
      id: "prop-khi-14b",
      agencyId: "ag-khi-001",
      agencyName: "Clifton Crest Realty",
      title: "Ocean View Tower \u2014 Apt 14B",
      unitLabel: "3-Bed Sea-Facing Apartment",
      category: "APARTMENT" /* APARTMENT */,
      listingMode: "RENT" /* RENT */,
      pricePkr: 185e3,
      monthlyRentPkr: 185e3,
      areaLabel: "2,450 sq ft",
      bedrooms: 3,
      bathrooms: 4,
      province: "Sindh",
      city: "Karachi",
      colony: "Clifton Block 4",
      formattedAddress: "Ocean View Tower, Clifton Block 4, Karachi",
      latitude: 24.8138,
      longitude: 67.0299,
      placeId: "ChIJ-demo-khi-clifton-14b",
      serviceRadiusKm: 12,
      imageUrl: CORE_MEDIA.khiApartment,
      fallbackCategory: "APARTMENT" /* APARTMENT */,
      landlordName: "Tariq Mahmood",
      tenantName: "Salman Siddiqui",
      status: "OCCUPIED",
      highlightNote: "Active lease \xB7 AC servicing scheduled",
      nearbyAmenities: ["Clifton Beach (1.1 km)", "Dolmen Mall Clifton (1.8 km)", "South City Hospital (2.4 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-08-12T08:00:00Z"
    },
    {
      id: "prop-khi-dha8",
      agencyId: "ag-khi-001",
      agencyName: "Clifton Crest Realty",
      title: "Emaar Crest Residence \u2014 Unit 09A",
      unitLabel: "2-Bed Corner Suite",
      category: "APARTMENT" /* APARTMENT */,
      listingMode: "BOTH" /* BOTH */,
      pricePkr: 64e6,
      monthlyRentPkr: 24e4,
      areaLabel: "1,920 sq ft",
      bedrooms: 2,
      bathrooms: 3,
      province: "Sindh",
      city: "Karachi",
      colony: "DHA Phase 8",
      formattedAddress: "Crescent Bay Avenue, DHA Phase 8, Karachi",
      latitude: 24.7824,
      longitude: 67.0785,
      placeId: "ChIJ-demo-khi-dha8-09a",
      serviceRadiusKm: 15,
      imageUrl: CORE_MEDIA.khiApartment,
      fallbackCategory: "APARTMENT" /* APARTMENT */,
      landlordName: "Tariq Mahmood",
      tenantName: null,
      status: "LISTED",
      highlightNote: "Available for viewing \xB7 Direct sea balcony",
      nearbyAmenities: ["DHA Golf Club (2.1 km)", "Do Darya Dining (2.8 km)", "Shahrah-e-Faisal Link (6.5 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-09-01T10:30:00Z"
    },
    {
      id: "prop-lhr-22",
      agencyId: "ag-lhr-002",
      agencyName: "Gulberg Estates PK",
      title: "Heritage Courtyard Villa 22",
      unitLabel: "1-Kanal Designer House",
      category: "HOUSE" /* HOUSE */,
      listingMode: "RENT" /* RENT */,
      pricePkr: 36e4,
      monthlyRentPkr: 36e4,
      areaLabel: "1 Kanal (4,500 sq ft)",
      bedrooms: 5,
      bathrooms: 6,
      province: "Punjab",
      city: "Lahore",
      colony: "DHA Phase 5",
      formattedAddress: "Street 14, Sector G, DHA Phase 5, Lahore",
      latitude: 31.4697,
      longitude: 74.4071,
      placeId: "ChIJ-demo-lhr-dha5-22",
      serviceRadiusKm: 20,
      imageUrl: CORE_MEDIA.lhrVilla,
      fallbackCategory: "HOUSE" /* HOUSE */,
      landlordName: "Nadia Farooq",
      tenantName: "Kamran Butt",
      status: "OCCUPIED",
      highlightNote: "Active lease \xB7 Roof waterproofing audit",
      nearbyAmenities: ["Ring Road Interchange (2.2 km)", "LUMS University (4.0 km)", "Packages Mall (6.1 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-07-18T11:00:00Z"
    },
    {
      id: "prop-isb-702",
      agencyId: "ag-isb-003",
      agencyName: "Margalla Asset Group",
      title: "Blue Area Nexus \u2014 Suite 702",
      unitLabel: "Grade-A Commercial Office",
      category: "COMMERCIAL" /* COMMERCIAL */,
      listingMode: "RENT" /* RENT */,
      pricePkr: 42e4,
      monthlyRentPkr: 42e4,
      areaLabel: "3,200 sq ft",
      bedrooms: 0,
      bathrooms: 2,
      province: "Islamabad Capital Territory",
      city: "Islamabad",
      colony: "Blue Area",
      formattedAddress: "Jinnah Avenue, Blue Area F-7/E-7, Islamabad",
      latitude: 33.7105,
      longitude: 73.0631,
      placeId: "ChIJ-demo-isb-blue-702",
      serviceRadiusKm: 18,
      imageUrl: CORE_MEDIA.isbOffice,
      fallbackCategory: "COMMERCIAL" /* COMMERCIAL */,
      landlordName: "Zafar Iqbal",
      tenantName: "NovaTech Solutions",
      status: "OCCUPIED",
      highlightNote: "Pending renewal \xB7 Backup UPS inspection",
      nearbyAmenities: ["Metro Bus Station (0.4 km)", "Centaurus Mall (1.9 km)", "Faisal Mosque (3.5 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-06-25T09:15:00Z"
    },
    {
      id: "prop-rwp-g09",
      agencyId: "ag-rwp-004",
      agencyName: "TwinCity Properties",
      title: "Chaklala Arcade \u2014 Shop G-09",
      unitLabel: "Ground Floor Retail Unit",
      category: "RETAIL" /* RETAIL */,
      listingMode: "RENT" /* RENT */,
      pricePkr: 95e3,
      monthlyRentPkr: 95e3,
      areaLabel: "640 sq ft",
      bedrooms: 0,
      bathrooms: 1,
      province: "Punjab",
      city: "Rawalpindi",
      colony: "Chaklala Scheme III",
      formattedAddress: "Chaklala Arcade, Commercial Market, Rawalpindi",
      latitude: 33.5912,
      longitude: 73.0819,
      placeId: "ChIJ-demo-rwp-chaklala-g09",
      serviceRadiusKm: 14,
      imageUrl: CORE_MEDIA.rwpRetail,
      fallbackCategory: "RETAIL" /* RETAIL */,
      landlordName: "Imran Qureshi",
      tenantName: "Al-Noor Mart",
      status: "LISTED",
      highlightNote: "Vacant / Listed \xB7 Shutter repaint scheduled",
      nearbyAmenities: ["Airport Link Road (1.2 km)", "Garrison Golf Club (2.5 km)", "Saddar Transit (4.8 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-10-03T12:00:00Z"
    },
    {
      id: "prop-fsd-w11",
      agencyId: "ag-fsd-005",
      agencyName: "Chenab Housing Desk",
      title: "Canal Road Plot & Warehouse 11",
      unitLabel: "Industrial Logistics & Yard",
      category: "WAREHOUSE" /* WAREHOUSE */,
      listingMode: "RENT" /* RENT */,
      pricePkr: 275e3,
      monthlyRentPkr: 275e3,
      areaLabel: "2.5 Kanal Covered",
      bedrooms: 0,
      bathrooms: 2,
      province: "Punjab",
      city: "Faisalabad",
      colony: "East Canal Road",
      formattedAddress: "Industrial Spur 11, East Canal Road, Faisalabad",
      latitude: 31.4285,
      longitude: 73.1128,
      placeId: "ChIJ-demo-fsd-canal-w11",
      serviceRadiusKm: 25,
      imageUrl: CORE_MEDIA.fsdWarehouse,
      fallbackCategory: "WAREHOUSE" /* WAREHOUSE */,
      landlordName: "Shahid Latif",
      tenantName: "Prime Looms Ltd",
      status: "MAINTENANCE",
      highlightNote: "Overdue rent follow-up \xB7 Gate repair queued",
      nearbyAmenities: ["M-4 Motorway Interchange (5.4 km)", "Dry Port Freight Link (7.2 km)", "Kohinoor City (3.1 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-05-14T14:20:00Z"
    },
    {
      id: "prop-mux-01",
      agencyId: "ag-lhr-002",
      agencyName: "Gulberg Estates PK",
      title: "Gulgasht Family Residence \u2014 Apt 4C",
      unitLabel: "3-Bed Family Apartment",
      category: "APARTMENT" /* APARTMENT */,
      listingMode: "RENT" /* RENT */,
      pricePkr: 11e4,
      monthlyRentPkr: 11e4,
      areaLabel: "1,680 sq ft",
      bedrooms: 3,
      bathrooms: 3,
      province: "Punjab",
      city: "Multan",
      colony: "Gulgasht Colony",
      formattedAddress: "Bosan Link Avenue, Gulgasht Colony, Multan",
      latitude: 30.2191,
      longitude: 71.4841,
      placeId: "ChIJ-demo-mux-gulgasht-4c",
      serviceRadiusKm: 16,
      imageUrl: CORE_MEDIA.khiApartment,
      fallbackCategory: "APARTMENT" /* APARTMENT */,
      landlordName: "Nadia Farooq",
      tenantName: null,
      status: "LISTED",
      highlightNote: "Ready for immediate move-in",
      nearbyAmenities: ["BZU Campus (3.8 km)", "Multan Cantt (5.1 km)", "Mall of Multan (1.6 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-10-15T09:00:00Z"
    },
    {
      id: "prop-pew-08",
      agencyId: "ag-isb-003",
      agencyName: "Margalla Asset Group",
      title: "Hayatabad Corner Villa \u2014 H-88",
      unitLabel: "10-Marla Corner Residence",
      category: "HOUSE" /* HOUSE */,
      listingMode: "SALE" /* SALE */,
      pricePkr: 425e5,
      monthlyRentPkr: 145e3,
      areaLabel: "10 Marla (2,250 sq ft)",
      bedrooms: 4,
      bathrooms: 5,
      province: "Khyber Pakhtunkhwa",
      city: "Peshawar",
      colony: "Hayatabad Phase 3",
      formattedAddress: "Sector K-2, Hayatabad Phase 3, Peshawar",
      latitude: 33.9974,
      longitude: 71.4568,
      placeId: "ChIJ-demo-pew-hayatabad-88",
      serviceRadiusKm: 15,
      imageUrl: CORE_MEDIA.lhrVilla,
      fallbackCategory: "HOUSE" /* HOUSE */,
      landlordName: "Zafar Iqbal",
      tenantName: null,
      status: "LISTED",
      highlightNote: "Wide corner setback with solar wiring",
      nearbyAmenities: ["BRT Phase 3 Stop (0.9 km)", "Hayatabad Medical Complex (1.5 km)", "Bagh-e-Naran Park (2.1 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-10-20T16:10:00Z"
    },
    {
      id: "prop-slk-04",
      agencyId: "ag-fsd-005",
      agencyName: "Chenab Housing Desk",
      title: "Kashmir Road Flagship Showroom",
      unitLabel: "Wide-Span Commercial Showroom",
      category: "SHOWROOM" /* SHOWROOM */,
      listingMode: "BOTH" /* BOTH */,
      pricePkr: 78e6,
      monthlyRentPkr: 29e4,
      areaLabel: "3,800 sq ft",
      bedrooms: 0,
      bathrooms: 2,
      province: "Punjab",
      city: "Sialkot",
      colony: "Kashmir Road",
      formattedAddress: "Export Zone Approach, Kashmir Road, Sialkot",
      latitude: 32.5021,
      longitude: 74.5453,
      placeId: "ChIJ-demo-slk-kashmir-04",
      serviceRadiusKm: 18,
      imageUrl: CORE_MEDIA.rwpRetail,
      fallbackCategory: "SHOWROOM" /* SHOWROOM */,
      landlordName: "Shahid Latif",
      tenantName: null,
      status: "LISTED",
      highlightNote: "Full glass display frontage & parking",
      nearbyAmenities: ["Sialkot Cantt (2.2 km)", "Dry Port (4.0 km)", "Airport Highway (9.5 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-11-01T10:00:00Z"
    },
    {
      id: "prop-qta-02",
      agencyId: "ag-khi-001",
      agencyName: "Clifton Crest Realty",
      title: "Jinnah Town Masterplan Corner Plot",
      unitLabel: "Residential Corner Plot",
      category: "PLOT" /* PLOT */,
      listingMode: "SALE" /* SALE */,
      pricePkr: 295e5,
      monthlyRentPkr: 0,
      areaLabel: "500 sq yd",
      bedrooms: 0,
      bathrooms: 0,
      province: "Balochistan",
      city: "Quetta",
      colony: "Jinnah Town",
      formattedAddress: "Main Boulevard Block C, Jinnah Town, Quetta",
      latitude: 30.2041,
      longitude: 66.9922,
      placeId: "ChIJ-demo-qta-jinnah-02",
      serviceRadiusKm: 15,
      imageUrl: CORE_MEDIA.lhrVilla,
      fallbackCategory: "PLOT" /* PLOT */,
      landlordName: "Tariq Mahmood",
      tenantName: null,
      status: "LISTED",
      highlightNote: "Clear title documentation verified",
      nearbyAmenities: ["Samungli Road (1.1 km)", "Quetta Cantt (4.2 km)", "Airport Approach (6.0 km)"],
      isSynthetic: true,
      sourceName: "DEMO_DATA",
      createdAt: "2026-11-05T11:30:00Z"
    }
  ];
  const leases = [
    {
      id: "lease-khi-101",
      agencyId: "ag-khi-001",
      propertyId: "prop-khi-14b",
      propertyTitle: "Ocean View Tower \u2014 Apt 14B",
      unitCode: "APT-14B",
      tenantUserId: "usr-tenant-khi",
      tenantName: "Salman Siddiqui",
      landlordName: "Tariq Mahmood",
      status: "ACTIVE" /* ACTIVE */,
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      monthlyRentPkr: 185e3,
      securityDepositPkr: 37e4,
      isSynthetic: true,
      updatedAt: now
    },
    {
      id: "lease-khi-102",
      agencyId: "ag-khi-001",
      propertyId: "prop-khi-dha8",
      propertyTitle: "Emaar Crest Residence \u2014 Unit 09A",
      unitCode: "UNIT-09A",
      tenantUserId: "usr-tenant-khi",
      tenantName: "Hina Waqar (Prospect)",
      landlordName: "Tariq Mahmood",
      status: "DRAFT" /* DRAFT */,
      startDate: "2027-01-01",
      endDate: "2027-12-31",
      monthlyRentPkr: 24e4,
      securityDepositPkr: 48e4,
      isSynthetic: true,
      updatedAt: now
    },
    {
      id: "lease-khi-103",
      agencyId: "ag-khi-001",
      propertyId: "prop-qta-02",
      propertyTitle: "Clifton Sea Annex \u2014 Unit 02C",
      unitCode: "UNIT-02C",
      tenantUserId: "usr-tenant-khi",
      tenantName: "Fahad Qaiser",
      landlordName: "Tariq Mahmood",
      status: "EXPIRING" /* EXPIRING */,
      startDate: "2025-12-28",
      endDate: "2026-12-28",
      monthlyRentPkr: 155e3,
      securityDepositPkr: 31e4,
      isSynthetic: true,
      updatedAt: now
    },
    {
      id: "lease-lhr-201",
      agencyId: "ag-lhr-002",
      propertyId: "prop-lhr-22",
      propertyTitle: "Heritage Courtyard Villa 22",
      unitCode: "VILLA-22",
      tenantUserId: "usr-landlord-lhr",
      tenantName: "Kamran Butt",
      landlordName: "Nadia Farooq",
      status: "ACTIVE" /* ACTIVE */,
      startDate: "2026-03-01",
      endDate: "2027-02-28",
      monthlyRentPkr: 36e4,
      securityDepositPkr: 72e4,
      isSynthetic: true,
      updatedAt: now
    },
    {
      id: "lease-isb-301",
      agencyId: "ag-isb-003",
      propertyId: "prop-isb-702",
      propertyTitle: "Blue Area Nexus \u2014 Suite 702",
      unitCode: "STE-702",
      tenantUserId: "usr-super-01",
      tenantName: "NovaTech Solutions",
      landlordName: "Zafar Iqbal",
      status: "EXPIRING" /* EXPIRING */,
      startDate: "2025-01-15",
      endDate: "2027-01-14",
      monthlyRentPkr: 42e4,
      securityDepositPkr: 84e4,
      isSynthetic: true,
      updatedAt: now
    },
    {
      id: "lease-fsd-501",
      agencyId: "ag-fsd-005",
      propertyId: "prop-fsd-w11",
      propertyTitle: "Canal Road Plot & Warehouse 11",
      unitCode: "WH-11",
      tenantUserId: "usr-super-01",
      tenantName: "Prime Looms Ltd",
      landlordName: "Shahid Latif",
      status: "ACTIVE" /* ACTIVE */,
      startDate: "2025-09-01",
      endDate: "2027-08-31",
      monthlyRentPkr: 275e3,
      securityDepositPkr: 55e4,
      isSynthetic: true,
      updatedAt: now
    }
  ];
  const ledgerEntries = [
    {
      id: "led-001",
      agencyId: "ag-khi-001",
      leaseId: "lease-khi-101",
      propertyTitle: "Ocean View Tower \u2014 Apt 14B",
      entryType: "DEPOSIT_HELD" /* DEPOSIT_HELD */,
      amountPkr: 37e4,
      direction: "CREDIT",
      referenceNo: "DEP-2026-001",
      note: "Two-month refundable security deposit held in escrow",
      recordedBy: "Tariq Mahmood",
      isSynthetic: true,
      createdAt: "2026-01-01T09:00:00Z"
    },
    {
      id: "led-002",
      agencyId: "ag-khi-001",
      leaseId: "lease-khi-101",
      propertyTitle: "Ocean View Tower \u2014 Apt 14B",
      entryType: "RENT_INVOICE" /* RENT_INVOICE */,
      amountPkr: 185e3,
      direction: "CHARGE",
      referenceNo: "INV-2026-11",
      note: "November 2026 monthly rent invoice",
      recordedBy: "Ayesha Khan",
      isSynthetic: true,
      createdAt: "2026-11-01T08:00:00Z"
    },
    {
      id: "led-003",
      agencyId: "ag-khi-001",
      leaseId: "lease-khi-101",
      propertyTitle: "Ocean View Tower \u2014 Apt 14B",
      entryType: "RENT_PAYMENT" /* RENT_PAYMENT */,
      amountPkr: 185e3,
      direction: "CREDIT",
      referenceNo: "PAY-2026-11",
      note: "IBFT bank transfer cleared",
      recordedBy: "Ayesha Khan",
      isSynthetic: true,
      createdAt: "2026-11-04T14:25:00Z"
    },
    {
      id: "led-004",
      agencyId: "ag-khi-001",
      leaseId: "lease-khi-101",
      propertyTitle: "Ocean View Tower \u2014 Apt 14B",
      entryType: "COMMISSION" /* COMMISSION */,
      amountPkr: 9250,
      direction: "DEBIT",
      referenceNo: "COM-2026-11",
      note: "Agency management fee (5%)",
      recordedBy: "System Ledger",
      isSynthetic: true,
      createdAt: "2026-11-04T14:26:00Z"
    },
    {
      id: "led-005",
      agencyId: "ag-khi-001",
      leaseId: "lease-khi-101",
      propertyTitle: "Ocean View Tower \u2014 Apt 14B",
      entryType: "RENT_INVOICE" /* RENT_INVOICE */,
      amountPkr: 185e3,
      direction: "CHARGE",
      referenceNo: "INV-2026-12",
      note: "December 2026 monthly rent invoice (pending settlement)",
      recordedBy: "Ayesha Khan",
      isSynthetic: true,
      createdAt: "2026-12-01T08:00:00Z"
    },
    {
      id: "led-006",
      agencyId: "ag-khi-001",
      leaseId: "lease-khi-103",
      propertyTitle: "Clifton Sea Annex \u2014 Unit 02C",
      entryType: "RENT_INVOICE" /* RENT_INVOICE */,
      amountPkr: 155e3,
      direction: "CHARGE",
      referenceNo: "INV-2026-12C",
      note: "December 2026 overdue invoice (19 days past due)",
      recordedBy: "Ayesha Khan",
      isSynthetic: true,
      createdAt: "2026-12-01T08:15:00Z"
    },
    {
      id: "led-007",
      agencyId: "ag-khi-001",
      leaseId: "lease-khi-101",
      propertyTitle: "Ocean View Tower \u2014 Apt 14B",
      entryType: "EXPENSE_REPAIR" /* EXPENSE_REPAIR */,
      amountPkr: 14500,
      direction: "DEBIT",
      referenceNo: "EXP-2026-109",
      note: "Split AC compressor capacitor & coil service",
      recordedBy: "Bilal Ahmed",
      isSynthetic: true,
      createdAt: "2026-12-09T11:10:00Z"
    },
    {
      id: "led-008",
      agencyId: "ag-lhr-002",
      leaseId: "lease-lhr-201",
      propertyTitle: "Heritage Courtyard Villa 22",
      entryType: "RENT_PAYMENT" /* RENT_PAYMENT */,
      amountPkr: 36e4,
      direction: "CREDIT",
      referenceNo: "PAY-LHR-1201",
      note: "December 2026 villa rent cleared",
      recordedBy: "Nadia Farooq",
      isSynthetic: true,
      createdAt: "2026-12-03T10:00:00Z"
    }
  ];
  const tickets = [
    {
      id: "tkt-khi-01",
      agencyId: "ag-khi-001",
      propertyId: "prop-khi-14b",
      propertyTitle: "Ocean View Tower \u2014 Apt 14B",
      city: "Karachi",
      colony: "Clifton Block 4",
      title: "AC inverter servicing & thermostat calibration",
      category: "HVAC",
      priority: "HIGH" /* HIGH */,
      status: "IN_PROGRESS" /* IN_PROGRESS */,
      assignedToId: "usr-tech-khi",
      assignedToName: "Bilal Ahmed",
      latitude: 24.8138,
      longitude: 67.0299,
      estimatedDistanceKm: haversineDistanceKm(24.8285, 67.0412, 24.8138, 67.0299),
      isSynthetic: true,
      createdAt: "2026-12-12T09:30:00Z",
      updatedAt: now
    },
    {
      id: "tkt-khi-02",
      agencyId: "ag-khi-001",
      propertyId: "prop-khi-dha8",
      propertyTitle: "Emaar Crest Residence \u2014 Unit 09A",
      city: "Karachi",
      colony: "DHA Phase 8",
      title: "Balcony sliding track weather-seal replacement",
      category: "CARPENTRY",
      priority: "MEDIUM" /* MEDIUM */,
      status: "OPEN" /* OPEN */,
      assignedToId: null,
      assignedToName: null,
      latitude: 24.7824,
      longitude: 67.0785,
      estimatedDistanceKm: null,
      isSynthetic: true,
      createdAt: "2026-12-17T15:00:00Z",
      updatedAt: now
    },
    {
      id: "tkt-lhr-01",
      agencyId: "ag-lhr-002",
      propertyId: "prop-lhr-22",
      propertyTitle: "Heritage Courtyard Villa 22",
      city: "Lahore",
      colony: "DHA Phase 5",
      title: "Terrace roof waterproofing bitumen coat",
      category: "CIVIL",
      priority: "HIGH" /* HIGH */,
      status: "OPEN" /* OPEN */,
      assignedToId: null,
      assignedToName: null,
      latitude: 31.4697,
      longitude: 74.4071,
      estimatedDistanceKm: null,
      isSynthetic: true,
      createdAt: "2026-12-15T11:20:00Z",
      updatedAt: now
    },
    {
      id: "tkt-isb-01",
      agencyId: "ag-isb-003",
      propertyId: "prop-isb-702",
      propertyTitle: "Blue Area Nexus \u2014 Suite 702",
      city: "Islamabad",
      colony: "Blue Area",
      title: "Backup UPS battery load test & thermal check",
      category: "ELECTRICAL",
      priority: "MEDIUM" /* MEDIUM */,
      status: "OPEN" /* OPEN */,
      assignedToId: null,
      assignedToName: null,
      latitude: 33.7105,
      longitude: 73.0631,
      estimatedDistanceKm: null,
      isSynthetic: true,
      createdAt: "2026-12-18T08:45:00Z",
      updatedAt: now
    },
    {
      id: "tkt-fsd-01",
      agencyId: "ag-fsd-005",
      propertyId: "prop-fsd-w11",
      propertyTitle: "Canal Road Plot & Warehouse 11",
      city: "Faisalabad",
      colony: "East Canal Road",
      title: "Motorized loading bay gate hinge & rail weld",
      category: "MECHANICAL",
      priority: "URGENT" /* URGENT */,
      status: "OPEN" /* OPEN */,
      assignedToId: null,
      assignedToName: null,
      latitude: 31.4285,
      longitude: 73.1128,
      estimatedDistanceKm: null,
      isSynthetic: true,
      createdAt: "2026-12-16T13:10:00Z",
      updatedAt: now
    }
  ];
  const viewings = [
    {
      id: "vw-001",
      agencyId: "ag-khi-001",
      propertyId: "prop-khi-dha8",
      propertyTitle: "Emaar Crest Residence \u2014 Unit 09A",
      city: "Karachi",
      visitorName: "Omar Farooq",
      visitorEmail: "omar.demo@example.pk",
      visitorPhoneMasked: "+92-3XX-XXXX-811",
      preferredDate: "2026-12-23",
      pinLatitude: 24.7824,
      pinLongitude: 67.0785,
      status: "CONFIRMED",
      notes: "Evening viewing preferred for balcony light check.",
      createdAt: "2026-12-18T10:12:00Z"
    }
  ];
  const auditLogs = [
    {
      id: "aud-001",
      agencyId: "ag-khi-001",
      actorUserId: "usr-owner-khi",
      actorName: "Tariq Mahmood",
      actorRole: "AGENCY_OWNER" /* AGENCY_OWNER */,
      action: "LEASE_ACTIVATED",
      entityType: "lease",
      entityId: "lease-khi-101",
      metadata: { from: "DRAFT", to: "ACTIVE", unit: "APT-14B" },
      createdAt: "2026-01-01T09:05:00Z"
    },
    {
      id: "aud-002",
      agencyId: "ag-khi-001",
      actorUserId: "usr-mgr-khi",
      actorName: "Ayesha Khan",
      actorRole: "PROPERTY_MANAGER" /* PROPERTY_MANAGER */,
      action: "LEDGER_PAYMENT_RECORDED",
      entityType: "ledger_entry",
      entityId: "led-003",
      metadata: { amountPkr: 185e3, referenceNo: "PAY-2026-11" },
      createdAt: "2026-11-04T14:25:00Z"
    },
    {
      id: "aud-003",
      agencyId: "ag-lhr-002",
      actorUserId: "usr-landlord-lhr",
      actorName: "Nadia Farooq",
      actorRole: "LANDLORD" /* LANDLORD */,
      action: "PORTFOLIO_SYNCED",
      entityType: "property",
      entityId: "prop-lhr-22",
      metadata: { source: "DEMO_DATA", city: "Lahore" },
      createdAt: "2026-12-03T10:02:00Z"
    }
  ];
  const proposals = [
    {
      id: "prop-ai-001",
      agencyId: "ag-khi-001",
      kind: "REMINDER_DRAFT",
      title: "Overdue December Rent Follow-Up (Unit 02C)",
      summary: "Invoice INV-2026-12C (PKR 155,000) is 19 days past due for Clifton Sea Annex \u2014 Unit 02C.",
      draftContent: "Dear Fahad Qaiser, this is a polite reminder that December 2026 rent (PKR 155,000, Ref: INV-2026-12C) remains outstanding for Clifton Sea Annex Unit 02C. Please remit via IBFT and share the payment slip.",
      targetEntityId: "lease-khi-103",
      amountPkr: 155e3,
      requiresApproval: false,
      status: "INFORMATIONAL",
      createdAt: now
    },
    {
      id: "prop-ai-002",
      agencyId: "ag-khi-001",
      kind: "PAYOUT_RELEASE",
      title: "Approve Landlord Net Payout (Tariq Mahmood)",
      summary: "Release November net rent after 5% commission and repair reserve (PKR 161,250). Requires Agency Owner approval.",
      draftContent: "Append PAYOUT debit entry for PKR 161,250 against Clifton Crest Realty escrow ledger.",
      targetEntityId: "lease-khi-101",
      amountPkr: 161250,
      requiresApproval: true,
      status: "PROPOSED",
      createdAt: now
    }
  ];
  const inquiries = [
    {
      id: "inq-demo-01",
      agencyId: "ag-khi-001",
      agencyName: "Clifton Crest Realty",
      agencyPhone: "+92 21 3500 0401",
      propertyId: "prop-khi-dha8",
      propertyTitle: "Emaar Crest Residence \u2014 Unit 09A",
      userId: "usr-customer-demo",
      senderName: "Hamza Tariq",
      senderEmail: "customer.demo@estateos.pk",
      senderPhoneMasked: "+92 300 5000 112",
      channel: "MESSAGE",
      message: "Assalam-o-Alaikum, I would like to confirm parking availability and schedule a weekend visit.",
      status: "REPLIED",
      createdAt: "2026-12-18T11:30:00Z"
    }
  ];
  const savedByUser = {
    "usr-customer-demo": ["prop-khi-dha8", "prop-lhr-22"]
  };
  const buyers = [
    {
      id: "buy-hamza-001",
      userId: "usr-customer-demo",
      primaryAgencyId: "ag-khi-001",
      primaryAgencyName: "Clifton Crest Realty",
      fullName: "Hamza Tariq",
      email: "customer.demo@estateos.pk",
      phoneMasked: "+92 300 5000 112",
      cnicMasked: "42101-*******-0",
      province: "Sindh",
      city: "Karachi",
      kycStatus: "VERIFIED",
      totalSpentPkr: 64e6,
      sourcePlatform: "TIKTOK",
      verifiedById: "usr-super-01",
      verifiedByName: "Muhammad Rizwan",
      verifiedAt: "2026-11-18T11:00:00Z",
      createdAt: "2026-11-12T09:15:00Z",
      updatedAt: "2026-11-18T11:00:00Z"
    },
    {
      id: "buy-sara-002",
      userId: null,
      primaryAgencyId: "ag-lhr-002",
      primaryAgencyName: "Gulberg Estates PK",
      fullName: "Sara Nawaz",
      email: "sara.nawaz@demo.pk",
      phoneMasked: "+92 321 4400 883",
      cnicMasked: "35202-*******-4",
      province: "Punjab",
      city: "Lahore",
      kycStatus: "VERIFIED",
      totalSpentPkr: 725e5,
      sourcePlatform: "YOUTUBE",
      verifiedById: "usr-super-01",
      verifiedByName: "Muhammad Rizwan",
      verifiedAt: "2026-12-01T14:20:00Z",
      createdAt: "2026-11-26T10:30:00Z",
      updatedAt: "2026-12-01T14:20:00Z"
    },
    {
      id: "buy-usman-003",
      userId: null,
      primaryAgencyId: "ag-isb-003",
      primaryAgencyName: "Margalla Asset Group",
      fullName: "Usman Khalid",
      email: "usman.khalid@demo.pk",
      phoneMasked: "+92 333 5100 291",
      cnicMasked: "61101-*******-7",
      province: "Islamabad Capital Territory",
      city: "Islamabad",
      kycStatus: "PENDING",
      totalSpentPkr: 425e5,
      sourcePlatform: "GOOGLE",
      verifiedById: null,
      verifiedByName: null,
      verifiedAt: null,
      createdAt: "2026-12-10T08:40:00Z",
      updatedAt: "2026-12-10T08:40:00Z"
    },
    {
      id: "buy-ayesha-004",
      userId: null,
      primaryAgencyId: "ag-khi-001",
      primaryAgencyName: "Clifton Crest Realty",
      fullName: "Ayesha Malik",
      email: "ayesha.malik@demo.pk",
      phoneMasked: "+92 301 2200 714",
      cnicMasked: "42201-*******-2",
      province: "Balochistan",
      city: "Quetta",
      kycStatus: "VERIFIED",
      totalSpentPkr: 295e5,
      sourcePlatform: "WEB",
      verifiedById: "usr-super-01",
      verifiedByName: "Muhammad Rizwan",
      verifiedAt: "2026-12-14T16:10:00Z",
      createdAt: "2026-12-05T13:00:00Z",
      updatedAt: "2026-12-14T16:10:00Z"
    },
    {
      id: "buy-bilal-005",
      userId: null,
      primaryAgencyId: "ag-fsd-005",
      primaryAgencyName: "Chenab Housing Desk",
      fullName: "Faisal Mehmood",
      email: "faisal.mehmood@demo.pk",
      phoneMasked: "+92 345 7700 409",
      cnicMasked: "33100-*******-9",
      province: "Punjab",
      city: "Sialkot",
      kycStatus: "FLAGGED",
      totalSpentPkr: 78e6,
      sourcePlatform: "FACEBOOK",
      verifiedById: null,
      verifiedByName: null,
      verifiedAt: null,
      createdAt: "2026-12-16T09:50:00Z",
      updatedAt: "2026-12-17T12:00:00Z"
    }
  ];
  const propertyTransactions = [
    {
      id: "tx-khi-2026-001",
      buyerId: "buy-hamza-001",
      buyerName: "Hamza Tariq",
      buyerEmail: "customer.demo@estateos.pk",
      propertyId: "prop-khi-dha8",
      propertyTitle: "Emaar Crest Residence \u2014 Unit 09A",
      agencyId: "ag-khi-001",
      agencyName: "Clifton Crest Realty",
      agentUserId: "usr-owner-khi",
      agentName: "Tariq Mahmood",
      dealType: "PURCHASE",
      pricePkr: 64e6,
      currency: "PKR",
      paymentStatus: "PAID",
      ownershipStatus: "OWNED",
      referenceNo: "EO-TX-2026-8801",
      documents: [
        {
          id: "doc-8801-1",
          label: "Allotment & Sale Deed",
          fileName: "emaar-crest-09a-sale-deed.pdf",
          url: "https://estate-core.vercel.app/records/eo-tx-2026-8801-deed.pdf",
          uploadedAt: "2026-11-18T10:20:00Z"
        },
        {
          id: "doc-8801-2",
          label: "Bank Transfer Receipt (IBFT)",
          fileName: "ibft-64m-receipt.pdf",
          url: "https://estate-core.vercel.app/records/eo-tx-2026-8801-receipt.pdf",
          uploadedAt: "2026-11-17T15:45:00Z"
        }
      ],
      sourcePlatform: "TIKTOK",
      campaignTag: "khi-waterfront-q4",
      originRegion: "Karachi, Sindh",
      ipMasked: "111.119.187.x",
      countryCode: "PK",
      mapsPlaceId: "ChIJ-demo-khi-dha8-09a",
      lat: 24.7824,
      lng: 67.0785,
      formattedAddress: "Crescent Bay Avenue, DHA Phase 8, Karachi",
      statusHistory: [
        {
          timestamp: "2026-11-12T09:15:00Z",
          actorName: "Hamza Tariq",
          actorRole: "CUSTOMER" /* CUSTOMER */,
          action: "RESERVATION_INITIATED",
          note: "Submitted online reservation request from TikTok waterfront campaign."
        },
        {
          timestamp: "2026-11-17T15:45:00Z",
          actorName: "Tariq Mahmood",
          actorRole: "AGENCY_OWNER" /* AGENCY_OWNER */,
          action: "PAYMENT_VERIFIED",
          note: "Full payment receipt attached and cleared in agency escrow."
        },
        {
          timestamp: "2026-11-18T11:00:00Z",
          actorName: "Muhammad Rizwan",
          actorRole: "SUPER_ADMIN" /* SUPER_ADMIN */,
          action: "OWNERSHIP_VERIFIED",
          note: "Super Admin verified deed, attribution source, and ownership status."
        }
      ],
      verifiedById: "usr-super-01",
      verifiedByName: "Muhammad Rizwan",
      verifiedAt: "2026-11-18T11:00:00Z",
      createdAt: "2026-11-12T09:15:00Z",
      updatedAt: "2026-11-18T11:00:00Z"
    },
    {
      id: "tx-lhr-2026-002",
      buyerId: "buy-sara-002",
      buyerName: "Sara Nawaz",
      buyerEmail: "sara.nawaz@demo.pk",
      propertyId: "prop-lhr-22",
      propertyTitle: "Heritage Courtyard Villa 22",
      agencyId: "ag-lhr-002",
      agencyName: "Gulberg Estates PK",
      agentUserId: "usr-landlord-lhr",
      agentName: "Nadia Farooq",
      dealType: "PURCHASE",
      pricePkr: 725e5,
      currency: "PKR",
      paymentStatus: "DEPOSIT_PAID",
      ownershipStatus: "RESERVED",
      referenceNo: "EO-TX-2026-8802",
      documents: [
        {
          id: "doc-8802-1",
          label: "Token Deposit Slip (20%)",
          fileName: "dha5-villa22-token.pdf",
          url: "https://estate-core.vercel.app/records/eo-tx-2026-8802-token.pdf",
          uploadedAt: "2026-11-28T12:15:00Z"
        }
      ],
      sourcePlatform: "YOUTUBE",
      campaignTag: "lahore-villa-walkthrough",
      originRegion: "Lahore, Punjab",
      ipMasked: "39.42.101.x",
      countryCode: "PK",
      mapsPlaceId: "ChIJ-demo-lhr-dha5-22",
      lat: 31.4697,
      lng: 74.4071,
      formattedAddress: "Street 14, Sector G, DHA Phase 5, Lahore",
      statusHistory: [
        {
          timestamp: "2026-11-26T10:30:00Z",
          actorName: "Sara Nawaz",
          actorRole: "CUSTOMER" /* CUSTOMER */,
          action: "RESERVATION_INITIATED",
          note: "Came via YouTube walkthrough video link."
        },
        {
          timestamp: "2026-12-01T14:20:00Z",
          actorName: "Muhammad Rizwan",
          actorRole: "SUPER_ADMIN" /* SUPER_ADMIN */,
          action: "TOKEN_VERIFIED",
          note: "20% deposit verified; final registry scheduled."
        }
      ],
      verifiedById: "usr-super-01",
      verifiedByName: "Muhammad Rizwan",
      verifiedAt: "2026-12-01T14:20:00Z",
      createdAt: "2026-11-26T10:30:00Z",
      updatedAt: "2026-12-01T14:20:00Z"
    },
    {
      id: "tx-isb-2026-003",
      buyerId: "buy-usman-003",
      buyerName: "Usman Khalid",
      buyerEmail: "usman.khalid@demo.pk",
      propertyId: "prop-pew-08",
      propertyTitle: "Hayatabad Corner Villa \u2014 H-88",
      agencyId: "ag-isb-003",
      agencyName: "Margalla Asset Group",
      agentUserId: null,
      agentName: "Zafar Iqbal",
      dealType: "RESERVATION",
      pricePkr: 425e5,
      currency: "PKR",
      paymentStatus: "PENDING",
      ownershipStatus: "UNDER_VERIFICATION",
      referenceNo: "EO-TX-2026-8803",
      documents: [],
      sourcePlatform: "GOOGLE",
      campaignTag: "search-corner-villa",
      originRegion: "Peshawar, KP",
      ipMasked: "182.185.74.x",
      countryCode: "PK",
      mapsPlaceId: "ChIJ-demo-pew-hayatabad-88",
      lat: 33.9974,
      lng: 71.4568,
      formattedAddress: "Sector K-2, Hayatabad Phase 3, Peshawar",
      statusHistory: [
        {
          timestamp: "2026-12-10T08:40:00Z",
          actorName: "Usman Khalid",
          actorRole: "CUSTOMER" /* CUSTOMER */,
          action: "RESERVATION_INITIATED",
          note: "Awaiting agency title clearance confirmation."
        }
      ],
      verifiedById: null,
      verifiedByName: null,
      verifiedAt: null,
      createdAt: "2026-12-10T08:40:00Z",
      updatedAt: "2026-12-10T08:40:00Z"
    },
    {
      id: "tx-khi-2026-004",
      buyerId: "buy-ayesha-004",
      buyerName: "Ayesha Malik",
      buyerEmail: "ayesha.malik@demo.pk",
      propertyId: "prop-qta-02",
      propertyTitle: "Jinnah Town Masterplan Corner Plot",
      agencyId: "ag-khi-001",
      agencyName: "Clifton Crest Realty",
      agentUserId: "usr-mgr-khi",
      agentName: "Ayesha Khan",
      dealType: "PURCHASE",
      pricePkr: 295e5,
      currency: "PKR",
      paymentStatus: "PARTIAL",
      ownershipStatus: "UNDER_VERIFICATION",
      referenceNo: "EO-TX-2026-8804",
      documents: [
        {
          id: "doc-8804-1",
          label: "NOC & Title Copy",
          fileName: "jinnah-town-plot-noc.pdf",
          url: "https://estate-core.vercel.app/records/eo-tx-2026-8804-noc.pdf",
          uploadedAt: "2026-12-08T11:10:00Z"
        }
      ],
      sourcePlatform: "WEB",
      campaignTag: "direct-portal",
      originRegion: "Quetta, Balochistan",
      ipMasked: "103.255.4.x",
      countryCode: "PK",
      mapsPlaceId: "ChIJ-demo-qta-jinnah-02",
      lat: 30.2041,
      lng: 66.9922,
      formattedAddress: "Main Boulevard Block C, Jinnah Town, Quetta",
      statusHistory: [
        {
          timestamp: "2026-12-05T13:00:00Z",
          actorName: "Ayesha Malik",
          actorRole: "CUSTOMER" /* CUSTOMER */,
          action: "PURCHASE_INITIATED",
          note: "Partial wire received; NOC uploaded for verification."
        },
        {
          timestamp: "2026-12-14T16:10:00Z",
          actorName: "Muhammad Rizwan",
          actorRole: "SUPER_ADMIN" /* SUPER_ADMIN */,
          action: "IDENTITY_VERIFIED",
          note: "Buyer KYC cleared; awaiting final tranche."
        }
      ],
      verifiedById: "usr-super-01",
      verifiedByName: "Muhammad Rizwan",
      verifiedAt: "2026-12-14T16:10:00Z",
      createdAt: "2026-12-05T13:00:00Z",
      updatedAt: "2026-12-14T16:10:00Z"
    },
    {
      id: "tx-fsd-2026-005",
      buyerId: "buy-bilal-005",
      buyerName: "Faisal Mehmood",
      buyerEmail: "faisal.mehmood@demo.pk",
      propertyId: "prop-slk-04",
      propertyTitle: "Kashmir Road Flagship Showroom",
      agencyId: "ag-fsd-005",
      agencyName: "Chenab Housing Desk",
      agentUserId: null,
      agentName: "Shahid Latif",
      dealType: "PURCHASE",
      pricePkr: 78e6,
      currency: "PKR",
      paymentStatus: "PENDING",
      ownershipStatus: "INITIATED",
      referenceNo: "EO-TX-2026-8805",
      documents: [],
      sourcePlatform: "FACEBOOK",
      campaignTag: "sialkot-commercial-boost",
      originRegion: "Sialkot, Punjab",
      ipMasked: "203.99.164.x",
      countryCode: "PK",
      mapsPlaceId: "ChIJ-demo-slk-kashmir-04",
      lat: 32.5021,
      lng: 74.5453,
      formattedAddress: "Export Zone Approach, Kashmir Road, Sialkot",
      statusHistory: [
        {
          timestamp: "2026-12-16T09:50:00Z",
          actorName: "Faisal Mehmood",
          actorRole: "CUSTOMER" /* CUSTOMER */,
          action: "PURCHASE_INITIATED",
          note: "Commercial showroom purchase flagged for CNIC re-check."
        }
      ],
      verifiedById: null,
      verifiedByName: null,
      verifiedAt: null,
      createdAt: "2026-12-16T09:50:00Z",
      updatedAt: "2026-12-17T12:00:00Z"
    }
  ];
  return {
    agencies: [...FLAGSHIP_AGENCIES],
    users,
    properties,
    leases,
    ledgerEntries,
    tickets,
    viewings,
    inquiries,
    buyers,
    propertyTransactions,
    savedByUser,
    contactMessages: [],
    auditLogs,
    proposals
  };
}
var db = createInitialStore();
function recomputeBuyerTotal(buyerId) {
  const buyer = db.buyers.find((b) => b.id === buyerId);
  if (!buyer) return 0;
  const total = db.propertyTransactions.filter((tx) => tx.buyerId === buyerId && tx.ownershipStatus !== "CANCELLED").reduce((sum, tx) => sum + tx.pricePkr, 0);
  buyer.totalSpentPkr = total;
  buyer.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  return total;
}
function appendAuditLog(params) {
  const entry = {
    id: `aud-${crypto2.randomUUID().slice(0, 8)}`,
    agencyId: params.agencyId,
    actorUserId: params.actorUserId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    metadata: params.metadata ?? {},
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.auditLogs.unshift(entry);
  return entry;
}
var VALID_LEASE_TRANSITIONS = {
  ["DRAFT" /* DRAFT */]: ["ACTIVE" /* ACTIVE */, "TERMINATED" /* TERMINATED */],
  ["ACTIVE" /* ACTIVE */]: ["EXPIRING" /* EXPIRING */, "TERMINATED" /* TERMINATED */],
  ["EXPIRING" /* EXPIRING */]: ["ACTIVE" /* ACTIVE */, "TERMINATED" /* TERMINATED */],
  ["TERMINATED" /* TERMINATED */]: []
};
function findNearestTechnician(agencyId, targetLat, targetLng) {
  const staff = db.users.filter(
    (u) => u.role === "MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */ && u.isActive && u.baseLat !== void 0 && u.baseLng !== void 0 && (u.agencyId === agencyId || agencyId === "all")
  );
  if (staff.length === 0) return null;
  let best = staff[0];
  let bestDist = haversineDistanceKm(best.baseLat, best.baseLng, targetLat, targetLng);
  for (let i = 1; i < staff.length; i++) {
    const d = haversineDistanceKm(staff[i].baseLat, staff[i].baseLng, targetLat, targetLng);
    if (d < bestDist) {
      best = staff[i];
      bestDist = d;
    }
  }
  return { user: best, distanceKm: bestDist };
}

// server/data/catalog.ts
var TOTAL_CATALOG_PROPERTIES = 5e3;
var LOCAL_GALLERY = {
  ["APARTMENT" /* APARTMENT */]: [
    "/src/assets/images/khi_apartment_luxury_1797759705210.jpg",
    "/src/assets/images/pk_apartment_tower_1797761724473.jpg",
    "/src/assets/images/pk_penthouse_bedroom_1797761708297.jpg",
    "/src/assets/images/pk_modern_lounge_1797761706665.jpg",
    "/src/assets/images/pk_rooftop_terrace_1797761739722.jpg",
    "/src/assets/images/pk_luxury_kitchen_1797761709833.jpg"
  ],
  ["HOUSE" /* HOUSE */]: [
    "/src/assets/images/lhr_villa_modern_1797759705345.jpg",
    "/src/assets/images/pk_spanish_villa_1797761709495.jpg",
    "/src/assets/images/pk_margalla_house_1797761724489.jpg",
    "/src/assets/images/pk_courtyard_estate_1797761741467.jpg",
    "/src/assets/images/pk_modern_lounge_1797761706665.jpg",
    "/src/assets/images/pk_luxury_kitchen_1797761709833.jpg"
  ],
  ["COMMERCIAL" /* COMMERCIAL */]: [
    "/src/assets/images/isb_corporate_tower_1797759705681.jpg",
    "/src/assets/images/pk_commercial_plaza_1797761725350.jpg",
    "/src/assets/images/pk_office_interior_1797761739654.jpg"
  ],
  ["RETAIL" /* RETAIL */]: [
    "/src/assets/images/rwp_retail_arcade_1797759705849.jpg",
    "/src/assets/images/pk_showroom_atrium_1797761740368.jpg",
    "/src/assets/images/pk_commercial_plaza_1797761725350.jpg"
  ],
  ["SHOWROOM" /* SHOWROOM */]: [
    "/src/assets/images/pk_showroom_atrium_1797761740368.jpg",
    "/src/assets/images/rwp_retail_arcade_1797759705849.jpg",
    "/src/assets/images/pk_commercial_plaza_1797761725350.jpg"
  ],
  ["WAREHOUSE" /* WAREHOUSE */]: [
    "/src/assets/images/fsd_industrial_warehouse_1797759705524.jpg",
    "/src/assets/images/pk_commercial_plaza_1797761725350.jpg"
  ],
  ["PLOT" /* PLOT */]: [
    "/src/assets/images/pk_residential_plot_1797761725291.jpg",
    "/src/assets/images/pk_margalla_house_1797761724489.jpg",
    "/src/assets/images/pk_courtyard_estate_1797761741467.jpg"
  ]
};
var FLAT_LOCALITIES = PAKISTAN_GEOGRAPHY.flatMap(
  (prov) => prov.cities.flatMap(
    (city) => city.colonies.map((col) => ({
      province: prov.name,
      city: city.name,
      lat: city.lat,
      lng: city.lng,
      colony: col.name,
      zoneType: col.zoneType
    }))
  )
);
var CATEGORIES = [
  "APARTMENT" /* APARTMENT */,
  "HOUSE" /* HOUSE */,
  "COMMERCIAL" /* COMMERCIAL */,
  "RETAIL" /* RETAIL */,
  "HOUSE" /* HOUSE */,
  "APARTMENT" /* APARTMENT */,
  "PLOT" /* PLOT */,
  "SHOWROOM" /* SHOWROOM */,
  "WAREHOUSE" /* WAREHOUSE */
];
var APT_NAMES = [
  "Skyline Residency",
  "Ocean Crest Tower",
  "Pearl Courtyard",
  "Margalla Heights",
  "Canal View Suites",
  "Signature Grand",
  "Emerald Apartments",
  "Royal Terrace",
  "Horizon Plaza Homes",
  "Serene Gardens"
];
var HOUSE_NAMES = [
  "Executive Villa",
  "Spanish Courtyard House",
  "Corner Designer Bungalow",
  "Modern Family Residence",
  "Park-Facing Residence",
  "Boulevard Luxury Home",
  "Heritage Terrace Villa",
  "Garden View House"
];
var COMMERCIAL_NAMES = [
  "Nexus Corporate Suite",
  "Tech Tower Floor",
  "Executive Business Center",
  "Meridian Office Wing",
  "Capital Trade Suite",
  "Central Atrium Office"
];
var RETAIL_NAMES = [
  "Arcade Corner Shop",
  "Grand Promenade Unit",
  "Main Boulevard Outlet",
  "City Walk Retail Bay",
  "Commercial Plaza Shop"
];
var SHOWROOM_NAMES = [
  "Flagship Display Showroom",
  "Double-Height Glass Showroom",
  "Main Road Auto & Retail Hall",
  "Boulevard Corner Showroom"
];
var WAREHOUSE_NAMES = [
  "Industrial Logistics Bay",
  "Covered Storage & Yard",
  "Motorway Access Depot",
  "Export Zone Warehouse"
];
var PLOT_NAMES = [
  "Corner Residential Plot",
  "Park-Facing Boulevard Plot",
  "Commercial Main Road Plot",
  "Masterplan Ready Plot"
];
var FURNISHING_OPTS = [
  "FURNISHED",
  "SEMI_FURNISHED",
  "UNFURNISHED"
];
var CITY_UTILITIES = {
  Karachi: ["K-Electric Power", "SSGC Gas", "Water Line & Boring", "Fiber Internet", "Standby Generator"],
  Lahore: ["LESCO Electricity", "SNGPL Gas", "Clean Water Supply", "Fiber Internet", "Solar Net-Metering"],
  Islamabad: ["IESCO Power", "SNGPL Gas", "CDA Water Supply", "Fiber Internet", "Solar Backup Ready"],
  Rawalpindi: ["IESCO Power", "SNGPL Gas", "Tube-Well Water", "Fiber Internet", "UPS Wiring"],
  Faisalabad: ["FESCO Power", "SNGPL Gas", "Water Supply", "Industrial Fiber", "3-Phase Meter"],
  default: ["Grid Electricity", "Natural Gas Line", "Municipal Water", "Broadband Fiber", "Backup Solar Ready"]
};
var CITY_AMENITIES = {
  Karachi: ["Main Arterial Boulevard (0.5 km)", "Hospital & Pharmacy (1.4 km)", "Supermarket & Dining (0.8 km)", "Mosque & Community Park (0.4 km)"],
  Lahore: ["Ring Road Approach (2.1 km)", "Top Schools & Colleges (1.2 km)", "Commercial Market (0.7 km)", "Family Park & Jogging Track (0.3 km)"],
  Islamabad: ["Metro / Expressway Link (1.0 km)", "Markaz Shopping Area (0.6 km)", "Medical Center (1.5 km)", "Green Belt & Walking Trail (0.3 km)"],
  default: ["Main Commercial Market (0.6 km)", "Hospital & Clinic (1.8 km)", "School & Mosque (0.5 km)", "Public Transport Stop (0.9 km)"]
};
function cityMultiplier(city) {
  if (city === "Karachi" || city === "Lahore" || city === "Islamabad") return 1.25;
  if (city === "Rawalpindi" || city === "Faisalabad" || city === "Multan" || city === "Sialkot") return 0.92;
  return 0.78;
}
function buildAgencyEmail(brandName, code) {
  const slug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14);
  return `desk+${slug || code.toLowerCase()}@demo.estateos.pk`;
}
function toWhatsappDigits(phone) {
  const digits = phone.replace(/[^\d]/g, "");
  return digits.startsWith("92") ? digits : `92${digits.replace(/^0/, "")}`;
}
function getAgencyByIdPublic(id) {
  const flagship = FLAGSHIP_AGENCIES.find((a) => a.id === id);
  if (flagship) return flagship;
  if (id.startsWith("ag-syn-")) {
    const idx = Number(id.replace("ag-syn-", ""));
    if (Number.isInteger(idx) && idx >= 0 && idx < TOTAL_SYNTHETIC_AGENCIES) {
      return generateSyntheticAgencyAt(idx);
    }
  }
  return null;
}
function enrichAgencyPublic(ag) {
  return {
    ...ag,
    email: buildAgencyEmail(ag.brandName, ag.agencyCode),
    whatsapp: toWhatsappDigits(ag.phoneMasked),
    officeHours: "Mon \u2013 Sat \xB7 10:00 AM \u2013 7:00 PM PKT",
    activeListingsCount: ag.id.startsWith("ag-syn-") ? 8 + Number(ag.id.slice(-3)) % 34 : 42
  };
}
function rotatedGallery(cat, idx) {
  const pool = LOCAL_GALLERY[cat] || LOCAL_GALLERY["APARTMENT" /* APARTMENT */];
  const out = [];
  const count = Math.min(pool.length, 4);
  for (let i = 0; i < count; i++) {
    out.push(pool[(idx + i) % pool.length]);
  }
  return out;
}
function buildTitleAndSize(cat, idx, colony) {
  if (cat === "APARTMENT" /* APARTMENT */) {
    const beds = 1 + idx % 4;
    const name = APT_NAMES[idx % APT_NAMES.length];
    const sqFt = 950 + beds * 480 + idx % 5 * 90;
    return {
      title: `${name} \u2014 Unit ${idx % 24 + 1}${String.fromCharCode(65 + idx % 4)}`,
      unitLabel: `${beds}-Bed Modern Apartment`,
      areaLabel: `${sqFt.toLocaleString("en-US")} sq ft`,
      bedrooms: beds,
      bathrooms: Math.min(beds + 1, 5),
      parkingSpaces: beds >= 3 ? 2 : 1,
      floorLevel: `Floor ${1 + idx % 14}`,
      baseRent: 65e3 + beds * 38e3 + idx % 7 * 8500,
      baseSale: 145e5 + beds * 92e5 + idx % 6 * 24e5
    };
  }
  if (cat === "HOUSE" /* HOUSE */) {
    const sizes = [
      { label: "5 Marla (1,125 sq ft)", beds: 3, mult: 0.72 },
      { label: "10 Marla (2,250 sq ft)", beds: 4, mult: 1 },
      { label: "1 Kanal (4,500 sq ft)", beds: 5, mult: 1.65 },
      { label: "2 Kanal (9,000 sq ft)", beds: 6, mult: 2.6 }
    ];
    const sz = sizes[idx % sizes.length];
    const name = HOUSE_NAMES[idx % HOUSE_NAMES.length];
    return {
      title: `${name} \u2014 ${colony.split(" ")[0]} #${idx % 180 + 1}`,
      unitLabel: `${sz.label.split(" (")[0]} Residence`,
      areaLabel: sz.label,
      bedrooms: sz.beds,
      bathrooms: sz.beds + 1,
      parkingSpaces: sz.beds >= 5 ? 3 : 2,
      floorLevel: idx % 3 === 0 ? "Single Storey" : "Double Storey + Basement",
      baseRent: Math.round((165e3 + idx % 5 * 18e3) * sz.mult),
      baseSale: Math.round((42e6 + idx % 6 * 35e5) * sz.mult)
    };
  }
  if (cat === "COMMERCIAL" /* COMMERCIAL */) {
    const sqFt = 1200 + idx % 8 * 450;
    return {
      title: `${COMMERCIAL_NAMES[idx % COMMERCIAL_NAMES.length]} ${idx % 12 + 2}0${idx % 9}`,
      unitLabel: "Grade-A Corporate Office",
      areaLabel: `${sqFt.toLocaleString("en-US")} sq ft`,
      bedrooms: 0,
      bathrooms: 2,
      parkingSpaces: 2 + idx % 4,
      floorLevel: `Floor ${2 + idx % 11}`,
      baseRent: Math.round(sqFt * 125),
      baseSale: Math.round(sqFt * 28e3)
    };
  }
  if (cat === "RETAIL" /* RETAIL */) {
    const sqFt = 380 + idx % 6 * 140;
    return {
      title: `${RETAIL_NAMES[idx % RETAIL_NAMES.length]} G-${String(idx % 40 + 1).padStart(2, "0")}`,
      unitLabel: "Prime Ground-Floor Retail",
      areaLabel: `${sqFt.toLocaleString("en-US")} sq ft`,
      bedrooms: 0,
      bathrooms: 1,
      parkingSpaces: 1,
      floorLevel: "Ground Floor",
      baseRent: Math.round(sqFt * 165),
      baseSale: Math.round(sqFt * 42e3)
    };
  }
  if (cat === "SHOWROOM" /* SHOWROOM */) {
    const sqFt = 1800 + idx % 6 * 550;
    return {
      title: `${SHOWROOM_NAMES[idx % SHOWROOM_NAMES.length]} #${idx % 45 + 1}`,
      unitLabel: "Wide-Span Commercial Showroom",
      areaLabel: `${sqFt.toLocaleString("en-US")} sq ft`,
      bedrooms: 0,
      bathrooms: 2,
      parkingSpaces: 4,
      floorLevel: "Ground + Mezzanine",
      baseRent: Math.round(sqFt * 115),
      baseSale: Math.round(sqFt * 31e3)
    };
  }
  if (cat === "WAREHOUSE" /* WAREHOUSE */) {
    const kanal = 1 + idx % 5;
    return {
      title: `${WAREHOUSE_NAMES[idx % WAREHOUSE_NAMES.length]} W-${idx % 90 + 1}`,
      unitLabel: "Industrial Storage & Loading Yard",
      areaLabel: `${kanal} Kanal Covered`,
      bedrooms: 0,
      bathrooms: 2,
      parkingSpaces: 5,
      floorLevel: "Single-Span Industrial",
      baseRent: kanal * 145e3 + idx % 4 * 25e3,
      baseSale: kanal * 34e6
    };
  }
  const plotSizes = ["5 Marla", "10 Marla", "1 Kanal", "500 sq yd"];
  const pSize = plotSizes[idx % plotSizes.length];
  const pMult = pSize === "5 Marla" ? 0.55 : pSize === "10 Marla" ? 0.95 : 1.7;
  return {
    title: `${PLOT_NAMES[idx % PLOT_NAMES.length]} P-${idx % 300 + 1}`,
    unitLabel: `${pSize} Developed Plot`,
    areaLabel: pSize,
    bedrooms: 0,
    bathrooms: 0,
    parkingSpaces: 0,
    floorLevel: "Open Land",
    baseRent: 0,
    baseSale: Math.round((285e5 + idx % 8 * 28e5) * pMult)
  };
}
function generateCatalogPropertyAt(index) {
  const loc = FLAT_LOCALITIES[index % FLAT_LOCALITIES.length];
  const cat = CATEGORIES[index % CATEGORIES.length];
  const mode = cat === "PLOT" /* PLOT */ ? "SALE" /* SALE */ : index % 5 === 0 ? "BOTH" /* BOTH */ : index % 2 === 0 ? "RENT" /* RENT */ : "SALE" /* SALE */;
  const agency = index < FLAGSHIP_AGENCIES.length * 10 ? FLAGSHIP_AGENCIES[index % FLAGSHIP_AGENCIES.length] : generateSyntheticAgencyAt(index % TOTAL_SYNTHETIC_AGENCIES);
  const spec = buildTitleAndSize(cat, index, loc.colony);
  const mult = cityMultiplier(loc.city);
  const monthlyRentPkr = mode === "SALE" /* SALE */ ? 0 : Math.round(spec.baseRent * mult / 1e3) * 1e3;
  const salePricePkr = mode === "RENT" /* RENT */ ? monthlyRentPkr : Math.round(spec.baseSale * mult / 1e5) * 1e5;
  const jitterLat = Number((loc.lat + (index * 11 % 97 - 48) * 12e-4).toFixed(6));
  const jitterLng = Number((loc.lng + (index * 17 % 97 - 48) * 12e-4).toFixed(6));
  const gallery = rotatedGallery(cat, index);
  const furnishing = FURNISHING_OPTS[index % FURNISHING_OPTS.length];
  const yearBuilt = 2015 + index % 12;
  const utilities = CITY_UTILITIES[loc.city] || CITY_UTILITIES.default;
  const amenities = CITY_AMENITIES[loc.city] || CITY_AMENITIES.default;
  const features = [
    cat === "PLOT" /* PLOT */ ? "Clear Society Allotment" : "24/7 Gated Security",
    mode === "RENT" /* RENT */ ? "Flexible 12-Month Lease" : "Registry & Transfer Ready",
    furnishing === "FURNISHED" ? "Ready-to-Move Interiors" : "Modern Tile & Ceiling Work",
    spec.parkingSpaces > 0 ? `Dedicated Parking (${spec.parkingSpaces} bays)` : "Wide Asphalt Boulevard Access",
    "CCTV Street Monitoring",
    "Backup Power Provision"
  ];
  const createdDay = 1 + index % 28;
  const createdMonth = 1 + index % 12;
  const createdAt = `2026-${String(createdMonth).padStart(2, "0")}-${String(createdDay).padStart(2, "0")}T09:00:00Z`;
  return {
    id: `prop-cat-${String(index + 1).padStart(5, "0")}`,
    agencyId: agency.id,
    agencyName: agency.brandName,
    title: spec.title,
    unitLabel: spec.unitLabel,
    category: cat,
    listingMode: mode,
    pricePkr: salePricePkr,
    monthlyRentPkr,
    securityDepositPkr: monthlyRentPkr > 0 ? monthlyRentPkr * 2 : 0,
    areaLabel: spec.areaLabel,
    bedrooms: spec.bedrooms,
    bathrooms: spec.bathrooms,
    parkingSpaces: spec.parkingSpaces,
    floorLevel: spec.floorLevel,
    yearBuilt,
    furnishing,
    utilities,
    features,
    province: loc.province,
    city: loc.city,
    colony: loc.colony,
    formattedAddress: `Plot ${index % 350 + 1}, ${loc.colony}, ${loc.city}, ${loc.province}`,
    latitude: jitterLat,
    longitude: jitterLng,
    placeId: `ChIJ-demo-cat-${index + 1}`,
    serviceRadiusKm: 12 + index % 15,
    imageUrl: gallery[0],
    gallery,
    fallbackCategory: cat,
    landlordName: `${agency.brandName} Managed Portfolio`,
    tenantName: null,
    status: "LISTED",
    highlightNote: `${spec.floorLevel} \xB7 ${furnishing.replace("_", " ")} \xB7 Built ${yearBuilt}`,
    description: `Spacious ${spec.unitLabel.toLowerCase()} located in the sought-after ${loc.colony} neighborhood of ${loc.city}, ${loc.province}. Offering ${spec.areaLabel} of well-planned space, reliable utilities, proximity to major commercial hubs, and direct management support by ${agency.brandName}. All demo listing specs and prices are clearly attributed as DEMO_DATA.`,
    nearbyAmenities: amenities,
    agencyPhone: agency.phoneMasked,
    agencyWhatsapp: toWhatsappDigits(agency.phoneMasked),
    agencyEmail: buildAgencyEmail(agency.brandName, agency.agencyCode),
    agencyLicense: agency.licenseNo,
    isSynthetic: true,
    sourceName: "DEMO_DATA",
    createdAt
  };
}
function enrichFlagshipProperty(p) {
  const agency = FLAGSHIP_AGENCIES.find((a) => a.id === p.agencyId) ?? FLAGSHIP_AGENCIES[0];
  const gallery = p.gallery?.length ? p.gallery : [p.imageUrl, ...LOCAL_GALLERY[p.category].filter((img) => img !== p.imageUrl)].slice(0, 4);
  return {
    ...p,
    gallery,
    parkingSpaces: p.parkingSpaces ?? (p.category === "PLOT" /* PLOT */ ? 0 : 2),
    floorLevel: p.floorLevel ?? (p.category === "APARTMENT" /* APARTMENT */ ? "Floor 14" : "Double Storey"),
    yearBuilt: p.yearBuilt ?? 2023,
    furnishing: p.furnishing ?? "SEMI_FURNISHED",
    securityDepositPkr: p.securityDepositPkr ?? (p.monthlyRentPkr ? p.monthlyRentPkr * 2 : 0),
    utilities: p.utilities ?? (CITY_UTILITIES[p.city] || CITY_UTILITIES.default),
    features: p.features ?? [
      "Verified Flagship Portfolio Listing",
      "24/7 Gated Security & CCTV",
      "Backup Power Provision",
      "Direct Agency Viewing Scheduling"
    ],
    description: p.description ?? `Flagship ${p.unitLabel.toLowerCase()} in ${p.colony}, ${p.city} (${p.areaLabel}). Professionally managed by ${agency.brandName} with transparent documentation, append-only escrow ledger support, and 3D satellite location pin.`,
    agencyPhone: agency.phoneMasked,
    agencyWhatsapp: toWhatsappDigits(agency.phoneMasked),
    agencyEmail: buildAgencyEmail(agency.brandName, agency.agencyCode),
    agencyLicense: agency.licenseNo
  };
}
function getCatalogPropertyById(id) {
  if (!id.startsWith("prop-cat-")) return null;
  const idx = Number(id.replace("prop-cat-", "")) - 1;
  if (!Number.isInteger(idx) || idx < 0 || idx >= TOTAL_CATALOG_PROPERTIES) return null;
  return generateCatalogPropertyAt(idx);
}
function queryAllPublicListings(flagshipList, params) {
  const province = (params.province || "").trim().toLowerCase();
  const city = (params.city || "").trim().toLowerCase();
  const colony = (params.colony || "").trim().toLowerCase();
  const category = (params.category || "").trim().toUpperCase();
  const mode = (params.mode || "").trim().toUpperCase();
  const q = (params.q || "").trim().toLowerCase();
  const agencyId = (params.agencyId || "").trim();
  const minPrice = params.minPrice && params.minPrice > 0 ? params.minPrice : 0;
  const maxPrice = params.maxPrice && params.maxPrice > 0 ? params.maxPrice : Infinity;
  const minBeds = params.minBeds && params.minBeds > 0 ? params.minBeds : 0;
  const sort = params.sort || "newest";
  const matches = (p) => {
    if (p.status === "ARCHIVED") return false;
    if (province && p.province.toLowerCase() !== province) return false;
    if (city && p.city.toLowerCase() !== city) return false;
    if (colony && !p.colony.toLowerCase().includes(colony)) return false;
    if (category && category !== "ALL" && p.category !== category) return false;
    if (mode && mode !== "ALL" && p.listingMode !== mode && p.listingMode !== "BOTH" /* BOTH */) return false;
    if (agencyId && p.agencyId !== agencyId) return false;
    const effectivePrice = mode === "RENT" ? p.monthlyRentPkr || p.pricePkr : p.pricePkr;
    if (effectivePrice < minPrice || effectivePrice > maxPrice) return false;
    if (minBeds > 0 && p.bedrooms < minBeds) return false;
    if (q && !`${p.title} ${p.city} ${p.colony} ${p.province} ${p.agencyName} ${p.unitLabel} ${p.category}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  };
  const page = Math.max(1, params.page);
  const limit = Math.min(60, Math.max(1, params.limit));
  const startOffset = (page - 1) * limit;
  const totalAvailable = flagshipList.length + TOTAL_CATALOG_PROPERTIES;
  const hasFilter = Boolean(
    province || city || colony || category && category !== "ALL" || mode && mode !== "ALL" || q || agencyId || minPrice > 0 || maxPrice < Infinity || minBeds > 0 || sort !== "newest"
  );
  if (!hasFilter) {
    const items = [];
    for (let i = startOffset; i < Math.min(startOffset + limit, totalAvailable); i++) {
      if (i < flagshipList.length) {
        items.push({ ...enrichFlagshipProperty(flagshipList[i]), tenantName: null });
      } else {
        items.push({ ...generateCatalogPropertyAt(i - flagshipList.length), tenantName: null });
      }
    }
    return {
      total: totalAvailable,
      page,
      limit,
      totalPages: Math.ceil(totalAvailable / limit),
      uniquePhotoAssets: Object.values(CORE_MEDIA).length - 1 + 12,
      items
    };
  }
  const allMatched = [];
  for (const fp of flagshipList) {
    const enriched = enrichFlagshipProperty(fp);
    if (matches(enriched)) allMatched.push({ ...enriched, tenantName: null });
  }
  for (let i = 0; i < TOTAL_CATALOG_PROPERTIES; i++) {
    const cp = generateCatalogPropertyAt(i);
    if (matches(cp)) allMatched.push({ ...cp, tenantName: null });
  }
  if (sort === "price_asc") {
    allMatched.sort((a, b) => mode === "RENT" ? a.monthlyRentPkr - b.monthlyRentPkr : a.pricePkr - b.pricePkr);
  } else if (sort === "price_desc") {
    allMatched.sort((a, b) => mode === "RENT" ? b.monthlyRentPkr - a.monthlyRentPkr : b.pricePkr - a.pricePkr);
  } else if (sort === "newest") {
    allMatched.sort((a, b) => b.createdAt > a.createdAt ? 1 : -1);
  }
  return {
    total: allMatched.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(allMatched.length / limit)),
    uniquePhotoAssets: 17,
    items: allMatched.slice(startOffset, startOffset + limit)
  };
}

// server/gemini.ts
import { GoogleGenAI } from "@google/genai";
var copilotSchema = {
  type: "object",
  properties: {
    kind: {
      type: "string",
      enum: [
        "LEASE_TERMINATION",
        "RENT_WAIVER",
        "PAYOUT_RELEASE",
        "ROLE_CHANGE",
        "REMINDER_DRAFT",
        "MAINTENANCE_TRIAGE",
        "YIELD_SUMMARY",
        "PROPERTY_MATCH"
      ]
    },
    title: { type: "string" },
    summary: { type: "string" },
    draftContent: { type: "string" },
    requiresApproval: { type: "boolean" },
    amountPkr: { type: ["number", "null"] }
  },
  required: ["kind", "title", "summary", "draftContent", "requiresApproval"]
};
async function runEstateCopilot(params) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw Object.assign(
      new Error("GEMINI_API_KEY is not configured. Add it in Settings -> Secrets to enable live AI Copilot analysis."),
      { statusCode: 503 }
    );
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    system_instruction: "You are the EstateOS Property Operations Copilot for a multi-tenant Pakistan real estate platform. Provide concise, practical, PKR-denominated operational recommendations. CRITICAL HUMAN-IN-THE-LOOP RULE: Whenever the action involves LEASE_TERMINATION, RENT_WAIVER, PAYOUT_RELEASE, or ROLE_CHANGE, you MUST set requiresApproval to true. For informational drafts/triage/yield/matching set requiresApproval to false.",
    input: `Portfolio Context (strictly scoped to current agency):
${params.contextSummary}

Operator Request:
${params.prompt}`,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: copilotSchema
    }
  });
  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw Object.assign(new Error("AI Copilot returned an empty response."), { statusCode: 502 });
  }
  const parsed = JSON.parse(raw);
  const highRiskKinds = /* @__PURE__ */ new Set(["LEASE_TERMINATION", "RENT_WAIVER", "PAYOUT_RELEASE", "ROLE_CHANGE"]);
  return {
    ...parsed,
    // Enforce Human-in-the-Loop safeguard server-side regardless of model output
    requiresApproval: parsed.requiresApproval || highRiskKinds.has(parsed.kind),
    amountPkr: typeof parsed.amountPkr === "number" ? parsed.amountPkr : null
  };
}

// src/db/importer.ts
import { z } from "zod";
function maskCnic(raw) {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 4) return "*****";
  return `*****-*******-${digits.slice(-1)}`;
}
function maskNtn(raw) {
  if (!raw) return null;
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, "");
  if (cleaned.length < 3) return "NTN-****";
  return `NTN-****-${cleaned.slice(-2)}`;
}
function normalizeAndMaskPkPhone(raw) {
  if (!raw) return { valid: false, masked: "UNPROVIDED" };
  const digits = raw.replace(/\D/g, "");
  const isMobile = digits.length === 11 && digits.startsWith("03") || digits.length === 12 && digits.startsWith("923");
  const isLandline = digits.length >= 10 && digits.length <= 12 && (digits.startsWith("0") || digits.startsWith("92"));
  if (!isMobile && !isLandline) {
    return { valid: false, masked: "INVALID_PK_PHONE" };
  }
  const normalized = digits.startsWith("92") ? `+${digits}` : `+92${digits.slice(1)}`;
  const masked = `${normalized.slice(0, 5)}-XXXX-${normalized.slice(-3)}`;
  return { valid: true, masked };
}
var importRowSchema = z.object({
  agency_code: z.string().trim().min(2).max(40),
  brand_name: z.string().trim().min(2).max(160),
  province: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  colony: z.string().trim().min(2).max(120),
  property_title: z.string().trim().min(3).max(200),
  category: z.enum(["APARTMENT", "HOUSE", "COMMERCIAL", "RETAIL", "PLOT", "WAREHOUSE", "SHOWROOM"]),
  listing_mode: z.enum(["RENT", "SALE", "BOTH"]),
  price_pkr: z.coerce.number().positive().max(5e10),
  cnic: z.string().optional(),
  ntn: z.string().optional(),
  phone: z.string().optional(),
  source_name: z.string().trim().max(80).default("VERIFIED_UPLOAD")
});
function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}
function processBulkImport(rawInput, format, sourceName = "VERIFIED_UPLOAD") {
  let rows = [];
  const errors = [];
  try {
    if (format === "json") {
      const parsed = JSON.parse(rawInput);
      rows = Array.isArray(parsed) ? parsed : [parsed];
    } else {
      const lines = rawInput.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        return {
          totalRows: 0,
          validCount: 0,
          duplicateCount: 0,
          rejectedCount: 1,
          accepted: [],
          errors: [{ row: 1, reason: "CSV must include a header row and at least one data row." }]
        };
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h] = cols[idx] ?? "";
        });
        rows.push(obj);
      }
    }
  } catch (err) {
    return {
      totalRows: 0,
      validCount: 0,
      duplicateCount: 0,
      rejectedCount: 1,
      accepted: [],
      errors: [{ row: 1, reason: err instanceof Error ? err.message : "Unable to parse input payload." }]
    };
  }
  const seenKeys = /* @__PURE__ */ new Set();
  const accepted = [];
  let duplicateCount = 0;
  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    const parsed = importRowSchema.safeParse({
      ...row,
      category: typeof row.category === "string" ? row.category.toUpperCase() : row.category,
      listing_mode: typeof row.listing_mode === "string" ? row.listing_mode.toUpperCase() : row.listing_mode,
      source_name: row.source_name || sourceName
    });
    if (!parsed.success) {
      errors.push({
        row: rowNumber,
        reason: parsed.error.issues.map((iss) => `${iss.path.join(".")}: ${iss.message}`).join("; ")
      });
      return;
    }
    const d = parsed.data;
    const dedupeKey = `${d.agency_code.toLowerCase()}::${d.city.toLowerCase()}::${d.property_title.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) {
      duplicateCount++;
      errors.push({ row: rowNumber, reason: "Duplicate agency + city + property_title entry skipped." });
      return;
    }
    seenKeys.add(dedupeKey);
    const phone = normalizeAndMaskPkPhone(d.phone);
    accepted.push({
      agency_code: d.agency_code,
      brand_name: d.brand_name,
      province: d.province,
      city: d.city,
      colony: d.colony,
      property_title: d.property_title,
      category: d.category,
      listing_mode: d.listing_mode,
      price_pkr: d.price_pkr,
      cnic_masked: maskCnic(d.cnic),
      ntn_masked: maskNtn(d.ntn),
      phone_masked: phone.masked,
      phone_valid: phone.valid,
      source_name: d.source_name,
      is_synthetic: false
    });
  });
  return {
    totalRows: rows.length,
    validCount: accepted.length,
    duplicateCount,
    rejectedCount: errors.length - duplicateCount,
    accepted,
    errors
  };
}

// server.ts
var app = express();
var PORT = Number(process.env.PORT || 3e3);
var isProduction = process.env.NODE_ENV === "production";
setUserStatusResolver((userId) => {
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  return {
    isActive: user.isActive,
    role: user.role,
    agencyId: user.agencyId,
    fullName: user.fullName
  };
});
function isSafeExternalOrRelativeUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: isProduction ? {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: [
          "'self'",
          "data:",
          "blob:",
          "https://maps.googleapis.com",
          "https://maps.gstatic.com",
          "https://*.googleapis.com",
          "https://*.gstatic.com",
          "https://*.ggpht.com",
          "https://*.googleusercontent.com"
        ],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://maps.googleapis.com",
          "https://maps.gstatic.com",
          "https://*.googleapis.com",
          "https://*.gstatic.com",
          "https://accounts.google.com"
        ],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://accounts.google.com"],
        fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
        connectSrc: [
          "'self'",
          "https://maps.googleapis.com",
          "https://maps.gstatic.com",
          "https://*.googleapis.com",
          "https://*.gstatic.com",
          "https://*.google.com",
          "https://accounts.google.com"
        ],
        workerSrc: ["'self'", "blob:"],
        frameSrc: ["'self'", "https://*.google.com", "https://accounts.google.com"],
        frameAncestors: ["'self'", "https://*.google.com", "https://*.run.app"]
      }
    } : false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: false,
    frameguard: false
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
var rateBuckets = /* @__PURE__ */ new Map();
function rateLimit(maxRequests, windowMs) {
  return (req, res, next) => {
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
      res.status(429).json({ error: "Too many requests. Please slow down and try again shortly." });
      return;
    }
    next();
  };
}
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});
function safeCsvCell(value) {
  const str = String(value ?? "");
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (neutralized.includes(",") || neutralized.includes('"') || neutralized.includes("\n")) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "EstateOS API",
    databaseMode: process.env.DATABASE_URL ? "postgresql-configured" : "in-memory-demo-store",
    aiCopilotConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    mapsKeyConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY?.trim()),
    syntheticAgencyScale: TOTAL_SYNTHETIC_AGENCIES,
    totalCatalogProperties: db.properties.length + TOTAL_CATALOG_PROPERTIES,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});
function resolveBaseUrl(req) {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  const proto = req.headers["x-forwarded-proto"]?.split(",")[0]?.trim() || req.protocol || "https";
  const host = req.headers["x-forwarded-host"]?.split(",")[0]?.trim() || req.get("host") || "localhost:3000";
  return `${proto}://${host}`.replace(/\/+$/, "");
}
app.get("/robots.txt", (req, res) => {
  const baseUrl = resolveBaseUrl(req);
  res.type("text/plain").send(`User-agent: *
Allow: /
Sitemap: ${baseUrl}/sitemap.xml
`);
});
app.get("/sitemap.xml", (req, res) => {
  const baseUrl = resolveBaseUrl(req);
  const xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/#/properties`,
    `${baseUrl}/#/agencies`,
    `${baseUrl}/#/map`,
    `${baseUrl}/#/contact`
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${xmlEscape(u)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`).join("\n")}
</urlset>`;
  res.type("application/xml").send(body);
});
function getOptionalAuth(req) {
  const found = extractToken(req);
  if (!found) return null;
  return verifySessionToken(found.token);
}
app.get("/api/geography", requireAuth, (_req, res) => {
  res.json({ provinces: PAKISTAN_GEOGRAPHY });
});
app.get("/api/public/listings", requireAuth, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));
  const minPrice = Number(req.query.minPrice || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const minBeds = Number(req.query.minBeds || 0);
  const result = queryAllPublicListings(db.properties, {
    page,
    limit,
    province: typeof req.query.province === "string" ? req.query.province : "",
    city: typeof req.query.city === "string" ? req.query.city : "",
    colony: typeof req.query.colony === "string" ? req.query.colony : "",
    category: typeof req.query.category === "string" ? req.query.category : "",
    mode: typeof req.query.mode === "string" ? req.query.mode : "",
    q: typeof req.query.q === "string" ? req.query.q : "",
    agencyId: typeof req.query.agencyId === "string" ? req.query.agencyId : "",
    minPrice: Number.isFinite(minPrice) && minPrice > 0 ? minPrice : void 0,
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : void 0,
    minBeds: Number.isFinite(minBeds) && minBeds > 0 ? minBeds : void 0,
    sort: typeof req.query.sort === "string" ? req.query.sort : "newest"
  });
  res.json(result);
});
app.get("/api/public/listings/:id", requireAuth, (req, res) => {
  const flagship = db.properties.find((p) => p.id === req.params.id && p.status !== "ARCHIVED");
  const property = flagship ? { ...enrichFlagshipProperty(flagship), tenantName: void 0 } : getCatalogPropertyById(req.params.id);
  if (!property) {
    res.status(404).json({ error: "Listing not found." });
    return;
  }
  const agencyRaw = getAgencyByIdPublic(property.agencyId);
  const agency = agencyRaw ? enrichAgencyPublic(agencyRaw) : null;
  const similarRes = queryAllPublicListings(db.properties, {
    page: 1,
    limit: 5,
    city: property.city,
    category: property.category
  });
  const similar = similarRes.items.filter((s) => s.id !== property.id).slice(0, 4);
  res.json({ property, agency, similar });
});
app.get("/api/public/agencies", requireAuth, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(48, Math.max(6, Number(req.query.limit || 18)));
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  const province = typeof req.query.province === "string" ? req.query.province.trim().toLowerCase() : "";
  const city = typeof req.query.city === "string" ? req.query.city.trim().toLowerCase() : "";
  const tier = typeof req.query.tier === "string" ? req.query.tier.trim().toUpperCase() : "";
  const hasFilter = Boolean(q || province || city || tier && tier !== "ALL");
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
      items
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
    if (tier && tier !== "ALL" && ag.planTier !== tier) continue;
    if (q && !`${ag.brandName} ${ag.agencyCode} ${ag.city} ${ag.colony} ${ag.province}`.toLowerCase().includes(q)) {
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
    items: matched
  });
});
app.get("/api/public/agencies/:id", requireAuth, (req, res) => {
  const agencyRaw = getAgencyByIdPublic(req.params.id);
  if (!agencyRaw) {
    res.status(404).json({ error: "Agency not found." });
    return;
  }
  const agency = enrichAgencyPublic(agencyRaw);
  const byAgency = queryAllPublicListings(db.properties, {
    page: 1,
    limit: 12,
    agencyId: agency.id
  });
  const listings = byAgency.items.length > 0 ? byAgency.items : queryAllPublicListings(db.properties, { page: 1, limit: 8, city: agency.city }).items;
  res.json({ agency, listings });
});
var viewingRequestSchema = z2.object({
  propertyId: z2.string().min(2).max(80),
  visitorName: z2.string().trim().min(2).max(120),
  visitorEmail: z2.string().trim().email().max(180),
  visitorPhone: z2.string().trim().min(8).max(24),
  preferredDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pinLatitude: z2.number().min(23).max(38).nullable().optional(),
  pinLongitude: z2.number().min(60).max(78).nullable().optional(),
  notes: z2.string().trim().max(500).optional()
});
app.post("/api/public/viewings", requireAuth, rateLimit(20, 6e4), (req, res) => {
  const parsed = viewingRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid viewing request.", details: parsed.error.issues });
    return;
  }
  const property = db.properties.find((p) => p.id === parsed.data.propertyId) ?? getCatalogPropertyById(parsed.data.propertyId);
  if (!property) {
    res.status(404).json({ error: "Selected property not found." });
    return;
  }
  const optAuth = getOptionalAuth(req);
  const phone = normalizeAndMaskPkPhone(parsed.data.visitorPhone);
  const record = {
    id: `vw-${crypto3.randomUUID().slice(0, 8)}`,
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
    status: "REQUESTED",
    notes: parsed.data.notes ?? "",
    userId: optAuth?.sub ?? null,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.viewings.unshift(record);
  appendAuditLog({
    agencyId: property.agencyId,
    actorUserId: optAuth?.sub ?? null,
    actorName: parsed.data.visitorName,
    actorRole: optAuth?.role ?? "PUBLIC_VISITOR",
    action: "VIEWING_REQUESTED",
    entityType: "viewing",
    entityId: record.id,
    metadata: { propertyId: property.id, preferredDate: record.preferredDate }
  });
  res.status(201).json(record);
});
var inquirySchema = z2.object({
  agencyId: z2.string().min(2).max(80),
  propertyId: z2.string().max(80).nullable().optional(),
  senderName: z2.string().trim().min(2).max(120),
  senderEmail: z2.string().trim().email().max(180),
  senderPhone: z2.string().trim().min(7).max(24),
  channel: z2.enum(["MESSAGE", "WHATSAPP", "CALLBACK", "EMAIL"]).default("MESSAGE"),
  message: z2.string().trim().min(5).max(1e3)
});
app.post("/api/public/inquiries", requireAuth, rateLimit(25, 6e4), (req, res) => {
  const parsed = inquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please complete all required contact fields.", details: parsed.error.issues });
    return;
  }
  const agency = getAgencyByIdPublic(parsed.data.agencyId);
  if (!agency) {
    res.status(404).json({ error: "Selected agency not found." });
    return;
  }
  const property = parsed.data.propertyId ? db.properties.find((p) => p.id === parsed.data.propertyId) ?? getCatalogPropertyById(parsed.data.propertyId) : null;
  const optAuth = getOptionalAuth(req);
  const phone = normalizeAndMaskPkPhone(parsed.data.senderPhone);
  const inquiry = {
    id: `inq-${crypto3.randomUUID().slice(0, 8)}`,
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
    status: "NEW",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.inquiries.unshift(inquiry);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: optAuth?.sub ?? null,
    actorName: parsed.data.senderName,
    actorRole: optAuth?.role ?? "PUBLIC_VISITOR",
    action: "AGENCY_INQUIRY_SENT",
    entityType: "inquiry",
    entityId: inquiry.id,
    metadata: { channel: inquiry.channel, propertyId: inquiry.propertyId }
  });
  res.status(201).json(inquiry);
});
var contactSchema = z2.object({
  fullName: z2.string().trim().min(2).max(120),
  email: z2.string().trim().email().max(180),
  phone: z2.string().trim().min(7).max(24),
  topic: z2.string().trim().min(2).max(80),
  message: z2.string().trim().min(5).max(1200)
});
app.post("/api/public/contact", rateLimit(15, 6e4), (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please fill out all contact fields properly." });
    return;
  }
  const phone = normalizeAndMaskPkPhone(parsed.data.phone);
  const record = {
    id: `msg-${crypto3.randomUUID().slice(0, 8)}`,
    fullName: parsed.data.fullName,
    email: parsed.data.email,
    phoneMasked: phone.valid ? phone.masked : parsed.data.phone.slice(0, 16),
    topic: parsed.data.topic,
    message: parsed.data.message,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.contactMessages.unshift(record);
  res.status(201).json({ id: record.id, status: "received" });
});
app.get("/api/media/manifest", requireAuth, (req, res) => {
  const manifestPath = path.resolve(process.cwd(), "public/assets/manifest.json");
  if (!fs.existsSync(manifestPath)) {
    res.json({
      total_base_assets: 0,
      total_catalog_entries: 0,
      owner_avatar_slot: CORE_MEDIA.ownerAvatar,
      external_urls_used: 0,
      entries: []
    });
    return;
  }
  const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const city = typeof req.query.city === "string" ? req.query.city.trim().toLowerCase() : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim().toUpperCase() : "";
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(60, Math.max(1, Number(req.query.limit || 24)));
  const filtered = raw.entries.filter((e) => {
    if (city && e.city.toLowerCase() !== city) return false;
    if (category && category !== "ALL" && e.category !== category) return false;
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
    entries: filtered.slice(start, start + limit)
  });
});
app.get("/api/auth/config", (_req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || process.env.VITE_GOOGLE_CLIENT_ID?.trim() || "";
  res.json({
    googleOAuthEnabled: Boolean(clientId),
    googleClientId: clientId || null,
    demoMode: true
  });
});
app.get("/api/auth/demo-accounts", (_req, res) => {
  res.json({
    accounts: DEMO_USERS_PUBLIC,
    sandboxPasswordHint: DEMO_SANDBOX_HINT
  });
});
var loginSchema = z2.object({
  email: z2.string().trim().email(),
  password: z2.string().min(4).max(128),
  rememberMe: z2.boolean().optional()
});
var registerSchema = z2.object({
  fullName: z2.string().trim().min(2).max(120),
  email: z2.string().trim().email().max(180),
  phone: z2.string().trim().min(7).max(24).optional(),
  city: z2.string().trim().max(80).optional(),
  province: z2.string().trim().max(80).optional(),
  sourcePlatform: z2.enum(["WEB", "TIKTOK", "YOUTUBE", "FACEBOOK", "INSTAGRAM", "GOOGLE", "DIRECT", "CAMPAIGN", "REFERRAL"]).optional(),
  password: z2.string().min(6).max(128),
  rememberMe: z2.boolean().optional()
});
function setSessionCookie(res, token, rememberMe) {
  const maxAgeMs = rememberMe ? 1e3 * 60 * 60 * 24 * 30 : 1e3 * 60 * 60 * 8;
  res.cookie("estateos_session", token, {
    httpOnly: true,
    sameSite: isProduction ? "none" : "lax",
    secure: isProduction,
    maxAge: maxAgeMs,
    path: "/"
  });
}
function buildPublicUser(user) {
  const agency = user.agencyId ? db.agencies.find((a) => a.id === user.agencyId) ?? null : null;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    agencyId: user.agencyId,
    agencyName: user.role === "CUSTOMER" /* CUSTOMER */ ? "Buyer / Customer Account" : agency ? agency.brandName : "All Agencies (Super Admin)",
    cnicMasked: user.cnicMasked,
    mfaEnabled: user.mfaEnabled
  };
}
function ensureBuyerProfileForUser(user, meta) {
  const existing = db.buyers.find(
    (b) => b.userId === user.id || b.email.toLowerCase() === user.email.toLowerCase()
  );
  if (existing) return existing;
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const created = {
    id: `buy-${crypto3.randomUUID().slice(0, 8)}`,
    userId: user.id,
    primaryAgencyId: null,
    primaryAgencyName: "Direct Portal",
    fullName: user.fullName,
    email: user.email,
    phoneMasked: user.phoneMasked,
    cnicMasked: user.cnicMasked,
    province: meta?.province || "Sindh",
    city: meta?.city || "Karachi",
    kycStatus: "PENDING",
    totalSpentPkr: 0,
    sourcePlatform: meta?.sourcePlatform || "WEB",
    verifiedById: null,
    verifiedByName: null,
    verifiedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso
  };
  db.buyers.unshift(created);
  return created;
}
app.post("/api/auth/register", rateLimit(15, 6e4), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid name, email, and password (min 6 chars)." });
    return;
  }
  const normalizedEmail = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: "An account with this email already exists. Please sign in." });
    return;
  }
  const phone = parsed.data.phone ? normalizeAndMaskPkPhone(parsed.data.phone) : null;
  const newUser = {
    id: `usr-${crypto3.randomUUID().slice(0, 8)}`,
    agencyId: null,
    fullName: parsed.data.fullName,
    email: normalizedEmail,
    passwordHash: hashPassword(parsed.data.password),
    role: "CUSTOMER" /* CUSTOMER */,
    cnicMasked: "Not Provided",
    phoneMasked: phone?.valid ? phone.masked : parsed.data.phone?.slice(0, 18) || "Not Provided",
    mfaEnabled: false,
    isActive: true
  };
  db.users.push(newUser);
  db.savedByUser[newUser.id] = [];
  const buyer = ensureBuyerProfileForUser(newUser, {
    city: parsed.data.city,
    province: parsed.data.province,
    sourcePlatform: parsed.data.sourcePlatform
  });
  const rememberMe = Boolean(parsed.data.rememberMe);
  const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
  const token = signSessionToken(
    {
      sub: newUser.id,
      email: newUser.email,
      fullName: newUser.fullName,
      role: newUser.role,
      agencyId: null
    },
    ttlSeconds,
    { userAgent: req.get("user-agent"), ip: req.ip }
  );
  setSessionCookie(res, token, rememberMe);
  appendAuditLog({
    agencyId: "platform",
    actorUserId: newUser.id,
    actorName: newUser.fullName,
    actorRole: newUser.role,
    action: "USER_REGISTERED",
    entityType: "user",
    entityId: newUser.id,
    metadata: { buyerId: buyer.id, sourcePlatform: buyer.sourcePlatform }
  });
  res.status(201).json({
    token,
    user: buildPublicUser(newUser)
  });
});
app.post("/api/auth/login", rateLimit(15, 6e4), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide a valid email and password." });
    return;
  }
  const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase() && u.isActive);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: "Invalid email or password." });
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
      agencyId: user.agencyId
    },
    ttlSeconds,
    { userAgent: req.get("user-agent"), ip: req.ip }
  );
  setSessionCookie(res, token, rememberMe);
  res.json({
    token,
    user: buildPublicUser(user)
  });
});
app.post("/api/auth/google", rateLimit(15, 6e4), async (req, res) => {
  const schema = z2.object({
    credential: z2.string().min(20).max(4096),
    rememberMe: z2.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Missing Google sign-in credential." });
    return;
  }
  const configuredClientId = process.env.GOOGLE_CLIENT_ID?.trim() || process.env.VITE_GOOGLE_CLIENT_ID?.trim() || "";
  if (!configuredClientId) {
    res.status(503).json({
      error: "Google OAuth is not configured on this server yet. Set GOOGLE_CLIENT_ID in environment variables."
    });
    return;
  }
  try {
    const verifyResp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.credential)}`
    );
    if (!verifyResp.ok) {
      res.status(401).json({ error: "Google token verification failed." });
      return;
    }
    const payload = await verifyResp.json();
    if (payload.aud !== configuredClientId) {
      res.status(401).json({ error: "Google token audience mismatch." });
      return;
    }
    const verified = payload.email_verified === true || payload.email_verified === "true";
    if (!payload.email || !verified) {
      res.status(401).json({ error: "Google account email must be verified." });
      return;
    }
    const normalizedEmail = payload.email.toLowerCase();
    let user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (user && !user.isActive) {
      res.status(403).json({ error: "This account has been suspended by an administrator." });
      return;
    }
    if (!user) {
      user = {
        id: `usr-${crypto3.randomUUID().slice(0, 8)}`,
        agencyId: null,
        fullName: (payload.name || normalizedEmail.split("@")[0]).slice(0, 120),
        email: normalizedEmail,
        passwordHash: hashPassword(crypto3.randomBytes(24).toString("hex")),
        role: "CUSTOMER" /* CUSTOMER */,
        cnicMasked: "Not Provided",
        phoneMasked: "Not Provided",
        mfaEnabled: false,
        isActive: true
      };
      db.users.push(user);
      db.savedByUser[user.id] = [];
      ensureBuyerProfileForUser(user, { sourcePlatform: "GOOGLE" });
    }
    const rememberMe = Boolean(parsed.data.rememberMe);
    const ttlSeconds = rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;
    const token = signSessionToken(
      {
        sub: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        agencyId: user.agencyId
      },
      ttlSeconds,
      { userAgent: req.get("user-agent"), ip: req.ip }
    );
    setSessionCookie(res, token, rememberMe);
    appendAuditLog({
      agencyId: user.agencyId || "platform",
      actorUserId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: "GOOGLE_OAUTH_SIGN_IN",
      entityType: "user",
      entityId: user.id,
      metadata: { ipMasked: maskIp(req.ip) }
    });
    res.json({ token, user: buildPublicUser(user) });
  } catch {
    res.status(502).json({ error: "Could not reach Google OAuth verification service." });
  }
});
app.post("/api/auth/logout", (req, res) => {
  const found = extractToken(req);
  if (found) {
    const claims = verifySessionToken(found.token);
    if (claims?.jti) revokeToken(claims.jti);
  }
  res.clearCookie("estateos_session", {
    path: "/",
    sameSite: isProduction ? "none" : "lax",
    secure: isProduction
  });
  res.json({ status: "signed_out" });
});
app.get("/api/auth/me", requireAuth, (req, res) => {
  const user = db.users.find((u) => u.id === req.auth.sub);
  if (!user) {
    res.status(401).json({ error: "Account not found." });
    return;
  }
  const agency = user.agencyId ? db.agencies.find((a) => a.id === user.agencyId) ?? null : null;
  res.json({
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    agencyId: user.agencyId,
    agencyName: user.role === "CUSTOMER" /* CUSTOMER */ ? "Customer Account" : agency ? agency.brandName : "All Agencies (Platform Admin)",
    cnicMasked: user.cnicMasked,
    mfaEnabled: user.mfaEnabled,
    rbacMatrix: RBAC_MATRIX
  });
});
app.get("/api/account/dashboard", requireAuth, (req, res) => {
  const user = db.users.find((u) => u.id === req.auth.sub);
  if (!user) {
    res.status(404).json({ error: "Account not found." });
    return;
  }
  const savedIds = db.savedByUser[user.id] ?? [];
  const savedProperties = savedIds.map((pid) => {
    const fp = db.properties.find((p) => p.id === pid);
    if (fp) return { ...enrichFlagshipProperty(fp), tenantName: void 0 };
    return getCatalogPropertyById(pid);
  }).filter(Boolean);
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
      agencyName: user.role === "CUSTOMER" /* CUSTOMER */ ? "Customer Account" : agency ? agency.brandName : "All Agencies (Platform Admin)",
      cnicMasked: user.cnicMasked,
      mfaEnabled: user.mfaEnabled
    },
    savedProperties,
    inquiries,
    viewings
  });
});
app.post("/api/account/saved", requireAuth, (req, res) => {
  const schema = z2.object({ propertyId: z2.string().min(2).max(80) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid property ID." });
    return;
  }
  const exists = db.properties.some((p) => p.id === parsed.data.propertyId) || Boolean(getCatalogPropertyById(parsed.data.propertyId));
  if (!exists) {
    res.status(404).json({ error: "Property not found." });
    return;
  }
  const list = db.savedByUser[req.auth.sub] ?? [];
  if (!list.includes(parsed.data.propertyId)) {
    list.unshift(parsed.data.propertyId);
    db.savedByUser[req.auth.sub] = list;
  }
  res.json({ savedIds: list });
});
app.delete("/api/account/saved/:propertyId", requireAuth, (req, res) => {
  const list = db.savedByUser[req.auth.sub] ?? [];
  db.savedByUser[req.auth.sub] = list.filter((id) => id !== req.params.propertyId);
  res.json({ savedIds: db.savedByUser[req.auth.sub] });
});
app.get(
  "/api/inquiries",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */]),
  (req, res) => {
    res.json({ items: scopeFilter(req, db.inquiries) });
  }
);
app.patch(
  "/api/inquiries/:id",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */]),
  (req, res) => {
    const schema = z2.object({ status: z2.enum(["NEW", "REPLIED", "RESOLVED"]) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid inquiry status." });
      return;
    }
    const found = scopeFilter(req, db.inquiries).find((i) => i.id === req.params.id);
    if (!found) {
      res.status(404).json({ error: "Inquiry not found." });
      return;
    }
    found.status = parsed.data.status;
    res.json(found);
  }
);
function canAccessBuyer(req, buyer) {
  if (!req.auth) return false;
  if (req.auth.role === "SUPER_ADMIN" /* SUPER_ADMIN */) return true;
  if (req.auth.role === "CUSTOMER" /* CUSTOMER */) {
    return buyer.userId === req.auth.sub || buyer.email.toLowerCase() === req.auth.email.toLowerCase();
  }
  if (["AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */].includes(req.auth.role) && req.auth.agencyId) {
    if (buyer.primaryAgencyId === req.auth.agencyId) return true;
    return db.propertyTransactions.some(
      (tx) => tx.buyerId === buyer.id && tx.agencyId === req.auth.agencyId
    );
  }
  return false;
}
function getScopedTransactions(req) {
  if (!req.auth) return [];
  if (req.auth.role === "SUPER_ADMIN" /* SUPER_ADMIN */) return db.propertyTransactions;
  if (req.auth.role === "CUSTOMER" /* CUSTOMER */) {
    return db.propertyTransactions.filter(
      (tx) => tx.buyerEmail.toLowerCase() === req.auth.email.toLowerCase() || db.buyers.some((b) => b.id === tx.buyerId && b.userId === req.auth.sub)
    );
  }
  if (["AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */].includes(req.auth.role) && req.auth.agencyId) {
    return db.propertyTransactions.filter((tx) => tx.agencyId === req.auth.agencyId);
  }
  return [];
}
function filterBuyersList(buyers, txs, query) {
  const q = typeof query.q === "string" ? query.q.trim().toLowerCase() : "";
  const agencyId = typeof query.agencyId === "string" ? query.agencyId.trim() : "";
  const city = typeof query.city === "string" ? query.city.trim().toLowerCase() : "";
  const sourcePlatform = typeof query.sourcePlatform === "string" ? query.sourcePlatform.trim().toUpperCase() : "";
  const propertyId = typeof query.propertyId === "string" ? query.propertyId.trim() : "";
  const kycStatus = typeof query.kycStatus === "string" ? query.kycStatus.trim().toUpperCase() : "";
  return buyers.filter((b) => {
    const buyerTxs = txs.filter((tx) => tx.buyerId === b.id);
    if (agencyId && agencyId !== "ALL") {
      const hasAgency = b.primaryAgencyId === agencyId || buyerTxs.some((tx) => tx.agencyId === agencyId);
      if (!hasAgency) return false;
    }
    if (city && city !== "ALL" && b.city.toLowerCase() !== city) return false;
    if (sourcePlatform && sourcePlatform !== "ALL") {
      const matchesSource = b.sourcePlatform === sourcePlatform || buyerTxs.some((tx) => tx.sourcePlatform === sourcePlatform);
      if (!matchesSource) return false;
    }
    if (propertyId && !buyerTxs.some((tx) => tx.propertyId === propertyId)) return false;
    if (kycStatus && kycStatus !== "ALL" && b.kycStatus !== kycStatus) return false;
    if (q) {
      const haystack = [
        b.fullName,
        b.email,
        b.city,
        b.primaryAgencyName,
        ...buyerTxs.map((tx) => `${tx.propertyTitle} ${tx.referenceNo} ${tx.sourcePlatform}`)
      ].join(" ").toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
app.get("/api/buyers", requireAuth, (req, res) => {
  const scopedBuyers = db.buyers.filter((b) => canAccessBuyer(req, b));
  const scopedTxs = getScopedTransactions(req);
  const filtered = filterBuyersList(scopedBuyers, scopedTxs, req.query);
  const items = filtered.map((b) => {
    const deals = scopedTxs.filter((tx) => tx.buyerId === b.id);
    return {
      ...b,
      dealsCount: deals.length,
      latestDealStatus: deals[0]?.ownershipStatus ?? null,
      latestPropertyTitle: deals[0]?.propertyTitle ?? null
    };
  });
  const totalVolumePkr = scopedTxs.filter((tx) => tx.ownershipStatus !== "CANCELLED").reduce((sum, tx) => sum + tx.pricePkr, 0);
  res.json({
    items,
    summary: {
      totalBuyers: items.length,
      totalTransactions: scopedTxs.length,
      totalVolumePkr,
      verifiedCount: items.filter((b) => b.kycStatus === "VERIFIED").length
    }
  });
});
app.get("/api/buyers/:id", requireAuth, (req, res) => {
  const buyer = db.buyers.find((b) => b.id === req.params.id);
  if (!buyer || !canAccessBuyer(req, buyer)) {
    res.status(404).json({ error: "Buyer account not found." });
    return;
  }
  const transactions = getScopedTransactions(req).filter((tx) => tx.buyerId === buyer.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ buyer, transactions });
});
var createTransactionSchema = z2.object({
  propertyId: z2.string().min(2).max(80),
  dealType: z2.enum(["PURCHASE", "RESERVATION"]).default("RESERVATION"),
  buyerName: z2.string().trim().min(2).max(120).optional(),
  buyerEmail: z2.string().trim().email().max(180).optional(),
  buyerPhone: z2.string().trim().min(7).max(24).optional(),
  city: z2.string().trim().max(80).optional(),
  province: z2.string().trim().max(80).optional(),
  sourcePlatform: z2.enum(["WEB", "TIKTOK", "YOUTUBE", "FACEBOOK", "INSTAGRAM", "GOOGLE", "DIRECT", "CAMPAIGN", "REFERRAL"]).default("WEB"),
  campaignTag: z2.string().trim().max(80).optional(),
  originRegion: z2.string().trim().max(120).optional(),
  note: z2.string().trim().max(400).optional()
});
app.post("/api/buyers/transactions", requireAuth, rateLimit(20, 6e4), (req, res) => {
  const parsed = createTransactionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please complete the required deal fields.", details: parsed.error.issues });
    return;
  }
  const property = db.properties.find((p) => p.id === parsed.data.propertyId) ?? getCatalogPropertyById(parsed.data.propertyId);
  if (!property) {
    res.status(404).json({ error: "Selected property not found." });
    return;
  }
  const user = db.users.find((u) => u.id === req.auth.sub);
  if (!user) {
    res.status(401).json({ error: "Session user not found." });
    return;
  }
  const isBuyerSelf = user.role === "CUSTOMER" /* CUSTOMER */;
  const targetEmail = isBuyerSelf ? user.email.toLowerCase() : (parsed.data.buyerEmail || user.email).toLowerCase();
  const targetName = isBuyerSelf ? user.fullName : parsed.data.buyerName || user.fullName;
  let buyer = db.buyers.find((b) => b.email.toLowerCase() === targetEmail);
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (!buyer) {
    const phone = parsed.data.buyerPhone ? normalizeAndMaskPkPhone(parsed.data.buyerPhone) : null;
    buyer = {
      id: `buy-${crypto3.randomUUID().slice(0, 8)}`,
      userId: isBuyerSelf ? user.id : null,
      primaryAgencyId: property.agencyId,
      primaryAgencyName: property.agencyName,
      fullName: targetName,
      email: targetEmail,
      phoneMasked: phone?.valid ? phone.masked : user.phoneMasked,
      cnicMasked: user.cnicMasked,
      province: parsed.data.province || property.province,
      city: parsed.data.city || property.city,
      kycStatus: "PENDING",
      totalSpentPkr: 0,
      sourcePlatform: parsed.data.sourcePlatform,
      verifiedById: null,
      verifiedByName: null,
      verifiedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    db.buyers.unshift(buyer);
  } else if (!buyer.primaryAgencyId) {
    buyer.primaryAgencyId = property.agencyId;
    buyer.primaryAgencyName = property.agencyName;
  }
  const countryCode = String(
    req.headers["x-vercel-ip-country"] || req.headers["cf-ipcountry"] || "PK"
  ).slice(0, 4).toUpperCase();
  const headerCity = typeof req.headers["x-vercel-ip-city"] === "string" ? decodeURIComponent(req.headers["x-vercel-ip-city"]) : "";
  const originRegion = parsed.data.originRegion?.trim() || (headerCity ? `${headerCity}, ${countryCode}` : `${buyer.city}, ${buyer.province}`);
  const agency = db.agencies.find((a) => a.id === property.agencyId);
  const tx = {
    id: `tx-${crypto3.randomUUID().slice(0, 8)}`,
    buyerId: buyer.id,
    buyerName: buyer.fullName,
    buyerEmail: buyer.email,
    propertyId: property.id,
    propertyTitle: property.title,
    agencyId: property.agencyId,
    agencyName: agency?.brandName || property.agencyName,
    agentUserId: null,
    agentName: agency?.brandName || property.agencyName,
    dealType: parsed.data.dealType,
    pricePkr: property.pricePkr,
    currency: "PKR",
    paymentStatus: "PENDING",
    ownershipStatus: parsed.data.dealType === "RESERVATION" ? "RESERVED" : "INITIATED",
    referenceNo: `EO-TX-${(/* @__PURE__ */ new Date()).getFullYear()}-${String(1e3 + db.propertyTransactions.length + 1)}`,
    documents: [],
    sourcePlatform: parsed.data.sourcePlatform,
    campaignTag: parsed.data.campaignTag || "direct-portal",
    originRegion,
    ipMasked: maskIp(req.ip),
    countryCode,
    mapsPlaceId: property.placeId || "",
    lat: property.latitude,
    lng: property.longitude,
    formattedAddress: property.formattedAddress,
    statusHistory: [
      {
        timestamp: nowIso,
        actorName: user.fullName,
        actorRole: user.role,
        action: parsed.data.dealType === "RESERVATION" ? "RESERVATION_CREATED" : "PURCHASE_INITIATED",
        note: parsed.data.note || `Created via ${parsed.data.sourcePlatform} attribution channel.`
      }
    ],
    verifiedById: null,
    verifiedByName: null,
    verifiedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso
  };
  db.propertyTransactions.unshift(tx);
  recomputeBuyerTotal(buyer.id);
  appendAuditLog({
    agencyId: tx.agencyId,
    actorUserId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    action: "BUYER_TRANSACTION_CREATED",
    entityType: "property_transaction",
    entityId: tx.id,
    metadata: {
      buyerId: buyer.id,
      propertyId: property.id,
      sourcePlatform: tx.sourcePlatform,
      pricePkr: tx.pricePkr
    }
  });
  res.status(201).json({ buyer, transaction: tx });
});
app.patch(
  "/api/transactions/:id",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */]),
  (req, res) => {
    const schema = z2.object({
      paymentStatus: z2.enum(["PENDING", "DEPOSIT_PAID", "PARTIAL", "PAID", "REFUNDED", "CANCELLED"]).optional(),
      ownershipStatus: z2.enum(["INITIATED", "UNDER_VERIFICATION", "RESERVED", "OWNED", "TRANSFERRED", "CANCELLED"]).optional(),
      sourcePlatform: z2.enum(["WEB", "TIKTOK", "YOUTUBE", "FACEBOOK", "INSTAGRAM", "GOOGLE", "DIRECT", "CAMPAIGN", "REFERRAL"]).optional(),
      campaignTag: z2.string().trim().max(80).optional(),
      verify: z2.boolean().optional(),
      note: z2.string().trim().max(400).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid transaction update." });
      return;
    }
    const tx = getScopedTransactions(req).find((item) => item.id === req.params.id);
    if (!tx) {
      res.status(404).json({ error: "Transaction not found." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const changes = [];
    if (parsed.data.paymentStatus && parsed.data.paymentStatus !== tx.paymentStatus) {
      changes.push(`payment ${tx.paymentStatus} -> ${parsed.data.paymentStatus}`);
      tx.paymentStatus = parsed.data.paymentStatus;
    }
    if (parsed.data.ownershipStatus && parsed.data.ownershipStatus !== tx.ownershipStatus) {
      changes.push(`ownership ${tx.ownershipStatus} -> ${parsed.data.ownershipStatus}`);
      tx.ownershipStatus = parsed.data.ownershipStatus;
    }
    if (parsed.data.sourcePlatform && parsed.data.sourcePlatform !== tx.sourcePlatform) {
      if (req.auth.role !== "SUPER_ADMIN" /* SUPER_ADMIN */) {
        res.status(403).json({ error: "Only Super Admin may override acquisition attribution." });
        return;
      }
      changes.push(`source ${tx.sourcePlatform} -> ${parsed.data.sourcePlatform}`);
      tx.sourcePlatform = parsed.data.sourcePlatform;
    }
    if (parsed.data.campaignTag !== void 0) {
      tx.campaignTag = parsed.data.campaignTag;
    }
    if (parsed.data.verify && req.auth.role === "SUPER_ADMIN" /* SUPER_ADMIN */) {
      tx.verifiedById = req.auth.sub;
      tx.verifiedByName = req.auth.fullName;
      tx.verifiedAt = nowIso;
      changes.push("verified by Super Admin");
    }
    tx.updatedAt = nowIso;
    tx.statusHistory.push({
      timestamp: nowIso,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: parsed.data.verify ? "SUPER_ADMIN_VERIFIED" : "TRANSACTION_UPDATED",
      note: parsed.data.note || changes.join("; ") || "Updated record metadata."
    });
    recomputeBuyerTotal(tx.buyerId);
    appendAuditLog({
      agencyId: tx.agencyId,
      actorUserId: req.auth.sub,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: "TRANSACTION_UPDATED",
      entityType: "property_transaction",
      entityId: tx.id,
      metadata: { changes, note: parsed.data.note || "" }
    });
    res.json(tx);
  }
);
app.post("/api/transactions/:id/documents", requireAuth, (req, res) => {
  const schema = z2.object({
    label: z2.string().trim().min(2).max(120),
    fileName: z2.string().trim().min(2).max(160),
    url: z2.string().trim().min(4).max(500)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please provide document label, file name, and URL." });
    return;
  }
  if (!isSafeExternalOrRelativeUrl(parsed.data.url)) {
    res.status(400).json({ error: "Document URL must start with https:// or a safe relative path." });
    return;
  }
  const tx = getScopedTransactions(req).find((item) => item.id === req.params.id);
  if (!tx) {
    res.status(404).json({ error: "Transaction not found." });
    return;
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const doc = {
    id: `doc-${crypto3.randomUUID().slice(0, 8)}`,
    label: parsed.data.label,
    fileName: parsed.data.fileName,
    url: parsed.data.url,
    uploadedAt: nowIso
  };
  tx.documents.push(doc);
  tx.statusHistory.push({
    timestamp: nowIso,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "DOCUMENT_ATTACHED",
    note: `Attached ${doc.label} (${doc.fileName}).`
  });
  tx.updatedAt = nowIso;
  appendAuditLog({
    agencyId: tx.agencyId,
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "TRANSACTION_DOCUMENT_ATTACHED",
    entityType: "property_transaction",
    entityId: tx.id,
    metadata: { label: doc.label, fileName: doc.fileName }
  });
  res.status(201).json(tx);
});
var superAdminOnly = [requireAuth, requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */])];
app.get("/api/admin/overview", ...superAdminOnly, (_req, res) => {
  const activeSessions2 = listActiveSessions().filter((s) => !s.revokedAt);
  const sourceCounts = {};
  for (const tx of db.propertyTransactions) {
    sourceCounts[tx.sourcePlatform] = (sourceCounts[tx.sourcePlatform] || 0) + 1;
  }
  const totalDealVolumePkr = db.propertyTransactions.filter((tx) => tx.ownershipStatus !== "CANCELLED").reduce((sum, tx) => sum + tx.pricePkr, 0);
  res.json({
    counts: {
      properties: db.properties.filter((p) => p.status !== "ARCHIVED").length,
      agencies: db.agencies.length,
      buyers: db.buyers.length,
      transactions: db.propertyTransactions.length,
      users: db.users.length,
      activeSessions: activeSessions2.length,
      auditLogs: db.auditLogs.length,
      totalDealVolumePkr
    },
    sourceBreakdown: Object.entries(sourceCounts).map(([platform, count]) => ({ platform, count }))
  });
});
var adminPropertySchema = z2.object({
  title: z2.string().trim().min(3).max(160),
  unitLabel: z2.string().trim().min(2).max(100),
  category: z2.nativeEnum(PropertyCategory),
  listingMode: z2.nativeEnum(ListingMode),
  pricePkr: z2.coerce.number().positive(),
  areaLabel: z2.string().trim().min(2).max(60),
  bedrooms: z2.coerce.number().int().min(0).max(40).default(0),
  bathrooms: z2.coerce.number().int().min(0).max(40).default(1),
  province: z2.string().trim().min(2).max(80),
  city: z2.string().trim().min(2).max(80),
  colony: z2.string().trim().min(2).max(120),
  formattedAddress: z2.string().trim().min(4).max(240).optional(),
  agencyId: z2.string().min(2).max(80),
  placeId: z2.string().trim().max(180).optional(),
  latitude: z2.coerce.number().min(20).max(40),
  longitude: z2.coerce.number().min(58).max(80),
  status: z2.enum(["LISTED", "OCCUPIED", "MAINTENANCE", "ARCHIVED"]).default("LISTED"),
  description: z2.string().trim().max(1500).optional(),
  imageUrl: z2.string().trim().max(500).optional()
});
app.post("/api/admin/properties", ...superAdminOnly, (req, res) => {
  const parsed = adminPropertySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid property fields.", details: parsed.error.issues });
    return;
  }
  const agency = db.agencies.find((a) => a.id === parsed.data.agencyId);
  if (!agency) {
    res.status(404).json({ error: "Assigned agency not found." });
    return;
  }
  if (parsed.data.imageUrl && !isSafeExternalOrRelativeUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: "Image URL must use https:// or a safe relative path." });
    return;
  }
  const imgByCat = {
    ["APARTMENT" /* APARTMENT */]: CORE_MEDIA.khiApartment,
    ["HOUSE" /* HOUSE */]: CORE_MEDIA.lhrVilla,
    ["COMMERCIAL" /* COMMERCIAL */]: CORE_MEDIA.isbOffice,
    ["RETAIL" /* RETAIL */]: CORE_MEDIA.rwpRetail,
    ["WAREHOUSE" /* WAREHOUSE */]: CORE_MEDIA.fsdWarehouse,
    ["SHOWROOM" /* SHOWROOM */]: CORE_MEDIA.rwpRetail,
    ["PLOT" /* PLOT */]: CORE_MEDIA.lhrVilla
  };
  const created = {
    id: `prop-${crypto3.randomUUID().slice(0, 8)}`,
    agencyId: agency.id,
    agencyName: agency.brandName,
    title: parsed.data.title,
    unitLabel: parsed.data.unitLabel,
    category: parsed.data.category,
    listingMode: parsed.data.listingMode,
    pricePkr: parsed.data.pricePkr,
    monthlyRentPkr: parsed.data.listingMode === "SALE" /* SALE */ ? 0 : parsed.data.pricePkr,
    areaLabel: parsed.data.areaLabel,
    bedrooms: parsed.data.bedrooms,
    bathrooms: parsed.data.bathrooms,
    province: parsed.data.province,
    city: parsed.data.city,
    colony: parsed.data.colony,
    formattedAddress: parsed.data.formattedAddress || `${parsed.data.colony}, ${parsed.data.city}, ${parsed.data.province}`,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    placeId: parsed.data.placeId || `ChIJ-studio-${crypto3.randomUUID().slice(0, 6)}`,
    serviceRadiusKm: 15,
    imageUrl: parsed.data.imageUrl || imgByCat[parsed.data.category],
    fallbackCategory: parsed.data.category,
    landlordName: req.auth.fullName,
    tenantName: null,
    status: parsed.data.status,
    highlightNote: "Published via Super Admin Control Studio",
    nearbyAmenities: ["Verified Google Maps pin", "Assigned agency oversight"],
    description: parsed.data.description,
    isSynthetic: false,
    sourceName: "SUPER_ADMIN_STUDIO",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.properties.unshift(created);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "STUDIO_PROPERTY_CREATED",
    entityType: "property",
    entityId: created.id,
    metadata: { title: created.title, city: created.city, placeId: created.placeId }
  });
  res.status(201).json(created);
});
app.patch("/api/admin/properties/:id", ...superAdminOnly, (req, res) => {
  const prop = db.properties.find((p) => p.id === req.params.id);
  if (!prop) {
    res.status(404).json({ error: "Property not found." });
    return;
  }
  const parsed = adminPropertySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid property update.", details: parsed.error.issues });
    return;
  }
  if (parsed.data.imageUrl && !isSafeExternalOrRelativeUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: "Invalid image URL scheme." });
    return;
  }
  if (parsed.data.agencyId) {
    const ag = db.agencies.find((a) => a.id === parsed.data.agencyId);
    if (!ag) {
      res.status(404).json({ error: "Assigned agency not found." });
      return;
    }
    prop.agencyId = ag.id;
    prop.agencyName = ag.brandName;
  }
  const { agencyId: _ignoreAgency, ...rest } = parsed.data;
  Object.assign(prop, rest);
  if (parsed.data.listingMode === "SALE" /* SALE */) prop.monthlyRentPkr = 0;
  appendAuditLog({
    agencyId: prop.agencyId,
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "STUDIO_PROPERTY_UPDATED",
    entityType: "property",
    entityId: prop.id,
    metadata: { title: prop.title, status: prop.status }
  });
  res.json(prop);
});
app.delete("/api/admin/properties/:id", ...superAdminOnly, (req, res) => {
  const prop = db.properties.find((p) => p.id === req.params.id);
  if (!prop) {
    res.status(404).json({ error: "Property not found." });
    return;
  }
  prop.status = "ARCHIVED";
  appendAuditLog({
    agencyId: prop.agencyId,
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "STUDIO_PROPERTY_ARCHIVED",
    entityType: "property",
    entityId: prop.id,
    metadata: { title: prop.title }
  });
  res.json({ id: prop.id, status: "ARCHIVED" });
});
app.get("/api/admin/agencies", ...superAdminOnly, (_req, res) => {
  const items = db.agencies.map((ag) => ({
    ...ag,
    dealsCount: db.propertyTransactions.filter((tx) => tx.agencyId === ag.id).length,
    propertiesCount: db.properties.filter((p) => p.agencyId === ag.id && p.status !== "ARCHIVED").length,
    buyersCount: db.buyers.filter((b) => b.primaryAgencyId === ag.id).length
  }));
  res.json({ items });
});
var adminAgencySchema = z2.object({
  brandName: z2.string().trim().min(2).max(120),
  legalName: z2.string().trim().min(2).max(160).optional(),
  licenseNo: z2.string().trim().min(2).max(60),
  phoneMasked: z2.string().trim().min(6).max(30),
  planTier: z2.enum(["STARTER", "PRO", "ENTERPRISE"]).default("PRO"),
  commissionPct: z2.coerce.number().min(0).max(25).default(4.5),
  province: z2.string().trim().min(2).max(80),
  city: z2.string().trim().min(2).max(80),
  colony: z2.string().trim().min(2).max(100),
  status: z2.enum(["ACTIVE", "PENDING", "SUSPENDED"]).default("ACTIVE")
});
app.post("/api/admin/agencies", ...superAdminOnly, (req, res) => {
  const parsed = adminAgencySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid agency details.", details: parsed.error.issues });
    return;
  }
  const cityRef = PAKISTAN_GEOGRAPHY.flatMap((p) => p.cities).find(
    (c) => c.name.toLowerCase() === parsed.data.city.toLowerCase()
  );
  const id = `ag-${parsed.data.city.slice(0, 3).toLowerCase()}-${crypto3.randomUUID().slice(0, 4)}`;
  const agency = {
    id,
    agencyCode: `EST-${parsed.data.city.slice(0, 3).toUpperCase()}-${String(db.agencies.length + 101)}`,
    brandName: parsed.data.brandName,
    legalName: parsed.data.legalName || `${parsed.data.brandName} Pvt Ltd`,
    licenseNo: parsed.data.licenseNo,
    ntnMasked: `NTN-****-${String(Math.floor(10 + Math.random() * 89))}`,
    phoneMasked: parsed.data.phoneMasked,
    planTier: parsed.data.planTier,
    commissionPct: parsed.data.commissionPct,
    province: parsed.data.province,
    city: parsed.data.city,
    colony: parsed.data.colony,
    formattedAddress: `${parsed.data.colony}, ${parsed.data.city}, ${parsed.data.province}`,
    latitude: cityRef?.lat ?? 31.5204,
    longitude: cityRef?.lng ?? 74.3587,
    serviceRadiusKm: 18,
    status: parsed.data.status,
    isSynthetic: false,
    sourceName: "SUPER_ADMIN_STUDIO"
  };
  db.agencies.unshift(agency);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "AGENCY_CREATED",
    entityType: "agency",
    entityId: agency.id,
    metadata: { brandName: agency.brandName, status: agency.status }
  });
  res.status(201).json({ ...agency, dealsCount: 0, propertiesCount: 0, buyersCount: 0 });
});
app.patch("/api/admin/agencies/:id", ...superAdminOnly, (req, res) => {
  const agency = db.agencies.find((a) => a.id === req.params.id);
  if (!agency) {
    res.status(404).json({ error: "Agency not found." });
    return;
  }
  const parsed = adminAgencySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid agency update." });
    return;
  }
  Object.assign(agency, parsed.data);
  appendAuditLog({
    agencyId: agency.id,
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "AGENCY_UPDATED",
    entityType: "agency",
    entityId: agency.id,
    metadata: { status: agency.status, planTier: agency.planTier }
  });
  res.json({
    ...agency,
    dealsCount: db.propertyTransactions.filter((tx) => tx.agencyId === agency.id).length,
    propertiesCount: db.properties.filter((p) => p.agencyId === agency.id && p.status !== "ARCHIVED").length,
    buyersCount: db.buyers.filter((b) => b.primaryAgencyId === agency.id).length
  });
});
app.get("/api/admin/buyers", ...superAdminOnly, (req, res) => {
  const filtered = filterBuyersList(db.buyers, db.propertyTransactions, req.query);
  const items = filtered.map((b) => ({
    ...b,
    transactions: db.propertyTransactions.filter((tx) => tx.buyerId === b.id)
  }));
  res.json({ items, total: items.length });
});
app.patch("/api/admin/buyers/:id", ...superAdminOnly, (req, res) => {
  const buyer = db.buyers.find((b) => b.id === req.params.id);
  if (!buyer) {
    res.status(404).json({ error: "Buyer not found." });
    return;
  }
  const schema = z2.object({
    kycStatus: z2.enum(["PENDING", "VERIFIED", "FLAGGED", "REJECTED"]).optional(),
    sourcePlatform: z2.enum(["WEB", "TIKTOK", "YOUTUBE", "FACEBOOK", "INSTAGRAM", "GOOGLE", "DIRECT", "CAMPAIGN", "REFERRAL"]).optional(),
    primaryAgencyId: z2.string().min(2).max(80).nullable().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid buyer update." });
    return;
  }
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  if (parsed.data.kycStatus) {
    buyer.kycStatus = parsed.data.kycStatus;
    if (parsed.data.kycStatus === "VERIFIED") {
      buyer.verifiedById = req.auth.sub;
      buyer.verifiedByName = req.auth.fullName;
      buyer.verifiedAt = nowIso;
    }
  }
  if (parsed.data.sourcePlatform) {
    buyer.sourcePlatform = parsed.data.sourcePlatform;
  }
  if (parsed.data.primaryAgencyId !== void 0) {
    if (parsed.data.primaryAgencyId) {
      const ag = db.agencies.find((a) => a.id === parsed.data.primaryAgencyId);
      if (!ag) {
        res.status(404).json({ error: "Agency not found." });
        return;
      }
      buyer.primaryAgencyId = ag.id;
      buyer.primaryAgencyName = ag.brandName;
    } else {
      buyer.primaryAgencyId = null;
      buyer.primaryAgencyName = "Direct Portal";
    }
  }
  buyer.updatedAt = nowIso;
  appendAuditLog({
    agencyId: buyer.primaryAgencyId || "platform",
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "BUYER_INTELLIGENCE_UPDATED",
    entityType: "buyer",
    entityId: buyer.id,
    metadata: parsed.data
  });
  res.json(buyer);
});
app.get("/api/admin/users", ...superAdminOnly, (_req, res) => {
  const sessions = listActiveSessions().filter((s) => !s.revokedAt);
  const items = db.users.map((u) => {
    const ag = u.agencyId ? db.agencies.find((a) => a.id === u.agencyId) : null;
    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      agencyId: u.agencyId,
      agencyName: ag?.brandName || (u.role === "SUPER_ADMIN" /* SUPER_ADMIN */ ? "Platform Admin" : "Direct / Unassigned"),
      isActive: u.isActive,
      mfaEnabled: u.mfaEnabled,
      activeSessionsCount: sessions.filter((s) => s.userId === u.id).length
    };
  });
  res.json({ items });
});
app.patch("/api/admin/users/:id", ...superAdminOnly, (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  const schema = z2.object({
    role: z2.nativeEnum(UserRole).optional(),
    agencyId: z2.string().min(2).max(80).nullable().optional(),
    isActive: z2.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid user update." });
    return;
  }
  if (user.id === req.auth.sub) {
    if (parsed.data.isActive === false || parsed.data.role && parsed.data.role !== "SUPER_ADMIN" /* SUPER_ADMIN */) {
      res.status(409).json({ error: "You cannot deactivate or demote your own active Super Admin session." });
      return;
    }
  }
  let revokedCount = 0;
  if (parsed.data.role && parsed.data.role !== user.role) {
    user.role = parsed.data.role;
    revokedCount += revokeAllUserSessions(user.id);
  }
  if (parsed.data.agencyId !== void 0) {
    user.agencyId = parsed.data.agencyId;
  }
  if (parsed.data.isActive !== void 0 && parsed.data.isActive !== user.isActive) {
    user.isActive = parsed.data.isActive;
    if (!user.isActive) {
      revokedCount += revokeAllUserSessions(user.id);
    }
  }
  appendAuditLog({
    agencyId: user.agencyId || "platform",
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "USER_ACCESS_UPDATED",
    entityType: "user",
    entityId: user.id,
    metadata: { role: user.role, isActive: user.isActive, revokedSessions: revokedCount }
  });
  res.json({
    id: user.id,
    role: user.role,
    agencyId: user.agencyId,
    isActive: user.isActive,
    revokedSessions: revokedCount
  });
});
app.get("/api/admin/sessions", ...superAdminOnly, (_req, res) => {
  res.json({ items: listActiveSessions() });
});
app.post("/api/admin/sessions/:jti/revoke", ...superAdminOnly, (req, res) => {
  const revoked = revokeSessionByJti(req.params.jti);
  if (!revoked) {
    res.status(404).json({ error: "Session not found." });
    return;
  }
  appendAuditLog({
    agencyId: "platform",
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "SESSION_REVOKED",
    entityType: "session",
    entityId: req.params.jti,
    metadata: { targetEmail: revoked.email }
  });
  res.json(revoked);
});
app.post("/api/admin/users/:id/revoke-sessions", ...superAdminOnly, (req, res) => {
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  const count = revokeAllUserSessions(target.id);
  appendAuditLog({
    agencyId: "platform",
    actorUserId: req.auth.sub,
    actorName: req.auth.fullName,
    actorRole: req.auth.role,
    action: "USER_SESSIONS_REVOKED",
    entityType: "user",
    entityId: target.id,
    metadata: { targetEmail: target.email, revokedCount: count }
  });
  res.json({ userId: target.id, revokedCount: count });
});
app.get("/api/admin/audit-logs", ...superAdminOnly, (_req, res) => {
  res.json({ items: db.auditLogs.slice(0, 200) });
});
function scopeFilter(req, items) {
  const agencyId = resolveScopedAgencyId(req);
  if (!agencyId) {
    return req.auth?.role === "SUPER_ADMIN" /* SUPER_ADMIN */ ? items : [];
  }
  return items.filter((item) => item.agencyId === agencyId);
}
app.get("/api/dashboard/overview", requireAuth, (req, res) => {
  const properties = scopeFilter(req, db.properties);
  const leases = scopeFilter(req, db.leases);
  const ledger = scopeFilter(req, db.ledgerEntries);
  const tickets = scopeFilter(req, db.tickets);
  const viewings = scopeFilter(req, db.viewings);
  const occupiedCount = properties.filter((p) => p.status === "OCCUPIED").length;
  const occupancyRate = properties.length ? Math.round(occupiedCount / properties.length * 100) : 0;
  const totalCollectedPkr = ledger.filter((l) => l.entryType === "RENT_PAYMENT" /* RENT_PAYMENT */).reduce((sum, l) => sum + l.amountPkr, 0);
  const totalInvoicedPkr = ledger.filter((l) => l.entryType === "RENT_INVOICE" /* RENT_INVOICE */).reduce((sum, l) => sum + l.amountPkr, 0);
  const depositsHeldPkr = ledger.filter((l) => l.entryType === "DEPOSIT_HELD" /* DEPOSIT_HELD */).reduce((sum, l) => sum + l.amountPkr, 0) - ledger.filter((l) => l.entryType === "DEPOSIT_REFUND" /* DEPOSIT_REFUND */).reduce((sum, l) => sum + l.amountPkr, 0);
  const expensesPkr = ledger.filter((l) => l.entryType === "EXPENSE_REPAIR" /* EXPENSE_REPAIR */ || l.entryType === "COMMISSION" /* COMMISSION */).reduce((sum, l) => sum + l.amountPkr, 0);
  const monthlyCashflow = [
    { month: "Jul", collected: Math.round(totalCollectedPkr * 0.72), expenses: Math.round(expensesPkr * 0.65) },
    { month: "Aug", collected: Math.round(totalCollectedPkr * 0.81), expenses: Math.round(expensesPkr * 0.74) },
    { month: "Sep", collected: Math.round(totalCollectedPkr * 0.88), expenses: Math.round(expensesPkr * 0.52) },
    { month: "Oct", collected: Math.round(totalCollectedPkr * 0.94), expenses: Math.round(expensesPkr * 0.89) },
    { month: "Nov", collected: Math.round(totalCollectedPkr * 0.98), expenses: Math.round(expensesPkr * 0.71) },
    { month: "Dec", collected: totalCollectedPkr, expenses: expensesPkr }
  ];
  const scopedAgencyId = resolveScopedAgencyId(req);
  const activeAgency = scopedAgencyId ? db.agencies.find((a) => a.id === scopedAgencyId) ?? null : null;
  res.json({
    scopeLabel: activeAgency ? activeAgency.brandName : "All Pakistan Agencies (Super Admin)",
    metrics: {
      propertiesCount: properties.length,
      activeLeases: leases.filter((l) => l.status === "ACTIVE" /* ACTIVE */ || l.status === "EXPIRING" /* EXPIRING */).length,
      occupancyRate,
      totalCollectedPkr,
      totalInvoicedPkr,
      depositsHeldPkr,
      openTickets: tickets.filter((t) => t.status === "OPEN" /* OPEN */ || t.status === "IN_PROGRESS" /* IN_PROGRESS */).length,
      pendingViewings: viewings.filter((v) => v.status === "REQUESTED" || v.status === "CONFIRMED").length,
      syntheticAgencyScale: TOTAL_SYNTHETIC_AGENCIES
    },
    monthlyCashflow,
    rbacMatrix: RBAC_MATRIX
  });
});
app.get("/api/properties", requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.properties) });
});
app.get("/api/properties/:id", requireAuth, (req, res) => {
  const scoped = scopeFilter(req, db.properties);
  const found = scoped.find((p) => p.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: "Property not found." });
    return;
  }
  res.json(found);
});
var createPropertySchema = z2.object({
  title: z2.string().trim().min(3).max(160),
  unitLabel: z2.string().trim().min(2).max(100),
  category: z2.nativeEnum(PropertyCategory),
  listingMode: z2.nativeEnum(ListingMode),
  pricePkr: z2.coerce.number().positive(),
  areaLabel: z2.string().trim().min(2).max(60),
  province: z2.string().trim().min(2).max(80),
  city: z2.string().trim().min(2).max(80),
  colony: z2.string().trim().min(2).max(120),
  latitude: z2.coerce.number().min(23).max(38).optional(),
  longitude: z2.coerce.number().min(60).max(78).optional()
});
app.post(
  "/api/properties",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */]),
  (req, res) => {
    const parsed = createPropertySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid property fields.", details: parsed.error.issues });
      return;
    }
    const agencyId = req.auth.agencyId ?? "ag-khi-001";
    const agency = db.agencies.find((a) => a.id === agencyId) ?? db.agencies[0];
    const cityRef = PAKISTAN_GEOGRAPHY.flatMap((p) => p.cities).find(
      (c) => c.name.toLowerCase() === parsed.data.city.toLowerCase()
    );
    const imgByCat = {
      ["APARTMENT" /* APARTMENT */]: CORE_MEDIA.khiApartment,
      ["HOUSE" /* HOUSE */]: CORE_MEDIA.lhrVilla,
      ["COMMERCIAL" /* COMMERCIAL */]: CORE_MEDIA.isbOffice,
      ["RETAIL" /* RETAIL */]: CORE_MEDIA.rwpRetail,
      ["WAREHOUSE" /* WAREHOUSE */]: CORE_MEDIA.fsdWarehouse,
      ["SHOWROOM" /* SHOWROOM */]: CORE_MEDIA.rwpRetail,
      ["PLOT" /* PLOT */]: CORE_MEDIA.lhrVilla
    };
    const created = {
      id: `prop-${crypto3.randomUUID().slice(0, 8)}`,
      agencyId: agency.id,
      agencyName: agency.brandName,
      title: parsed.data.title,
      unitLabel: parsed.data.unitLabel,
      category: parsed.data.category,
      listingMode: parsed.data.listingMode,
      pricePkr: parsed.data.pricePkr,
      monthlyRentPkr: parsed.data.listingMode === "SALE" /* SALE */ ? 0 : parsed.data.pricePkr,
      areaLabel: parsed.data.areaLabel,
      bedrooms: parsed.data.category === "APARTMENT" /* APARTMENT */ || parsed.data.category === "HOUSE" /* HOUSE */ ? 3 : 0,
      bathrooms: parsed.data.category === "PLOT" /* PLOT */ ? 0 : 2,
      province: parsed.data.province,
      city: parsed.data.city,
      colony: parsed.data.colony,
      formattedAddress: `${parsed.data.colony}, ${parsed.data.city}, ${parsed.data.province}`,
      latitude: parsed.data.latitude ?? cityRef?.lat ?? 31.5204,
      longitude: parsed.data.longitude ?? cityRef?.lng ?? 74.3587,
      placeId: `ChIJ-local-${crypto3.randomUUID().slice(0, 6)}`,
      serviceRadiusKm: 15,
      imageUrl: imgByCat[parsed.data.category],
      fallbackCategory: parsed.data.category,
      landlordName: req.auth.fullName,
      tenantName: null,
      status: "LISTED",
      highlightNote: "Newly added listing \xB7 Verified agency scope",
      nearbyAmenities: ["Primary arterial access", "Local civic market"],
      isSynthetic: false,
      sourceName: "OPERATOR_ENTRY",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.properties.unshift(created);
    appendAuditLog({
      agencyId: agency.id,
      actorUserId: req.auth.sub,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: "PROPERTY_CREATED",
      entityType: "property",
      entityId: created.id,
      metadata: { title: created.title, city: created.city }
    });
    res.status(201).json(created);
  }
);
app.get("/api/leases", requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.leases) });
});
app.post(
  "/api/leases/:id/transition",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */]),
  (req, res) => {
    const schema = z2.object({
      nextStatus: z2.nativeEnum(LeaseStatus),
      reason: z2.string().trim().max(300).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid lease transition request." });
      return;
    }
    const lease = scopeFilter(req, db.leases).find((l) => l.id === req.params.id);
    if (!lease) {
      res.status(404).json({ error: "Lease not found." });
      return;
    }
    const allowed = VALID_LEASE_TRANSITIONS[lease.status];
    if (!allowed.includes(parsed.data.nextStatus)) {
      res.status(409).json({
        error: `Cannot transition lease from ${lease.status} to ${parsed.data.nextStatus}. Allowed: ${allowed.join(", ") || "none"}.`
      });
      return;
    }
    const previousStatus = lease.status;
    lease.status = parsed.data.nextStatus;
    lease.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    appendAuditLog({
      agencyId: lease.agencyId,
      actorUserId: req.auth.sub,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: "LEASE_STATUS_TRANSITIONED",
      entityType: "lease",
      entityId: lease.id,
      metadata: { from: previousStatus, to: lease.status, reason: parsed.data.reason ?? "" }
    });
    res.json(lease);
  }
);
app.get("/api/ledger", requireAuth, (req, res) => {
  const entries = scopeFilter(req, db.ledgerEntries).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const netBalancePkr = entries.reduce((acc, e) => {
    if (e.direction === "CREDIT") return acc + e.amountPkr;
    if (e.direction === "DEBIT") return acc - e.amountPkr;
    return acc;
  }, 0);
  const outstandingInvoicedPkr = entries.filter((e) => e.entryType === "RENT_INVOICE" /* RENT_INVOICE */).reduce((s, e) => s + e.amountPkr, 0) - entries.filter((e) => e.entryType === "RENT_PAYMENT" /* RENT_PAYMENT */).reduce((s, e) => s + e.amountPkr, 0);
  res.json({
    items: entries,
    summary: {
      netBalancePkr,
      outstandingInvoicedPkr: Math.max(0, outstandingInvoicedPkr),
      totalEntries: entries.length
    }
  });
});
var ledgerEntrySchema = z2.object({
  leaseId: z2.string().nullable().optional(),
  entryType: z2.nativeEnum(LedgerEntryType),
  amountPkr: z2.coerce.number().positive().max(1e8),
  referenceNo: z2.string().trim().min(2).max(40),
  note: z2.string().trim().min(2).max(280)
});
app.post(
  "/api/ledger",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */]),
  (req, res) => {
    const parsed = ledgerEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid ledger entry.", details: parsed.error.issues });
      return;
    }
    const scopedAgencyId = req.auth.agencyId ?? "ag-khi-001";
    let propertyTitle = "Portfolio Escrow Ledger";
    if (parsed.data.leaseId) {
      const lease = scopeFilter(req, db.leases).find((l) => l.id === parsed.data.leaseId);
      if (!lease) {
        res.status(404).json({ error: "Referenced lease not found in your agency scope." });
        return;
      }
      propertyTitle = lease.propertyTitle;
    }
    const direction = parsed.data.entryType === "RENT_INVOICE" /* RENT_INVOICE */ ? "CHARGE" : ["RENT_PAYMENT" /* RENT_PAYMENT */, "DEPOSIT_HELD" /* DEPOSIT_HELD */].includes(parsed.data.entryType) ? "CREDIT" : "DEBIT";
    const entry = {
      id: `led-${crypto3.randomUUID().slice(0, 8)}`,
      agencyId: scopedAgencyId,
      leaseId: parsed.data.leaseId ?? null,
      propertyTitle,
      entryType: parsed.data.entryType,
      amountPkr: parsed.data.amountPkr,
      direction,
      referenceNo: parsed.data.referenceNo,
      note: parsed.data.note,
      recordedBy: req.auth.fullName,
      isSynthetic: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.ledgerEntries.unshift(entry);
    appendAuditLog({
      agencyId: scopedAgencyId,
      actorUserId: req.auth.sub,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: "LEDGER_ENTRY_APPENDED",
      entityType: "ledger_entry",
      entityId: entry.id,
      metadata: { entryType: entry.entryType, amountPkr: entry.amountPkr, ref: entry.referenceNo }
    });
    res.status(201).json(entry);
  }
);
app.get("/api/export/ledger.csv", requireAuth, (req, res) => {
  const entries = scopeFilter(req, db.ledgerEntries);
  const headers = ["id", "createdAt", "propertyTitle", "entryType", "direction", "amountPkr", "referenceNo", "recordedBy", "note"];
  const lines = [
    headers.join(","),
    ...entries.map((e) => headers.map((h) => safeCsvCell(e[h])).join(","))
  ];
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="estateos-ledger.csv"');
  res.send(lines.join("\n"));
});
app.get("/api/maintenance", requireAuth, (req, res) => {
  const tickets = scopeFilter(req, db.tickets).map((t) => {
    const nearest = findNearestTechnician(t.agencyId, t.latitude, t.longitude);
    return {
      ...t,
      suggestedTech: nearest ? { id: nearest.user.id, name: nearest.user.fullName, distanceKm: nearest.distanceKm } : null
    };
  });
  res.json({ items: tickets });
});
app.post(
  "/api/maintenance",
  requireAuth,
  (req, res) => {
    const schema = z2.object({
      propertyId: z2.string().min(2),
      title: z2.string().trim().min(3).max(180),
      category: z2.string().trim().min(2).max(40),
      priority: z2.nativeEnum(TicketPriority)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid ticket payload." });
      return;
    }
    const property = scopeFilter(req, db.properties).find((p) => p.id === parsed.data.propertyId);
    if (!property) {
      res.status(404).json({ error: "Property not found in your agency scope." });
      return;
    }
    const nearest = findNearestTechnician(property.agencyId, property.latitude, property.longitude);
    const ticket = {
      id: `tkt-${crypto3.randomUUID().slice(0, 8)}`,
      agencyId: property.agencyId,
      propertyId: property.id,
      propertyTitle: property.title,
      city: property.city,
      colony: property.colony,
      title: parsed.data.title,
      category: parsed.data.category,
      priority: parsed.data.priority,
      status: "OPEN" /* OPEN */,
      assignedToId: nearest ? nearest.user.id : null,
      assignedToName: nearest ? nearest.user.fullName : null,
      latitude: property.latitude,
      longitude: property.longitude,
      estimatedDistanceKm: nearest ? nearest.distanceKm : null,
      isSynthetic: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.tickets.unshift(ticket);
    appendAuditLog({
      agencyId: property.agencyId,
      actorUserId: req.auth.sub,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: "MAINTENANCE_TICKET_CREATED",
      entityType: "ticket",
      entityId: ticket.id,
      metadata: { priority: ticket.priority, assignedTo: ticket.assignedToName }
    });
    res.status(201).json(ticket);
  }
);
app.patch(
  "/api/maintenance/:id",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */, "MAINTENANCE_STAFF" /* MAINTENANCE_STAFF */]),
  (req, res) => {
    const schema = z2.object({
      status: z2.nativeEnum(TicketStatus).optional(),
      assignNearest: z2.boolean().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid ticket update." });
      return;
    }
    const ticket = scopeFilter(req, db.tickets).find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: "Ticket not found." });
      return;
    }
    if (parsed.data.assignNearest) {
      const nearest = findNearestTechnician(ticket.agencyId, ticket.latitude, ticket.longitude);
      if (nearest) {
        ticket.assignedToId = nearest.user.id;
        ticket.assignedToName = nearest.user.fullName;
        ticket.estimatedDistanceKm = haversineDistanceKm(
          nearest.user.baseLat,
          nearest.user.baseLng,
          ticket.latitude,
          ticket.longitude
        );
      }
    }
    if (parsed.data.status) {
      ticket.status = parsed.data.status;
    }
    ticket.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    appendAuditLog({
      agencyId: ticket.agencyId,
      actorUserId: req.auth.sub,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: "MAINTENANCE_TICKET_UPDATED",
      entityType: "ticket",
      entityId: ticket.id,
      metadata: { status: ticket.status, assignedTo: ticket.assignedToName }
    });
    res.json(ticket);
  }
);
app.get("/api/viewings", requireAuth, (req, res) => {
  res.json({ items: scopeFilter(req, db.viewings) });
});
app.get(
  "/api/audit-logs",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */]),
  (req, res) => {
    res.json({ items: scopeFilter(req, db.auditLogs).slice(0, 100) });
  }
);
app.get("/api/agencies/directory", requireAuth, (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(5, Number(req.query.limit || 20)));
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  const province = typeof req.query.province === "string" ? req.query.province.trim().toLowerCase() : "";
  const city = typeof req.query.city === "string" ? req.query.city.trim().toLowerCase() : "";
  const tier = typeof req.query.tier === "string" ? req.query.tier.trim().toUpperCase() : "";
  const hasFilter = Boolean(q || province || city || tier && tier !== "ALL");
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
    if (tier && tier !== "ALL" && ag.planTier !== tier) continue;
    if (q && !`${ag.brandName} ${ag.agencyCode} ${ag.city} ${ag.colony} ${ag.province}`.toLowerCase().includes(q)) {
      continue;
    }
    if (totalMatched >= startOffset && matched.length < limit) {
      matched.push(ag);
    }
    totalMatched++;
  }
  res.json({ total: totalMatched, page, limit, items: matched });
});
app.post(
  "/api/import/preview",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */, "PROPERTY_MANAGER" /* PROPERTY_MANAGER */]),
  (req, res) => {
    const schema = z2.object({
      rawInput: z2.string().min(5).max(5e5),
      format: z2.enum(["csv", "json"]),
      sourceName: z2.string().trim().max(80).default("VERIFIED_UPLOAD")
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid import payload." });
      return;
    }
    const result = processBulkImport(parsed.data.rawInput, parsed.data.format, parsed.data.sourceName);
    res.json(result);
  }
);
app.get("/api/copilot/proposals", requireAuth, (req, res) => {
  res.json({
    items: scopeFilter(req, db.proposals),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim())
  });
});
app.post("/api/copilot/analyze", requireAuth, rateLimit(15, 6e4), async (req, res) => {
  const schema = z2.object({
    prompt: z2.string().trim().min(4).max(1e3)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a concise operations prompt." });
    return;
  }
  const agencyId = req.auth.agencyId ?? "ag-khi-001";
  const scopedProps = scopeFilter(req, db.properties);
  const scopedLeases = scopeFilter(req, db.leases);
  const scopedLedger = scopeFilter(req, db.ledgerEntries);
  const scopedTickets = scopeFilter(req, db.tickets);
  const contextSummary = [
    `Properties (${scopedProps.length}): ${scopedProps.map((p) => `${p.title} [${p.city}, PKR ${p.pricePkr}, ${p.status}]`).join("; ")}`,
    `Leases (${scopedLeases.length}): ${scopedLeases.map((l) => `${l.unitCode} (${l.status}, PKR ${l.monthlyRentPkr}/mo, tenant ${l.tenantName})`).join("; ")}`,
    `Ledger entries (${scopedLedger.length}): ${scopedLedger.slice(0, 6).map((e) => `${e.referenceNo} ${e.entryType} PKR ${e.amountPkr}`).join("; ")}`,
    `Open tickets (${scopedTickets.filter((t) => t.status !== "CLOSED").length}): ${scopedTickets.map((t) => `${t.title} [${t.priority}, ${t.status}]`).join("; ")}`
  ].join("\n");
  try {
    const result = await runEstateCopilot({ prompt: parsed.data.prompt, contextSummary });
    const proposal = {
      id: `prop-ai-${crypto3.randomUUID().slice(0, 8)}`,
      agencyId,
      kind: result.kind,
      title: result.title,
      summary: result.summary,
      draftContent: result.draftContent,
      targetEntityId: scopedLeases[0]?.id ?? null,
      amountPkr: result.amountPkr,
      requiresApproval: result.requiresApproval,
      status: result.requiresApproval ? "PROPOSED" : "INFORMATIONAL",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.proposals.unshift(proposal);
    appendAuditLog({
      agencyId,
      actorUserId: req.auth.sub,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: "COPILOT_PROPOSAL_GENERATED",
      entityType: "copilot_proposal",
      entityId: proposal.id,
      metadata: { kind: proposal.kind, requiresApproval: proposal.requiresApproval }
    });
    res.status(201).json(proposal);
  } catch (err) {
    const statusCode = err.statusCode || 502;
    res.status(statusCode).json({
      error: err instanceof Error ? err.message : "Unable to reach AI Copilot service."
    });
  }
});
app.post(
  "/api/copilot/proposals/:id/decision",
  requireAuth,
  requireRoles(["SUPER_ADMIN" /* SUPER_ADMIN */, "AGENCY_OWNER" /* AGENCY_OWNER */]),
  (req, res) => {
    const schema = z2.object({
      decision: z2.enum(["APPROVE", "REJECT"]),
      confirmationNote: z2.string().trim().max(300).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid decision payload." });
      return;
    }
    const proposal = scopeFilter(req, db.proposals).find((p) => p.id === req.params.id);
    if (!proposal) {
      res.status(404).json({ error: "Copilot proposal not found." });
      return;
    }
    if (proposal.status === "APPROVED" || proposal.status === "REJECTED") {
      res.status(409).json({ error: `Proposal has already been ${proposal.status.toLowerCase()}.` });
      return;
    }
    proposal.status = parsed.data.decision === "APPROVE" ? "APPROVED" : "REJECTED";
    if (parsed.data.decision === "APPROVE" && proposal.amountPkr && proposal.kind === "PAYOUT_RELEASE") {
      db.ledgerEntries.unshift({
        id: `led-${crypto3.randomUUID().slice(0, 8)}`,
        agencyId: proposal.agencyId,
        leaseId: proposal.targetEntityId,
        propertyTitle: proposal.title,
        entryType: "PAYOUT" /* PAYOUT */,
        amountPkr: proposal.amountPkr,
        direction: "DEBIT",
        referenceNo: `PAYOUT-${Date.now().toString().slice(-6)}`,
        note: `Approved via Copilot Human-in-the-Loop: ${parsed.data.confirmationNote || "Owner confirmed"}`,
        recordedBy: req.auth.fullName,
        isSynthetic: false,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } else if (parsed.data.decision === "APPROVE" && proposal.amountPkr && proposal.kind === "RENT_WAIVER") {
      db.ledgerEntries.unshift({
        id: `led-${crypto3.randomUUID().slice(0, 8)}`,
        agencyId: proposal.agencyId,
        leaseId: proposal.targetEntityId,
        propertyTitle: proposal.title,
        entryType: "ADJUSTMENT" /* ADJUSTMENT */,
        amountPkr: proposal.amountPkr,
        direction: "CREDIT",
        referenceNo: `WAIV-${Date.now().toString().slice(-6)}`,
        note: `Approved rent waiver adjustment: ${parsed.data.confirmationNote || "Owner confirmed"}`,
        recordedBy: req.auth.fullName,
        isSynthetic: false,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    appendAuditLog({
      agencyId: proposal.agencyId,
      actorUserId: req.auth.sub,
      actorName: req.auth.fullName,
      actorRole: req.auth.role,
      action: parsed.data.decision === "APPROVE" ? "COPILOT_ACTION_APPROVED" : "COPILOT_ACTION_REJECTED",
      entityType: "copilot_proposal",
      entityId: proposal.id,
      metadata: {
        kind: proposal.kind,
        amountPkr: proposal.amountPkr,
        note: parsed.data.confirmationNote ?? ""
      }
    });
    res.json(proposal);
  }
);
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found." });
        return;
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`EstateOS server listening on http://localhost:${PORT} (${isProduction ? "production" : "development"})`);
  });
}
var server_default = app;
if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error("Failed to start EstateOS server:", err);
    process.exit(1);
  });
}
export {
  app,
  server_default as default
};
