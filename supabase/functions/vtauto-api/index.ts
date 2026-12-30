// @ts-nocheck — Bundled Express Backend for Supabase Edge Runtime (Deno 2)

var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// gara-bot-server/src/telegram/bot.edge.ts
var bot_edge_exports = {};
__export(bot_edge_exports, {
  sendCallbackAnswer: () => sendCallbackAnswer,
  sendTaskNotification: () => sendTaskNotification
});
async function sendTaskNotification(chatId, title, body, _buttons) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { ok: false, error: "telegram_bot_token_not_configured" };
  }
  const text2 = `${title}

${body}`;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: text2 })
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, messageId: data?.result?.message_id };
}
async function sendCallbackAnswer(callbackQueryId, text2) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { ok: false, error: "telegram_bot_token_not_configured" };
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ callback_query_id: callbackQueryId, text: text2 })
  });
  return { ok: res.ok };
}
var init_bot_edge = __esm({
  "gara-bot-server/src/telegram/bot.edge.ts"() {
  }
});

// gara-bot-server/src/utils/brandingMerge.ts
var brandingMerge_exports = {};
__export(brandingMerge_exports, {
  mergeConcurrentBranding: () => mergeConcurrentBranding
});
function stableEqual(a, b) {
  if (a === b) return true;
  if ((a === void 0 || a === null || a === "") && (b === void 0 || b === null || b === "")) {
    return true;
  }
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => stableEqual(v, b[i]));
  }
  const objA = a;
  const objB = b;
  const keys = /* @__PURE__ */ new Set([...Object.keys(objA), ...Object.keys(objB)]);
  for (const k of keys) {
    if (!stableEqual(objA[k], objB[k])) return false;
  }
  return true;
}
function mergeConcurrentBranding(input) {
  const {
    currentName,
    currentBranding,
    currentUpdatedAt,
    incomingName,
    incomingBranding,
    baseUpdatedAt,
    baseBranding,
    baseName,
    allowedKeys,
    forceOverwrite = false
  } = input;
  const serverTime = currentUpdatedAt ? new Date(currentUpdatedAt).getTime() : 0;
  const baseTime = baseUpdatedAt ? new Date(baseUpdatedAt).getTime() : 0;
  const isStale = Boolean(baseUpdatedAt && serverTime > 0 && baseTime > 0 && serverTime > baseTime);
  const mergedBranding = { ...currentBranding };
  if (!isStale || forceOverwrite) {
    for (const key of allowedKeys) {
      if (key in incomingBranding) {
        mergedBranding[key] = incomingBranding[key];
      }
    }
    return {
      ok: true,
      mergedName: incomingName,
      mergedBranding,
      autoMergedFields: []
    };
  }
  const base = baseBranding || {};
  const conflicts = [];
  const autoMergedFields = [];
  const effectiveBaseName = baseName ?? currentName;
  const nameClientChanged = incomingName !== effectiveBaseName;
  const nameServerChanged = currentName !== effectiveBaseName;
  let mergedName = currentName;
  if (nameClientChanged && nameServerChanged && incomingName !== currentName) {
    conflicts.push({ field: "siteName", serverValue: currentName, clientValue: incomingName });
  } else if (nameClientChanged) {
    mergedName = incomingName;
  } else if (nameServerChanged) {
    autoMergedFields.push("siteName");
  }
  for (const key of allowedKeys) {
    if (key === "siteName") continue;
    const hasIncoming = key in incomingBranding;
    const incomingVal = incomingBranding[key];
    const serverVal = currentBranding[key];
    const baseVal = base[key];
    const clientChanged = hasIncoming && !stableEqual(incomingVal, baseVal);
    const serverChanged = !stableEqual(serverVal, baseVal);
    if (clientChanged && serverChanged && !stableEqual(incomingVal, serverVal)) {
      conflicts.push({ field: key, serverValue: serverVal, clientValue: incomingVal });
    } else if (clientChanged) {
      mergedBranding[key] = incomingVal;
    } else if (serverChanged) {
      mergedBranding[key] = serverVal;
      autoMergedFields.push(key);
    }
  }
  if (conflicts.length > 0) {
    return { ok: false, conflicts };
  }
  return {
    ok: true,
    mergedName,
    mergedBranding,
    autoMergedFields
  };
}
var init_brandingMerge = __esm({
  "gara-bot-server/src/utils/brandingMerge.ts"() {
    "use strict";
  }
});

// gara-bot-server/src/edge.ts
import express from "npm:express@4.21.2";
import cors from "npm:cors@2.8.5";

// gara-bot-server/src/routes/index.ts
import { Router as Router21 } from "npm:express@4.21.2";

// gara-bot-server/src/routes/health.routes.ts
import { Router } from "npm:express@4.21.2";

// gara-bot-server/src/database/index.ts
import fs from "node:fs";
import path2 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";
import pg from "npm:pg@8.13.1";

// gara-bot-server/src/config/index.ts
import path from "node:path";
import { fileURLToPath } from "node:url";

// edge-noop:dotenv-edge-noop
var dotenv_edge_noop_default = { config: () => ({ parsed: {} }) };

// gara-bot-server/src/config/index.ts
var __filename = typeof import.meta.url === "string" && import.meta.url.startsWith("file:") ? fileURLToPath(import.meta.url) : "";
var __dirname = __filename ? path.dirname(__filename) : process.cwd();
var isEdgeRuntime = typeof globalThis.Deno !== "undefined" || process.env.EDGE_RUNTIME === "true";
if (!isEdgeRuntime) {
  try {
    dotenv_edge_noop_default.config();
    dotenv_edge_noop_default.config({ path: path.resolve(process.cwd(), ".env"), override: false });
    dotenv_edge_noop_default.config({ path: path.resolve(process.cwd(), "../.env"), override: false });
    dotenv_edge_noop_default.config({ path: path.resolve(process.cwd(), "gara-bot-server/.env"), override: false });
    if (__dirname) {
      dotenv_edge_noop_default.config({ path: path.resolve(__dirname, "../../.env"), override: false });
      dotenv_edge_noop_default.config({ path: path.resolve(__dirname, "../../../.env"), override: false });
    }
  } catch {
  }
}
var config = {
  env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 3001),
  cors: {
    frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173"
  },
  database: {
    url: process.env.VT_DB_URL || process.env.DATABASE_URL || "",
    urlUnpooled: process.env.DATABASE_URL_UNPOOLED || "",
    maxConnections: Number(process.env.DB_MAX_CONNECTIONS || (isEdgeRuntime ? 3 : 10)),
    idleTimeoutMillis: 3e4,
    connectionTimeoutMillis: 5e3,
    sslRejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    sslCaPath: process.env.DB_SSL_CA || process.env.PGSSLROOTCERT || "",
    sslCaPem: process.env.DB_SSL_CA_PEM || ""
  },
  jwt: {
    secret: process.env.VT_JWT_SECRET || process.env.JWT_SECRET || "vtauto-backend-jwt-secret-key-change-in-prod-2026",
    expiresIn: process.env.JWT_EXPIRES_IN || "7d"
  },
  r2: {
    accountId: process.env.R2_ACCOUNT_ID || "80e789d50d0c2f3b097ab46200987613",
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
    endpoint: process.env.R2_ENDPOINT || (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : "https://80e789d50d0c2f3b097ab46200987613.r2.cloudflarestorage.com"),
    buckets: {
      images: process.env.R2_BUCKET_IMAGES || "vehicle-images",
      documents: process.env.R2_BUCKET_DOCUMENTS || "vehicle-documents",
      photos: process.env.R2_BUCKET_PHOTOS || "checksheet-photos"
    },
    presignedUrlExpiresIn: Number(process.env.R2_PRESIGNED_EXPIRES_IN || 900)
    // 15 minutes
  }
};

// gara-bot-server/src/database/index.ts
var __filename2 = typeof import.meta.url === "string" && import.meta.url.startsWith("file:") ? fileURLToPath2(import.meta.url) : "";
var __dirname2 = __filename2 ? path2.dirname(__filename2) : process.cwd();
var { Pool } = pg;
pg.types.setTypeParser(1082, (val) => val);
var pool = null;
function resolveCaPath(caPath) {
  if (path2.isAbsolute(caPath)) {
    return fs.existsSync(caPath) ? caPath : null;
  }
  const candidates = [
    path2.resolve(process.cwd(), caPath),
    path2.resolve(__dirname2, "../../", caPath),
    path2.resolve(__dirname2, "../../../", caPath),
    path2.resolve(__dirname2, "../../certs", path2.basename(caPath)),
    path2.resolve(__dirname2, "../../../certs", path2.basename(caPath))
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}
function buildSslOptions() {
  const connUrl = config.database.url || "";
  if (process.env.DB_SSL_DISABLED === "true" || connUrl.includes("sslmode=disable") || connUrl.includes("127.0.0.1") || connUrl.includes("@localhost:")) {
    return false;
  }
  const caPem = config.database.sslCaPem;
  if (caPem && caPem.includes("BEGIN CERTIFICATE")) {
    return {
      rejectUnauthorized: true,
      ca: caPem.replace(/\\n/g, "\n")
    };
  }
  const caPath = config.database.sslCaPath;
  if (caPath) {
    const resolved = resolveCaPath(caPath);
    if (!resolved) {
      throw new Error(`[Database] DB_SSL_CA file not found: ${caPath}`);
    }
    return {
      rejectUnauthorized: true,
      ca: fs.readFileSync(resolved, "utf8")
    };
  }
  return {
    rejectUnauthorized: config.database.sslRejectUnauthorized
  };
}
function getDatabasePool() {
  if (!pool) {
    if (!config.database.url) {
      throw new Error("[Database] DATABASE_URL is not configured in environment");
    }
    pool = new Pool({
      connectionString: config.database.url,
      ssl: buildSslOptions(),
      max: config.database.maxConnections,
      idleTimeoutMillis: config.database.idleTimeoutMillis,
      connectionTimeoutMillis: 15e3,
      keepAlive: true
    });
    pool.on("error", (err) => {
      console.error("[Database Pool Error] Unexpected idle client error:", err.message);
    });
  }
  return pool;
}
async function query(text2, params) {
  const p = getDatabasePool();
  return p.query(text2, params);
}
async function checkDatabaseHealth() {
  const startTime = Date.now();
  try {
    const p = getDatabasePool();
    const result = await p.query(
      "SELECT version(), current_database()"
    );
    const latencyMs = Date.now() - startTime;
    const row = result.rows[0];
    return {
      ok: true,
      version: row ? row.version.split(" on ")[0] : "PostgreSQL",
      database: row ? row.current_database : void 0,
      latencyMs,
      activeConnections: p.totalCount
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - startTime,
      error: err.message || "Database connection failed"
    };
  }
}

// gara-bot-server/src/storage/r2.service.ts
import {
  S3Client,
  HeadBucketCommand,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand
} from "npm:@aws-sdk/client-s3@3.700.0";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3.700.0";
import { randomUUID } from "node:crypto";
import path3 from "node:path";
var ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif"
];
var ALLOWED_DOC_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
];
var MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
var MAX_DOC_SIZE_BYTES = 25 * 1024 * 1024;
var MIME_EXTENSION_MAP = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "image/heic": ["heic"],
  "image/heif": ["heif"],
  "application/pdf": ["pdf"],
  "application/msword": ["doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"]
};
var DANGEROUS_EXTENSIONS = /* @__PURE__ */ new Set([
  "exe",
  "bat",
  "cmd",
  "sh",
  "bash",
  "php",
  "phtml",
  "pl",
  "cgi",
  "js",
  "mjs",
  "cjs",
  "ts",
  "html",
  "htm",
  "xhtml",
  "vbs",
  "jar",
  "msi",
  "com",
  "scr",
  "ps1",
  "apk"
]);
var s3Client = null;
function getR2Client() {
  if (!s3Client) {
    if (!config.r2.accessKeyId || !config.r2.secretAccessKey) {
      throw new Error("[R2 Storage] R2 credentials (R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY) are not configured");
    }
    s3Client = new S3Client({
      region: "auto",
      endpoint: config.r2.endpoint,
      credentials: {
        accessKeyId: config.r2.accessKeyId,
        secretAccessKey: config.r2.secretAccessKey
      },
      forcePathStyle: true
    });
  }
  return s3Client;
}
function isR2Configured() {
  return Boolean(config.r2.accessKeyId && config.r2.secretAccessKey && config.r2.endpoint);
}
function resolveBucketName(bucketType) {
  switch (bucketType) {
    case "images":
      return config.r2.buckets.images;
    case "documents":
      return config.r2.buckets.documents;
    case "photos":
      return config.r2.buckets.photos;
    default:
      throw new Error(`[R2 Storage] Unknown bucket type: ${bucketType}`);
  }
}
function validateFileConstraints(bucketType, fileName, fileSize, mimeType) {
  if (!fileName || typeof fileName !== "string") {
    return { valid: false, error: "T\xEAn file kh\xF4ng h\u1EE3p l\u1EC7" };
  }
  if (fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    return { valid: false, error: "T\xEAn file ch\u1EE9a k\xFD t\u1EF1 \u0111i\u1EC1u h\u01B0\u1EDBng th\u01B0 m\u1EE5c kh\xF4ng an to\xE0n" };
  }
  const cleanBase = path3.basename(fileName);
  const parts = cleanBase.split(".");
  if (parts.length < 2) {
    return { valid: false, error: "File ph\u1EA3i c\xF3 ph\u1EA7n m\u1EDF r\u1ED9ng h\u1EE3p l\u1EC7" };
  }
  const ext = parts.pop().toLowerCase();
  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return { valid: false, error: `Ph\u1EA7n m\u1EDF r\u1ED9ng file (.${ext}) b\u1ECB c\u1EA5m v\xEC l\xFD do b\u1EA3o m\u1EADt` };
  }
  const normalizedMimeRaw = (mimeType || "").split(";")[0].trim().toLowerCase();
  const normalizedMime = normalizedMimeRaw === "image/jpg" ? "image/jpeg" : normalizedMimeRaw;
  if (bucketType === "images" || bucketType === "photos") {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(normalizedMime)) {
      return {
        valid: false,
        error: `MIME type "${normalizedMime}" kh\xF4ng \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3 cho \u1EA3nh. \u0110\u1ECBnh d\u1EA1ng cho ph\xE9p: ${ALLOWED_IMAGE_MIME_TYPES.join(", ")}`
      };
    }
    if (fileSize > MAX_IMAGE_SIZE_BYTES) {
      return {
        valid: false,
        error: `Dung l\u01B0\u1EE3ng \u1EA3nh (${(fileSize / (1024 * 1024)).toFixed(2)} MB) v\u01B0\u1EE3t qu\xE1 gi\u1EDBi h\u1EA1n t\u1ED1i \u0111a 10 MB`
      };
    }
  } else if (bucketType === "documents") {
    if (!ALLOWED_DOC_MIME_TYPES.includes(normalizedMime)) {
      return {
        valid: false,
        error: `MIME type "${normalizedMime}" kh\xF4ng \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3 cho t\xE0i li\u1EC7u. \u0110\u1ECBnh d\u1EA1ng cho ph\xE9p: ${ALLOWED_DOC_MIME_TYPES.join(", ")}`
      };
    }
    if (fileSize > MAX_DOC_SIZE_BYTES) {
      return {
        valid: false,
        error: `Dung l\u01B0\u1EE3ng t\xE0i li\u1EC7u (${(fileSize / (1024 * 1024)).toFixed(2)} MB) v\u01B0\u1EE3t qu\xE1 gi\u1EDBi h\u1EA1n t\u1ED1i \u0111a 25 MB`
      };
    }
  }
  const allowedExtensions = MIME_EXTENSION_MAP[normalizedMime];
  if (allowedExtensions && !allowedExtensions.includes(ext)) {
    return {
      valid: false,
      error: `Ph\u1EA7n m\u1EDF r\u1ED9ng (.${ext}) kh\xF4ng kh\u1EDBp v\u1EDBi MIME type "${normalizedMime}" (ch\u1EA5p nh\u1EADn: .${allowedExtensions.join(", .")})`
    };
  }
  return { valid: true };
}
function generateSafeObjectKey(bucketType, originalFileName, contextId, subPath) {
  const cleanOriginal = path3.basename(originalFileName).replace(/[^a-zA-Z0-9._-]/g, "_");
  const ext = cleanOriginal.includes(".") ? cleanOriginal.split(".").pop().toLowerCase() : "bin";
  if (DANGEROUS_EXTENSIONS.has(ext)) {
    throw new Error(`\u0110\u1ECBnh d\u1EA1ng t\u1EC7p kh\xF4ng an to\xE0n (.${ext})`);
  }
  const uniqueSegment = `${Date.now()}_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const sanitizedBase = cleanOriginal.replace(/\.[^.]+$/, "").slice(0, 30);
  const finalFilename = `${uniqueSegment}_${sanitizedBase}.${ext}`;
  const cleanContextId = contextId ? contextId.replace(/[^a-zA-Z0-9-]/g, "") : "general";
  const cleanSubPath = subPath ? subPath.replace(/[^a-zA-Z0-9_-]/g, "") : "";
  switch (bucketType) {
    case "images":
      return `vehicles/${cleanContextId}/${finalFilename}`;
    case "documents":
      return `documents/${cleanContextId}/${finalFilename}`;
    case "photos":
      return cleanSubPath ? `checksheets/${cleanContextId}/${cleanSubPath}/${finalFilename}` : `checksheets/${cleanContextId}/${finalFilename}`;
    default:
      return `uploads/${cleanContextId}/${finalFilename}`;
  }
}
async function checkR2Health() {
  if (!isR2Configured()) {
    return {
      ok: false,
      configured: false,
      buckets: {
        [config.r2.buckets.images]: false,
        [config.r2.buckets.documents]: false,
        [config.r2.buckets.photos]: false
      },
      error: "R2 credentials not configured in environment"
    };
  }
  const client = getR2Client();
  const bucketNames = [
    config.r2.buckets.images,
    config.r2.buckets.documents,
    config.r2.buckets.photos
  ];
  const bucketStatus = {};
  let allOk = true;
  let lastError;
  for (const bucket of bucketNames) {
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucket }));
      bucketStatus[bucket] = true;
    } catch (err) {
      allOk = false;
      bucketStatus[bucket] = false;
      lastError = err.message || `Bucket ${bucket} unreachable`;
    }
  }
  return {
    ok: allOk,
    configured: true,
    buckets: bucketStatus,
    error: allOk ? void 0 : lastError
  };
}
async function generatePresignedUploadUrl(bucketType, key, contentType, customMetadata, expiresInSeconds) {
  const client = getR2Client();
  const bucket = resolveBucketName(bucketType);
  const expiresIn2 = expiresInSeconds || config.r2.presignedUrlExpiresIn;
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType || "application/octet-stream",
    Metadata: customMetadata
  });
  const url = await getSignedUrl(client, command, { expiresIn: expiresIn2 });
  return {
    url,
    key,
    bucket,
    bucketType,
    expiresInSeconds: expiresIn2
  };
}
async function generatePresignedDownloadUrl(bucketType, key, expiresInSeconds) {
  const client = getR2Client();
  const bucket = resolveBucketName(bucketType);
  const expiresIn2 = expiresInSeconds || config.r2.presignedUrlExpiresIn;
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key
  });
  const url = await getSignedUrl(client, command, { expiresIn: expiresIn2 });
  return {
    url,
    key,
    bucket,
    bucketType,
    expiresInSeconds: expiresIn2
  };
}
async function headObject(bucketType, key) {
  const client = getR2Client();
  const bucket = resolveBucketName(bucketType);
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return {
      exists: true,
      contentLength: res.ContentLength ?? null,
      contentType: res.ContentType ?? null,
      etag: res.ETag ?? null,
      lastModified: res.LastModified ?? null,
      metadata: res.Metadata ?? {}
    };
  } catch (err) {
    if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) {
      return { exists: false };
    }
    throw err;
  }
}
async function deleteObject(bucketType, key) {
  const client = getR2Client();
  const bucket = resolveBucketName(bucketType);
  try {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch (err) {
    console.error(`[R2 Storage] deleteObject error for ${bucket}/${key}:`, err.message);
    throw err;
  }
}

// gara-bot-server/src/services/health.service.ts
async function getFullHealthReport() {
  const [dbHealth, r2Health] = await Promise.all([
    checkDatabaseHealth(),
    checkR2Health()
  ]);
  const allOk = dbHealth.ok;
  return {
    ok: allOk,
    service: "gara-bot-server",
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    database: dbHealth,
    storage: r2Health
  };
}

// gara-bot-server/src/controllers/health.controller.ts
async function getBasicHealth(req, res) {
  res.json({
    ok: true,
    service: "gara-bot-server",
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
}
async function getDatabaseHealth(req, res) {
  const result = await checkDatabaseHealth();
  const statusCode = result.ok ? 200 : 503;
  res.status(statusCode).json({
    ok: result.ok,
    service: "neon-postgresql",
    data: result
  });
}
async function getStorageHealth(req, res) {
  const result = await checkR2Health();
  const statusCode = result.ok ? 200 : 503;
  res.status(statusCode).json({
    ok: result.ok,
    service: "cloudflare-r2",
    data: result
  });
}
async function getFullHealth(req, res) {
  const report = await getFullHealthReport();
  const statusCode = report.ok ? 200 : 503;
  res.status(statusCode).json(report);
}

// gara-bot-server/src/routes/health.routes.ts
var router = Router();
router.get("/", getBasicHealth);
router.get("/db", getDatabaseHealth);
router.get("/r2", getStorageHealth);
router.get("/full", getFullHealth);
var health_routes_default = router;

// gara-bot-server/src/routes/storage.routes.ts
import { Router as Router2 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/storage.controller.ts
import { z } from "npm:zod@4.6.7";

// gara-bot-server/src/utils/date.ts
function normalizeDateToYYYYMMDD(input) {
  if (!input) return null;
  if (typeof input !== "string") {
    if (input instanceof Date && !isNaN(input.getTime())) {
      const y = input.getFullYear();
      const m = String(input.getMonth() + 1).padStart(2, "0");
      const d = String(input.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return null;
  }
  const str = input.trim();
  if (!str) return null;
  const ymdMatch = str.match(/(?:^|[^0-9])(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:$|[^0-9])/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    const day = parseInt(ymdMatch[3], 10);
    if (year >= 1990 && year <= 2099 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const dmyMatch = str.match(/(?:^|[^0-9])(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:$|[^0-9])/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    if (year >= 1990 && year <= 2099 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const compactMatch = str.match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:$|[^0-9])/);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  }
  if (str.includes("T")) {
    const prefix = str.split("T")[0];
    const prefixMatch = prefix.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (prefixMatch) {
      return prefix;
    }
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    }
  }
  return null;
}

// gara-bot-server/src/controllers/vehicleMedia.controller.ts
function isThumbnailRow(r) {
  const p = String(r.path || r.url || "");
  return p.includes("_thumb_") || p.includes("/thumb_") || p.startsWith("thumb_");
}
function mapImageRow(r) {
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    vehicle_id: r.vehicle_id,
    path: r.path,
    bucket: r.bucket,
    url: r.url,
    thumbnail: r.thumbnail ?? null,
    category: r.category ?? "vehicle",
    subtype: r.subtype ?? null,
    resolved: Boolean(r.resolved),
    songNungExpiryDate: normalizeDateToYYYYMMDD(r.song_nung_expiry_date),
    song_nung_expiry_date: normalizeDateToYYYYMMDD(r.song_nung_expiry_date),
    sizeBytes: r.size_bytes ? Number(r.size_bytes) : null,
    size_bytes: r.size_bytes ? Number(r.size_bytes) : null,
    mimeType: r.mime_type ?? null,
    mime_type: r.mime_type ?? null,
    sortOrder: Number(r.sort_order ?? 0),
    sort_order: Number(r.sort_order ?? 0),
    createdAt: r.created_at,
    created_at: r.created_at
  };
}
function mapDocRow(r) {
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    vehicle_id: r.vehicle_id,
    label: r.label ?? null,
    path: r.path,
    bucket: r.bucket,
    url: r.url,
    sizeBytes: r.size_bytes ? Number(r.size_bytes) : null,
    size_bytes: r.size_bytes ? Number(r.size_bytes) : null,
    mimeType: r.mime_type ?? null,
    mime_type: r.mime_type ?? null,
    sortOrder: Number(r.sort_order ?? 0),
    sort_order: Number(r.sort_order ?? 0),
    createdAt: r.created_at,
    created_at: r.created_at
  };
}
async function getVehicleImages(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT * FROM vehicle_images WHERE vehicle_id = $1 ORDER BY sort_order ASC, created_at ASC`,
      [id]
    );
    const physicalRows = result.rows.filter((row) => !isThumbnailRow(row));
    const thumbRows = result.rows.filter((row) => isThumbnailRow(row));
    for (const row of physicalRows) {
      if (!row.thumbnail && thumbRows.length > 0) {
        const origPath = String(row.path || "");
        const origBase = origPath.split("/").pop() || "";
        const matchedThumb = thumbRows.find((t) => {
          const tPath = String(t.path || "");
          return origBase && tPath.includes(origBase);
        });
        if (matchedThumb) {
          row.thumbnail = matchedThumb.path;
        }
      }
    }
    const data = await Promise.all(
      physicalRows.map(async (row) => {
        const mapped = mapImageRow(row);
        let downloadUrl = mapped.url;
        const isLegacySupabase = typeof mapped.url === "string" && mapped.url.includes(".supabase.co");
        if (isR2Configured() && mapped.path && !isLegacySupabase) {
          try {
            const presigned = await generatePresignedDownloadUrl("images", mapped.path);
            downloadUrl = presigned.url;
          } catch (err) {
            console.error("[VehicleMedia] Failed to sign download URL:", err.message);
          }
        }
        let thumbnailUrl = mapped.thumbnail;
        if (mapped.thumbnail && isR2Configured()) {
          const isFullUrl = mapped.thumbnail.startsWith("http://") || mapped.thumbnail.startsWith("https://");
          if (!isFullUrl) {
            try {
              const presignedThumb = await generatePresignedDownloadUrl("images", mapped.thumbnail);
              thumbnailUrl = presignedThumb.url;
            } catch (err) {
              console.warn("[VehicleMedia] Failed to sign thumbnail URL:", err.message);
              thumbnailUrl = null;
            }
          }
        }
        const finalThumbnail = thumbnailUrl || downloadUrl;
        return {
          ...mapped,
          downloadUrl,
          thumbnail: finalThumbnail,
          thumbnailUrl: finalThumbnail
        };
      })
    );
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] getVehicleImages error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch h\xECnh \u1EA3nh c\u1EE7a xe"
    });
  }
}
async function addVehicleImage(req, res) {
  try {
    const { id } = req.params;
    const {
      path: path4,
      bucket = "vehicle-images",
      url,
      thumbnail = null,
      category = "vehicle",
      songNungExpiryDate = null,
      sizeBytes = null,
      mimeType = null,
      sortOrder = 0
    } = req.body;
    if (!path4 || !url) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Thi\u1EBFu \u0111\u01B0\u1EDDng d\u1EABn (path) ho\u1EB7c URL c\u1EE7a \u1EA3nh"
      });
    }
    const result = await query(
      `INSERT INTO vehicle_images (
        vehicle_id, path, bucket, url, thumbnail, category,
        song_nung_expiry_date, size_bytes, mime_type, sort_order
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        id,
        path4,
        bucket,
        url,
        thumbnail,
        category,
        songNungExpiryDate,
        sizeBytes,
        mimeType,
        sortOrder
      ]
    );
    return res.status(201).json({
      ok: true,
      data: mapImageRow(result.rows[0])
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] addVehicleImage error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 l\u01B0u th\xF4ng tin \u1EA3nh v\xE0o c\u01A1 s\u1EDF d\u1EEF li\u1EC7u"
    });
  }
}
async function deleteVehicleImage(req, res) {
  try {
    const { id } = req.params;
    const imgCheck = await query(`SELECT id, path, bucket, thumbnail FROM vehicle_images WHERE id = $1`, [id]);
    if (imgCheck.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y h\xECnh \u1EA3nh \u0111\u1EC3 x\xF3a"
      });
    }
    const img = imgCheck.rows[0];
    await query(`DELETE FROM vehicle_images WHERE id = $1`, [id]);
    if (isR2Configured() && img.path) {
      try {
        await deleteObject("images", img.path);
      } catch (r2Err) {
        console.warn(`[VehicleMedia] Warning: could not delete ${img.path} from R2:`, r2Err.message);
      }
    }
    if (isR2Configured() && typeof img.thumbnail === "string" && img.thumbnail.length > 0) {
      const thumbStr = img.thumbnail;
      let finalKey = thumbStr;
      if (thumbStr.startsWith("http://") || thumbStr.startsWith("https://")) {
        const match = thumbStr.match(/(?:vehicle-images\/)(vehicles\/[^?]+)/);
        finalKey = match && match[1] ? match[1] : null;
      }
      if (finalKey) {
        try {
          await deleteObject("images", finalKey);
        } catch (r2ThumbErr) {
          console.warn(`[VehicleMedia] Warning: could not delete thumbnail ${finalKey} from R2:`, r2ThumbErr.message);
        }
        try {
          await query(`DELETE FROM vehicle_images WHERE vehicle_id = $1 AND path = $2`, [img.vehicle_id || img.vehicleId, finalKey]);
        } catch (dbThumbErr) {
          console.warn(`[VehicleMedia] Warning: could not delete duplicate thumb row from DB:`, dbThumbErr.message);
        }
      }
    }
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 x\xF3a b\u1EA3n ghi \u1EA3nh v\xE0 d\u1ECDn d\u1EB9p file l\u01B0u tr\u1EEF th\xE0nh c\xF4ng",
      data: { id, path: img.path }
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] deleteVehicleImage error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a \u1EA3nh"
    });
  }
}
async function updateVehicleImageOrder(req, res) {
  try {
    const { id } = req.params;
    const { sortOrder } = req.body;
    const result = await query(
      `UPDATE vehicle_images SET sort_order = $1 WHERE id = $2 RETURNING *`,
      [Number(sortOrder ?? 0), id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y \u1EA3nh"
      });
    }
    return res.status(200).json({
      ok: true,
      data: mapImageRow(result.rows[0])
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] updateVehicleImageOrder error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt th\u1EE9 t\u1EF1 \u1EA3nh"
    });
  }
}
async function updateVehicleImageCategory(req, res) {
  try {
    const { id } = req.params;
    const { category, sortOrder } = req.body;
    const fields = [];
    const values = [];
    if (category !== void 0) {
      values.push(category);
      fields.push(`category = $${values.length}`);
    }
    if (sortOrder !== void 0) {
      values.push(Number(sortOrder));
      fields.push(`sort_order = $${values.length}`);
    }
    if (fields.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Kh\xF4ng c\xF3 d\u1EEF li\u1EC7u ph\xE2n lo\u1EA1i c\u1EADp nh\u1EADt"
      });
    }
    values.push(id);
    const result = await query(
      `UPDATE vehicle_images SET ${fields.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y \u1EA3nh"
      });
    }
    return res.status(200).json({
      ok: true,
      data: mapImageRow(result.rows[0])
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] updateVehicleImageCategory error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt danh m\u1EE5c \u1EA3nh"
    });
  }
}
async function updateVehicleImageExpiry(req, res) {
  try {
    const { id } = req.params;
    const { expiryDate } = req.body;
    const normalizedExpiry = normalizeDateToYYYYMMDD(expiryDate);
    const result = await query(
      `UPDATE vehicle_images SET song_nung_expiry_date = $1 WHERE id = $2 RETURNING *`,
      [normalizedExpiry, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y \u1EA3nh"
      });
    }
    const updatedRow = result.rows[0];
    if (normalizedExpiry && (updatedRow.category === "song_nung" || !updatedRow.category)) {
      await query(
        `UPDATE vehicles SET song_nung_expiry_date = $1, updated_at = now() WHERE id = $2`,
        [normalizedExpiry, updatedRow.vehicle_id]
      );
    }
    return res.status(200).json({
      ok: true,
      data: mapImageRow(updatedRow)
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] updateVehicleImageExpiry error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt ng\xE0y h\u1EBFt h\u1EA1n"
    });
  }
}
async function getVehicleDocuments(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT * FROM vehicle_documents WHERE vehicle_id = $1 ORDER BY sort_order ASC`,
      [id]
    );
    const data = await Promise.all(
      result.rows.map(async (row) => {
        const mapped = mapDocRow(row);
        let downloadUrl = mapped.url;
        const isLegacySupabase = typeof mapped.url === "string" && mapped.url.includes(".supabase.co");
        if (isR2Configured() && mapped.path && !isLegacySupabase) {
          try {
            const presigned = await generatePresignedDownloadUrl("documents", mapped.path);
            downloadUrl = presigned.url;
          } catch {
          }
        }
        return {
          ...mapped,
          downloadUrl
        };
      })
    );
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] getVehicleDocuments error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch t\xE0i li\u1EC7u"
    });
  }
}
async function addVehicleDocument(req, res) {
  try {
    const { id } = req.params;
    const {
      path: path4,
      bucket = "vehicle-documents",
      url,
      label = null,
      sizeBytes = null,
      mimeType = null,
      sortOrder = 0
    } = req.body;
    if (!path4 || !url) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Thi\u1EBFu \u0111\u01B0\u1EDDng d\u1EABn (path) ho\u1EB7c URL c\u1EE7a t\xE0i li\u1EC7u"
      });
    }
    const result = await query(
      `INSERT INTO vehicle_documents (
        vehicle_id, path, bucket, url, label, size_bytes, mime_type, sort_order
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [id, path4, bucket, url, label, sizeBytes, mimeType, sortOrder]
    );
    return res.status(201).json({
      ok: true,
      data: mapDocRow(result.rows[0])
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] addVehicleDocument error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 l\u01B0u t\xE0i li\u1EC7u v\xE0o c\u01A1 s\u1EDF d\u1EEF li\u1EC7u"
    });
  }
}
async function deleteVehicleDocument(req, res) {
  try {
    const { id } = req.params;
    const docCheck = await query(`SELECT id, path, bucket FROM vehicle_documents WHERE id = $1`, [id]);
    if (docCheck.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y t\xE0i li\u1EC7u \u0111\u1EC3 x\xF3a"
      });
    }
    const doc = docCheck.rows[0];
    await query(`DELETE FROM vehicle_documents WHERE id = $1`, [id]);
    if (isR2Configured() && doc.path) {
      try {
        await deleteObject("documents", doc.path);
      } catch (r2Err) {
        console.warn(`[VehicleMedia] Warning: could not delete ${doc.path} from R2:`, r2Err.message);
      }
    }
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 x\xF3a t\xE0i li\u1EC7u v\xE0 d\u1ECDn d\u1EB9p file l\u01B0u tr\u1EEF th\xE0nh c\xF4ng",
      data: { id, path: doc.path }
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] deleteVehicleDocument error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a t\xE0i li\u1EC7u"
    });
  }
}
async function deleteAllVehicleMedia(req, res) {
  try {
    const { id } = req.params;
    const [imagesRes, docsRes] = await Promise.all([
      query(`SELECT path FROM vehicle_images WHERE vehicle_id = $1`, [id]),
      query(`SELECT path FROM vehicle_documents WHERE vehicle_id = $1`, [id])
    ]);
    if (isR2Configured()) {
      for (const img of imagesRes.rows) {
        if (img.path) {
          try {
            await deleteObject("images", img.path);
          } catch {
          }
        }
      }
      for (const doc of docsRes.rows) {
        if (doc.path) {
          try {
            await deleteObject("documents", doc.path);
          } catch {
          }
        }
      }
    }
    await Promise.all([
      query(`DELETE FROM vehicle_images WHERE vehicle_id = $1`, [id]),
      query(`DELETE FROM vehicle_documents WHERE vehicle_id = $1`, [id])
    ]);
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 x\xF3a to\xE0n b\u1ED9 media c\u1EE7a xe th\xE0nh c\xF4ng"
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] deleteAllVehicleMedia error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a media c\u1EE7a xe"
    });
  }
}
async function getWebsiteImages(req, res) {
  try {
    const result = await query(
      `SELECT * FROM vehicle_images WHERE category = 'website' ORDER BY sort_order ASC, created_at ASC`
    );
    const physicalRows = result.rows.filter((row) => !isThumbnailRow(row));
    const thumbRows = result.rows.filter((row) => isThumbnailRow(row));
    for (const row of physicalRows) {
      if (!row.thumbnail && thumbRows.length > 0) {
        const origPath = String(row.path || "");
        const origBase = origPath.split("/").pop() || "";
        const matchedThumb = thumbRows.find((t) => {
          const tPath = String(t.path || "");
          return origBase && tPath.includes(origBase);
        });
        if (matchedThumb) {
          row.thumbnail = matchedThumb.path;
        }
      }
    }
    const data = await Promise.all(
      physicalRows.map(async (row) => {
        const mapped = mapImageRow(row);
        let downloadUrl = mapped.url;
        const isLegacySupabase = typeof mapped.url === "string" && mapped.url.includes(".supabase.co");
        if (isR2Configured() && mapped.path && !isLegacySupabase) {
          try {
            const presigned = await generatePresignedDownloadUrl("images", mapped.path);
            downloadUrl = presigned.url;
          } catch {
          }
        }
        let thumbnailUrl = mapped.thumbnail;
        if (mapped.thumbnail && isR2Configured()) {
          const isFullUrl = mapped.thumbnail.startsWith("http://") || mapped.thumbnail.startsWith("https://");
          if (!isFullUrl) {
            try {
              const presignedThumb = await generatePresignedDownloadUrl("images", mapped.thumbnail);
              thumbnailUrl = presignedThumb.url;
            } catch {
              thumbnailUrl = null;
            }
          }
        }
        const finalThumbnail = thumbnailUrl || downloadUrl;
        return {
          ...mapped,
          downloadUrl,
          thumbnail: finalThumbnail,
          thumbnailUrl: finalThumbnail
        };
      })
    );
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] getWebsiteImages error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch \u1EA3nh website"
    });
  }
}
async function getMediaStats(req, res) {
  try {
    const [errorRes, catRes] = await Promise.all([
      query(
        `SELECT vehicle_id, COUNT(*)::int as count
         FROM vehicle_images
         WHERE category = 'error' AND resolved = false
         GROUP BY vehicle_id`
      ),
      query(
        `SELECT vehicle_id, category
         FROM vehicle_images`
      )
    ]);
    const errorImages = errorRes.rows.map((r) => ({
      vehicleId: r.vehicle_id,
      count: Number(r.count)
    }));
    const categoryImages = catRes.rows.map((r) => ({
      vehicle_id: r.vehicle_id,
      vehicleId: r.vehicle_id,
      category: r.category
    }));
    return res.status(200).json({
      ok: true,
      data: {
        errorImages,
        totalErrors: errorImages.reduce((sum, item) => sum + item.count, 0),
        categoryImages
      }
    });
  } catch (err) {
    console.error("[VehicleMedia Controller] getMediaStats error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i th\u1ED1ng k\xEA media"
    });
  }
}

// gara-bot-server/src/controllers/storage.controller.ts
var presignedUploadSchema = z.object({
  bucketType: z.enum(["images", "documents", "photos"]),
  fileName: z.string().min(1).max(255),
  fileSize: z.number().int().positive(),
  mimeType: z.string().min(3).max(100),
  vehicleId: z.string().uuid().optional().nullable(),
  checksheetId: z.string().uuid().optional().nullable(),
  spotKey: z.string().max(100).optional().nullable(),
  expiresInSeconds: z.number().int().min(60).max(3600).optional().nullable()
});
var confirmUploadSchema = z.object({
  bucketType: z.enum(["images", "documents", "photos"]),
  key: z.string().min(3).max(500),
  vehicleId: z.string().uuid().optional().nullable(),
  checksheetId: z.string().uuid().optional().nullable(),
  category: z.enum(["website", "documents", "error", "song_nung", "vehicle"]).optional().nullable(),
  label: z.string().max(255).optional().nullable(),
  spotKey: z.string().max(100).optional().nullable(),
  sortOrder: z.number().int().optional().nullable(),
  songNungExpiryDate: z.string().optional().nullable(),
  thumbnail: z.string().optional().nullable(),
  fileName: z.string().max(255).optional().nullable(),
  mimeType: z.string().max(100).optional().nullable(),
  fileSize: z.number().optional().nullable(),
  sizeBytes: z.number().optional().nullable()
});
var presignedDownloadSchema = z.object({
  bucketType: z.enum(["images", "documents", "photos"]),
  key: z.string().min(3).max(500),
  expiresInSeconds: z.number().int().min(60).max(86400).optional().nullable()
});
var deleteFileSchema = z.object({
  bucketType: z.enum(["images", "documents", "photos"]),
  key: z.string().min(3).max(500),
  id: z.string().uuid().optional().nullable()
});
async function createPresignedUpload(req, res) {
  if (!isR2Configured()) {
    return res.status(503).json({
      ok: false,
      error: "storage_not_configured",
      message: "Cloudflare R2 storage credentials are not yet configured on this server"
    });
  }
  const {
    bucketType,
    fileName,
    fileSize,
    mimeType,
    vehicleId,
    checksheetId,
    spotKey,
    expiresInSeconds
  } = req.body;
  const validation = validateFileConstraints(
    bucketType,
    fileName,
    Number(fileSize),
    mimeType
  );
  if (!validation.valid) {
    return res.status(400).json({
      ok: false,
      error: "invalid_file_constraints",
      message: validation.error
    });
  }
  try {
    const contextId = checksheetId || vehicleId || req.user?.id || "general";
    const key = generateSafeObjectKey(
      bucketType,
      fileName,
      contextId,
      spotKey
    );
    const result = await generatePresignedUploadUrl(
      bucketType,
      key,
      mimeType,
      {
        originalname: fileName.replace(/[^a-zA-Z0-9._-]/g, "_"),
        uploadedby: req.user?.id || "anonymous"
      },
      expiresInSeconds
    );
    return res.status(200).json({
      ok: true,
      data: {
        ...result,
        originalName: fileName,
        mimeType,
        fileSize
      }
    });
  } catch (err) {
    console.error("[Storage Controller] Error generating presigned upload URL:", err.message);
    return res.status(500).json({
      ok: false,
      error: "presigned_url_generation_failed",
      message: err.message || "Kh\xF4ng th\u1EC3 t\u1EA1o presigned URL t\u1EA3i l\xEAn R2"
    });
  }
}
async function confirmUpload(req, res) {
  if (!isR2Configured()) {
    return res.status(503).json({
      ok: false,
      error: "storage_not_configured",
      message: "Cloudflare R2 storage credentials are not yet configured on this server"
    });
  }
  const {
    bucketType,
    key,
    vehicleId,
    checksheetId,
    category,
    label,
    spotKey,
    sortOrder,
    songNungExpiryDate,
    thumbnail
  } = req.body;
  const safeCategory = category && typeof category === "string" && category.trim() !== "" ? category : "vehicle";
  const safeSortOrder = typeof sortOrder === "number" && !isNaN(sortOrder) ? sortOrder : 0;
  const normalizedSongNungExpiry = safeCategory === "song_nung" ? normalizeDateToYYYYMMDD(songNungExpiryDate) : null;
  const safeThumbnail = thumbnail && typeof thumbnail === "string" && thumbnail.trim() !== "" ? thumbnail.trim() : null;
  const safeLabel = label && typeof label === "string" && label.trim() !== "" ? label.trim() : null;
  try {
    const bucket = resolveBucketName(bucketType);
    const headInfo = await headObject(bucketType, key);
    if (!headInfo.exists) {
      return res.status(404).json({
        ok: false,
        error: "object_not_found_in_storage",
        message: `Kh\xF4ng t\xECm th\u1EA5y file "${key}" tr\xEAn Cloudflare R2 bucket "${bucket}". Vui l\xF2ng ho\xE0n t\u1EA5t upload tr\u01B0\u1EDBc khi x\xE1c nh\u1EADn.`
      });
    }
    const downloadInfo = await generatePresignedDownloadUrl(bucketType, key);
    if (bucketType === "images") {
      if (!vehicleId) {
        return res.status(400).json({
          ok: false,
          error: "missing_vehicle_id",
          message: "vehicleId l\xE0 b\u1EAFt bu\u1ED9c khi l\u01B0u \u1EA3nh xe"
        });
      }
      const vCheck = await query("SELECT id FROM vehicles WHERE id = $1", [vehicleId]);
      if (vCheck.rows.length === 0) {
        return res.status(404).json({
          ok: false,
          error: "vehicle_not_found",
          message: "Kh\xF4ng t\xECm th\u1EA5y xe v\u1EDBi ID cung c\u1EA5p"
        });
      }
      const existingRes = await query(
        "SELECT * FROM vehicle_images WHERE vehicle_id = $1 AND path = $2 LIMIT 1",
        [vehicleId, key]
      );
      if (existingRes.rows.length > 0) {
        const mappedExisting = mapImageRow(existingRes.rows[0]);
        return res.status(200).json({
          ok: true,
          message: "\u1EA2nh \u0111\xE3 \u0111\u01B0\u1EE3c x\xE1c nh\u1EADn tr\u01B0\u1EDBc \u0111\xF3",
          data: {
            ...mappedExisting,
            downloadUrl: downloadInfo.url
          }
        });
      }
      const insertRes = await query(
        `INSERT INTO vehicle_images (
          vehicle_id, path, bucket, url, thumbnail, size_bytes, mime_type,
          category, sort_order, song_nung_expiry_date
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *`,
        [
          vehicleId,
          key,
          bucket,
          key,
          // Store permanent key, NOT temporary expiring Presigned URL
          safeThumbnail,
          headInfo.contentLength,
          headInfo.contentType,
          safeCategory,
          safeSortOrder,
          normalizedSongNungExpiry
        ]
      );
      if (safeCategory === "song_nung" && normalizedSongNungExpiry) {
        await query(
          `UPDATE vehicles SET song_nung_expiry_date = $1, updated_at = now() WHERE id = $2`,
          [normalizedSongNungExpiry, vehicleId]
        );
      }
      const mapped = mapImageRow(insertRes.rows[0]);
      return res.status(201).json({
        ok: true,
        message: "L\u01B0u metadata \u1EA3nh v\xE0o c\u01A1 s\u1EDF d\u1EEF li\u1EC7u th\xE0nh c\xF4ng",
        data: {
          ...mapped,
          downloadUrl: downloadInfo.url
        }
      });
    } else if (bucketType === "documents") {
      if (!vehicleId) {
        return res.status(400).json({
          ok: false,
          error: "missing_vehicle_id",
          message: "vehicleId l\xE0 b\u1EAFt bu\u1ED9c khi l\u01B0u t\xE0i li\u1EC7u xe"
        });
      }
      const vCheck = await query("SELECT id FROM vehicles WHERE id = $1", [vehicleId]);
      if (vCheck.rows.length === 0) {
        return res.status(404).json({
          ok: false,
          error: "vehicle_not_found",
          message: "Kh\xF4ng t\xECm th\u1EA5y xe v\u1EDBi ID cung c\u1EA5p"
        });
      }
      const existingDocRes = await query(
        "SELECT * FROM vehicle_documents WHERE vehicle_id = $1 AND path = $2 LIMIT 1",
        [vehicleId, key]
      );
      if (existingDocRes.rows.length > 0) {
        const mappedExisting = mapDocRow(existingDocRes.rows[0]);
        return res.status(200).json({
          ok: true,
          message: "T\xE0i li\u1EC7u \u0111\xE3 \u0111\u01B0\u1EE3c x\xE1c nh\u1EADn tr\u01B0\u1EDBc \u0111\xF3",
          data: {
            ...mappedExisting,
            downloadUrl: downloadInfo.url
          }
        });
      }
      const insertRes = await query(
        `INSERT INTO vehicle_documents (
          vehicle_id, label, path, bucket, url, size_bytes, mime_type, sort_order
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *`,
        [
          vehicleId,
          safeLabel,
          key,
          bucket,
          key,
          // Store permanent key, NOT temporary expiring Presigned URL
          headInfo.contentLength,
          headInfo.contentType,
          safeSortOrder
        ]
      );
      const mapped = mapDocRow(insertRes.rows[0]);
      return res.status(201).json({
        ok: true,
        message: "L\u01B0u metadata t\xE0i li\u1EC7u v\xE0o c\u01A1 s\u1EDF d\u1EEF li\u1EC7u th\xE0nh c\xF4ng",
        data: {
          ...mapped,
          downloadUrl: downloadInfo.url
        }
      });
    } else if (bucketType === "photos") {
      if (!checksheetId) {
        return res.status(400).json({
          ok: false,
          error: "missing_checksheet_id",
          message: "checksheetId l\xE0 b\u1EAFt bu\u1ED9c khi l\u01B0u \u1EA3nh checksheet"
        });
      }
      const csCheck = await query("SELECT id, exterior_photos FROM check_sheets WHERE id = $1", [checksheetId]);
      if (csCheck.rows.length === 0) {
        return res.status(404).json({
          ok: false,
          error: "checksheet_not_found",
          message: "Kh\xF4ng t\xECm th\u1EA5y phi\u1EBFu ki\u1EC3m tra v\u1EDBi ID cung c\u1EA5p"
        });
      }
      const spot = spotKey || "general";
      const existingPhotos = csCheck.rows[0].exterior_photos || {};
      const currentList = Array.isArray(existingPhotos[spot]) ? existingPhotos[spot] : [];
      if (!currentList.includes(key)) {
        currentList.push(key);
      }
      existingPhotos[spot] = currentList;
      await query(
        `UPDATE check_sheets SET exterior_photos = $1, updated_at = now() WHERE id = $2`,
        [JSON.stringify(existingPhotos), checksheetId]
      );
      return res.status(200).json({
        ok: true,
        message: "C\u1EADp nh\u1EADt \u1EA3nh v\xE0o phi\u1EBFu ki\u1EC3m tra th\xE0nh c\xF4ng",
        data: {
          checksheetId,
          spotKey: spot,
          key,
          downloadUrl: downloadInfo.url,
          exteriorPhotos: existingPhotos
        }
      });
    }
  } catch (err) {
    console.error("[Storage Controller] Error confirming upload:", err);
    return res.status(500).json({
      ok: false,
      error: "confirm_upload_failed",
      message: err.message || "Kh\xF4ng th\u1EC3 x\xE1c nh\u1EADn v\xE0 l\u01B0u metadata upload"
    });
  }
}
async function createPresignedDownload(req, res) {
  if (!isR2Configured()) {
    return res.status(503).json({
      ok: false,
      error: "storage_not_configured",
      message: "Cloudflare R2 storage credentials are not yet configured on this server"
    });
  }
  const { bucketType, key, expiresInSeconds } = req.body;
  try {
    const result = await generatePresignedDownloadUrl(
      bucketType,
      key,
      expiresInSeconds
    );
    return res.json({
      ok: true,
      data: result
    });
  } catch (err) {
    console.error("[Storage Controller] Error generating presigned download URL:", err.message);
    return res.status(500).json({
      ok: false,
      error: "presigned_url_generation_failed",
      message: "Kh\xF4ng th\u1EC3 t\u1EA1o presigned download URL"
    });
  }
}
async function deleteStorageFile(req, res) {
  if (!isR2Configured()) {
    return res.status(503).json({
      ok: false,
      error: "storage_not_configured",
      message: "Cloudflare R2 storage credentials are not yet configured on this server"
    });
  }
  const { bucketType, key, id } = req.body;
  try {
    let r2Deleted = false;
    try {
      r2Deleted = await deleteObject(bucketType, key);
    } catch (r2Err) {
      console.warn(`[Storage Controller] Warning: Could not delete ${key} from R2:`, r2Err.message);
    }
    let dbDeleted = false;
    if (bucketType === "images") {
      const dbRes = id ? await query("DELETE FROM vehicle_images WHERE id = $1 RETURNING id", [id]) : await query("DELETE FROM vehicle_images WHERE path = $1 RETURNING id", [key]);
      dbDeleted = dbRes.rows.length > 0;
    } else if (bucketType === "documents") {
      const dbRes = id ? await query("DELETE FROM vehicle_documents WHERE id = $1 RETURNING id", [id]) : await query("DELETE FROM vehicle_documents WHERE path = $1 RETURNING id", [key]);
      dbDeleted = dbRes.rows.length > 0;
    } else if (bucketType === "photos") {
      const sheets = await query(
        `SELECT id, exterior_photos FROM check_sheets WHERE exterior_photos::text LIKE $1`,
        [`%${key}%`]
      );
      for (const row of sheets.rows) {
        const photos = row.exterior_photos || {};
        let modified = false;
        for (const spot of Object.keys(photos)) {
          if (Array.isArray(photos[spot])) {
            const initialLen = photos[spot].length;
            photos[spot] = photos[spot].filter((k) => k !== key);
            if (photos[spot].length !== initialLen) {
              modified = true;
            }
          }
        }
        if (modified) {
          await query(
            `UPDATE check_sheets SET exterior_photos = $1, updated_at = now() WHERE id = $2`,
            [JSON.stringify(photos), row.id]
          );
          dbDeleted = true;
        }
      }
    }
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 x\u1EED l\xFD x\xF3a t\u1EC7p l\u01B0u tr\u1EEF v\xE0 d\u1ECDn d\u1EB9p metadata",
      data: {
        bucketType,
        key,
        r2Deleted,
        dbDeleted
      }
    });
  } catch (err) {
    console.error("[Storage Controller] Error deleting file:", err);
    return res.status(500).json({
      ok: false,
      error: "delete_file_failed",
      message: err.message || "Kh\xF4ng th\u1EC3 x\xF3a t\u1EC7p l\u01B0u tr\u1EEF"
    });
  }
}

// gara-bot-server/src/middleware/auth.middleware.ts
import jwt from "npm:jsonwebtoken@9.0.2";
async function authenticateJwt(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({
      ok: false,
      error: "unauthorized",
      message: "Thi\u1EBFu header Authorization"
    });
  }
  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      ok: false,
      error: "unauthorized",
      message: "\u0110\u1ECBnh d\u1EA1ng Authorization kh\xF4ng h\u1EE3p l\u1EC7. K\u1EF3 v\u1ECDng: Bearer <token>"
    });
  }
  let decoded;
  try {
    decoded = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({
        ok: false,
        error: "token_expired",
        message: "Phi\xEAn \u0111\u0103ng nh\u1EADp \u0111\xE3 h\u1EBFt h\u1EA1n. Vui l\xF2ng \u0111\u0103ng nh\u1EADp l\u1EA1i."
      });
    }
    return res.status(401).json({
      ok: false,
      error: "invalid_token",
      message: "M\xE3 x\xE1c th\u1EF1c JWT kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 b\u1ECB can thi\u1EC7p."
    });
  }
  if (!decoded || !decoded.id) {
    return res.status(401).json({
      ok: false,
      error: "invalid_token",
      message: "M\xE3 x\xE1c th\u1EF1c kh\xF4ng ch\u1EE9a th\xF4ng tin \u0111\u1ECBnh danh h\u1EE3p l\u1EC7."
    });
  }
  try {
    const userRes = await query(
      `SELECT id, name, email, role, status, disabled, phone, avatar, password_changed_at
       FROM users
       WHERE id = $1
       LIMIT 1;`,
      [decoded.id]
    );
    if (userRes.rows.length === 0) {
      return res.status(401).json({
        ok: false,
        error: "user_not_found",
        message: "T\xE0i kho\u1EA3n kh\xF4ng t\u1ED3n t\u1EA1i ho\u1EB7c \u0111\xE3 b\u1ECB x\xF3a."
      });
    }
    const liveUser = userRes.rows[0];
    if (liveUser.disabled === true) {
      return res.status(403).json({
        ok: false,
        error: "account_disabled",
        message: "T\xE0i kho\u1EA3n \u0111\xE3 b\u1ECB v\xF4 hi\u1EC7u h\xF3a. Vui l\xF2ng li\xEAn h\u1EC7 Qu\u1EA3n tr\u1ECB vi\xEAn."
      });
    }
    if (liveUser.status !== "approved") {
      return res.status(403).json({
        ok: false,
        error: "account_inactive",
        message: "T\xE0i kho\u1EA3n ch\u01B0a \u0111\u01B0\u1EE3c ph\xEA duy\u1EC7t ho\u1EB7c \u0111\xE3 b\u1ECB t\u1EEB ch\u1ED1i."
      });
    }
    if (liveUser.password_changed_at && typeof decoded.iat === "number" && decoded.iat * 1e3 < new Date(liveUser.password_changed_at).getTime()) {
      return res.status(401).json({
        ok: false,
        error: "token_expired",
        message: "Phi\xEAn \u0111\u0103ng nh\u1EADp \u0111\xE3 h\u1EBFt h\u1EA1n do m\u1EADt kh\u1EA9u v\u1EEBa \u0111\u01B0\u1EE3c thay \u0111\u1ED5i. Vui l\xF2ng \u0111\u0103ng nh\u1EADp l\u1EA1i."
      });
    }
    req.user = {
      id: liveUser.id,
      name: liveUser.name,
      email: liveUser.email,
      role: liveUser.role,
      // Live role from Neon
      status: liveUser.status,
      // Live status from Neon
      disabled: Boolean(liveUser.disabled),
      phone: liveUser.phone || null,
      avatar: liveUser.avatar || null
    };
    next();
  } catch (dbErr) {
    return res.status(500).json({
      ok: false,
      error: "database_error",
      message: "Kh\xF4ng th\u1EC3 x\xE1c th\u1EF1c tr\u1EA1ng th\xE1i t\xE0i kho\u1EA3n v\xE0o th\u1EDDi \u0111i\u1EC3m n\xE0y."
    });
  }
}

// gara-bot-server/src/middleware/rbac.middleware.ts
function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      ok: false,
      error: "unauthorized",
      message: "Y\xEAu c\u1EA7u \u0111\u0103ng nh\u1EADp \u0111\u1EC3 th\u1EF1c hi\u1EC7n t\xE1c v\u1EE5 n\xE0y."
    });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({
      ok: false,
      error: "forbidden",
      message: "T\xE1c v\u1EE5 n\xE0y ch\u1EC9 d\xE0nh ri\xEAng cho Qu\u1EA3n tr\u1ECB vi\xEAn (Admin)."
    });
  }
  next();
}
function requireStaffOrAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      ok: false,
      error: "unauthorized",
      message: "Y\xEAu c\u1EA7u \u0111\u0103ng nh\u1EADp \u0111\u1EC3 th\u1EF1c hi\u1EC7n t\xE1c v\u1EE5 n\xE0y."
    });
  }
  if (req.user.role !== "admin" && req.user.role !== "staff") {
    return res.status(403).json({
      ok: false,
      error: "forbidden",
      message: "Quy\u1EC1n truy c\u1EADp b\u1ECB t\u1EEB ch\u1ED1i. Y\xEAu c\u1EA7u quy\u1EC1n Nh\xE2n vi\xEAn ho\u1EB7c Qu\u1EA3n tr\u1ECB vi\xEAn."
    });
  }
  next();
}

// gara-bot-server/src/middleware/validate.middleware.ts
import { ZodError } from "npm:zod@4.6.7";
function validateBody(schema) {
  return (req, res, next) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const issuesSummary = err.issues.map((e) => `${e.path.join(".") || "body"}: ${e.message}`).join("; ");
        console.warn(`[Validation Middleware] Body validation failed on ${req.method} ${req.originalUrl}:`, issuesSummary);
        return res.status(400).json({
          ok: false,
          error: "validation_error",
          message: `D\u1EEF li\u1EC7u kh\xF4ng h\u1EE3p l\u1EC7: ${issuesSummary}`,
          errors: err.issues.map((e) => ({
            field: e.path.join("."),
            message: e.message
          }))
        });
      }
      return res.status(400).json({
        ok: false,
        error: "invalid_request",
        message: "Request body validation failed"
      });
    }
  };
}

// gara-bot-server/src/routes/storage.routes.ts
var router2 = Router2();
router2.post(
  "/presigned-upload",
  authenticateJwt,
  requireStaffOrAdmin,
  validateBody(presignedUploadSchema),
  createPresignedUpload
);
router2.post(
  "/confirm-upload",
  authenticateJwt,
  requireStaffOrAdmin,
  validateBody(confirmUploadSchema),
  confirmUpload
);
router2.post(
  "/presigned-download",
  authenticateJwt,
  requireStaffOrAdmin,
  validateBody(presignedDownloadSchema),
  createPresignedDownload
);
router2.delete(
  "/file",
  authenticateJwt,
  requireStaffOrAdmin,
  validateBody(deleteFileSchema),
  deleteStorageFile
);
var storage_routes_default = router2;

// gara-bot-server/src/routes/auth.routes.ts
import { Router as Router3 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/auth.controller.ts
import { z as z2 } from "npm:zod@4.6.7";

// gara-bot-server/src/services/auth.service.ts
import jwt2 from "npm:jsonwebtoken@9.0.2";
import bcrypt from "npm:bcryptjs@3.0.3";

// gara-bot-server/src/services/rate-limit.service.ts
var MAX_FAILED_ATTEMPTS = 5;
var WINDOW_MINUTES = 15;
var WINDOW_SECONDS = WINDOW_MINUTES * 60;
var memoryStore = /* @__PURE__ */ new Map();
function cleanMemoryStore() {
  const now = Date.now();
  for (const [key, val] of memoryStore.entries()) {
    if (now - val.firstAttempt > WINDOW_SECONDS * 1e3) {
      memoryStore.delete(key);
    }
  }
}
async function checkLoginRateLimit(ip, normalizedEmail) {
  const ipKey = `ip:${ip}`;
  const emailKey = `email:${normalizedEmail}`;
  try {
    const result = await query(
      `SELECT identifier, COUNT(*) as failed_count, MAX(attempted_at) as last_attempt
       FROM auth_login_attempts
       WHERE identifier IN ($1, $2)
         AND attempted_at > NOW() - INTERVAL '15 minutes'
       GROUP BY identifier;`,
      [ipKey, emailKey]
    );
    let maxAttempts = 0;
    let latestAttemptTime = null;
    for (const row of result.rows) {
      const count = parseInt(row.failed_count, 10) || 0;
      if (count > maxAttempts) {
        maxAttempts = count;
      }
      if (row.last_attempt) {
        const time = new Date(row.last_attempt).getTime();
        if (!latestAttemptTime || time > latestAttemptTime) {
          latestAttemptTime = time;
        }
      }
    }
    if (maxAttempts >= MAX_FAILED_ATTEMPTS) {
      const now = Date.now();
      const elapsedSeconds = latestAttemptTime ? Math.floor((now - latestAttemptTime) / 1e3) : 0;
      const retryAfterSeconds = Math.max(1, WINDOW_SECONDS - elapsedSeconds);
      return { blocked: true, retryAfterSeconds };
    }
    return { blocked: false, retryAfterSeconds: 0 };
  } catch (err) {
    cleanMemoryStore();
    const now = Date.now();
    for (const key of [ipKey, emailKey]) {
      const mem = memoryStore.get(key);
      if (mem && mem.count >= MAX_FAILED_ATTEMPTS && now - mem.firstAttempt < WINDOW_SECONDS * 1e3) {
        const retryAfterSeconds = Math.max(1, WINDOW_SECONDS - Math.floor((now - mem.firstAttempt) / 1e3));
        return { blocked: true, retryAfterSeconds };
      }
    }
    return { blocked: false, retryAfterSeconds: 0 };
  }
}
async function recordFailedLogin(ip, normalizedEmail) {
  const ipKey = `ip:${ip}`;
  const emailKey = `email:${normalizedEmail}`;
  const now = Date.now();
  for (const key of [ipKey, emailKey]) {
    const mem = memoryStore.get(key);
    if (!mem || now - mem.firstAttempt > WINDOW_SECONDS * 1e3) {
      memoryStore.set(key, { count: 1, firstAttempt: now });
    } else {
      mem.count += 1;
    }
  }
  try {
    await query(
      `INSERT INTO auth_login_attempts (identifier) VALUES ($1), ($2);`,
      [ipKey, emailKey]
    );
    query(`DELETE FROM auth_login_attempts WHERE attempted_at < NOW() - INTERVAL '1 hour';`).catch(() => {
    });
  } catch (err) {
    console.warn("[RateLimit] Database log failed, memory fallback active:", err.message);
  }
}
async function clearFailedLogin(ip, normalizedEmail) {
  const ipKey = `ip:${ip}`;
  const emailKey = `email:${normalizedEmail}`;
  memoryStore.delete(ipKey);
  memoryStore.delete(emailKey);
  try {
    await query(
      `DELETE FROM auth_login_attempts WHERE identifier IN ($1, $2);`,
      [ipKey, emailKey]
    );
  } catch (err) {
    console.warn("[RateLimit] Database clear failed:", err.message);
  }
}

// gara-bot-server/src/services/activity-log.service.ts
async function logActivity(params) {
  try {
    await query(
      `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, description, metadata, ip_address, user_agent, created_at)
       VALUES ($1, $2::activity_action, $3, $4, $5, $6, $7, $8, now())`,
      [
        params.userId || null,
        params.action,
        params.entityType,
        params.entityId || null,
        params.description || null,
        params.metadata ? JSON.stringify(params.metadata) : null,
        params.ipAddress || null,
        params.userAgent || null
      ]
    );
  } catch (err) {
    console.error("[ActivityLog] L\u1ED7i khi ghi activity log:", err.message);
  }
}

// gara-bot-server/src/notifications/notificationDispatcher.ts
import crypto from "node:crypto";

// gara-bot-server/src/notifications/eventRegistry.ts
var EVENT_REGISTRY = {
  // 1. Mua bán xe (TOPIC_VEHICLES)
  "vehicle.created": {
    eventType: "vehicle.created",
    topicKey: "vehicles",
    topicLabel: "Mua b\xE1n xe",
    entityType: "vehicle",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o khi th\xEAm xe m\u1EDBi v\xE0o kho b\xE3i."
  },
  "vehicle.deposited": {
    eventType: "vehicle.deposited",
    topicKey: "vehicles",
    topicLabel: "Mua b\xE1n xe",
    entityType: "vehicle",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o khi xe chuy\u1EC3n tr\u1EA1ng th\xE1i \u0111\u1EB7t c\u1ECDc."
  },
  "vehicle.sold": {
    eventType: "vehicle.sold",
    topicKey: "vehicles",
    topicLabel: "Mua b\xE1n xe",
    entityType: "vehicle",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o khi xe ho\xE0n t\u1EA5t giao d\u1ECBch \u0111\xE3 b\xE1n."
  },
  "vehicle.purchase_price_changed": {
    eventType: "vehicle.purchase_price_changed",
    topicKey: "vehicles",
    topicLabel: "Mua b\xE1n xe",
    entityType: "vehicle",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o khi c\u1EADp nh\u1EADt gi\xE1 nh\u1EADp xe."
  },
  "vehicle.selling_price_changed": {
    eventType: "vehicle.selling_price_changed",
    topicKey: "vehicles",
    topicLabel: "Mua b\xE1n xe",
    entityType: "vehicle",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o khi c\u1EADp nh\u1EADt gi\xE1 b\xE1n ni\xEAm y\u1EBFt c\u1EE7a xe."
  },
  "vehicle.deleted": {
    eventType: "vehicle.deleted",
    topicKey: "vehicles",
    topicLabel: "Mua b\xE1n xe",
    entityType: "vehicle",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o khi x\xF3a h\u1ED3 s\u01A1 xe kh\u1ECFi h\u1EC7 th\u1ED1ng."
  },
  // 2. Khách hàng (TOPIC_CUSTOMERS)
  "customer_request.created": {
    eventType: "customer_request.created",
    topicKey: "customers",
    topicLabel: "KH\xC1CH T\xCCM XE",
    entityType: "vehicle_request",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: false,
    description: "Th\xF4ng b\xE1o khi c\xF3 y\xEAu c\u1EA7u t\xECm xe m\u1EDBi t\u1EEB kh\xE1ch (kh\xF4ng g\u1ED3m S\u0110T/visa)."
  },
  // 3. Nhân viên (TOPIC_STAFF)
  "attendance.clock_in": {
    eventType: "attendance.clock_in",
    topicKey: "staff",
    topicLabel: "NH\xC2N VI\xCAN",
    entityType: "attendance",
    defaultEnabled: true,
    defaultSoundMode: "silent",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o nh\xE2n vi\xEAn ch\u1EA5m c\xF4ng v\xE0o ca."
  },
  "attendance.clock_out": {
    eventType: "attendance.clock_out",
    topicKey: "staff",
    topicLabel: "NH\xC2N VI\xCAN",
    entityType: "attendance",
    defaultEnabled: true,
    defaultSoundMode: "silent",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o nh\xE2n vi\xEAn ch\u1EA5m c\xF4ng tan ca."
  },
  "task.overdue": {
    eventType: "task.overdue",
    topicKey: "reminders",
    topicLabel: "NH\u1EAEC NH\u1EDE",
    entityType: "task",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o c\xF4ng vi\u1EC7c/nhi\u1EC7m v\u1EE5 b\u1ECB qu\xE1 h\u1EA1n."
  },
  "checksheet.completed": {
    eventType: "checksheet.completed",
    topicKey: "staff",
    topicLabel: "NH\xC2N VI\xCAN",
    entityType: "check_sheet",
    defaultEnabled: true,
    defaultSoundMode: "silent",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o ho\xE0n t\u1EA5t phi\u1EBFu ki\u1EC3m tra xe \u0111\u1EA7u v\xE0o/\u0111\u1EA7u ra."
  },
  "account.pending_approval": {
    eventType: "account.pending_approval",
    topicKey: "staff",
    topicLabel: "NH\xC2N VI\xCAN",
    entityType: "user",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Th\xF4ng b\xE1o c\xF3 t\xE0i kho\u1EA3n nh\xE2n vi\xEAn m\u1EDBi \u0111\u0103ng k\xFD ch\u1EDD Admin duy\u1EC7t."
  },
  // 4. Nhắc nhở (TOPIC_REMINDERS)
  "reminder.songnung_expiring": {
    eventType: "reminder.songnung_expiring",
    topicKey: "reminders",
    topicLabel: "NH\u1EAEC NH\u1EDE",
    entityType: "vehicle",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Nh\u1EAFc nh\u1EDF xe s\u1EAFp \u0111\u1EBFn h\u1EA1n Song n\u01B0ng."
  },
  "reminder.inspection_expiring": {
    eventType: "reminder.inspection_expiring",
    topicKey: "reminders",
    topicLabel: "NH\u1EAEC NH\u1EDE",
    entityType: "vehicle",
    defaultEnabled: true,
    defaultSoundMode: "normal",
    respectsQuietHours: true,
    description: "Nh\u1EAFc nh\u1EDF xe s\u1EAFp \u0111\u1EBFn h\u1EA1n \u0111\u0103ng ki\u1EC3m."
  },
  // 5. Báo cáo (TOPIC_REPORTS)
  "report.daily": {
    eventType: "report.daily",
    topicKey: "reports",
    topicLabel: "B\xC1O C\xC1O",
    entityType: "daily_report",
    defaultEnabled: true,
    defaultSoundMode: "silent",
    respectsQuietHours: true,
    description: "B\xE1o c\xE1o t\u1ED5ng h\u1EE3p v\u1EADn h\xE0nh cu\u1ED1i ng\xE0y."
  }
};
var ALL_NOTIFICATION_EVENTS = Object.keys(EVENT_REGISTRY);
function isRegisteredEventType(eventType) {
  return Object.prototype.hasOwnProperty.call(EVENT_REGISTRY, eventType);
}
function getEventDefinition(eventType) {
  const def = EVENT_REGISTRY[eventType];
  if (!def) {
    throw new Error(`Unregistered notification event type: ${String(eventType)}`);
  }
  return def;
}
var BLOCKED_PAYLOAD_KEYS = /* @__PURE__ */ new Set([
  "phone",
  "phonenumber",
  "phoneraw",
  "phonenormalized",
  "tel",
  "visa",
  "visatype",
  "othervisa",
  "customvisa",
  "fullname",
  "customername",
  "customernote",
  "othernotes",
  "email",
  "password",
  "passwordhash",
  "jwt",
  "token",
  "bottoken",
  "secret",
  "authorization",
  "cookie",
  "address",
  "base64",
  "imagebase64",
  "imagedata",
  "avatar"
]);
function sanitizeValue(value, depth = 0) {
  if (depth > 4 || value === void 0 || value === null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^data:image\//i.test(trimmed) || trimmed.length > 500 && /^[A-Za-z0-9+/=]+$/.test(trimmed)) {
      return "[OMITTED_BINARY]";
    }
    return trimmed.length > 400 ? `${trimmed.slice(0, 397)}...` : trimmed;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const cleanObj = {};
    for (const [k, v] of Object.entries(value)) {
      const normalizedKey = k.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (BLOCKED_PAYLOAD_KEYS.has(normalizedKey)) continue;
      cleanObj[k] = sanitizeValue(v, depth + 1);
    }
    return cleanObj;
  }
  return String(value).slice(0, 200);
}
function sanitizeNotificationPayload(rawPayload) {
  const sanitized = sanitizeValue(rawPayload, 0);
  const result = sanitized && typeof sanitized === "object" && !Array.isArray(sanitized) ? sanitized : {};
  const byteSize = new TextEncoder().encode(JSON.stringify(result)).byteLength;
  if (byteSize > 8e3) {
    throw new Error(`Notification payload exceeds minimal 8KB limit (${byteSize} bytes)`);
  }
  return result;
}

// gara-bot-server/src/notifications/notificationSettings.service.ts
function readRuntimeEnv(key, env2) {
  if (env2 && env2 !== process.env) {
    return env2[key];
  }
  const denoEnvGet = globalThis?.Deno?.env?.get;
  if (typeof denoEnvGet === "function") {
    try {
      const val = denoEnvGet(key);
      if (val !== void 0) return val;
    } catch {
    }
  }
  return (env2 ?? process.env)[key];
}
function isNotificationHubEnabled(env2) {
  return readRuntimeEnv("ENABLE_TELEGRAM_NOTIFICATION_HUB", env2) === "true";
}
function isEventAllowedByEnv(eventType, env2) {
  const only = (readRuntimeEnv("NOTIFICATION_ONLY_EVENTS", env2) || "").trim();
  if (!only) return true;
  const allowed = new Set(only.split(",").map((s) => s.trim()).filter(Boolean));
  return allowed.has(eventType);
}
var DEFAULT_NOTIFICATION_SETTINGS = {
  id: 1,
  enabled: true,
  silentHoursEnabled: false,
  silentStartHour: 22,
  silentEndHour: 7,
  defaultSoundMode: "normal",
  timezone: "Asia/Seoul",
  eventConfigs: {}
};
async function getNotificationSettings(db = getDatabasePool()) {
  const res = await db.query(
    `SELECT id, enabled, silent_hours_enabled, silent_start_hour, silent_end_hour,
            default_sound_mode, timezone, event_configs, updated_at
     FROM public.notification_settings
     WHERE id = 1`
  );
  const row = res.rows[0];
  if (!row) {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
  return {
    id: Number(row.id),
    enabled: Boolean(row.enabled),
    silentHoursEnabled: Boolean(row.silent_hours_enabled),
    silentStartHour: Number(row.silent_start_hour ?? 22),
    silentEndHour: Number(row.silent_end_hour ?? 7),
    defaultSoundMode: row.default_sound_mode || "normal",
    timezone: row.timezone || "Asia/Seoul",
    eventConfigs: row.event_configs && typeof row.event_configs === "object" ? row.event_configs : {},
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : void 0
  };
}
function isEventEnabledInSettings(eventType, settings) {
  if (!settings.enabled) return false;
  const override = settings.eventConfigs?.[eventType];
  if (override && typeof override.enabled === "boolean") {
    return override.enabled;
  }
  return getEventDefinition(eventType).defaultEnabled;
}
function resolveSilentDelivery(eventType, settings, now = /* @__PURE__ */ new Date()) {
  if (eventType === "attendance.clock_in" || eventType === "attendance.clock_out" || eventType === "checksheet.completed") {
    return { disableNotification: true, reason: "event_requires_silent" };
  }
  return { disableNotification: false, reason: "event_requires_sound" };
}

// gara-bot-server/src/notifications/telegramTransport.ts
function sanitizeTelegramError(raw2, secretToken) {
  let msg = String(raw2 ?? "unknown_error").trim();
  if (secretToken && secretToken.length >= 6) {
    msg = msg.split(secretToken).join("[REDACTED]");
  }
  msg = msg.replace(/bot\d+:[A-Za-z0-9_-]+/gi, "bot[REDACTED]");
  msg = msg.replace(/\d{8,12}:[A-Za-z0-9_-]{20,}/g, "[REDACTED_TOKEN]");
  msg = msg.replace(/\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/g, "[REDACTED_PHONE]");
  msg = msg.replace(/\s+/g, " ");
  return msg.length > 180 ? `${msg.slice(0, 177)}...` : msg;
}
var FetchTelegramTransport = class {
  defaultTimeoutMs;
  constructor(defaultTimeoutMs = 1e4) {
    this.defaultTimeoutMs = defaultTimeoutMs;
  }
  async sendMessage(input) {
    if (!input.botToken) {
      return {
        outcome: "permanent_error",
        httpStatus: 401,
        errorCode: "bot_token_missing"
      };
    }
    if (!Number.isSafeInteger(input.chatId) || input.chatId === 0) {
      return {
        outcome: "permanent_error",
        httpStatus: 400,
        errorCode: "invalid_chat_id"
      };
    }
    if (input.messageThreadId !== void 0 && (!Number.isSafeInteger(input.messageThreadId) || input.messageThreadId <= 1)) {
      return {
        outcome: "permanent_error",
        httpStatus: 400,
        errorCode: "invalid_topic_id"
      };
    }
    const controller = new AbortController();
    const timeoutMs = input.timeoutMs ?? this.defaultTimeoutMs;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const bodyPayload = {
      chat_id: input.chatId,
      text: input.text,
      parse_mode: input.parseMode,
      disable_notification: input.disableNotification,
      disable_web_page_preview: true
    };
    if (input.messageThreadId !== void 0) {
      bodyPayload.message_thread_id = input.messageThreadId;
    }
    if (input.inlineButton) {
      bodyPayload.reply_markup = {
        inline_keyboard: [[{ text: input.inlineButton.text, url: input.inlineButton.url }]]
      };
    }
    try {
      const url = `https://api.telegram.org/bot${input.botToken}/sendMessage`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal
      });
      const httpStatus = response.status;
      let parsed = null;
      try {
        parsed = await response.json();
      } catch {
        parsed = null;
      }
      if (response.ok && parsed?.ok === true && parsed?.result?.message_id) {
        return {
          outcome: "sent",
          httpStatus: 200,
          messageId: Number(parsed.result.message_id)
        };
      }
      if (httpStatus === 429) {
        const retryAfterRaw = Number(parsed?.parameters?.retry_after);
        const retryAfterSeconds = Number.isFinite(retryAfterRaw) && retryAfterRaw > 0 ? Math.ceil(retryAfterRaw) : 30;
        return {
          outcome: "rate_limited",
          httpStatus: 429,
          retryAfterSeconds,
          errorCode: `tg_429_retry_after_${retryAfterSeconds}`
        };
      }
      const description = sanitizeTelegramError(
        parsed?.description || `http_${httpStatus}`,
        input.botToken
      );
      if (httpStatus >= 400 && httpStatus < 500) {
        return {
          outcome: "permanent_error",
          httpStatus,
          errorCode: `tg_${httpStatus}:${description}`.slice(0, 180)
        };
      }
      return {
        outcome: "transient_error",
        httpStatus,
        errorCode: `tg_${httpStatus}:${description}`.slice(0, 180)
      };
    } catch (err) {
      if (err?.name === "AbortError" || /timeout|aborted/i.test(String(err?.message || ""))) {
        return {
          outcome: "uncertain",
          httpStatus: null,
          errorCode: "telegram_response_timeout"
        };
      }
      return {
        outcome: "transient_error",
        httpStatus: null,
        errorCode: sanitizeTelegramError(err?.code || err?.message || "network_error", input.botToken)
      };
    } finally {
      clearTimeout(timer);
    }
  }
};

// gara-bot-server/src/notifications/notificationDispatcher.ts
function buildDeterministicIdempotencyKey(eventType, entityId, revisionToken) {
  const base = revisionToken ? `${eventType}:${entityId}:${revisionToken}` : `${eventType}:${entityId}`;
  if (base.length >= 8 && base.length <= 150 && /^[A-Za-z0-9._:-]+$/.test(base)) {
    return base;
  }
  return `nh_${crypto.createHash("sha256").update(base).digest("hex").slice(0, 48)}`;
}
async function enqueueNotification(input, options = {}) {
  if (!isNotificationHubEnabled(options.env) || !isEventAllowedByEnv(input.eventType, options.env)) {
    return {
      enqueued: false,
      deduplicated: false,
      skippedReason: "hub_disabled"
    };
  }
  if (!isRegisteredEventType(input.eventType)) {
    throw new Error(`Unsupported notification event type: ${String(input.eventType)}`);
  }
  const def = getEventDefinition(input.eventType);
  const cleanEntityId = String(input.entityId || "").trim();
  if (!cleanEntityId) {
    throw new Error(`Missing entityId for notification event ${input.eventType}`);
  }
  const sanitizedPayload = sanitizeNotificationPayload(input.payload || {});
  const idempotencyKey = (input.idempotencyKey?.trim() || buildDeterministicIdempotencyKey(input.eventType, cleanEntityId)).slice(0, 160);
  if (idempotencyKey.length < 8) {
    throw new Error("idempotencyKey must be at least 8 characters");
  }
  const maxAttempts = Math.min(20, Math.max(1, Math.floor(input.maxAttempts ?? 5)));
  const delaySeconds = Math.max(0, Math.floor(input.delaySeconds ?? 0));
  const executor = options.tx ?? options.db ?? getDatabasePool();
  const res = await executor.query(
    `INSERT INTO public.notification_outbox (
       event_type, topic_key, entity_type, entity_id, payload,
       idempotency_key, status, max_attempts, next_retry_at
     )
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending', $7, now() + ($8 * interval '1 second'))
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id, idempotency_key`,
    [
      input.eventType,
      def.topicKey,
      input.entityType || def.entityType,
      cleanEntityId,
      JSON.stringify(sanitizedPayload),
      idempotencyKey,
      maxAttempts,
      delaySeconds
    ]
  );
  if (res.rows.length === 0) {
    return {
      enqueued: false,
      deduplicated: true,
      idempotencyKey
    };
  }
  return {
    enqueued: true,
    deduplicated: false,
    outboxId: res.rows[0].id,
    idempotencyKey: res.rows[0].idempotency_key
  };
}
var recentOutboxMisses = [];
var totalOutboxMissCount = 0;
function recordOutboxMiss(input, err) {
  totalOutboxMissCount += 1;
  const miss = {
    eventType: input.eventType,
    entityId: String(input.entityId || "unknown").slice(0, 80),
    pgCode: typeof err?.code === "string" ? err.code : null,
    errorCode: sanitizeTelegramError(err?.message || "outbox_enqueue_failed"),
    occurredAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  recentOutboxMisses.push(miss);
  if (recentOutboxMisses.length > 50) recentOutboxMisses.shift();
  console.error("[NotificationHub:OUTBOX_MISSED]", JSON.stringify(miss));
}
async function enqueueNotificationSafely(input, options = {}) {
  const hubEnabled = isNotificationHubEnabled(options.env);
  const eventAllowed = isEventAllowedByEnv(input.eventType, options.env);
  if (!hubEnabled || !eventAllowed) {
    console.warn(
      "[NotificationHub:ENQUEUE_SKIPPED]",
      JSON.stringify({
        eventType: input.eventType,
        entityId: String(input.entityId || "unknown").slice(0, 80),
        hubEnabled,
        eventAllowed
      })
    );
    return {
      enqueued: false,
      deduplicated: false,
      skippedReason: "hub_disabled"
    };
  }
  const tx = options.tx;
  if (!tx) {
    try {
      return await enqueueNotification(input, options);
    } catch (err) {
      recordOutboxMiss(input, err);
      return null;
    }
  }
  const spName = "sp_vt_notif_outbox";
  try {
    await tx.query(`SAVEPOINT ${spName}`);
    const result = await enqueueNotification(input, options);
    await tx.query(`RELEASE SAVEPOINT ${spName}`);
    return result;
  } catch (err) {
    await tx.query(`ROLLBACK TO SAVEPOINT ${spName}`).catch(() => {
    });
    recordOutboxMiss(input, err);
    return null;
  }
}

// gara-bot-server/src/services/auth.service.ts
function signAuthToken(user) {
  const payload = {
    id: user.id,
    email: user.email,
    name: user.name
  };
  return jwt2.sign(payload, config.jwt.secret, {
    algorithm: "HS256",
    expiresIn: config.jwt.expiresIn
  });
}
function verifyAuthToken(token) {
  return jwt2.verify(token, config.jwt.secret);
}
async function login(rawEmail, rawPassword, clientIp) {
  const normalizedEmail = (rawEmail || "").trim().toLowerCase();
  const rateLimitStatus = await checkLoginRateLimit(clientIp, normalizedEmail);
  if (rateLimitStatus.blocked) {
    const minutesLeft = Math.ceil(rateLimitStatus.retryAfterSeconds / 60);
    return {
      ok: false,
      statusCode: 429,
      error: "too_many_requests",
      message: `Qu\xE1 nhi\u1EC1u l\u1EA7n th\u1EED \u0111\u0103ng nh\u1EADp th\u1EA5t b\u1EA1i. Vui l\xF2ng th\u1EED l\u1EA1i sau ${minutesLeft} ph\xFAt.`
    };
  }
  let userRow = null;
  try {
    const result = await query(
      `SELECT id, name, email, role, status, disabled, password_hash, phone, avatar
       FROM users
       WHERE LOWER(TRIM(email)) = $1
       LIMIT 1;`,
      [normalizedEmail]
    );
    if (result.rows.length > 0) {
      userRow = result.rows[0];
    }
  } catch (err) {
    return {
      ok: false,
      statusCode: 500,
      error: "database_error",
      message: "L\u1ED7i truy v\u1EA5n c\u01A1 s\u1EDF d\u1EEF li\u1EC7u khi \u0111\u0103ng nh\u1EADp."
    };
  }
  if (!userRow) {
    await recordFailedLogin(clientIp, normalizedEmail);
    return {
      ok: false,
      statusCode: 401,
      error: "invalid_credentials",
      message: "Email ho\u1EB7c m\u1EADt kh\u1EA9u kh\xF4ng \u0111\xFAng."
    };
  }
  if (userRow.disabled === true) {
    return {
      ok: false,
      statusCode: 403,
      error: "account_disabled",
      message: "T\xE0i kho\u1EA3n \u0111\xE3 b\u1ECB v\xF4 hi\u1EC7u h\xF3a. Vui l\xF2ng li\xEAn h\u1EC7 Qu\u1EA3n tr\u1ECB vi\xEAn."
    };
  }
  if (userRow.status === "rejected") {
    return {
      ok: false,
      statusCode: 403,
      error: "account_rejected",
      message: "T\xE0i kho\u1EA3n c\u1EE7a b\u1EA1n \u0111\xE3 b\u1ECB t\u1EEB ch\u1ED1i ph\xEA duy\u1EC7t. Vui l\xF2ng li\xEAn h\u1EC7 Qu\u1EA3n tr\u1ECB vi\xEAn."
    };
  }
  if (userRow.status !== "approved") {
    return {
      ok: false,
      statusCode: 403,
      error: "account_pending",
      message: "T\xE0i kho\u1EA3n c\u1EE7a b\u1EA1n \u0111ang ch\u1EDD Admin ph\xEA duy\u1EC7t. B\u1EA1n s\u1EBD c\xF3 th\u1EC3 \u0111\u0103ng nh\u1EADp sau khi \u0111\u01B0\u1EE3c duy\u1EC7t."
    };
  }
  if (!userRow.password_hash) {
    return {
      ok: false,
      statusCode: 400,
      error: "password_not_set",
      message: "T\xE0i kho\u1EA3n ch\u01B0a \u0111\u01B0\u1EE3c thi\u1EBFt l\u1EADp m\u1EADt kh\u1EA9u."
    };
  }
  let isPasswordValid = false;
  try {
    isPasswordValid = await bcrypt.compare(rawPassword, userRow.password_hash);
  } catch (bcryptErr) {
    console.error("[AuthService] L\u1ED7i khi ki\u1EC3m tra bcrypt hash:", bcryptErr.message);
  }
  if (!isPasswordValid) {
    await recordFailedLogin(clientIp, normalizedEmail);
    return {
      ok: false,
      statusCode: 401,
      error: "invalid_credentials",
      message: "Email ho\u1EB7c m\u1EADt kh\u1EA9u kh\xF4ng \u0111\xFAng."
    };
  }
  await clearFailedLogin(clientIp, normalizedEmail);
  const token = signAuthToken({
    id: userRow.id,
    email: userRow.email,
    name: userRow.name
  });
  let managedSitesCount = 0;
  try {
    const countRes = await query(
      `SELECT COUNT(*)::text AS count
       FROM public.white_label_site_members
       WHERE user_id = $1 AND status = 'active'`,
      [userRow.id]
    );
    managedSitesCount = Number(countRes.rows[0]?.count || 0);
  } catch {
    managedSitesCount = 0;
  }
  return {
    ok: true,
    statusCode: 200,
    data: {
      token,
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        role: userRow.role,
        status: userRow.status,
        phone: userRow.phone || null,
        avatar: userRow.avatar || null,
        managedSitesCount
      }
    }
  };
}
async function register(fullName, rawEmail, rawPassword, clientIp, userAgent) {
  const normalizedEmail = (rawEmail || "").trim().toLowerCase();
  const trimmedName = (fullName || "").trim();
  if (!trimmedName || trimmedName.length < 2) {
    return {
      ok: false,
      statusCode: 400,
      error: "invalid_name",
      message: "H\u1ECD v\xE0 t\xEAn ph\u1EA3i c\xF3 \xEDt nh\u1EA5t 2 k\xFD t\u1EF1."
    };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!normalizedEmail || !emailRegex.test(normalizedEmail)) {
    return {
      ok: false,
      statusCode: 400,
      error: "invalid_email",
      message: "\u0110\u1ECBnh d\u1EA1ng email kh\xF4ng h\u1EE3p l\u1EC7."
    };
  }
  if (!rawPassword || rawPassword.length < 6) {
    return {
      ok: false,
      statusCode: 400,
      error: "weak_password",
      message: "M\u1EADt kh\u1EA9u ph\u1EA3i c\xF3 \u0111\u1ED9 d\xE0i t\u1ED1i thi\u1EC3u 6 k\xFD t\u1EF1."
    };
  }
  try {
    const existing = await query(
      `SELECT id FROM users WHERE LOWER(TRIM(email)) = $1 LIMIT 1;`,
      [normalizedEmail]
    );
    if (existing.rows.length > 0) {
      return {
        ok: false,
        statusCode: 409,
        error: "email_exists",
        message: "Email n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c s\u1EED d\u1EE5ng. Vui l\xF2ng \u0111\u0103ng nh\u1EADp ho\u1EB7c s\u1EED d\u1EE5ng email kh\xE1c."
      };
    }
  } catch (err) {
    console.error("[AuthService] L\u1ED7i ki\u1EC3m tra email t\u1ED3n t\u1EA1i:", err.message);
    return {
      ok: false,
      statusCode: 500,
      error: "database_error",
      message: "L\u1ED7i truy v\u1EA5n c\u01A1 s\u1EDF d\u1EEF li\u1EC7u khi ki\u1EC3m tra email."
    };
  }
  let passwordHash;
  try {
    passwordHash = await bcrypt.hash(rawPassword, 10);
  } catch (bcryptErr) {
    console.error("[AuthService] L\u1ED7i b\u0103m m\u1EADt kh\u1EA9u:", bcryptErr.message);
    return {
      ok: false,
      statusCode: 500,
      error: "encryption_error",
      message: "L\u1ED7i h\u1EC7 th\u1ED1ng khi m\xE3 h\xF3a m\u1EADt kh\u1EA9u."
    };
  }
  let newUser;
  const pool2 = getDatabasePool();
  const client = await pool2.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO users (name, email, password_hash, role, is_admin, status, disabled, created_at, updated_at)
       VALUES ($1, $2, $3, 'staff'::user_role, false, 'pending'::user_status, false, now(), now())
       RETURNING id, name, email, role, status, created_at;`,
      [trimmedName, normalizedEmail, passwordHash]
    );
    newUser = result.rows[0];
    if (newUser?.status === "pending") {
      await enqueueNotificationSafely(
        {
          eventType: "account.pending_approval",
          entityId: newUser.id,
          idempotencyKey: `account.pending_approval:${newUser.id}`,
          payload: {
            staffName: newUser.name,
            occurredAt: new Date(newUser.created_at || Date.now()).toISOString()
          }
        },
        { tx: client }
      );
    }
    await client.query("COMMIT");
  } catch (dbErr) {
    await client.query("ROLLBACK").catch(() => {
    });
    console.error("[AuthService] L\u1ED7i t\u1EA1o t\xE0i kho\u1EA3n m\u1EDBi:", dbErr.message);
    return {
      ok: false,
      statusCode: 500,
      error: "database_error",
      message: "L\u1ED7i c\u01A1 s\u1EDF d\u1EEF li\u1EC7u khi t\u1EA1o t\xE0i kho\u1EA3n."
    };
  } finally {
    client.release();
  }
  await logActivity({
    userId: newUser.id,
    action: "register",
    entityType: "user",
    entityId: newUser.id,
    description: `Ng\u01B0\u1EDDi d\xF9ng ${trimmedName} (${normalizedEmail}) \u0111\u0103ng k\xFD t\xE0i kho\u1EA3n m\u1EDBi (ch\u1EDD duy\u1EC7t)`,
    ipAddress: clientIp || null,
    userAgent: userAgent || null
  });
  return {
    ok: true,
    statusCode: 201,
    message: "\u0110\u0103ng k\xFD th\xE0nh c\xF4ng! T\xE0i kho\u1EA3n c\u1EE7a b\u1EA1n \u0111ang ch\u1EDD Admin ph\xEA duy\u1EC7t. B\u1EA1n s\u1EBD c\xF3 th\u1EC3 \u0111\u0103ng nh\u1EADp sau khi \u0111\u01B0\u1EE3c duy\u1EC7t.",
    data: {
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        status: newUser.status,
        createdAt: newUser.created_at
      }
    }
  };
}

// gara-bot-server/src/controllers/auth.controller.ts
var loginSchema = z2.object({
  email: z2.string().trim().email("\u0110\u1ECBnh d\u1EA1ng email kh\xF4ng h\u1EE3p l\u1EC7"),
  password: z2.string().min(1, "Vui l\xF2ng nh\u1EADp m\u1EADt kh\u1EA9u")
});
var registerSchema = z2.object({
  fullName: z2.string().trim().min(2, "H\u1ECD v\xE0 t\xEAn ph\u1EA3i c\xF3 \xEDt nh\u1EA5t 2 k\xFD t\u1EF1").max(100, "H\u1ECD v\xE0 t\xEAn t\u1ED1i \u0111a 100 k\xFD t\u1EF1"),
  email: z2.string().trim().email("\u0110\u1ECBnh d\u1EA1ng email kh\xF4ng h\u1EE3p l\u1EC7"),
  password: z2.string().min(6, "M\u1EADt kh\u1EA9u ph\u1EA3i c\xF3 t\u1ED1i thi\u1EC3u 6 k\xFD t\u1EF1"),
  confirmPassword: z2.string().min(1, "Vui l\xF2ng x\xE1c nh\u1EADn m\u1EADt kh\u1EA9u")
}).refine((data) => data.password === data.confirmPassword, {
  message: "M\u1EADt kh\u1EA9u x\xE1c nh\u1EADn kh\xF4ng kh\u1EDBp",
  path: ["confirmPassword"]
});
var tokenVerifySchema = z2.object({
  token: z2.string().min(10, "Token kh\xF4ng h\u1EE3p l\u1EC7")
});
async function registerController(req, res) {
  const { fullName, email, password } = req.body;
  const forwarded = req.headers["x-forwarded-for"];
  const clientIp = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket.remoteAddress || "127.0.0.1";
  const userAgent = req.headers["user-agent"] || void 0;
  const result = await register(fullName, email, password, clientIp, userAgent);
  if (!result.ok) {
    return res.status(result.statusCode).json({
      ok: false,
      error: result.error,
      message: result.message
    });
  }
  return res.status(result.statusCode).json({
    ok: true,
    message: result.message,
    data: result.data
  });
}
async function loginController(req, res) {
  const { email, password } = req.body;
  const forwarded = req.headers["x-forwarded-for"];
  const clientIp = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket.remoteAddress || "127.0.0.1";
  const result = await login(email, password, clientIp);
  if (!result.ok) {
    return res.status(result.statusCode).json({
      ok: false,
      error: result.error,
      message: result.message
    });
  }
  return res.status(200).json({
    ok: true,
    data: result.data
  });
}
async function getCurrentUser(req, res) {
  if (!req.user) {
    return res.status(401).json({
      ok: false,
      error: "unauthorized",
      message: "Kh\xF4ng t\xECm th\u1EA5y phi\xEAn l\xE0m vi\u1EC7c ng\u01B0\u1EDDi d\xF9ng."
    });
  }
  let managedSitesCount = 0;
  try {
    const countRes = await query(
      `SELECT COUNT(*)::text AS count
       FROM public.white_label_site_members
       WHERE user_id = $1 AND status = 'active'`,
      [req.user.id]
    );
    managedSitesCount = Number(countRes.rows[0]?.count || 0);
  } catch {
    managedSitesCount = 0;
  }
  res.json({
    ok: true,
    data: {
      user: {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        status: req.user.status,
        phone: req.user.phone || null,
        avatar: req.user.avatar || null,
        managedSitesCount
      }
    }
  });
}
async function logoutController(req, res) {
  res.json({
    ok: true,
    message: "\u0110\u0103ng xu\u1EA5t th\xE0nh c\xF4ng. Vui l\xF2ng x\xF3a m\xE3 x\xE1c th\u1EF1c (token) \u1EDF ph\xEDa client."
  });
}
async function verifyTokenEndpoint(req, res) {
  const { token } = req.body;
  try {
    const payload = verifyAuthToken(token);
    res.json({
      ok: true,
      data: {
        valid: true,
        user: payload
      }
    });
  } catch (err) {
    res.status(400).json({
      ok: false,
      data: {
        valid: false
      },
      error: "invalid_token",
      message: err.message || "M\xE3 x\xE1c th\u1EF1c kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n."
    });
  }
}

// gara-bot-server/src/routes/auth.routes.ts
var router3 = Router3();
router3.post("/register", validateBody(registerSchema), registerController);
router3.post("/login", validateBody(loginSchema), loginController);
router3.get("/me", authenticateJwt, getCurrentUser);
router3.get("/admin-check", authenticateJwt, requireAdmin, (req, res) => {
  res.json({
    ok: true,
    message: "Quy\u1EC1n Qu\u1EA3n tr\u1ECB vi\xEAn \u0111\xE3 \u0111\u01B0\u1EE3c x\xE1c th\u1EF1c th\xE0nh c\xF4ng.",
    user: req.user
  });
});
router3.post("/logout", authenticateJwt, logoutController);
router3.post("/verify", validateBody(tokenVerifySchema), verifyTokenEndpoint);
var auth_routes_default = router3;

// gara-bot-server/src/routes/positions.routes.ts
import { Router as Router4 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/positions.controller.ts
async function getPositions(req, res) {
  try {
    const result = await query(`
      SELECT id, name, sort_order, created_at, updated_at
      FROM positions
      ORDER BY sort_order ASC, created_at ASC
    `);
    const data = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      order: row.sort_order,
      sort_order: row.sort_order,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Positions Controller] getPositions error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch v\u1ECB tr\xED b\xE3i \u0111\u1ED7"
    });
  }
}
async function getPositionById(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT id, name, sort_order, created_at, updated_at FROM positions WHERE id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y v\u1ECB tr\xED"
      });
    }
    const row = result.rows[0];
    return res.status(200).json({
      ok: true,
      data: {
        id: row.id,
        name: row.name,
        order: row.sort_order,
        sort_order: row.sort_order,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    });
  } catch (err) {
    console.error("[Positions Controller] getPositionById error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "L\u1ED7i khi t\xECm v\u1ECB tr\xED"
    });
  }
}
async function createPosition(req, res) {
  try {
    const { name, sort_order, order } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: "T\xEAn v\u1ECB tr\xED b\xE3i \u0111\u1ED7 l\xE0 b\u1EAFt bu\u1ED9c"
      });
    }
    let targetOrder = sort_order ?? order;
    if (targetOrder === void 0 || targetOrder === null) {
      const maxOrderRes = await query("SELECT MAX(sort_order) as max_order FROM positions");
      targetOrder = (maxOrderRes.rows[0]?.max_order ?? -1) + 1;
    }
    const insertRes = await query(
      `INSERT INTO positions (name, sort_order, created_at, updated_at)
       VALUES ($1, $2, now(), now())
       RETURNING *`,
      [name.trim(), Number(targetOrder) || 0]
    );
    const row = insertRes.rows[0];
    return res.status(201).json({
      ok: true,
      data: {
        id: row.id,
        name: row.name,
        order: row.sort_order,
        sort_order: row.sort_order,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    });
  } catch (err) {
    console.error("[Positions Controller] createPosition error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA1o m\u1EDBi v\u1ECB tr\xED b\xE3i \u0111\u1ED7"
    });
  }
}
async function updatePosition(req, res) {
  try {
    const { id } = req.params;
    const { name, sort_order, order } = req.body;
    const fields = [];
    const values = [];
    if (name !== void 0) {
      values.push(name.trim());
      fields.push(`name = $${values.length}`);
    }
    const targetOrder = sort_order ?? order;
    if (targetOrder !== void 0) {
      values.push(Number(targetOrder));
      fields.push(`sort_order = $${values.length}`);
    }
    if (fields.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Kh\xF4ng c\xF3 d\u1EEF li\u1EC7u c\u1EADp nh\u1EADt"
      });
    }
    fields.push("updated_at = now()");
    values.push(id);
    const updateRes = await query(
      `UPDATE positions SET ${fields.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (updateRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y v\u1ECB tr\xED \u0111\u1EC3 c\u1EADp nh\u1EADt"
      });
    }
    const row = updateRes.rows[0];
    return res.status(200).json({
      ok: true,
      data: {
        id: row.id,
        name: row.name,
        order: row.sort_order,
        sort_order: row.sort_order,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }
    });
  } catch (err) {
    console.error("[Positions Controller] updatePosition error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt v\u1ECB tr\xED b\xE3i \u0111\u1ED7"
    });
  }
}
async function deletePosition(req, res) {
  try {
    const { id } = req.params;
    const checkVehicles = await query("SELECT count(*) FROM vehicles WHERE position_id = $1", [id]);
    const vehicleCount = parseInt(checkVehicles.rows[0]?.count || "0", 10);
    if (vehicleCount > 0) {
      return res.status(400).json({
        ok: false,
        error: "position_in_use",
        message: `Kh\xF4ng th\u1EC3 x\xF3a v\u1ECB tr\xED n\xE0y v\xEC \u0111ang c\xF3 ${vehicleCount} xe \u0111\u1ED7 t\u1EA1i \u0111\xE2y.`
      });
    }
    const deleteRes = await query("DELETE FROM positions WHERE id = $1 RETURNING id, name", [id]);
    if (deleteRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y v\u1ECB tr\xED \u0111\u1EC3 x\xF3a"
      });
    }
    return res.status(200).json({
      ok: true,
      message: `\u0110\xE3 x\xF3a v\u1ECB tr\xED ${deleteRes.rows[0].name} th\xE0nh c\xF4ng`
    });
  } catch (err) {
    console.error("[Positions Controller] deletePosition error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a v\u1ECB tr\xED b\xE3i \u0111\u1ED7"
    });
  }
}
async function reorderPositions(req, res) {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: "items ph\u1EA3i l\xE0 m\u1EA3ng { id, sort_order }"
      });
    }
    for (const item of items) {
      if (item.id && typeof item.sort_order === "number") {
        await query("UPDATE positions SET sort_order = $1, updated_at = now() WHERE id = $2", [
          item.sort_order,
          item.id
        ]);
      }
    }
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 c\u1EADp nh\u1EADt th\u1EE9 t\u1EF1 v\u1ECB tr\xED th\xE0nh c\xF4ng"
    });
  } catch (err) {
    console.error("[Positions Controller] reorderPositions error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 s\u1EAFp x\u1EBFp l\u1EA1i v\u1ECB tr\xED"
    });
  }
}

// gara-bot-server/src/routes/positions.routes.ts
var router4 = Router4();
router4.get("/", authenticateJwt, requireStaffOrAdmin, getPositions);
router4.get("/:id", authenticateJwt, requireStaffOrAdmin, getPositionById);
router4.post("/", authenticateJwt, requireStaffOrAdmin, createPosition);
router4.put("/reorder", authenticateJwt, requireStaffOrAdmin, reorderPositions);
router4.put("/:id", authenticateJwt, requireStaffOrAdmin, updatePosition);
router4.delete("/:id", authenticateJwt, requireStaffOrAdmin, deletePosition);
var positions_routes_default = router4;

// gara-bot-server/src/routes/vehicles.routes.ts
import { Router as Router5 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/vehicles.controller.ts
import crypto2 from "node:crypto";
function fuelTypeFromDb(value) {
  if (typeof value !== "string" || !value.trim()) return void 0;
  const aliases = {
    gasoline: "X\u0103ng",
    diesel: "D\u1EA7u",
    lpg: "Ga",
    hybrid: "Hybrid",
    electric: "\u0110i\u1EC7n"
  };
  return aliases[value.trim().toLowerCase()] ?? value.trim();
}
function isOptionsChecked(options) {
  return Array.isArray(options) && options.length >= 5;
}
function mapVehicleRow(v, images = [], documents = [], thumbnails = {}) {
  return {
    id: v.id,
    plate: v.plate,
    model: v.model,
    brand: v.brand ?? void 0,
    year: v.year ?? void 0,
    fuelType: fuelTypeFromDb(v.fuel_type),
    fuel_type: v.fuel_type,
    displacement: v.displacement ?? void 0,
    mileage: v.mileage ?? void 0,
    color: v.color ?? void 0,
    costPrice: v.cost_price ? Number(v.cost_price) : 0,
    cost_price: v.cost_price ? Number(v.cost_price) : 0,
    sellPrice: v.sell_price ? Number(v.sell_price) : 0,
    sell_price: v.sell_price ? Number(v.sell_price) : 0,
    status: v.status,
    positionId: v.position_id ?? null,
    position_id: v.position_id ?? null,
    assigneeId: v.assignee_id ?? null,
    assignee_id: v.assignee_id ?? null,
    note: v.note ?? "",
    images,
    thumbnails,
    documents,
    createdAt: v.created_at,
    created_at: v.created_at,
    updatedAt: v.updated_at,
    updated_at: v.updated_at,
    soldDate: v.sold_date ?? void 0,
    sold_date: v.sold_date ?? void 0,
    yardPosition: v.yard_position ?? void 0,
    yard_position: v.yard_position ?? void 0,
    imagesDeletedAt: v.images_deleted_at ?? void 0,
    songNungExpiryDate: normalizeDateToYYYYMMDD(v.song_nung_expiry_date),
    registrationExpiryDate: normalizeDateToYYYYMMDD(v.registration_expiry_date),
    isPublic: v.is_public ?? false,
    isComingSoon: v.is_coming_soon ?? false,
    is_coming_soon: v.is_coming_soon ?? false,
    publicSortOrder: v.public_sort_order ?? null,
    facebookPosted: v.facebook_posted === true,
    options: v.options ?? void 0,
    optionsChecked: isOptionsChecked(v.options)
  };
}
function isThumbnailKeyOrUrl(value) {
  const p = String(value || "");
  return p.includes("_thumb_") || p.includes("/thumb_") || p.startsWith("thumb_");
}
function isPermanentHttpUrl(value) {
  return typeof value === "string" && (value.startsWith("http://") || value.startsWith("https://"));
}
async function resolveCoverImageUrls(imagesRows) {
  const imagesByVehicle = {};
  const thumbnailsByVehicle = {};
  const thumbByVehicle = /* @__PURE__ */ new Map();
  const physicalRows = [];
  for (const row of imagesRows) {
    if (isThumbnailKeyOrUrl(row.path || row.url)) {
      const list = thumbByVehicle.get(row.vehicle_id) ?? [];
      list.push(row);
      thumbByVehicle.set(row.vehicle_id, list);
    } else {
      physicalRows.push(row);
    }
  }
  const coverIndexSet = /* @__PURE__ */ new Set();
  const seenVehicle = /* @__PURE__ */ new Set();
  physicalRows.forEach((row, idx) => {
    if (!seenVehicle.has(row.vehicle_id)) {
      seenVehicle.add(row.vehicle_id);
      coverIndexSet.add(idx);
    }
  });
  const signedCache = /* @__PURE__ */ new Map();
  const signKeyOnce = async (key) => {
    if (signedCache.has(key)) return signedCache.get(key);
    const res = await generatePresignedDownloadUrl("images", key);
    signedCache.set(key, res.url);
    return res.url;
  };
  await Promise.all(
    physicalRows.map(async (img, idx) => {
      const vid = img.vehicle_id;
      let displayUrl = img.url;
      let thumbRaw = img.thumbnail ?? null;
      if (!thumbRaw) {
        const vehThumbs = thumbByVehicle.get(vid);
        if (vehThumbs && vehThumbs.length > 0) {
          const origBase = String(img.path || "").split("/").pop() || "";
          const matched = vehThumbs.find((t) => origBase && String(t.path || "").includes(origBase));
          if (matched) thumbRaw = matched.path || matched.url;
        }
      }
      if (coverIndexSet.has(idx) && isR2Configured()) {
        const origKey = img.path || (!isPermanentHttpUrl(img.url) ? img.url : "");
        const isLegacySupabase = typeof img.url === "string" && img.url.includes(".supabase.co");
        if (origKey && !isLegacySupabase) {
          try {
            displayUrl = await signKeyOnce(origKey);
          } catch (err) {
            console.warn("[Vehicles Controller] Failed to sign cover image:", err.message);
          }
        }
        if (thumbRaw && !isPermanentHttpUrl(thumbRaw)) {
          try {
            thumbRaw = await signKeyOnce(thumbRaw);
          } catch (err) {
            console.warn("[Vehicles Controller] Failed to sign cover thumbnail:", err.message);
            thumbRaw = null;
          }
        }
      }
      if (!imagesByVehicle[vid]) imagesByVehicle[vid] = [];
      imagesByVehicle[vid].push(displayUrl);
      const finalThumb = thumbRaw || (isPermanentHttpUrl(displayUrl) ? displayUrl : null);
      if (finalThumb) {
        if (!thumbnailsByVehicle[vid]) thumbnailsByVehicle[vid] = {};
        thumbnailsByVehicle[vid][displayUrl] = finalThumb;
      }
    })
  );
  return { imagesByVehicle, thumbnailsByVehicle };
}
async function getVehicles(req, res) {
  try {
    const { status, search } = req.query;
    let sql = "SELECT * FROM vehicles";
    const params = [];
    const conditions = [];
    if (status && typeof status === "string" && status !== "all") {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (search && typeof search === "string" && search.trim()) {
      params.push(`%${search.trim()}%`);
      conditions.push(`(plate ILIKE $${params.length} OR model ILIKE $${params.length})`);
    }
    if (conditions.length > 0) {
      sql += " WHERE " + conditions.join(" AND ");
    }
    sql += " ORDER BY created_at DESC";
    const [vehiclesRes, imagesRes, docsRes] = await Promise.all([
      query(sql, params),
      query(`
        SELECT vehicle_id, path, url, thumbnail, sort_order
        FROM vehicle_images
        WHERE category = 'vehicle' OR category IS NULL
        ORDER BY sort_order ASC, created_at ASC
      `),
      query(`
        SELECT vehicle_id, url, sort_order
        FROM vehicle_documents
        ORDER BY sort_order ASC
      `)
    ]);
    const { imagesByVehicle, thumbnailsByVehicle } = await resolveCoverImageUrls(imagesRes.rows);
    const docsByVehicle = {};
    for (const doc of docsRes.rows) {
      const vid = doc.vehicle_id;
      if (!docsByVehicle[vid]) docsByVehicle[vid] = [];
      docsByVehicle[vid].push(doc.url);
    }
    const data = vehiclesRes.rows.map(
      (row) => mapVehicleRow(
        row,
        imagesByVehicle[row.id] ?? [],
        docsByVehicle[row.id] ?? [],
        thumbnailsByVehicle[row.id] ?? {}
      )
    );
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Vehicles Controller] getVehicles error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch xe t\u1EEB Neon"
    });
  }
}
async function getVehicleById(req, res) {
  try {
    const { id } = req.params;
    const vehicleRes = await query("SELECT * FROM vehicles WHERE id = $1", [id]);
    if (vehicleRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y xe"
      });
    }
    const [imagesRes, docsRes] = await Promise.all([
      query(
        `SELECT vehicle_id, path, url, thumbnail, sort_order FROM vehicle_images WHERE vehicle_id = $1 AND (category = 'vehicle' OR category IS NULL) ORDER BY sort_order ASC, created_at ASC`,
        [id]
      ),
      query(
        `SELECT vehicle_id, url, sort_order FROM vehicle_documents WHERE vehicle_id = $1 ORDER BY sort_order ASC`,
        [id]
      )
    ]);
    const { imagesByVehicle, thumbnailsByVehicle } = await resolveCoverImageUrls(imagesRes.rows);
    const documents = docsRes.rows.map((r) => r.url);
    const data = mapVehicleRow(
      vehicleRes.rows[0],
      imagesByVehicle[id] ?? [],
      documents,
      thumbnailsByVehicle[id] ?? {}
    );
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Vehicles Controller] getVehicleById error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\xECm th\xF4ng tin xe"
    });
  }
}
async function getVehicleByPlate(req, res) {
  try {
    const { plate: plate2 } = req.params;
    const vehicleRes = await query(
      "SELECT * FROM vehicles WHERE plate = $1 ORDER BY created_at DESC LIMIT 1",
      [plate2.trim()]
    );
    if (vehicleRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: `Kh\xF4ng t\xECm th\u1EA5y xe bi\u1EC3n s\u1ED1 ${plate2}`
      });
    }
    const id = vehicleRes.rows[0].id;
    const [imagesRes, docsRes] = await Promise.all([
      query(
        `SELECT url, thumbnail FROM vehicle_images WHERE vehicle_id = $1 AND (category = 'vehicle' OR category IS NULL) ORDER BY sort_order ASC`,
        [id]
      ),
      query(`SELECT url FROM vehicle_documents WHERE vehicle_id = $1 ORDER BY sort_order ASC`, [id])
    ]);
    const images = imagesRes.rows.map((r) => r.url);
    const thumbnails = {};
    for (const img of imagesRes.rows) {
      if (img.thumbnail) thumbnails[img.url] = img.thumbnail;
    }
    const documents = docsRes.rows.map((r) => r.url);
    const data = mapVehicleRow(vehicleRes.rows[0], images, documents, thumbnails);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Vehicles Controller] getVehicleByPlate error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\xECm xe theo bi\u1EC3n s\u1ED1"
    });
  }
}
async function createVehicle(req, res) {
  try {
    const body = req.body;
    const {
      plate: plate2,
      model,
      brand,
      year,
      fuelType,
      fuel_type,
      displacement,
      mileage,
      color,
      costPrice,
      cost_price,
      sellPrice,
      sell_price,
      status = "available",
      positionId,
      position_id,
      assigneeId,
      assignee_id,
      note,
      yardPosition,
      yard_position,
      songNungExpiryDate,
      registrationExpiryDate,
      options,
      optionsChecked
    } = body;
    if (!plate2 || !model) {
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: "Bi\u1EC3n s\u1ED1 xe v\xE0 d\xF2ng xe l\xE0 b\u1EAFt bu\u1ED9c"
      });
    }
    const targetPositionId = positionId ?? position_id ?? null;
    const targetAssigneeId = assigneeId ?? assignee_id ?? null;
    const targetCost = costPrice ?? cost_price ?? 0;
    const targetSell = sellPrice ?? sell_price ?? 0;
    const targetFuel = fuelType ?? fuel_type ?? null;
    const targetYard = yardPosition ?? yard_position ?? null;
    const optionList = Array.isArray(options) ? options : null;
    const targetOptions = optionList ? JSON.stringify(optionList) : null;
    const targetOptionsChecked = isOptionsChecked(optionList);
    const insertSql = `
      INSERT INTO vehicles (
        plate, model, brand, year, fuel_type, displacement, mileage, color,
        cost_price, sell_price, status, position_id, assignee_id, note,
        yard_position, song_nung_expiry_date, registration_expiry_date,
        options, options_checked, created_at, updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14,
        $15, $16, $17,
        $18, $19, now(), now()
      )
      RETURNING *
    `;
    const values = [
      plate2.trim(),
      model.trim(),
      brand ?? null,
      year ? Number(year) : null,
      targetFuel,
      displacement ?? null,
      mileage ?? null,
      color ?? null,
      Number(targetCost) || 0,
      Number(targetSell) || 0,
      status || "available",
      targetPositionId,
      targetAssigneeId,
      note ?? "",
      targetYard,
      normalizeDateToYYYYMMDD(songNungExpiryDate),
      normalizeDateToYYYYMMDD(registrationExpiryDate),
      targetOptions,
      targetOptionsChecked
    ];
    const pool2 = getDatabasePool();
    const client = await pool2.connect();
    let created;
    try {
      await client.query("BEGIN");
      const result = await client.query(insertSql, values);
      created = result.rows[0];
      if (targetPositionId) {
        const userId = req.user?.id ?? null;
        await client.query(
          `INSERT INTO move_logs (vehicle_id, from_position_id, to_position_id, user_id, created_at)
             VALUES ($1, NULL, $2, $3, now())`,
          [created.id, targetPositionId, userId]
        ).catch((e) => console.error("[Vehicles Controller] Move log error:", e.message));
      }
      await enqueueNotificationSafely(
        {
          eventType: "vehicle.created",
          entityId: created.id,
          idempotencyKey: `vehicle.created:${created.id}`,
          payload: {
            model: created.model,
            plate: created.plate,
            year: created.year,
            fuelType: fuelTypeFromDb(created.fuel_type),
            mileage: created.mileage,
            costPrice: Number(created.cost_price ?? 0),
            sellPrice: Number(created.sell_price ?? 0),
            actorName: req.user?.name || "H\u1EC7 th\u1ED1ng",
            occurredAt: new Date(created.created_at || Date.now()).toISOString()
          }
        },
        { tx: client }
      );
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {
      });
      throw txErr;
    } finally {
      client.release();
    }
    const data = mapVehicleRow(created, [], [], {});
    return res.status(201).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Vehicles Controller] createVehicle error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA1o m\u1EDBi th\xF4ng tin xe"
    });
  }
}
async function updateVehicle(req, res) {
  try {
    const { id } = req.params;
    const patch = req.body;
    if (patch.facebookPosted !== void 0 && typeof patch.facebookPosted !== "boolean") {
      return res.status(400).json({ ok: false, error: "bad_request", message: "Tr\u1EA1ng th\xE1i \u0111\u0103ng Facebook ph\u1EA3i l\xE0 true ho\u1EB7c false." });
    }
    const rawIdemHeader = req.headers["idempotency-key"];
    const headerSuffix = typeof rawIdemHeader === "string" ? rawIdemHeader.trim().replace(/[^A-Za-z0-9._:-]/g, "").slice(0, 60) : "";
    const fields = [];
    const values = [];
    const fieldMap = {
      plate: "plate",
      model: "model",
      brand: "brand",
      year: "year",
      fuelType: "fuel_type",
      fuel_type: "fuel_type",
      displacement: "displacement",
      mileage: "mileage",
      color: "color",
      costPrice: "cost_price",
      cost_price: "cost_price",
      sellPrice: "sell_price",
      sell_price: "sell_price",
      status: "status",
      positionId: "position_id",
      position_id: "position_id",
      assigneeId: "assignee_id",
      assignee_id: "assignee_id",
      note: "note",
      soldDate: "sold_date",
      sold_date: "sold_date",
      yardPosition: "yard_position",
      yard_position: "yard_position",
      songNungExpiryDate: "song_nung_expiry_date",
      song_nung_expiry_date: "song_nung_expiry_date",
      registrationExpiryDate: "registration_expiry_date",
      registration_expiry_date: "registration_expiry_date",
      isPublic: "is_public",
      is_public: "is_public",
      isComingSoon: "is_coming_soon",
      is_coming_soon: "is_coming_soon",
      publicSortOrder: "public_sort_order",
      public_sort_order: "public_sort_order",
      facebookPosted: "facebook_posted",
      imagesDeletedAt: "images_deleted_at",
      images_deleted_at: "images_deleted_at"
    };
    for (const [key, col] of Object.entries(fieldMap)) {
      if (patch[key] !== void 0) {
        if (!fields.some((f) => f.startsWith(`${col} =`))) {
          let val = patch[key];
          if (col === "year" && val !== null) val = Number(val);
          if ((col === "cost_price" || col === "sell_price") && val !== null) val = Number(val);
          if ((col === "song_nung_expiry_date" || col === "registration_expiry_date") && val !== null) {
            val = normalizeDateToYYYYMMDD(val);
          }
          values.push(val);
          fields.push(`${col} = $${values.length}`);
        }
      }
    }
    if (patch.options !== void 0) {
      const optionList = Array.isArray(patch.options) ? patch.options : null;
      values.push(optionList ? JSON.stringify(optionList) : null);
      fields.push(`options = $${values.length}`);
      values.push(isOptionsChecked(optionList));
      fields.push(`options_checked = $${values.length}`);
    }
    const explicitIsPublic = patch.isPublic ?? patch.is_public;
    const explicitComingSoon = patch.isComingSoon ?? patch.is_coming_soon;
    if (explicitIsPublic === true && explicitComingSoon === void 0 && !fields.some((f) => f.startsWith("is_coming_soon ="))) {
      values.push(false);
      fields.push(`is_coming_soon = $${values.length}`);
    }
    if (fields.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Kh\xF4ng c\xF3 tr\u01B0\u1EDDng d\u1EEF li\u1EC7u n\xE0o c\u1EA7n c\u1EADp nh\u1EADt"
      });
    }
    fields.push("updated_at = now()");
    values.push(id);
    const updateSql = `
      UPDATE vehicles
      SET ${fields.join(", ")}
      WHERE id = $${values.length}
      RETURNING *
    `;
    const pool2 = getDatabasePool();
    const client = await pool2.connect();
    let updated;
    try {
      await client.query("BEGIN");
      const beforeRes = await client.query("SELECT * FROM vehicles WHERE id = $1 FOR UPDATE", [id]);
      if (beforeRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({
          ok: false,
          error: "not_found",
          message: "Kh\xF4ng t\xECm th\u1EA5y xe \u0111\u1EC3 c\u1EADp nh\u1EADt"
        });
      }
      const before = beforeRes.rows[0];
      const updateRes = await client.query(updateSql, values);
      updated = updateRes.rows[0];
      const actorName = req.user?.name || "H\u1EC7 th\u1ED1ng";
      const occurredAt = (/* @__PURE__ */ new Date()).toISOString();
      const transitionNonce = headerSuffix || crypto2.randomUUID().slice(0, 12);
      const prevStatus = String(before.status || "available");
      const nextStatus = String(updated.status || "available");
      const prevCost = Number(before.cost_price ?? 0);
      const nextCost = Number(updated.cost_price ?? 0);
      const prevSell = Number(before.sell_price ?? 0);
      const nextSell = Number(updated.sell_price ?? 0);
      if (prevStatus !== nextStatus && nextStatus === "deposited") {
        await enqueueNotificationSafely(
          {
            eventType: "vehicle.deposited",
            entityId: id,
            idempotencyKey: `vehicle.deposited:${id}:${transitionNonce}`,
            payload: {
              model: updated.model,
              plate: updated.plate,
              sellPrice: nextSell,
              actorName,
              occurredAt
            }
          },
          { tx: client }
        );
      } else if (prevStatus !== nextStatus && nextStatus === "sold") {
        await enqueueNotificationSafely(
          {
            eventType: "vehicle.sold",
            entityId: id,
            idempotencyKey: `vehicle.sold:${id}:${transitionNonce}`,
            payload: {
              model: updated.model,
              plate: updated.plate,
              costPrice: nextCost,
              sellPrice: nextSell,
              soldDate: normalizeDateToYYYYMMDD(updated.sold_date),
              actorName,
              occurredAt
            }
          },
          { tx: client }
        );
      }
      if (Number.isFinite(prevCost) && Number.isFinite(nextCost) && prevCost !== nextCost) {
        await enqueueNotificationSafely(
          {
            eventType: "vehicle.purchase_price_changed",
            entityId: id,
            idempotencyKey: `vehicle.purchase_price_changed:${id}:${transitionNonce}`,
            payload: {
              model: updated.model,
              plate: updated.plate,
              oldPriceKrw: prevCost,
              newPriceKrw: nextCost,
              actorName,
              occurredAt
            }
          },
          { tx: client }
        );
      }
      if (Number.isFinite(prevSell) && Number.isFinite(nextSell) && prevSell !== nextSell) {
        await enqueueNotificationSafely(
          {
            eventType: "vehicle.selling_price_changed",
            entityId: id,
            idempotencyKey: `vehicle.selling_price_changed:${id}:${transitionNonce}`,
            payload: {
              model: updated.model,
              plate: updated.plate,
              oldPriceKrw: prevSell,
              newPriceKrw: nextSell,
              actorName,
              occurredAt
            }
          },
          { tx: client }
        );
      }
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {
      });
      throw txErr;
    } finally {
      client.release();
    }
    const [imagesRes, docsRes] = await Promise.all([
      query(
        `SELECT url, thumbnail FROM vehicle_images WHERE vehicle_id = $1 AND (category = 'vehicle' OR category IS NULL) ORDER BY sort_order ASC`,
        [id]
      ),
      query(`SELECT url FROM vehicle_documents WHERE vehicle_id = $1 ORDER BY sort_order ASC`, [id])
    ]);
    const images = imagesRes.rows.map((r) => r.url);
    const thumbnails = {};
    for (const img of imagesRes.rows) {
      if (img.thumbnail) thumbnails[img.url] = img.thumbnail;
    }
    const documents = docsRes.rows.map((r) => r.url);
    const data = mapVehicleRow(updated, images, documents, thumbnails);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Vehicles Controller] updateVehicle error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt th\xF4ng tin xe"
    });
  }
}
async function moveVehicle(req, res) {
  try {
    const { id } = req.params;
    const { toPositionId, to_position_id } = req.body;
    const targetToPositionId = toPositionId ?? to_position_id ?? null;
    const currentRes = await query("SELECT id, position_id FROM vehicles WHERE id = $1", [id]);
    if (currentRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y xe"
      });
    }
    const current = currentRes.rows[0];
    const fromPositionId = current.position_id;
    const updateRes = await query(
      `UPDATE vehicles SET position_id = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [targetToPositionId, id]
    );
    if (fromPositionId !== targetToPositionId && targetToPositionId) {
      const userId = req.user?.id ?? null;
      await query(
        `INSERT INTO move_logs (vehicle_id, from_position_id, to_position_id, user_id, created_at)
         VALUES ($1, $2, $3, $4, now())`,
        [id, fromPositionId, targetToPositionId, userId]
      ).catch((e) => console.error("[Vehicles Controller] Move log insert error:", e.message));
    }
    const updated = updateRes.rows[0];
    const data = mapVehicleRow(updated, [], [], {});
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Vehicles Controller] moveVehicle error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 di chuy\u1EC3n v\u1ECB tr\xED xe"
    });
  }
}
function extractR2KeyFromUrlOrPath(val, prefix) {
  if (!val || typeof val !== "string") return null;
  const str = val.trim();
  if (!str) return null;
  if (str.startsWith("http://") || str.startsWith("https://")) {
    if (prefix) {
      const idx = str.indexOf(prefix);
      if (idx !== -1) {
        return str.substring(idx).split("?")[0].split("#")[0];
      }
    }
    const match = str.match(/(?:vehicles|documents|checksheets)\/[^?#]+/);
    if (match) return match[0];
    return null;
  }
  return str.split("?")[0].split("#")[0];
}
function collectCheckSheetPhotoKeys(rawPhotos) {
  const keys = [];
  if (!rawPhotos) return keys;
  let parsed = rawPhotos;
  if (typeof rawPhotos === "string") {
    try {
      parsed = JSON.parse(rawPhotos);
    } catch {
      const k = extractR2KeyFromUrlOrPath(rawPhotos, "checksheets/");
      if (k) keys.push(k);
      return keys;
    }
  }
  function traverse(obj) {
    if (!obj) return;
    if (typeof obj === "string") {
      const k = extractR2KeyFromUrlOrPath(obj, "checksheets/");
      if (k) keys.push(k);
    } else if (Array.isArray(obj)) {
      for (const item of obj) {
        traverse(item);
      }
    } else if (typeof obj === "object") {
      for (const val of Object.values(obj)) {
        traverse(val);
      }
    }
  }
  traverse(parsed);
  return keys;
}
var UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function deleteVehicle(req, res) {
  try {
    const { id } = req.params;
    if (!req.user || req.user.role !== "admin") {
      return res.status(403).json({
        ok: false,
        error: "forbidden",
        message: "Ch\u1EC9 Qu\u1EA3n tr\u1ECB vi\xEAn (Admin) m\u1EDBi c\xF3 quy\u1EC1n x\xF3a v\u0129nh vi\u1EC5n xe v\xE0 d\u1EEF li\u1EC7u li\xEAn quan."
      });
    }
    if (!id || !UUID_REGEX.test(id)) {
      return res.status(400).json({
        ok: false,
        error: "invalid_id",
        message: "ID xe kh\xF4ng h\u1EE3p l\u1EC7 (y\xEAu c\u1EA7u \u0111\u1ECBnh d\u1EA1ng UUID)."
      });
    }
    const vehicleRes = await query(
      "SELECT id, plate, model, status FROM vehicles WHERE id = $1",
      [id]
    );
    if (vehicleRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y xe \u0111\u1EC3 x\xF3a trong h\u1EC7 th\u1ED1ng."
      });
    }
    const vehicle = vehicleRes.rows[0];
    const [imagesRes, docsRes, checkSheetsRes] = await Promise.all([
      query("SELECT path, thumbnail FROM vehicle_images WHERE vehicle_id = $1", [id]),
      query("SELECT path FROM vehicle_documents WHERE vehicle_id = $1", [id]),
      query("SELECT exterior_photos FROM check_sheets WHERE vehicle_id = $1", [id])
    ]);
    const r2Targets = [];
    for (const img of imagesRes.rows) {
      const origKey = extractR2KeyFromUrlOrPath(img.path, "vehicles/");
      if (origKey) r2Targets.push({ bucketType: "images", key: origKey });
      const thumbKey = extractR2KeyFromUrlOrPath(img.thumbnail, "vehicles/");
      if (thumbKey) r2Targets.push({ bucketType: "images", key: thumbKey });
    }
    for (const doc of docsRes.rows) {
      const docKey = extractR2KeyFromUrlOrPath(doc.path, "documents/");
      if (docKey) r2Targets.push({ bucketType: "documents", key: docKey });
    }
    for (const cs of checkSheetsRes.rows) {
      const photoKeys = collectCheckSheetPhotoKeys(cs.exterior_photos);
      for (const pk of photoKeys) {
        r2Targets.push({ bucketType: "photos", key: pk });
      }
    }
    const pool2 = getDatabasePool();
    const client = await pool2.connect();
    const deletedCounts = {
      taskActivityLogs: 0,
      tasks: 0,
      checksheetLogs: 0,
      checkSheets: 0,
      vehicleImages: 0,
      vehicleDocuments: 0,
      moveLogs: 0,
      vehicleWorkflowLogs: 0,
      activityLogs: 0,
      notifications: 0
    };
    try {
      await client.query("BEGIN");
      const taskLogsRes = await client.query(
        `DELETE FROM task_activity_logs WHERE task_id IN (SELECT id FROM tasks WHERE vehicle_id = $1)`,
        [id]
      );
      deletedCounts.taskActivityLogs = taskLogsRes.rowCount ?? 0;
      const tasksRes = await client.query(
        `DELETE FROM tasks WHERE vehicle_id = $1`,
        [id]
      );
      deletedCounts.tasks = tasksRes.rowCount ?? 0;
      const csLogsRes = await client.query(
        `DELETE FROM checksheet_logs WHERE checksheet_id IN (SELECT id FROM check_sheets WHERE vehicle_id = $1)`,
        [id]
      );
      deletedCounts.checksheetLogs = csLogsRes.rowCount ?? 0;
      const csRes = await client.query(
        `DELETE FROM check_sheets WHERE vehicle_id = $1`,
        [id]
      );
      deletedCounts.checkSheets = csRes.rowCount ?? 0;
      const imgRes = await client.query(
        `DELETE FROM vehicle_images WHERE vehicle_id = $1`,
        [id]
      );
      deletedCounts.vehicleImages = imgRes.rowCount ?? 0;
      const docRes = await client.query(
        `DELETE FROM vehicle_documents WHERE vehicle_id = $1`,
        [id]
      );
      deletedCounts.vehicleDocuments = docRes.rowCount ?? 0;
      const moveRes = await client.query(
        `DELETE FROM move_logs WHERE vehicle_id = $1`,
        [id]
      );
      deletedCounts.moveLogs = moveRes.rowCount ?? 0;
      const wfRes = await client.query(
        `DELETE FROM vehicle_workflow_logs WHERE vehicle_id = $1`,
        [id]
      );
      deletedCounts.vehicleWorkflowLogs = wfRes.rowCount ?? 0;
      const actRes = await client.query(
        `DELETE FROM activity_logs 
         WHERE (entity_type = 'vehicle' AND entity_id = $1)
            OR (metadata->>'vehicle_id' = $1::text)
            OR (metadata->>'vehicleId' = $1::text)`,
        [id]
      );
      deletedCounts.activityLogs = actRes.rowCount ?? 0;
      const notifRes = await client.query(
        `DELETE FROM notifications 
         WHERE (data->>'vehicle_id' = $1::text)
            OR (data->>'vehicleId' = $1::text)`,
        [id]
      );
      deletedCounts.notifications = notifRes.rowCount ?? 0;
      await client.query(`DELETE FROM vehicles WHERE id = $1`, [id]);
      const adminId = req.user?.id || null;
      const auditSummary = {
        vehicleId: id,
        plate: vehicle.plate,
        model: vehicle.model,
        deletedCounts,
        deletedBy: {
          id: adminId,
          name: req.user?.name || "Admin",
          email: req.user?.email || null
        },
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      };
      await client.query(
        `INSERT INTO activity_logs (
          user_id, action, entity_type, entity_id, description, metadata, ip_address, user_agent, created_at
        ) VALUES ($1, 'delete', 'vehicle', $2, $3, $4, $5, $6, NOW())`,
        [
          adminId,
          id,
          `Qu\u1EA3n tr\u1ECB vi\xEAn \u0111\xE3 x\xF3a v\u0129nh vi\u1EC5n xe ${vehicle.plate} (${vehicle.model || "Kh\xF4ng r\xF5"}) c\xF9ng to\xE0n b\u1ED9 d\u1EEF li\u1EC7u l\u1ECBch s\u1EED v\xE0 media.`,
          JSON.stringify(auditSummary),
          req.ip || null,
          req.get("user-agent") || null
        ]
      );
      await enqueueNotificationSafely(
        {
          eventType: "vehicle.deleted",
          entityId: id,
          idempotencyKey: `vehicle.deleted:${id}`,
          payload: {
            model: vehicle.model,
            plate: vehicle.plate,
            previousStatus: vehicle.status,
            actorName: req.user?.name || "Admin",
            occurredAt: (/* @__PURE__ */ new Date()).toISOString()
          }
        },
        { tx: client }
      );
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }
    let r2DeletedCount = 0;
    let r2ErrorsCount = 0;
    const r2Errors = [];
    if (isR2Configured() && r2Targets.length > 0) {
      const uniqueTargetsMap = /* @__PURE__ */ new Map();
      for (const target of r2Targets) {
        if (target.key) {
          uniqueTargetsMap.set(`${target.bucketType}:${target.key}`, target);
        }
      }
      const uniqueTargets = Array.from(uniqueTargetsMap.values());
      for (const item of uniqueTargets) {
        try {
          await deleteObject(item.bucketType, item.key);
          r2DeletedCount++;
        } catch (err) {
          r2ErrorsCount++;
          r2Errors.push({ key: item.key, error: err.message || "L\u1ED7i x\xF3a file R2" });
          console.warn(`[VehicleCascadeDelete] Warning: Kh\xF4ng th\u1EC3 x\xF3a ${item.bucketType}/${item.key} t\u1EEB R2:`, err.message);
        }
      }
    }
    console.log(`[VehicleCascadeDelete] Successfully deleted vehicle ${vehicle.plate} (${id}):`, {
      deletedCounts,
      r2Cleaned: r2DeletedCount,
      r2Errors: r2ErrorsCount
    });
    return res.status(200).json({
      ok: true,
      message: `\u0110\xE3 x\xF3a v\u0129nh vi\u1EC5n xe bi\u1EC3n s\u1ED1 ${vehicle.plate} c\xF9ng to\xE0n b\u1ED9 ${deletedCounts.checkSheets} phi\u1EBFu ki\u1EC3m tra, ${deletedCounts.tasks} c\xF4ng vi\u1EC7c v\xE0 c\xE1c file li\xEAn quan th\xE0nh c\xF4ng.`,
      data: {
        vehicleId: id,
        plate: vehicle.plate,
        deletedCounts,
        storageCleanup: {
          totalKeys: r2Targets.length,
          deletedKeys: r2DeletedCount,
          errors: r2ErrorsCount,
          errorDetails: r2Errors.length > 0 ? r2Errors : void 0
        }
      }
    });
  } catch (err) {
    console.error("[Vehicles Controller] deleteVehicle error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: err.message || "L\u1ED7i khi x\xF3a xe v\xE0 d\u1EEF li\u1EC7u li\xEAn quan."
    });
  }
}

// gara-bot-server/src/controllers/vehicleWorkflow.controller.ts
function mapWorkflowRow(r) {
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    vehicle_id: r.vehicle_id,
    status: r.status,
    createdAt: r.created_at,
    created_at: r.created_at,
    createdBy: r.created_by ?? null,
    created_by: r.created_by ?? null
  };
}
async function getVehicleWorkflowLogs(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT id, vehicle_id, status, created_at, created_by
       FROM vehicle_workflow_logs
       WHERE vehicle_id = $1
       ORDER BY created_at DESC`,
      [id]
    );
    return res.status(200).json({
      ok: true,
      data: result.rows.map(mapWorkflowRow)
    });
  } catch (err) {
    console.error("[VehicleWorkflow Controller] getVehicleWorkflowLogs error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i l\u1ECBch s\u1EED quy tr\xECnh c\u1EE7a xe"
    });
  }
}
async function addVehicleWorkflowLog(req, res) {
  try {
    const { id } = req.params;
    const { status, createdBy } = req.body;
    if (!status) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Thi\u1EBFu tr\u1EA1ng th\xE1i quy tr\xECnh"
      });
    }
    const userId = req.user?.id || createdBy || null;
    const result = await query(
      `INSERT INTO vehicle_workflow_logs (vehicle_id, status, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, vehicle_id, status, created_at, created_by`,
      [id, status, userId]
    );
    return res.status(201).json({
      ok: true,
      data: mapWorkflowRow(result.rows[0])
    });
  } catch (err) {
    console.error("[VehicleWorkflow Controller] addVehicleWorkflowLog error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 th\xEAm nh\u1EADt k\xFD quy tr\xECnh"
    });
  }
}

// gara-bot-server/src/routes/vehicles.routes.ts
var router5 = Router5();
router5.get("/media-stats", authenticateJwt, requireStaffOrAdmin, getMediaStats);
router5.get("/website-images", authenticateJwt, requireStaffOrAdmin, getWebsiteImages);
router5.get("/", authenticateJwt, requireStaffOrAdmin, getVehicles);
router5.get("/by-plate/:plate", authenticateJwt, requireStaffOrAdmin, getVehicleByPlate);
router5.patch("/images/:id/order", authenticateJwt, requireStaffOrAdmin, updateVehicleImageOrder);
router5.patch("/images/:id/category", authenticateJwt, requireStaffOrAdmin, updateVehicleImageCategory);
router5.patch("/images/:id/expiry", authenticateJwt, requireStaffOrAdmin, updateVehicleImageExpiry);
router5.delete("/images/:id", authenticateJwt, requireStaffOrAdmin, deleteVehicleImage);
router5.delete("/documents/:id", authenticateJwt, requireStaffOrAdmin, deleteVehicleDocument);
router5.get("/:id", authenticateJwt, requireStaffOrAdmin, getVehicleById);
router5.post("/", authenticateJwt, requireStaffOrAdmin, createVehicle);
router5.put("/:id", authenticateJwt, requireStaffOrAdmin, updateVehicle);
router5.patch("/:id", authenticateJwt, requireStaffOrAdmin, updateVehicle);
router5.post("/:id/move", authenticateJwt, requireStaffOrAdmin, moveVehicle);
router5.get("/:id/workflow-logs", authenticateJwt, requireStaffOrAdmin, getVehicleWorkflowLogs);
router5.post("/:id/workflow-logs", authenticateJwt, requireStaffOrAdmin, addVehicleWorkflowLog);
router5.get("/:id/images", authenticateJwt, requireStaffOrAdmin, getVehicleImages);
router5.post("/:id/images", authenticateJwt, requireStaffOrAdmin, addVehicleImage);
router5.get("/:id/documents", authenticateJwt, requireStaffOrAdmin, getVehicleDocuments);
router5.post("/:id/documents", authenticateJwt, requireStaffOrAdmin, addVehicleDocument);
router5.delete("/:id/media", authenticateJwt, requireStaffOrAdmin, deleteAllVehicleMedia);
router5.delete("/:id", authenticateJwt, requireAdmin, deleteVehicle);
var vehicles_routes_default = router5;

// gara-bot-server/src/routes/checksheets.routes.ts
import { Router as Router6 } from "npm:express@4.21.2";

// gara-bot-server/src/notifications/checksheetInspector.ts
var EXTERIOR_SPOTS = [
  ["frontBumper", "C\u1EA3n tr\u01B0\u1EDBc"],
  ["rearBumper", "C\u1EA3n sau"],
  ["leftFender", "C\xE0ng A tr\xE1i"],
  ["rightFender", "C\xE0ng A ph\u1EA3i"],
  ["driverDoor", "C\u1EEDa l\xE1i"],
  ["passengerDoor", "C\u1EEDa ph\u1EE5"],
  ["rearLeftDoor", "C\u1EEDa sau tr\xE1i"],
  ["rearRightDoor", "C\u1EEDa sau ph\u1EA3i"]
];
var OUT_CHECK_KEYS = [
  ["camHanhTrinh", "Cam h\xE0nh tr\xECnh"],
  ["manHinhBluetooth", "M\xE0n h\xECnh, Bluetooth"],
  ["cameraLui", "Camera l\xF9i"],
  ["denPhaCot", "\u0110\xE8n (Pha, C\u1ED1t, Phanh)"],
  ["motorGuongNutBam", "Motor G\u01B0\u01A1ng, N\xFAt b\u1EA5m"],
  ["cuaSo", "C\u1EEDa s\u1ED5"],
  ["gheChinhDien", "Gh\u1EBF ch\u1EC9nh \u0111i\u1EC7n"]
];
function parseJsonObj(val) {
  if (!val) return {};
  if (typeof val === "object" && !Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const p = JSON.parse(val);
      return p && typeof p === "object" && !Array.isArray(p) ? p : {};
    } catch {
      return {};
    }
  }
  return {};
}
function inChoices(value, choices) {
  return typeof value === "string" && choices.includes(value);
}
function isCheckSheetRowComplete(row) {
  if (!row || !row.type) return false;
  if (row.type === "in") {
    const dieuHoa = parseJsonObj(row.input_dieu_hoa);
    const suoiGhe = parseJsonObj(row.input_suoi_ghe);
    const tireState = parseJsonObj(row.input_tire_state);
    const interior = parseJsonObj(row.interior);
    const exterior = parseJsonObj(row.exterior);
    if (!inChoices(row.song_nung_result_status, ["draft", "printed", "none"])) return false;
    if (row.song_nung_result_status === "draft" && !inChoices(row.song_nung_location, ["big_lot", "near_dirt_lot"])) return false;
    if (!inChoices(row.needs_engine_wash, ["yes", "no"])) return false;
    if (row.needs_engine_wash === "yes" && row.engine_wash_status !== "washed" && !inChoices(row.engine_wash_location, ["couple", "upstairs"])) return false;
    if (!inChoices(row.undercarriage_status, ["ok", "slightly_rusty", "very_rusty"])) return false;
    if (!inChoices(row.key_type, ["smartkey", "mechanical", "both"])) return false;
    if ((row.key_type === "smartkey" || row.key_type === "both") && !inChoices(row.smartkey_status, ["one", "two", "damaged"])) {
      return false;
    }
    if (!inChoices(row.fuel_level, ["empty", "quarter", "half", "full"])) return false;
    if (!inChoices(row.screen, ["normal", "android", "broken"])) return false;
    if (!inChoices(row.rear_camera, ["ok", "blurry", "broken"])) return false;
    if (!inChoices(row.hipass, ["mirror", "device", "none"])) return false;
    if (!inChoices(row.rear_sensor, ["ok", "broken", "none"])) return false;
    if (!inChoices(row.dashcam, ["good", "maybe", "none"])) return false;
    if (!inChoices(dieuHoa.status, ["good", "need_gas"])) return false;
    if (!inChoices(suoiGhe.status, ["good", "broken", "none"])) return false;
    if (!inChoices(tireState.status, ["ok", "error", "none"])) return false;
    if (!inChoices(row.input_tire_inflated, ["ok", "not_yet"])) return false;
    if (!inChoices(row.engine_oil_level, ["sufficient", "between_marks", "needs_topup"])) return false;
    const eqChoices = ["ok", "error", "none"];
    if (!inChoices(row.input_den_pha_cot, eqChoices)) return false;
    if (!inChoices(row.input_motor_guong_nut_bam, eqChoices)) return false;
    if (!inChoices(row.input_cua_so, eqChoices)) return false;
    if (!inChoices(row.input_ghe_chinh_dien, eqChoices)) return false;
    const seatChoices = ["good", "dirty", "torn"];
    if (!inChoices(interior.driverSeat?.condition, seatChoices)) return false;
    if (!inChoices(interior.passengerSeat?.condition, seatChoices)) return false;
    if (!inChoices(interior.rearSeat?.condition, seatChoices)) return false;
    for (const [spotKey] of EXTERIOR_SPOTS) {
      if (!inChoices(exterior[spotKey]?.condition, ["good", "polish", "dent", "discolor", "touchup"])) {
        return false;
      }
    }
    return true;
  }
  if (row.type === "out") {
    const outCheck = parseJsonObj(row.out_check);
    const outTire = parseJsonObj(row.out_tire_state);
    if (!inChoices(row.song_nung_result_status, ["draft", "printed", "none"])) return false;
    if (row.song_nung_result_status === "draft" && !inChoices(row.song_nung_location, ["big_lot", "near_dirt_lot"])) return false;
    if (!inChoices(row.needs_engine_wash, ["yes", "no"])) return false;
    if (!inChoices(row.undercarriage_status, ["ok", "slightly_rusty", "very_rusty"])) return false;
    if (!inChoices(row.out_key_type, ["smartkey", "mechanical", "both"])) return false;
    if ((row.out_key_type === "smartkey" || row.out_key_type === "both") && !inChoices(row.out_smartkey_status, ["one", "two", "damaged"])) {
      return false;
    }
    if (!inChoices(outCheck.dauMay?.status, ["good", "replacing", "empty"])) return false;
    if (!inChoices(outCheck.nuocLamMat?.status, ["good", "replacing", "empty"])) return false;
    if (!inChoices(outCheck.dieuHoa?.status, ["good", "need_gas"])) return false;
    if (!inChoices(outCheck.suoiGhe?.status, ["good", "broken", "none"])) return false;
    if (!inChoices(outTire.status, ["ok", "error", "none"])) return false;
    if (!inChoices(row.output_tire_inflated, ["ok", "not_yet"])) return false;
    for (const [key] of OUT_CHECK_KEYS) {
      if (!inChoices(outCheck[key]?.status, ["ok", "error", "none"])) return false;
    }
    return true;
  }
  return false;
}
function extractVerifiedCheckSheetIssues(row) {
  if (!row) return { issueCount: 0, issueSummary: null };
  const issues = [];
  if (row.type === "in") {
    if (row.screen === "broken") issues.push("M\xE0n h\xECnh h\u1ECFng");
    if (row.rear_camera === "broken" || row.rear_camera === "blurry") {
      issues.push(row.rear_camera === "broken" ? "Camera l\xF9i h\u1ECFng" : "Camera l\xF9i m\u1EDD");
    }
    if (row.rear_sensor === "broken") issues.push("C\u1EA3m bi\u1EBFn l\xF9i h\u1ECFng");
    if (row.dashcam === "maybe") issues.push("Cam h\xE0nh tr\xECnh ki\u1EC3m tra l\u1EA1i");
    const dieuHoa = parseJsonObj(row.input_dieu_hoa);
    if (dieuHoa.status === "need_gas") issues.push("\u0110i\u1EC1u h\xF2a c\u1EA7n \u0111\u1ED5 ga");
    const suoiGhe = parseJsonObj(row.input_suoi_ghe);
    if (suoiGhe.status === "broken") issues.push("S\u01B0\u1EDFi gh\u1EBF h\u1ECFng");
    const tireState = parseJsonObj(row.input_tire_state);
    if (tireState.status === "error") issues.push("L\u1ED1p c\xF3 v\u1EA5n \u0111\u1EC1");
    if (row.input_tire_inflated === "not_yet") issues.push("Ch\u01B0a b\u01A1m l\u1ED1p");
    if (row.needs_engine_wash === "yes" && row.engine_wash_status !== "washed") issues.push("C\u1EA7n r\u1EEDa m\xE1y");
    if (row.needs_window_tint === "yes") issues.push("C\u1EA7n d\xE1n k\xEDnh");
    if (row.engine_oil_level === "needs_topup") issues.push("Thi\u1EBFu d\u1EA7u m\xE1y");
    if (row.cabin_air_filter === "dirty") issues.push("L\u1ECDc gi\xF3 cabin b\u1EA9n");
    if (row.input_den_pha_cot === "error") issues.push("\u0110\xE8n xe l\u1ED7i");
    if (row.input_motor_guong_nut_bam === "error") issues.push("G\u01B0\u01A1ng/n\xFAt b\u1EA5m l\u1ED7i");
    if (row.input_cua_so === "error") issues.push("C\u1EEDa s\u1ED5 l\u1ED7i");
    if (row.input_ghe_chinh_dien === "error") issues.push("Gh\u1EBF ch\u1EC9nh \u0111i\u1EC7n l\u1ED7i");
    if (row.smartkey_status === "damaged") issues.push("Ch\xECa kh\xF3a h\u1ECFng");
    if (row.undercarriage_status === "very_rusty") issues.push("G\u1EA7m r\u1EC9 nhi\u1EC1u");
    else if (row.undercarriage_status === "slightly_rusty") issues.push("G\u1EA7m h\u01A1i r\u1EC9");
    if (row.input_acquy_soh != null && row.input_acquy_soc != null) {
      const soh = Number(row.input_acquy_soh);
      const soc = Number(row.input_acquy_soc);
      if (Number.isFinite(soh) && Number.isFinite(soc) && (soh < 50 || soc < 50)) {
        issues.push(`\u1EAEc quy c\u1EA7n s\u1EA1c (SOH ${soh}%, SOC ${soc}%)`);
      }
    }
    const interior = parseJsonObj(row.interior);
    let dirtySeats = 0;
    let tornSeats = 0;
    for (const sKey of ["driverSeat", "passengerSeat", "rearSeat"]) {
      if (interior[sKey]?.condition === "dirty") dirtySeats += 1;
      if (interior[sKey]?.condition === "torn") tornSeats += 1;
    }
    if (tornSeats > 0) issues.push(`R\xE1ch ${tornSeats} gh\u1EBF`);
    if (dirtySeats > 0) issues.push(`B\u1EA9n ${dirtySeats} gh\u1EBF`);
    const exterior = parseJsonObj(row.exterior);
    let dentSpots = 0;
    let polishSpots = 0;
    for (const [spotKey] of EXTERIOR_SPOTS) {
      const c = exterior[spotKey]?.condition;
      if (c === "dent" || c === "discolor" || c === "touchup") dentSpots += 1;
      else if (c === "polish") polishSpots += 1;
    }
    if (dentSpots > 0) issues.push(`Ngo\u1EA1i th\u1EA5t ${dentSpots} v\u1ECB tr\xED c\u1EA7n s\u01A1n/g\xF2`);
    if (polishSpots > 0) issues.push(`Ngo\u1EA1i th\u1EA5t ${polishSpots} v\u1ECB tr\xED \u0111\xE1nh b\xF3ng`);
  } else if (row.type === "out") {
    const outCheck = parseJsonObj(row.out_check);
    if (outCheck.conSeongnyeong?.status === "can_repair") issues.push("C\u1EA7n song n\u01B0ng l\u1EA1i");
    if (outCheck.dauMay?.status === "empty") issues.push("H\u1EBFt d\u1EA7u m\xE1y");
    if (outCheck.nuocLamMat?.status === "empty") issues.push("H\u1EBFt n\u01B0\u1EDBc l\xE0m m\xE1t");
    if (outCheck.dieuHoa?.status === "need_gas") issues.push("C\u1EA7n \u0111\u1ED5 ga \u0111i\u1EC1u h\xF2a");
    if (outCheck.suoiGhe?.status === "broken") issues.push("H\u1ECFng s\u01B0\u1EDFi gh\u1EBF");
    for (const [k, label] of OUT_CHECK_KEYS) {
      if (outCheck[k]?.status === "error") {
        issues.push(`${label} l\u1ED7i`);
      }
    }
    const outTire = parseJsonObj(row.out_tire_state);
    if (outTire.status === "error") issues.push("L\u1ED1p h\u01A1i m\xF2n");
    else if (outTire.status === "none") issues.push("L\u1ED1p m\xF2n nhi\u1EC1u");
    if (row.output_tire_inflated === "not_yet") issues.push("Ch\u01B0a b\u01A1m l\u1ED1p");
    if (row.out_smartkey_status === "damaged") issues.push("Ch\xECa kh\xF3a h\u1ECFng");
    if (row.undercarriage_status === "very_rusty") issues.push("G\u1EA7m r\u1EC9 nhi\u1EC1u");
  }
  if (issues.length === 0) {
    return { issueCount: 0, issueSummary: null };
  }
  const head = issues.slice(0, 4).join(", ");
  const summary = issues.length > 4 ? `${head} (+${issues.length - 4} m\u1EE5c kh\xE1c)` : head;
  return { issueCount: issues.length, issueSummary: summary };
}

// gara-bot-server/src/utils/engineWashSync.ts
var ENGINE_WASH_RULE_ID = "in_engine_wash";
var WINDOW_TINT_RULE_ID = "in_window_tint";
var ENGINE_WASH_STATUS_NOT_WASHED = "not_washed";
var ENGINE_WASH_STATUS_WASHED = "washed";
function getEngineWashTaskTitle(location) {
  if (location === "couple") return "R\u1EEDa m\xE1y \u2013 2 v\u1EE3 ch\u1ED3ng";
  if (location === "upstairs") return "R\u1EEDa m\xE1y \u2013 Tr\xEAn kia";
  return "R\u1EEDa m\xE1y";
}
function getRequiredSongNungLocation(needsWash, location) {
  if (needsWash === "no" || needsWash === "yes" && location === "couple") return "big_lot";
  if (needsWash === "yes" && location === "upstairs") return "near_dirt_lot";
  return null;
}
async function cancelPending(tx, vehicleId, ruleId) {
  await tx.query(
    `DELETE FROM public.tasks WHERE vehicle_id = $1 AND rule_id = $2 AND status <> 'done'`,
    [vehicleId, ruleId]
  );
}
async function ensurePrepTask(tx, row, ruleId, title, description, priority, canCreate) {
  const vehicle = await tx.query(
    "SELECT model, plate, status FROM public.vehicles WHERE id = $1 LIMIT 1 FOR UPDATE",
    [row.vehicle_id]
  );
  const veh = vehicle.rows[0];
  if (!veh || veh.status === "sold") return;
  const existing = await tx.query(
    `SELECT * FROM public.tasks WHERE vehicle_id = $1 AND rule_id = $2
      ORDER BY CASE WHEN status <> 'done' THEN 0 ELSE 1 END, created_at DESC LIMIT 1 FOR UPDATE`,
    [row.vehicle_id, ruleId]
  );
  const task = existing.rows[0];
  if (task) {
    if (task.status === "done" && !canCreate) return;
    await tx.query(
      `UPDATE public.tasks SET title = $1,
        status = CASE WHEN status = 'done' THEN 'todo' ELSE status END,
        deferred = CASE WHEN status = 'done' THEN false ELSE deferred END
        WHERE id = $2`,
      [title, task.id]
    );
    return;
  }
  if (!canCreate) return;
  await tx.query(
    `INSERT INTO public.tasks (
       title, description, checklist, priority, status, vehicle_id, rule_id, source, deferred,
       sold_handled, vehicle_model_snapshot, vehicle_plate_snapshot, created_at
     ) VALUES ($1, $2, '[]'::jsonb, $3, 'todo', $4, $5, 'rule_engine', false, false, $6, $7, now())`,
    [title, description, veh.status === "deposited" ? "high" : priority, row.vehicle_id, ruleId, veh.model, veh.plate]
  );
}
async function syncEngineWashTaskInTx(tx, row) {
  if (row.type !== "in") return row;
  if (row.needs_engine_wash === "no") {
    await cancelPending(tx, row.vehicle_id, ENGINE_WASH_RULE_ID);
    if (row.engine_wash_status != null || row.engine_wash_location != null) {
      const r = await tx.query(
        "UPDATE public.check_sheets SET engine_wash_status = NULL, engine_wash_location = NULL, updated_at = now() WHERE id = $1 RETURNING *",
        [row.id]
      );
      return r.rows[0] ?? row;
    }
    return row;
  }
  if (row.needs_engine_wash !== "yes") return row;
  if (row.engine_wash_status === ENGINE_WASH_STATUS_WASHED) {
    await tx.query(
      `UPDATE public.tasks SET status = 'done', deferred = false
       WHERE vehicle_id = $1 AND rule_id = $2 AND status <> 'done'`,
      [row.vehicle_id, ENGINE_WASH_RULE_ID]
    );
    return row;
  }
  const hasLocation = ["couple", "upstairs"].includes(row.engine_wash_location);
  await ensurePrepTask(
    tx,
    row,
    ENGINE_WASH_RULE_ID,
    getEngineWashTaskTitle(row.engine_wash_location),
    "R\u1EEDa m\xE1y theo Checksheet \u0111\u1EA7u v\xE0o",
    "high",
    hasLocation
  );
  if (row.engine_wash_status !== ENGINE_WASH_STATUS_NOT_WASHED) {
    const r = await tx.query(
      "UPDATE public.check_sheets SET engine_wash_status = $1, updated_at = now() WHERE id = $2 RETURNING *",
      [ENGINE_WASH_STATUS_NOT_WASHED, row.id]
    );
    return r.rows[0] ?? row;
  }
  return row;
}
async function syncWindowTintTaskInTx(tx, row) {
  if (row.type !== "in") return;
  if (row.needs_window_tint === "yes") {
    await ensurePrepTask(tx, row, WINDOW_TINT_RULE_ID, "D\xE1n k\xEDnh", "D\xE1n k\xEDnh theo Checksheet \u0111\u1EA7u v\xE0o", "medium", true);
  } else if (row.needs_window_tint === "no") {
    await cancelPending(tx, row.vehicle_id, WINDOW_TINT_RULE_ID);
  }
}
async function syncPreparationTaskStatus(tx, task, previousStatus) {
  if (!task.vehicle_id || task.status === previousStatus) return;
  if (task.rule_id === ENGINE_WASH_RULE_ID) {
    const status = task.status === "done" ? ENGINE_WASH_STATUS_WASHED : ENGINE_WASH_STATUS_NOT_WASHED;
    await tx.query(
      `UPDATE public.check_sheets SET engine_wash_status = $1, updated_at = now()
       WHERE id = (SELECT id FROM public.check_sheets WHERE vehicle_id = $2 AND type = 'in' ORDER BY created_at DESC LIMIT 1)
         AND needs_engine_wash = 'yes'`,
      [status, task.vehicle_id]
    );
  }
  if (task.rule_id === WINDOW_TINT_RULE_ID && (task.status === "done" || previousStatus === "done")) {
    await tx.query(
      `UPDATE public.check_sheets SET needs_window_tint = $1, updated_at = now()
       WHERE id = (SELECT id FROM public.check_sheets WHERE vehicle_id = $2 AND type = 'in' ORDER BY created_at DESC LIMIT 1)
         AND needs_window_tint IS NOT NULL`,
      [task.status === "done" ? "no" : "yes", task.vehicle_id]
    );
  }
}

// gara-bot-server/src/utils/songNungSync.ts
var SONG_NUNG_DRAFT_RULE_ID = "song_nung_draft";
var SONG_NUNG_NEEDED_RULE_ID = "song_nung_needed";
function getSongNungDraftTitle(location) {
  if (location === "big_lot") return "C\u1EA7n in Song n\u01B0ng B\xE3i l\u1EDBn";
  if (location === "near_dirt_lot") return "C\u1EA7n in Song n\u01B0ng g\u1EA7n b\xE3i \u0111\u1EA5t";
  return "C\u1EA7n in Song n\u01B0ng \u2013 Ch\u01B0a ch\u1ECDn \u0111\u1ECBa \u0111i\u1EC3m";
}
function inferSongNungLocationFromTitle(title) {
  if (!title) return null;
  const lower = title.toLowerCase();
  if (lower.includes("b\xE3i l\u1EDBn")) return "big_lot";
  if (lower.includes("g\u1EA7n b\xE3i \u0111\u1EA5t")) return "near_dirt_lot";
  return null;
}
async function syncSongNungTaskInTx(tx, row) {
  if (row.type !== "in") return row;
  const status = row.song_nung_result_status;
  const requiredLocation = getRequiredSongNungLocation(row.needs_engine_wash, row.engine_wash_location);
  if ((status === "draft" || status === "none") && requiredLocation && row.song_nung_location !== requiredLocation) {
    const result = await tx.query(
      "UPDATE public.check_sheets SET song_nung_location = $1, updated_at = now() WHERE id = $2 RETURNING *",
      [requiredLocation, row.id]
    );
    row = result.rows[0] ?? row;
  }
  if (status === "printed") {
    await tx.query(
      `UPDATE public.tasks
       SET status = 'done', deferred = false
       WHERE vehicle_id = $1
         AND rule_id IN ($2, $3)
         AND status <> 'done'`,
      [row.vehicle_id, SONG_NUNG_DRAFT_RULE_ID, SONG_NUNG_NEEDED_RULE_ID]
    );
    return row;
  }
  if (status !== "draft") {
    return row;
  }
  const expectedTitle = getSongNungDraftTitle(row.song_nung_location);
  const pendingRes = await tx.query(
    `SELECT * FROM public.tasks
     WHERE vehicle_id = $1
       AND rule_id IN ($2, $3)
       AND status <> 'done'
     ORDER BY
       CASE WHEN rule_id = $2 THEN 0 ELSE 1 END,
       CASE WHEN status = 'doing' THEN 0 ELSE 1 END,
       CASE WHEN assignee_id IS NOT NULL THEN 0 ELSE 1 END,
       created_at ASC
     FOR UPDATE`,
    [row.vehicle_id, SONG_NUNG_DRAFT_RULE_ID, SONG_NUNG_NEEDED_RULE_ID]
  );
  if (pendingRes.rows.length > 0) {
    const primary = pendingRes.rows[0];
    const duplicates = pendingRes.rows.slice(1);
    const mergedAssignee = primary.assignee_id ?? duplicates.find((d) => d.assignee_id)?.assignee_id ?? null;
    const mergedDueDate = primary.due_date ?? duplicates.find((d) => d.due_date)?.due_date ?? null;
    const mergedDueTime = primary.due_time ?? duplicates.find((d) => d.due_time)?.due_time ?? null;
    await tx.query(
      `UPDATE public.tasks
       SET title = $1,
           rule_id = $2,
           priority = 'high',
           deferred = false,
           assignee_id = $3,
           due_date = $4,
           due_time = $5
       WHERE id = $6`,
      [expectedTitle, SONG_NUNG_DRAFT_RULE_ID, mergedAssignee, mergedDueDate, mergedDueTime, primary.id]
    );
    if (duplicates.length > 0) {
      const dupIds = duplicates.map((d) => d.id);
      await tx.query(
        `UPDATE public.task_activity_logs
         SET task_id = $1
         WHERE task_id = ANY($2::uuid[])`,
        [primary.id, dupIds]
      );
      await tx.query(
        `DELETE FROM public.tasks
         WHERE id = ANY($1::uuid[])`,
        [dupIds]
      );
    }
    return row;
  }
  const vehRes = await tx.query(
    "SELECT model, plate, status FROM public.vehicles WHERE id = $1 LIMIT 1",
    [row.vehicle_id]
  );
  const veh = vehRes.rows[0];
  if (veh?.status === "sold") return row;
  await tx.query(
    `INSERT INTO public.tasks (
      title, description, checklist, priority, status, vehicle_id,
      rule_id, source, deferred, sold_handled,
      vehicle_model_snapshot, vehicle_plate_snapshot, created_at
    ) VALUES ($1, $2, '[]'::jsonb, 'high', 'todo', $3, $4, 'rule_engine', false, false, $5, $6, now())`,
    [
      expectedTitle,
      "\u0110\xE3 c\xF3 b\u1EA3n nh\xE1p song n\u01B0ng, c\u1EA7n in b\u1EA3n ch\xEDnh",
      row.vehicle_id,
      SONG_NUNG_DRAFT_RULE_ID,
      veh?.model ?? null,
      veh?.plate ?? null
    ]
  );
  return row;
}

// gara-bot-server/src/controllers/checksheets.controller.ts
function validPreparationFields(body) {
  const fields = [
    ["engineWashLocation", "engine_wash_location", ["couple", "upstairs"]],
    ["engineWashStatus", "engine_wash_status", ["washed", "not_washed"]],
    ["needsWindowTint", "needs_window_tint", ["yes", "no"]]
  ];
  return fields.every(([camel, snake, allowed]) => [body[camel], body[snake]].every((v) => v == null || typeof v === "string" && allowed.includes(v)));
}
async function enqueueCheckSheetCompletedInTx(tx, row, fallbackUserName) {
  const [vehRes, checkerRes] = await Promise.all([
    tx.query(
      "SELECT model, plate FROM public.vehicles WHERE id = $1 LIMIT 1",
      [row.vehicle_id]
    ),
    row.checker_id ? tx.query("SELECT name FROM public.users WHERE id = $1 LIMIT 1", [row.checker_id]) : Promise.resolve({ rows: [] })
  ]);
  const vehicle = vehRes.rows[0] || { model: "", plate: "" };
  const checkerName = checkerRes.rows[0]?.name || fallbackUserName || "Ch\u01B0a r\xF5";
  const { issueCount } = extractVerifiedCheckSheetIssues(row);
  await enqueueNotificationSafely(
    {
      eventType: "checksheet.completed",
      entityId: row.id,
      idempotencyKey: `checksheet.completed:${row.id}`,
      payload: {
        vehicleId: row.vehicle_id,
        model: vehicle.model,
        plate: vehicle.plate,
        checkType: row.type,
        checkerName,
        issueCount,
        occurredAt: new Date(row.updated_at || row.created_at || Date.now()).toISOString()
      }
    },
    { tx }
  );
}
function mapCheckSheetRow(row) {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    vehicle_id: row.vehicle_id,
    type: row.type,
    checkerId: row.checker_id ?? null,
    checker_id: row.checker_id ?? null,
    checkDate: row.check_date,
    check_date: row.check_date,
    fuelLevel: row.fuel_level,
    fuel_level: row.fuel_level,
    screen: row.screen,
    rearCamera: row.rear_camera,
    rear_camera: row.rear_camera,
    hipass: row.hipass,
    rearSensor: row.rear_sensor,
    rear_sensor: row.rear_sensor,
    dashcam: row.dashcam,
    interior: row.interior ?? {
      driverSeat: { condition: "" },
      passengerSeat: { condition: "" },
      rearSeat: { condition: "" }
    },
    exterior: row.exterior ?? {},
    exteriorPhotos: row.exterior_photos,
    exterior_photos: row.exterior_photos,
    inputDieuHoa: row.input_dieu_hoa,
    input_dieu_hoa: row.input_dieu_hoa,
    inputSuoiGhe: row.input_suoi_ghe,
    input_suoi_ghe: row.input_suoi_ghe,
    inputTireState: row.input_tire_state,
    input_tire_state: row.input_tire_state,
    inputTireInflated: row.input_tire_inflated,
    input_tire_inflated: row.input_tire_inflated,
    cabinAirFilter: row.cabin_air_filter,
    cabin_air_filter: row.cabin_air_filter,
    engineOilLevel: row.engine_oil_level,
    engine_oil_level: row.engine_oil_level,
    engineAirFilter: row.engine_air_filter,
    engine_air_filter: row.engine_air_filter,
    inputDenPhaCot: row.input_den_pha_cot,
    input_den_pha_cot: row.input_den_pha_cot,
    inputMotorGuongNutBam: row.input_motor_guong_nut_bam,
    input_motor_guong_nut_bam: row.input_motor_guong_nut_bam,
    inputCuaSo: row.input_cua_so,
    input_cua_so: row.input_cua_so,
    inputGheChinhDien: row.input_ghe_chinh_dien,
    input_ghe_chinh_dien: row.input_ghe_chinh_dien,
    outputTireInflated: row.output_tire_inflated,
    output_tire_inflated: row.output_tire_inflated,
    inputNotes: row.input_notes ?? void 0,
    input_notes: row.input_notes ?? void 0,
    outCheck: row.out_check,
    out_check: row.out_check,
    outNotes: row.out_notes ?? void 0,
    out_notes: row.out_notes ?? void 0,
    outTireState: row.out_tire_state,
    out_tire_state: row.out_tire_state,
    inputAcquySOH: row.input_acquy_soh != null ? Number(row.input_acquy_soh) : void 0,
    input_acquy_soh: row.input_acquy_soh != null ? Number(row.input_acquy_soh) : void 0,
    inputAcquySOC: row.input_acquy_soc != null ? Number(row.input_acquy_soc) : void 0,
    input_acquy_soc: row.input_acquy_soc != null ? Number(row.input_acquy_soc) : void 0,
    acquySOH: row.acquy_soh != null ? Number(row.acquy_soh) : void 0,
    acquy_soh: row.acquy_soh != null ? Number(row.acquy_soh) : void 0,
    acquySOC: row.acquy_soc != null ? Number(row.acquy_soc) : void 0,
    acquy_soc: row.acquy_soc != null ? Number(row.acquy_soc) : void 0,
    songNungResultStatus: row.song_nung_result_status,
    song_nung_result_status: row.song_nung_result_status,
    songNungLocation: row.song_nung_location ?? void 0,
    song_nung_location: row.song_nung_location ?? void 0,
    needsEngineWash: row.needs_engine_wash ?? void 0,
    needs_engine_wash: row.needs_engine_wash ?? void 0,
    engineWashStatus: row.engine_wash_status ?? void 0,
    engine_wash_status: row.engine_wash_status ?? void 0,
    engineWashLocation: row.engine_wash_location ?? void 0,
    engine_wash_location: row.engine_wash_location ?? void 0,
    needsWindowTint: row.needs_window_tint ?? void 0,
    needs_window_tint: row.needs_window_tint ?? void 0,
    undercarriageStatus: row.undercarriage_status,
    undercarriage_status: row.undercarriage_status,
    keyType: row.key_type,
    key_type: row.key_type,
    smartkeyStatus: row.smartkey_status,
    smartkey_status: row.smartkey_status,
    outKeyType: row.out_key_type,
    out_key_type: row.out_key_type,
    outSmartkeyStatus: row.out_smartkey_status,
    out_smartkey_status: row.out_smartkey_status,
    createdAt: row.created_at,
    created_at: row.created_at,
    updatedAt: row.updated_at,
    updated_at: row.updated_at
  };
}
async function getCheckSheets(req, res) {
  try {
    const { vehicleId, vehicle_id, type } = req.query;
    let sql = "SELECT * FROM check_sheets";
    const params = [];
    const conditions = [];
    const targetVehicleId = vehicleId || vehicle_id;
    if (targetVehicleId && typeof targetVehicleId === "string") {
      params.push(targetVehicleId);
      conditions.push(`vehicle_id = $${params.length}`);
    }
    if (type && typeof type === "string") {
      params.push(type);
      conditions.push(`type = $${params.length}`);
    }
    if (conditions.length > 0) {
      sql += " WHERE " + conditions.join(" AND ");
    }
    sql += " ORDER BY created_at DESC";
    const result = await query(sql, params);
    const data = result.rows.map(mapCheckSheetRow);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[CheckSheets Controller] getCheckSheets error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch phi\u1EBFu ki\u1EC3m tra"
    });
  }
}
async function getCheckSheetById(req, res) {
  try {
    const { id } = req.params;
    const result = await query("SELECT * FROM check_sheets WHERE id = $1", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y phi\u1EBFu ki\u1EC3m tra"
      });
    }
    const data = mapCheckSheetRow(result.rows[0]);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[CheckSheets Controller] getCheckSheetById error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\xECm phi\u1EBFu ki\u1EC3m tra"
    });
  }
}
async function createCheckSheet(req, res) {
  try {
    const body = req.body;
    if (!validPreparationFields(body)) return res.status(400).json({ ok: false, error: "validation_error", message: "L\u1EF1a ch\u1ECDn r\u1EEDa m\xE1y ho\u1EB7c d\xE1n k\xEDnh kh\xF4ng h\u1EE3p l\u1EC7" });
    const vehicleId = body.vehicleId ?? body.vehicle_id;
    const type = body.type;
    const checkDate = body.checkDate ?? body.check_date ?? (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const checkerId = body.checkerId ?? body.checker_id ?? req.user?.id ?? null;
    if (!vehicleId || !type) {
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: "vehicleId v\xE0 type l\xE0 b\u1EAFt bu\u1ED9c"
      });
    }
    if (body.id) {
      const existingById = await query("SELECT id FROM check_sheets WHERE id = $1", [body.id]);
      if (existingById.rows.length > 0) {
        req.params.id = body.id;
        return updateCheckSheet(req, res);
      }
    }
    const existingSameDay = await query(
      `SELECT id FROM check_sheets WHERE vehicle_id = $1 AND type = $2 AND check_date = $3 ORDER BY created_at DESC LIMIT 1`,
      [vehicleId, type, checkDate]
    );
    if (existingSameDay.rows.length > 0) {
      req.params.id = existingSameDay.rows[0].id;
      return updateCheckSheet(req, res);
    }
    const insertSql = `
      INSERT INTO check_sheets (
        ${body.id ? "id," : ""}
        vehicle_id, type, checker_id, check_date, fuel_level,
        screen, rear_camera, hipass, rear_sensor, dashcam,
        interior, exterior, exterior_photos,
        input_dieu_hoa, input_suoi_ghe, input_tire_state, input_tire_inflated,
        cabin_air_filter, engine_oil_level, engine_air_filter,
        input_den_pha_cot, input_motor_guong_nut_bam, input_cua_so, input_ghe_chinh_dien,
        output_tire_inflated, input_notes,
        out_check, out_notes, out_tire_state,
        input_acquy_soh, input_acquy_soc, acquy_soh, acquy_soc,
        song_nung_result_status, song_nung_location, needs_engine_wash, undercarriage_status,
        key_type, smartkey_status, out_key_type, out_smartkey_status,
        engine_wash_status, engine_wash_location, needs_window_tint,
        created_at, updated_at
      )
      VALUES (
        ${body.id ? `$${1},` : ""}
        $${body.id ? 2 : 1}, $${body.id ? 3 : 2}, $${body.id ? 4 : 3}, $${body.id ? 5 : 4}, $${body.id ? 6 : 5},
        $${body.id ? 7 : 6}, $${body.id ? 8 : 7}, $${body.id ? 9 : 8}, $${body.id ? 10 : 9}, $${body.id ? 11 : 10},
        $${body.id ? 12 : 11}, $${body.id ? 13 : 12}, $${body.id ? 14 : 13},
        $${body.id ? 15 : 14}, $${body.id ? 16 : 15}, $${body.id ? 17 : 16}, $${body.id ? 18 : 17},
        $${body.id ? 19 : 18}, $${body.id ? 20 : 19}, $${body.id ? 21 : 20},
        $${body.id ? 22 : 21}, $${body.id ? 23 : 22}, $${body.id ? 24 : 23}, $${body.id ? 25 : 24},
        $${body.id ? 26 : 25}, $${body.id ? 27 : 26},
        $${body.id ? 28 : 27}, $${body.id ? 29 : 28}, $${body.id ? 30 : 29},
        $${body.id ? 31 : 30}, $${body.id ? 32 : 31}, $${body.id ? 33 : 32}, $${body.id ? 34 : 33},
        $${body.id ? 35 : 34}, $${body.id ? 36 : 35}, $${body.id ? 37 : 36}, $${body.id ? 38 : 37},
        ${body.id ? 39 : 38}, ${body.id ? 40 : 39}, ${body.id ? 41 : 40}, ${body.id ? 42 : 41},
        ${body.id ? 43 : 42}, ${body.id ? 44 : 43}, ${body.id ? 45 : 44},
        now(), now()
      )
      RETURNING *
    `;
    const songNungResultVal = body.songNungResultStatus ?? body.song_nung_result_status ?? null;
    const rawSongNungLoc = body.songNungLocation ?? body.song_nung_location ?? null;
    const songNungLocationVal = songNungResultVal === "none" ? null : rawSongNungLoc;
    const values = [
      ...body.id ? [body.id] : [],
      vehicleId,
      type,
      checkerId,
      checkDate,
      body.fuelLevel ?? body.fuel_level ?? null,
      body.screen ?? null,
      body.rearCamera ?? body.rear_camera ?? null,
      body.hipass ?? null,
      body.rearSensor ?? body.rear_sensor ?? null,
      body.dashcam ?? null,
      body.interior ? JSON.stringify(body.interior) : JSON.stringify({}),
      body.exterior ? JSON.stringify(body.exterior) : JSON.stringify({}),
      body.exteriorPhotos ?? body.exterior_photos ? JSON.stringify(body.exteriorPhotos ?? body.exterior_photos) : null,
      body.inputDieuHoa ?? body.input_dieu_hoa ? JSON.stringify(body.inputDieuHoa ?? body.input_dieu_hoa) : null,
      body.inputSuoiGhe ?? body.input_suoi_ghe ? JSON.stringify(body.inputSuoiGhe ?? body.input_suoi_ghe) : null,
      body.inputTireState ?? body.input_tire_state ? JSON.stringify(body.inputTireState ?? body.input_tire_state) : null,
      body.inputTireInflated ?? body.input_tire_inflated ?? null,
      body.cabinAirFilter ?? body.cabin_air_filter ?? null,
      body.engineOilLevel ?? body.engine_oil_level ?? null,
      body.engineAirFilter ?? body.engine_air_filter ?? null,
      body.inputDenPhaCot ?? body.input_den_pha_cot ?? null,
      body.inputMotorGuongNutBam ?? body.input_motor_guong_nut_bam ?? null,
      body.inputCuaSo ?? body.input_cua_so ?? null,
      body.inputGheChinhDien ?? body.input_ghe_chinh_dien ?? null,
      body.outputTireInflated ?? body.output_tire_inflated ?? null,
      body.inputNotes ?? body.input_notes ?? null,
      body.outCheck ?? body.out_check ? JSON.stringify(body.outCheck ?? body.out_check) : null,
      body.outNotes ?? body.out_notes ?? null,
      body.outTireState ?? body.out_tire_state ? JSON.stringify(body.outTireState ?? body.out_tire_state) : null,
      body.inputAcquySOH ?? body.input_acquy_soh ?? null,
      body.inputAcquySOC ?? body.input_acquy_soc ?? null,
      body.acquySOH ?? body.acquy_soh ?? null,
      body.acquySOC ?? body.acquy_soc ?? null,
      songNungResultVal,
      songNungLocationVal,
      body.needsEngineWash ?? body.needs_engine_wash ?? null,
      body.undercarriageStatus ?? body.undercarriage_status ?? null,
      body.keyType ?? body.key_type ?? null,
      body.smartkeyStatus ?? body.smartkey_status ?? null,
      body.outKeyType ?? body.out_key_type ?? null,
      body.outSmartkeyStatus ?? body.out_smartkey_status ?? null,
      body.engineWashStatus ?? body.engine_wash_status ?? null,
      body.engineWashLocation ?? body.engine_wash_location ?? null,
      body.needsWindowTint ?? body.needs_window_tint ?? null
    ];
    const pool2 = getDatabasePool();
    const client = await pool2.connect();
    let createdRow;
    try {
      await client.query("BEGIN");
      const result = await client.query(insertSql, values);
      createdRow = await syncEngineWashTaskInTx(client, result.rows[0]);
      createdRow = await syncSongNungTaskInTx(client, createdRow);
      await syncWindowTintTaskInTx(client, createdRow);
      if (isCheckSheetRowComplete(createdRow)) {
        await enqueueCheckSheetCompletedInTx(client, createdRow, req.user?.name);
      }
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {
      });
      throw txErr;
    } finally {
      client.release();
    }
    const data = mapCheckSheetRow(createdRow);
    return res.status(201).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[CheckSheets Controller] createCheckSheet error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA1o phi\u1EBFu ki\u1EC3m tra"
    });
  }
}
async function updateCheckSheet(req, res) {
  try {
    const { id } = req.params;
    const patch = req.body;
    if (!validPreparationFields(patch)) return res.status(400).json({ ok: false, error: "validation_error", message: "L\u1EF1a ch\u1ECDn r\u1EEDa m\xE1y ho\u1EB7c d\xE1n k\xEDnh kh\xF4ng h\u1EE3p l\u1EC7" });
    const fields = [];
    const values = [];
    const fieldMap = {
      vehicleId: { col: "vehicle_id" },
      vehicle_id: { col: "vehicle_id" },
      type: { col: "type" },
      checkerId: { col: "checker_id" },
      checker_id: { col: "checker_id" },
      checkDate: { col: "check_date" },
      check_date: { col: "check_date" },
      fuelLevel: { col: "fuel_level" },
      fuel_level: { col: "fuel_level" },
      screen: { col: "screen" },
      rearCamera: { col: "rear_camera" },
      rear_camera: { col: "rear_camera" },
      hipass: { col: "hipass" },
      rearSensor: { col: "rear_sensor" },
      rear_sensor: { col: "rear_sensor" },
      dashcam: { col: "dashcam" },
      interior: { col: "interior", isJson: true },
      exterior: { col: "exterior", isJson: true },
      exteriorPhotos: { col: "exterior_photos", isJson: true },
      exterior_photos: { col: "exterior_photos", isJson: true },
      inputDieuHoa: { col: "input_dieu_hoa", isJson: true },
      input_dieu_hoa: { col: "input_dieu_hoa", isJson: true },
      inputSuoiGhe: { col: "input_suoi_ghe", isJson: true },
      input_suoi_ghe: { col: "input_suoi_ghe", isJson: true },
      inputTireState: { col: "input_tire_state", isJson: true },
      input_tire_state: { col: "input_tire_state", isJson: true },
      inputTireInflated: { col: "input_tire_inflated" },
      input_tire_inflated: { col: "input_tire_inflated" },
      cabinAirFilter: { col: "cabin_air_filter" },
      cabin_air_filter: { col: "cabin_air_filter" },
      engineOilLevel: { col: "engine_oil_level" },
      engine_oil_level: { col: "engine_oil_level" },
      engineAirFilter: { col: "engine_air_filter" },
      engine_air_filter: { col: "engine_air_filter" },
      inputDenPhaCot: { col: "input_den_pha_cot" },
      input_den_pha_cot: { col: "input_den_pha_cot" },
      inputMotorGuongNutBam: { col: "input_motor_guong_nut_bam" },
      input_motor_guong_nut_bam: { col: "input_motor_guong_nut_bam" },
      inputCuaSo: { col: "input_cua_so" },
      input_cua_so: { col: "input_cua_so" },
      inputGheChinhDien: { col: "input_ghe_chinh_dien" },
      input_ghe_chinh_dien: { col: "input_ghe_chinh_dien" },
      outputTireInflated: { col: "output_tire_inflated" },
      output_tire_inflated: { col: "output_tire_inflated" },
      inputNotes: { col: "input_notes" },
      input_notes: { col: "input_notes" },
      outCheck: { col: "out_check", isJson: true },
      out_check: { col: "out_check", isJson: true },
      outNotes: { col: "out_notes" },
      out_notes: { col: "out_notes" },
      outTireState: { col: "out_tire_state", isJson: true },
      out_tire_state: { col: "out_tire_state", isJson: true },
      inputAcquySOH: { col: "input_acquy_soh", isNum: true },
      input_acquy_soh: { col: "input_acquy_soh", isNum: true },
      inputAcquySOC: { col: "input_acquy_soc", isNum: true },
      input_acquy_soc: { col: "input_acquy_soc", isNum: true },
      acquySOH: { col: "acquy_soh", isNum: true },
      acquy_soh: { col: "acquy_soh", isNum: true },
      acquySOC: { col: "acquy_soc", isNum: true },
      acquy_soc: { col: "acquy_soc", isNum: true },
      songNungResultStatus: { col: "song_nung_result_status" },
      song_nung_result_status: { col: "song_nung_result_status" },
      songNungLocation: { col: "song_nung_location" },
      song_nung_location: { col: "song_nung_location" },
      needsEngineWash: { col: "needs_engine_wash" },
      needs_engine_wash: { col: "needs_engine_wash" },
      engineWashStatus: { col: "engine_wash_status" },
      engine_wash_status: { col: "engine_wash_status" },
      engineWashLocation: { col: "engine_wash_location" },
      engine_wash_location: { col: "engine_wash_location" },
      needsWindowTint: { col: "needs_window_tint" },
      needs_window_tint: { col: "needs_window_tint" },
      undercarriageStatus: { col: "undercarriage_status" },
      undercarriage_status: { col: "undercarriage_status" },
      keyType: { col: "key_type" },
      key_type: { col: "key_type" },
      smartkeyStatus: { col: "smartkey_status" },
      smartkey_status: { col: "smartkey_status" },
      outKeyType: { col: "out_key_type" },
      out_key_type: { col: "out_key_type" },
      outSmartkeyStatus: { col: "out_smartkey_status" },
      out_smartkey_status: { col: "out_smartkey_status" }
    };
    for (const [key, mapping] of Object.entries(fieldMap)) {
      if (patch[key] !== void 0) {
        if (!fields.some((f) => f.startsWith(`${mapping.col} =`))) {
          let val = patch[key];
          if (mapping.isJson) {
            val = val != null ? JSON.stringify(val) : null;
          } else if (mapping.isNum) {
            val = val != null ? Number(val) : null;
          }
          values.push(val);
          fields.push(`${mapping.col} = $${values.length}`);
        }
      }
    }
    const incomingSongNungStatus = patch.songNungResultStatus ?? patch.song_nung_result_status;
    if (incomingSongNungStatus === "none") {
      const locIdx = fields.findIndex((f) => f.startsWith("song_nung_location ="));
      if (locIdx >= 0) {
        values[locIdx] = null;
      } else {
        values.push(null);
        fields.push(`song_nung_location = $${values.length}`);
      }
    }
    if (fields.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Kh\xF4ng c\xF3 d\u1EEF li\u1EC7u c\u1EADp nh\u1EADt"
      });
    }
    fields.push("updated_at = now()");
    values.push(id);
    const updateSql = `
      UPDATE check_sheets
      SET ${fields.join(", ")}
      WHERE id = $${values.length}
      RETURNING *
    `;
    const pool2 = getDatabasePool();
    const client = await pool2.connect();
    let updatedRow;
    try {
      await client.query("BEGIN");
      const beforeRes = await client.query("SELECT * FROM public.check_sheets WHERE id = $1 FOR UPDATE", [id]);
      if (beforeRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({
          ok: false,
          error: "not_found",
          message: "Kh\xF4ng t\xECm th\u1EA5y phi\u1EBFu ki\u1EC3m tra \u0111\u1EC3 c\u1EADp nh\u1EADt"
        });
      }
      const beforeRow = beforeRes.rows[0];
      const result = await client.query(updateSql, values);
      updatedRow = await syncEngineWashTaskInTx(client, result.rows[0]);
      updatedRow = await syncSongNungTaskInTx(client, updatedRow);
      await syncWindowTintTaskInTx(client, updatedRow);
      const wasComplete = isCheckSheetRowComplete(beforeRow);
      const nowComplete = isCheckSheetRowComplete(updatedRow);
      if (!wasComplete && nowComplete) {
        await enqueueCheckSheetCompletedInTx(client, updatedRow, req.user?.name);
      }
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {
      });
      throw txErr;
    } finally {
      client.release();
    }
    const data = mapCheckSheetRow(updatedRow);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[CheckSheets Controller] updateCheckSheet error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt phi\u1EBFu ki\u1EC3m tra"
    });
  }
}
async function deleteCheckSheet(req, res) {
  try {
    const { id } = req.params;
    const deleteRes = await query("DELETE FROM check_sheets WHERE id = $1 RETURNING id", [id]);
    if (deleteRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y phi\u1EBFu ki\u1EC3m tra \u0111\u1EC3 x\xF3a"
      });
    }
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 x\xF3a phi\u1EBFu ki\u1EC3m tra th\xE0nh c\xF4ng"
    });
  } catch (err) {
    console.error("[CheckSheets Controller] deleteCheckSheet error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a phi\u1EBFu ki\u1EC3m tra"
    });
  }
}
async function getCheckSheetPhotos(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT id, vehicle_id, type, exterior_photos FROM check_sheets WHERE id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y phi\u1EBFu ki\u1EC3m tra"
      });
    }
    const sheet = result.rows[0];
    const rawPhotos = sheet.exterior_photos || {};
    const enrichedPhotos = {};
    for (const [spotKey, keyList] of Object.entries(rawPhotos)) {
      if (Array.isArray(keyList)) {
        enrichedPhotos[spotKey] = await Promise.all(
          keyList.map(async (key) => {
            let downloadUrl = key;
            if (isR2Configured()) {
              try {
                const presigned = await generatePresignedDownloadUrl("photos", key);
                downloadUrl = presigned.url;
              } catch {
              }
            }
            return { key, downloadUrl };
          })
        );
      } else {
        enrichedPhotos[spotKey] = [];
      }
    }
    return res.status(200).json({
      ok: true,
      data: {
        checksheetId: sheet.id,
        vehicleId: sheet.vehicle_id,
        type: sheet.type,
        photos: enrichedPhotos
      }
    });
  } catch (err) {
    console.error("[CheckSheets Controller] getCheckSheetPhotos error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch \u1EA3nh phi\u1EBFu ki\u1EC3m tra"
    });
  }
}
async function addCheckSheetPhoto(req, res) {
  try {
    const { id } = req.params;
    const { spotKey = "general", key } = req.body;
    if (!key) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Thi\u1EBFu key c\u1EE7a \u1EA3nh checksheet"
      });
    }
    const csCheck = await query("SELECT id, exterior_photos FROM check_sheets WHERE id = $1", [id]);
    if (csCheck.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y phi\u1EBFu ki\u1EC3m tra"
      });
    }
    const photos = csCheck.rows[0].exterior_photos || {};
    const list = Array.isArray(photos[spotKey]) ? photos[spotKey] : [];
    if (!list.includes(key)) {
      list.push(key);
    }
    photos[spotKey] = list;
    await query(
      `UPDATE check_sheets SET exterior_photos = $1, updated_at = now() WHERE id = $2`,
      [JSON.stringify(photos), id]
    );
    let downloadUrl = key;
    if (isR2Configured()) {
      try {
        const presigned = await generatePresignedDownloadUrl("photos", key);
        downloadUrl = presigned.url;
      } catch {
      }
    }
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 th\xEAm \u1EA3nh v\xE0o phi\u1EBFu ki\u1EC3m tra th\xE0nh c\xF4ng",
      data: {
        checksheetId: id,
        spotKey,
        key,
        downloadUrl,
        photos
      }
    });
  } catch (err) {
    console.error("[CheckSheets Controller] addCheckSheetPhoto error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 th\xEAm \u1EA3nh v\xE0o phi\u1EBFu ki\u1EC3m tra"
    });
  }
}
async function deleteCheckSheetPhoto(req, res) {
  try {
    const { id } = req.params;
    const { spotKey = "general", key } = req.body;
    if (!key) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Thi\u1EBFu key c\u1EE7a \u1EA3nh checksheet c\u1EA7n x\xF3a"
      });
    }
    const csCheck = await query("SELECT id, exterior_photos FROM check_sheets WHERE id = $1", [id]);
    if (csCheck.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y phi\u1EBFu ki\u1EC3m tra"
      });
    }
    const photos = csCheck.rows[0].exterior_photos || {};
    if (Array.isArray(photos[spotKey])) {
      photos[spotKey] = photos[spotKey].filter((k) => k !== key);
    }
    await query(
      `UPDATE check_sheets SET exterior_photos = $1, updated_at = now() WHERE id = $2`,
      [JSON.stringify(photos), id]
    );
    if (isR2Configured()) {
      try {
        await deleteObject("photos", key);
      } catch (r2Err) {
        console.warn(`[CheckSheets] Warning: could not delete ${key} from R2:`, r2Err.message);
      }
    }
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 x\xF3a \u1EA3nh checksheet th\xE0nh c\xF4ng",
      data: {
        checksheetId: id,
        spotKey,
        key,
        photos
      }
    });
  } catch (err) {
    console.error("[CheckSheets Controller] deleteCheckSheetPhoto error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a \u1EA3nh checksheet"
    });
  }
}

// gara-bot-server/src/routes/checksheets.routes.ts
var router6 = Router6();
router6.get("/:id/photos", authenticateJwt, requireStaffOrAdmin, getCheckSheetPhotos);
router6.post("/:id/photos", authenticateJwt, requireStaffOrAdmin, addCheckSheetPhoto);
router6.delete("/:id/photos", authenticateJwt, requireStaffOrAdmin, deleteCheckSheetPhoto);
router6.get("/", authenticateJwt, requireStaffOrAdmin, getCheckSheets);
router6.get("/:id", authenticateJwt, requireStaffOrAdmin, getCheckSheetById);
router6.post("/", authenticateJwt, requireStaffOrAdmin, createCheckSheet);
router6.put("/:id", authenticateJwt, requireStaffOrAdmin, updateCheckSheet);
router6.patch("/:id", authenticateJwt, requireStaffOrAdmin, updateCheckSheet);
router6.delete("/:id", authenticateJwt, requireStaffOrAdmin, deleteCheckSheet);
var checksheets_routes_default = router6;

// gara-bot-server/src/routes/tasks.routes.ts
import { Router as Router7 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/tasks.controller.ts
function mapTaskRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? void 0,
    checklist: Array.isArray(row.checklist) ? row.checklist : [],
    priority: row.priority || "low",
    status: row.status || "todo",
    assigneeId: row.assignee_id ?? null,
    assignee_id: row.assignee_id ?? null,
    vehicleId: row.vehicle_id ?? null,
    vehicle_id: row.vehicle_id ?? null,
    dueDate: row.due_date ?? null,
    due_date: row.due_date ?? null,
    dueTime: row.due_time ?? null,
    due_time: row.due_time ?? null,
    ruleId: row.rule_id ?? null,
    rule_id: row.rule_id ?? null,
    source: row.source ?? null,
    deferred: Boolean(row.deferred ?? false),
    soldHandled: Boolean(row.sold_handled ?? false),
    sold_handled: Boolean(row.sold_handled ?? false),
    vehicleModelSnapshot: row.vehicle_model_snapshot ?? null,
    vehicle_model_snapshot: row.vehicle_model_snapshot ?? null,
    vehiclePlateSnapshot: row.vehicle_plate_snapshot ?? null,
    vehicle_plate_snapshot: row.vehicle_plate_snapshot ?? null,
    createdAt: row.created_at,
    created_at: row.created_at
  };
}
function mapActivityRow(row) {
  return {
    id: row.id,
    taskId: row.task_id,
    task_id: row.task_id,
    action: row.action,
    employeeId: row.user_id ?? null,
    user_id: row.user_id ?? null,
    createdAt: row.created_at,
    created_at: row.created_at
  };
}
async function getTasks(req, res) {
  try {
    const { status, priority, assigneeId, assignee_id, vehicleId, vehicle_id } = req.query;
    let sql = "SELECT * FROM tasks";
    const params = [];
    const conditions = [];
    if (status && typeof status === "string") {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (priority && typeof priority === "string") {
      params.push(priority);
      conditions.push(`priority = $${params.length}`);
    }
    const targetAssignee = assigneeId || assignee_id;
    if (targetAssignee && typeof targetAssignee === "string") {
      params.push(targetAssignee);
      conditions.push(`assignee_id = $${params.length}`);
    }
    const targetVehicle = vehicleId || vehicle_id;
    if (targetVehicle && typeof targetVehicle === "string") {
      params.push(targetVehicle);
      conditions.push(`vehicle_id = $${params.length}`);
    }
    if (conditions.length > 0) {
      sql += " WHERE " + conditions.join(" AND ");
    }
    sql += " ORDER BY created_at DESC";
    const result = await query(sql, params);
    const data = result.rows.map(mapTaskRow);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Tasks Controller] getTasks error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch nhi\u1EC7m v\u1EE5"
    });
  }
}
async function getTaskById(req, res) {
  try {
    const { id } = req.params;
    const result = await query("SELECT * FROM tasks WHERE id = $1", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y nhi\u1EC7m v\u1EE5"
      });
    }
    const data = mapTaskRow(result.rows[0]);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Tasks Controller] getTaskById error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "L\u1ED7i khi t\xECm nhi\u1EC7m v\u1EE5"
    });
  }
}
async function createTask(req, res) {
  try {
    const body = req.body;
    const {
      title,
      description,
      checklist = [],
      priority = "low",
      status = "todo",
      assigneeId,
      assignee_id,
      vehicleId,
      vehicle_id,
      dueDate,
      due_date,
      dueTime,
      due_time,
      ruleId,
      rule_id,
      source,
      deferred = false,
      soldHandled,
      sold_handled = false,
      vehicleModelSnapshot,
      vehicle_model_snapshot,
      vehiclePlateSnapshot,
      vehicle_plate_snapshot
    } = body;
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: "Ti\xEAu \u0111\u1EC1 nhi\u1EC7m v\u1EE5 l\xE0 b\u1EAFt bu\u1ED9c"
      });
    }
    const targetVehicleId = vehicleId ?? vehicle_id ?? null;
    const targetRuleId = ruleId ?? rule_id ?? null;
    const targetAssigneeId = assigneeId ?? assignee_id ?? null;
    const targetDueDate = dueDate ?? due_date ?? null;
    const targetDueTime = dueTime ?? due_time ?? null;
    const targetSoldHandled = soldHandled ?? sold_handled ?? false;
    const targetModelSnap = vehicleModelSnapshot ?? vehicle_model_snapshot ?? null;
    const targetPlateSnap = vehiclePlateSnapshot ?? vehicle_plate_snapshot ?? null;
    if (targetVehicleId && targetRuleId) {
      const existingTask = await query(
        `SELECT * FROM tasks
         WHERE vehicle_id = $1 AND rule_id = $2
           AND ($2 = $3 OR status != 'done')
         ORDER BY created_at DESC
         LIMIT 1`,
        [targetVehicleId, targetRuleId, ENGINE_WASH_RULE_ID]
      );
      if (existingTask.rows.length > 0) {
        return res.status(200).json({
          ok: true,
          data: mapTaskRow(existingTask.rows[0]),
          deduplicated: true
        });
      }
    }
    const insertSql = `
      INSERT INTO tasks (
        title, description, checklist, priority, status,
        assignee_id, vehicle_id, due_date, due_time,
        rule_id, source, deferred, sold_handled,
        vehicle_model_snapshot, vehicle_plate_snapshot,
        created_at
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9,
        $10, $11, $12, $13,
        $14, $15,
        now()
      )
      RETURNING *
    `;
    const values = [
      title.trim(),
      description ?? null,
      JSON.stringify(Array.isArray(checklist) ? checklist : []),
      priority || "low",
      status || "todo",
      targetAssigneeId,
      targetVehicleId,
      targetDueDate,
      targetDueTime,
      targetRuleId,
      source ?? null,
      Boolean(deferred),
      Boolean(targetSoldHandled),
      targetModelSnap,
      targetPlateSnap
    ];
    const result = await query(insertSql, values);
    const created = result.rows[0];
    const userId = req.user?.id ?? targetAssigneeId;
    await query(
      `INSERT INTO task_activity_logs (task_id, user_id, action, created_at) VALUES ($1, $2, $3, now())`,
      [created.id, userId, "T\u1EA1o nhi\u1EC7m v\u1EE5"]
    ).catch((e) => console.error("[Tasks Controller] Activity log error:", e.message));
    const data = mapTaskRow(created);
    return res.status(201).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Tasks Controller] createTask error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA1o nhi\u1EC7m v\u1EE5"
    });
  }
}
async function updateTask(req, res) {
  try {
    const { id } = req.params;
    const patch = req.body;
    const currentRes = await query("SELECT * FROM tasks WHERE id = $1", [id]);
    if (currentRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y nhi\u1EC7m v\u1EE5 \u0111\u1EC3 c\u1EADp nh\u1EADt"
      });
    }
    const current = currentRes.rows[0];
    const fields = [];
    const values = [];
    const fieldMap = {
      title: { col: "title" },
      description: { col: "description" },
      checklist: { col: "checklist", isJson: true },
      priority: { col: "priority" },
      status: { col: "status" },
      assigneeId: { col: "assignee_id" },
      assignee_id: { col: "assignee_id" },
      vehicleId: { col: "vehicle_id" },
      vehicle_id: { col: "vehicle_id" },
      dueDate: { col: "due_date" },
      due_date: { col: "due_date" },
      dueTime: { col: "due_time" },
      due_time: { col: "due_time" },
      ruleId: { col: "rule_id" },
      rule_id: { col: "rule_id" },
      source: { col: "source" },
      deferred: { col: "deferred", isBool: true },
      soldHandled: { col: "sold_handled", isBool: true },
      sold_handled: { col: "sold_handled", isBool: true },
      vehicleModelSnapshot: { col: "vehicle_model_snapshot" },
      vehicle_model_snapshot: { col: "vehicle_model_snapshot" },
      vehiclePlateSnapshot: { col: "vehicle_plate_snapshot" },
      vehicle_plate_snapshot: { col: "vehicle_plate_snapshot" }
    };
    for (const [key, mapping] of Object.entries(fieldMap)) {
      if (patch[key] !== void 0) {
        if (!fields.some((f) => f.startsWith(`${mapping.col} =`))) {
          let val = patch[key];
          if (mapping.isJson) {
            val = JSON.stringify(val ?? []);
          } else if (mapping.isBool) {
            val = Boolean(val);
          }
          values.push(val);
          fields.push(`${mapping.col} = $${values.length}`);
        }
      }
    }
    if (fields.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Kh\xF4ng c\xF3 d\u1EEF li\u1EC7u c\u1EADp nh\u1EADt"
      });
    }
    values.push(id);
    const updateSql = `
      UPDATE tasks
      SET ${fields.join(", ")}
      WHERE id = $${values.length}
      RETURNING *
    `;
    let updated;
    if ([ENGINE_WASH_RULE_ID, WINDOW_TINT_RULE_ID].includes(current.rule_id)) {
      const client = await getDatabasePool().connect();
      try {
        await client.query("BEGIN");
        await client.query(
          `SELECT id FROM public.check_sheets WHERE vehicle_id = $1 AND type = 'in' ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
          [current.vehicle_id]
        );
        const locked = await client.query("SELECT * FROM public.tasks WHERE id = $1 FOR UPDATE", [id]);
        if (!locked.rows[0]) throw new Error("Nhi\u1EC7m v\u1EE5 \u0111\xE3 \u0111\u01B0\u1EE3c thay \u0111\u1ED5i ho\u1EB7c h\u1EE7y");
        const result = await client.query(updateSql, values);
        updated = result.rows[0];
        await syncPreparationTaskStatus(client, updated, locked.rows[0].status);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {
        });
        throw error;
      } finally {
        client.release();
      }
    } else {
      const result = await query(updateSql, values);
      updated = result.rows[0];
    }
    if (updated.rule_id === SONG_NUNG_DRAFT_RULE_ID && updated.vehicle_id && updated.status !== current.status) {
      if (updated.status === "done") {
        await query(
          `UPDATE check_sheets
           SET song_nung_result_status = 'printed', updated_at = now()
           WHERE vehicle_id = $1
             AND type = 'in'
             AND song_nung_result_status = 'draft'`,
          [updated.vehicle_id]
        );
      } else if (current.status === "done") {
        const inferredLoc = inferSongNungLocationFromTitle(updated.title);
        await query(
          `UPDATE check_sheets
           SET song_nung_result_status = 'draft',
               song_nung_location = COALESCE(song_nung_location, $2),
               updated_at = now()
           WHERE vehicle_id = $1
             AND type = 'in'
             AND song_nung_result_status = 'printed'`,
          [updated.vehicle_id, inferredLoc]
        );
      }
    }
    if (patch.status && patch.status !== current.status) {
      const statusLabels = {
        todo: "Ch\u01B0a b\u1EAFt \u0111\u1EA7u",
        doing: "\u0110ang th\u1EF1c hi\u1EC7n",
        done: "Ho\xE0n th\xE0nh"
      };
      const label = statusLabels[patch.status] || patch.status;
      const userId = req.user?.id ?? updated.assignee_id ?? null;
      await query(
        `INSERT INTO task_activity_logs (task_id, user_id, action, created_at) VALUES ($1, $2, $3, now())`,
        [id, userId, `\u0110\u1ED5i tr\u1EA1ng th\xE1i: ${label}`]
      ).catch((e) => console.error("[Tasks Controller] Activity log error:", e.message));
    }
    const data = mapTaskRow(updated);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Tasks Controller] updateTask error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt nhi\u1EC7m v\u1EE5"
    });
  }
}
async function deleteTask(req, res) {
  try {
    const { id } = req.params;
    const deleteRes = await query("DELETE FROM tasks WHERE id = $1 RETURNING id, title", [id]);
    if (deleteRes.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y nhi\u1EC7m v\u1EE5 \u0111\u1EC3 x\xF3a"
      });
    }
    return res.status(200).json({
      ok: true,
      message: `\u0110\xE3 x\xF3a nhi\u1EC7m v\u1EE5 "${deleteRes.rows[0].title}" th\xE0nh c\xF4ng`
    });
  } catch (err) {
    console.error("[Tasks Controller] deleteTask error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a nhi\u1EC7m v\u1EE5"
    });
  }
}
async function getTaskActivity(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT * FROM task_activity_logs WHERE task_id = $1 ORDER BY created_at DESC`,
      [id]
    );
    const data = result.rows.map(mapActivityRow);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Tasks Controller] getTaskActivity error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i l\u1ECBch s\u1EED ho\u1EA1t \u0111\u1ED9ng nhi\u1EC7m v\u1EE5"
    });
  }
}
async function getAllTaskActivity(req, res) {
  try {
    const result = await query(`SELECT * FROM task_activity_logs ORDER BY created_at DESC LIMIT 500`);
    const data = result.rows.map(mapActivityRow);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Tasks Controller] getAllTaskActivity error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i to\xE0n b\u1ED9 l\u1ECBch s\u1EED ho\u1EA1t \u0111\u1ED9ng"
    });
  }
}
async function addTaskActivity(req, res) {
  try {
    const { id } = req.params;
    const { action, employeeId, employee_id } = req.body;
    if (!action) {
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: "T\xEAn ho\u1EA1t \u0111\u1ED9ng (action) l\xE0 b\u1EAFt bu\u1ED9c"
      });
    }
    const userId = employeeId ?? employee_id ?? req.user?.id ?? null;
    const result = await query(
      `INSERT INTO task_activity_logs (task_id, user_id, action, created_at)
       VALUES ($1, $2, $3, now())
       RETURNING *`,
      [id, userId, action]
    );
    const data = mapActivityRow(result.rows[0]);
    return res.status(201).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Tasks Controller] addTaskActivity error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 th\xEAm l\u1ECBch s\u1EED ho\u1EA1t \u0111\u1ED9ng"
    });
  }
}

// gara-bot-server/src/routes/tasks.routes.ts
var router7 = Router7();
router7.get("/", authenticateJwt, requireStaffOrAdmin, getTasks);
router7.get("/activity/all", authenticateJwt, requireStaffOrAdmin, getAllTaskActivity);
router7.get("/:id", authenticateJwt, requireStaffOrAdmin, getTaskById);
router7.get("/:id/activity", authenticateJwt, requireStaffOrAdmin, getTaskActivity);
router7.post("/", authenticateJwt, requireStaffOrAdmin, createTask);
router7.put("/:id", authenticateJwt, requireStaffOrAdmin, updateTask);
router7.patch("/:id", authenticateJwt, requireStaffOrAdmin, updateTask);
router7.delete("/:id", authenticateJwt, requireStaffOrAdmin, deleteTask);
router7.post("/:id/activity", authenticateJwt, requireStaffOrAdmin, addTaskActivity);
var tasks_routes_default = router7;

// gara-bot-server/src/routes/employees.routes.ts
import { Router as Router8 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/employees.controller.ts
function mapEmployeeRow(row) {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone ?? void 0,
    email: row.email ?? void 0,
    avatar: row.avatar ?? void 0,
    role: row.role,
    isAdmin: Boolean(row.is_admin || row.role === "admin"),
    is_admin: Boolean(row.is_admin || row.role === "admin"),
    status: row.status,
    disabled: Boolean(row.disabled),
    passkeyEnabled: Boolean(row.passkey_enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
async function getEmployees(req, res) {
  try {
    const result = await query(`
      SELECT id, name, phone, email, avatar, role, is_admin, status, disabled, passkey_enabled, created_at, updated_at
      FROM users
      ORDER BY name ASC
    `);
    const data = result.rows.map(mapEmployeeRow);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Employees Controller] getEmployees error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch nh\xE2n vi\xEAn"
    });
  }
}
async function getEmployeeById(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT id, name, phone, email, avatar, role, is_admin, status, disabled, passkey_enabled, created_at, updated_at
       FROM users
       WHERE id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y nh\xE2n vi\xEAn"
      });
    }
    const data = mapEmployeeRow(result.rows[0]);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Employees Controller] getEmployeeById error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\xECm th\xF4ng tin nh\xE2n vi\xEAn"
    });
  }
}
async function updateEmployee(req, res) {
  try {
    const { id } = req.params;
    const patch = req.body;
    const isSensitiveChange = patch.role !== void 0 || patch.status !== void 0 || patch.disabled !== void 0;
    if (isSensitiveChange && req.user?.role !== "admin") {
      return res.status(403).json({
        ok: false,
        error: "forbidden",
        message: "Ch\u1EC9 Qu\u1EA3n tr\u1ECB vi\xEAn m\u1EDBi c\xF3 quy\u1EC1n thay \u0111\u1ED5i tr\u1EA1ng th\xE1i ho\u1EB7c vai tr\xF2 t\xE0i kho\u1EA3n."
      });
    }
    if (req.user?.role !== "admin" && req.user?.id !== id) {
      return res.status(403).json({
        ok: false,
        error: "forbidden",
        message: "B\u1EA1n ch\u1EC9 c\xF3 quy\u1EC1n c\u1EADp nh\u1EADt th\xF4ng tin t\xE0i kho\u1EA3n c\u1EE7a ch\xEDnh m\xECnh."
      });
    }
    const existing = await query("SELECT id, name, email, role, status, disabled FROM users WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y ng\u01B0\u1EDDi d\xF9ng \u0111\u1EC3 c\u1EADp nh\u1EADt"
      });
    }
    const oldUser = existing.rows[0];
    const fields = [];
    const values = [];
    if (patch.name !== void 0) {
      values.push(patch.name.trim());
      fields.push(`name = $${values.length}`);
    }
    if (patch.phone !== void 0) {
      values.push(patch.phone ? patch.phone.trim() : null);
      fields.push(`phone = $${values.length}`);
    }
    if (patch.disabled !== void 0) {
      values.push(Boolean(patch.disabled));
      fields.push(`disabled = $${values.length}`);
    }
    if (patch.role !== void 0) {
      values.push(patch.role);
      fields.push(`role = $${values.length}`);
      values.push(patch.role === "admin");
      fields.push(`is_admin = $${values.length}`);
    }
    if (patch.status !== void 0) {
      values.push(patch.status);
      fields.push(`status = $${values.length}`);
    }
    if (fields.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Kh\xF4ng c\xF3 d\u1EEF li\u1EC7u c\u1EADp nh\u1EADt"
      });
    }
    fields.push("updated_at = now()");
    values.push(id);
    const result = await query(
      `UPDATE users SET ${fields.join(", ")} WHERE id = $${values.length}
       RETURNING id, name, phone, email, avatar, role, is_admin, status, disabled, passkey_enabled, created_at, updated_at`,
      values
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y nh\xE2n vi\xEAn \u0111\u1EC3 c\u1EADp nh\u1EADt"
      });
    }
    const data = mapEmployeeRow(result.rows[0]);
    if (patch.status !== void 0 && patch.status !== oldUser.status) {
      if (patch.status === "approved") {
        await logActivity({
          userId: req.user?.id,
          action: "approve",
          entityType: "user",
          entityId: id,
          description: `Admin ${req.user?.name || ""} \u0111\xE3 ph\xEA duy\u1EC7t t\xE0i kho\u1EA3n ${data.name} (${data.email})`,
          ipAddress: req.ip,
          userAgent: req.headers["user-agent"]
        });
      } else if (patch.status === "rejected") {
        await logActivity({
          userId: req.user?.id,
          action: "reject",
          entityType: "user",
          entityId: id,
          description: `Admin ${req.user?.name || ""} \u0111\xE3 t\u1EEB ch\u1ED1i t\xE0i kho\u1EA3n ${data.name} (${data.email})`,
          ipAddress: req.ip,
          userAgent: req.headers["user-agent"]
        });
      }
    } else if (patch.disabled !== void 0 && patch.disabled !== oldUser.disabled) {
      await logActivity({
        userId: req.user?.id,
        action: patch.disabled ? "disable" : "enable",
        entityType: "user",
        entityId: id,
        description: `Admin ${req.user?.name || ""} \u0111\xE3 ${patch.disabled ? "v\xF4 hi\u1EC7u h\xF3a" : "k\xEDch ho\u1EA1t l\u1EA1i"} t\xE0i kho\u1EA3n ${data.name}`,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"]
      });
    } else {
      await logActivity({
        userId: req.user?.id,
        action: "update",
        entityType: "user",
        entityId: id,
        description: `C\u1EADp nh\u1EADt th\xF4ng tin t\xE0i kho\u1EA3n ${data.name}`,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"]
      });
    }
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Employees Controller] updateEmployee error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt th\xF4ng tin nh\xE2n vi\xEAn"
    });
  }
}
async function approveEmployee(req, res) {
  try {
    const { id } = req.params;
    const existing = await query("SELECT id, name, email, status FROM users WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y t\xE0i kho\u1EA3n \u0111\u1EC3 ph\xEA duy\u1EC7t"
      });
    }
    const targetUser = existing.rows[0];
    const result = await query(
      `UPDATE users
       SET status = 'approved'::user_status, disabled = false, updated_at = now()
       WHERE id = $1
       RETURNING id, name, phone, email, avatar, role, is_admin, status, disabled, passkey_enabled, created_at, updated_at`,
      [id]
    );
    const data = mapEmployeeRow(result.rows[0]);
    await logActivity({
      userId: req.user?.id,
      action: "approve",
      entityType: "user",
      entityId: id,
      description: `Admin ${req.user?.name || ""} \u0111\xE3 ph\xEA duy\u1EC7t t\xE0i kho\u1EA3n ${targetUser.name} (${targetUser.email})`,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"]
    });
    return res.status(200).json({
      ok: true,
      message: `\u0110\xE3 ph\xEA duy\u1EC7t t\xE0i kho\u1EA3n "${targetUser.name}" th\xE0nh c\xF4ng`,
      data
    });
  } catch (err) {
    console.error("[Employees Controller] approveEmployee error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 ph\xEA duy\u1EC7t t\xE0i kho\u1EA3n"
    });
  }
}
async function rejectEmployee(req, res) {
  try {
    const { id } = req.params;
    const existing = await query("SELECT id, name, email, status FROM users WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y t\xE0i kho\u1EA3n \u0111\u1EC3 t\u1EEB ch\u1ED1i"
      });
    }
    const targetUser = existing.rows[0];
    const result = await query(
      `UPDATE users
       SET status = 'rejected'::user_status, updated_at = now()
       WHERE id = $1
       RETURNING id, name, phone, email, avatar, role, is_admin, status, disabled, passkey_enabled, created_at, updated_at`,
      [id]
    );
    const data = mapEmployeeRow(result.rows[0]);
    await logActivity({
      userId: req.user?.id,
      action: "reject",
      entityType: "user",
      entityId: id,
      description: `Admin ${req.user?.name || ""} \u0111\xE3 t\u1EEB ch\u1ED1i t\xE0i kho\u1EA3n ${targetUser.name} (${targetUser.email})`,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"]
    });
    return res.status(200).json({
      ok: true,
      message: `\u0110\xE3 t\u1EEB ch\u1ED1i t\xE0i kho\u1EA3n "${targetUser.name}"`,
      data
    });
  } catch (err) {
    console.error("[Employees Controller] rejectEmployee error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EEB ch\u1ED1i t\xE0i kho\u1EA3n"
    });
  }
}
async function deleteEmployee(req, res) {
  try {
    const { id } = req.params;
    const userResult = await query("SELECT id, role, is_admin FROM users WHERE id = $1", [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y nh\xE2n vi\xEAn"
      });
    }
    await query("DELETE FROM users WHERE id = $1", [id]);
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 x\xF3a nh\xE2n vi\xEAn th\xE0nh c\xF4ng"
    });
  } catch (err) {
    console.error("[Employees Controller] deleteEmployee error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a nh\xE2n vi\xEAn"
    });
  }
}

// gara-bot-server/src/routes/employees.routes.ts
var router8 = Router8();
router8.get("/", authenticateJwt, requireStaffOrAdmin, getEmployees);
router8.get("/:id", authenticateJwt, requireStaffOrAdmin, getEmployeeById);
router8.put("/:id", authenticateJwt, requireStaffOrAdmin, updateEmployee);
router8.delete("/:id", authenticateJwt, requireAdmin, deleteEmployee);
router8.post("/:id/approve", authenticateJwt, requireAdmin, approveEmployee);
router8.post("/:id/reject", authenticateJwt, requireAdmin, rejectEmployee);
var employees_routes_default = router8;

// gara-bot-server/src/routes/move-logs.routes.ts
import { Router as Router9 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/move-logs.controller.ts
function mapMoveLogRow(row) {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    vehicle_id: row.vehicle_id,
    fromPositionId: row.from_position_id ?? null,
    from_position_id: row.from_position_id ?? null,
    toPositionId: row.to_position_id,
    to_position_id: row.to_position_id,
    employeeId: row.user_id ?? null,
    user_id: row.user_id ?? null,
    createdAt: row.created_at,
    created_at: row.created_at
  };
}
async function getMoveLogs(req, res) {
  try {
    const { vehicleId, vehicle_id } = req.query;
    const targetVehicle = vehicleId || vehicle_id;
    let sql = "SELECT * FROM move_logs";
    const params = [];
    if (targetVehicle && typeof targetVehicle === "string") {
      params.push(targetVehicle);
      sql += " WHERE vehicle_id = $1 ORDER BY created_at ASC";
    } else {
      sql += " ORDER BY created_at DESC";
    }
    const result = await query(sql, params);
    const data = result.rows.map(mapMoveLogRow);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[MoveLogs Controller] getMoveLogs error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i l\u1ECBch s\u1EED di chuy\u1EC3n xe"
    });
  }
}
async function createMoveLog(req, res) {
  try {
    const { vehicleId, vehicle_id, fromPositionId, from_position_id, toPositionId, to_position_id, employeeId, user_id } = req.body;
    const targetVehicle = vehicleId ?? vehicle_id;
    const targetFrom = fromPositionId ?? from_position_id ?? null;
    const targetTo = toPositionId ?? to_position_id;
    const targetUser = employeeId ?? user_id ?? req.user?.id ?? null;
    if (!targetVehicle || !targetTo) {
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: "vehicleId v\xE0 toPositionId l\xE0 b\u1EAFt bu\u1ED9c"
      });
    }
    const result = await query(
      `INSERT INTO move_logs (vehicle_id, from_position_id, to_position_id, user_id, created_at)
       VALUES ($1, $2, $3, $4, now())
       RETURNING *`,
      [targetVehicle, targetFrom, targetTo, targetUser]
    );
    const data = mapMoveLogRow(result.rows[0]);
    return res.status(201).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[MoveLogs Controller] createMoveLog error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 l\u01B0u l\u1ECBch s\u1EED di chuy\u1EC3n xe"
    });
  }
}

// gara-bot-server/src/routes/move-logs.routes.ts
var router9 = Router9();
router9.get("/", authenticateJwt, requireStaffOrAdmin, getMoveLogs);
router9.post("/", authenticateJwt, requireStaffOrAdmin, createMoveLog);
var move_logs_routes_default = router9;

// gara-bot-server/src/routes/attendance.routes.ts
import { Router as Router10 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/attendance.controller.ts
function getTodaySeoulDateStr() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(/* @__PURE__ */ new Date());
}
function parseTimeMinutes(val) {
  if (typeof val !== "string" || !val.trim()) return null;
  const m = val.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}
function calculateAttendancePresenceText(checkInVal, checkOutVal) {
  const inMin = parseTimeMinutes(checkInVal);
  const outMin = parseTimeMinutes(checkOutVal);
  if (inMin === null || outMin === null) return null;
  let diffMin = outMin - inMin;
  let overnight = false;
  if (diffMin < 0) {
    diffMin = 1440 - inMin + outMin;
    overnight = true;
  }
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  const durationLabel = mins > 0 ? `${hours} gi\u1EDD ${mins} ph\xFAt` : `${hours} gi\u1EDD`;
  return overnight ? `${durationLabel} (qua ng\xE0y, th\u1EDDi gian hi\u1EC7n di\u1EC7n \u2014 ch\u01B0a tr\u1EEB gi\u1EDD ngh\u1EC9)` : `${durationLabel} (th\u1EDDi gian hi\u1EC7n di\u1EC7n \u2014 ch\u01B0a tr\u1EEB gi\u1EDD ngh\u1EC9)`;
}
function mapAttendanceRow(row) {
  return {
    id: row.id,
    employeeId: row.user_id,
    user_id: row.user_id,
    date: row.date,
    checkIn: row.check_in ?? null,
    check_in: row.check_in ?? null,
    checkOut: row.check_out ?? null,
    check_out: row.check_out ?? null,
    note: row.note ?? void 0
  };
}
async function getAttendance(req, res) {
  try {
    const { date, employeeId, user_id } = req.query;
    let sql = "SELECT * FROM attendance";
    const params = [];
    const conditions = [];
    if (date && typeof date === "string") {
      params.push(date);
      conditions.push(`date = $${params.length}`);
    }
    const targetUser = employeeId || user_id;
    if (targetUser && typeof targetUser === "string") {
      params.push(targetUser);
      conditions.push(`user_id = $${params.length}`);
    }
    if (conditions.length > 0) {
      sql += " WHERE " + conditions.join(" AND ");
    }
    sql += " ORDER BY date DESC, created_at DESC";
    const result = await query(sql, params);
    const data = result.rows.map(mapAttendanceRow);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Attendance Controller] getAttendance error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i d\u1EEF li\u1EC7u ch\u1EA5m c\xF4ng"
    });
  }
}
async function createOrUpdateAttendance(req, res) {
  try {
    const { employeeId, user_id, date, checkIn, check_in, checkOut, check_out, note } = req.body;
    const targetUser = employeeId ?? user_id ?? req.user?.id;
    const targetDate = date ?? getTodaySeoulDateStr();
    const targetCheckIn = checkIn ?? check_in ?? null;
    const targetCheckOut = checkOut ?? check_out ?? null;
    if (!targetUser) {
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: "employeeId l\xE0 b\u1EAFt bu\u1ED9c"
      });
    }
    const upsertSql = `
      INSERT INTO attendance (user_id, date, check_in, check_out, note, updated_at)
      VALUES ($1, $2, $3, $4, $5, now())
      ON CONFLICT (user_id, date)
      DO UPDATE SET
        check_in = COALESCE($3, attendance.check_in),
        check_out = COALESCE($4, attendance.check_out),
        note = COALESCE($5, attendance.note),
        updated_at = now()
      RETURNING *
    `;
    const pool2 = getDatabasePool();
    const client = await pool2.connect();
    let row;
    try {
      await client.query("BEGIN");
      const beforeRes = await client.query(
        `SELECT id, check_in::text, check_out::text
         FROM public.attendance
         WHERE user_id = $1 AND date = $2
         FOR UPDATE`,
        [targetUser, targetDate]
      );
      const before = beforeRes.rows[0] || null;
      const result = await client.query(upsertSql, [targetUser, targetDate, targetCheckIn, targetCheckOut, note ?? null]);
      row = result.rows[0];
      const didClockIn = !before?.check_in && Boolean(row.check_in);
      const didClockOut = !before?.check_out && Boolean(row.check_out);
      if (didClockIn || didClockOut) {
        const userRes = await client.query(
          "SELECT name FROM public.users WHERE id = $1 LIMIT 1",
          [targetUser]
        );
        const employeeName = userRes.rows[0]?.name || req.user?.name || "Nh\xE2n vi\xEAn";
        if (didClockIn) {
          await enqueueNotificationSafely(
            {
              eventType: "attendance.clock_in",
              entityId: row.id,
              idempotencyKey: `attendance.clock_in:${row.id}`,
              payload: {
                employeeName,
                workDate: row.date,
                checkInTime: String(row.check_in)
              }
            },
            { tx: client }
          );
        }
        if (didClockOut) {
          const presenceText = calculateAttendancePresenceText(row.check_in, row.check_out);
          await enqueueNotificationSafely(
            {
              eventType: "attendance.clock_out",
              entityId: row.id,
              idempotencyKey: `attendance.clock_out:${row.id}`,
              payload: {
                employeeName,
                workDate: row.date,
                checkInTime: row.check_in ? String(row.check_in) : null,
                checkOutTime: String(row.check_out),
                presenceDurationText: presenceText
              }
            },
            { tx: client }
          );
        }
      }
      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK").catch(() => {
      });
      throw txErr;
    } finally {
      client.release();
    }
    const data = mapAttendanceRow(row);
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Attendance Controller] createOrUpdateAttendance error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt ch\u1EA5m c\xF4ng"
    });
  }
}

// gara-bot-server/src/routes/attendance.routes.ts
var router10 = Router10();
router10.get("/", authenticateJwt, requireStaffOrAdmin, getAttendance);
router10.post("/", authenticateJwt, requireStaffOrAdmin, createOrUpdateAttendance);
router10.put("/", authenticateJwt, requireStaffOrAdmin, createOrUpdateAttendance);
var attendance_routes_default = router10;

// gara-bot-server/src/routes/vehicleOptions.routes.ts
import { Router as Router11 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/vehicleOptions.controller.ts
function mapOptionRow(r) {
  return {
    id: r.id,
    groupKey: r.group_key,
    group_key: r.group_key,
    groupLabel: r.group_label,
    group_label: r.group_label,
    key: r.key,
    label: r.label,
    sortOrder: Number(r.sort_order ?? 0),
    sort_order: Number(r.sort_order ?? 0),
    createdAt: r.created_at,
    created_at: r.created_at,
    updatedAt: r.updated_at,
    updated_at: r.updated_at
  };
}
async function getVehicleOptions(req, res) {
  try {
    const result = await query(
      `SELECT * FROM vehicle_option_defs ORDER BY sort_order ASC`
    );
    return res.status(200).json({
      ok: true,
      data: result.rows.map(mapOptionRow)
    });
  } catch (err) {
    console.error("[VehicleOptions Controller] getVehicleOptions error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch t\xF9y ch\u1ECDn xe"
    });
  }
}
async function createVehicleOption(req, res) {
  try {
    const { groupKey, groupLabel, label, sortOrder, key } = req.body;
    if (!label) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Thi\u1EBFu nh\xE3n t\xF9y ch\u1ECDn (label)"
      });
    }
    const effectiveKey = key || `opt_${Date.now().toString(36)}`;
    const effectiveGroupKey = groupKey || "other";
    const effectiveGroupLabel = groupLabel || "Kh\xE1c";
    const effectiveSortOrder = Number(sortOrder ?? 0);
    const result = await query(
      `INSERT INTO vehicle_option_defs (group_key, group_label, key, label, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [effectiveGroupKey, effectiveGroupLabel, effectiveKey, label.trim(), effectiveSortOrder]
    );
    return res.status(201).json({
      ok: true,
      data: mapOptionRow(result.rows[0])
    });
  } catch (err) {
    console.error("[VehicleOptions Controller] createVehicleOption error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA1o t\xF9y ch\u1ECDn xe m\u1EDBi"
    });
  }
}
async function updateVehicleOption(req, res) {
  try {
    const { id } = req.params;
    const { label, sortOrder, groupKey, groupLabel } = req.body;
    const fields = [];
    const values = [];
    if (label !== void 0) {
      values.push(label.trim());
      fields.push(`label = $${values.length}`);
    }
    if (sortOrder !== void 0) {
      values.push(Number(sortOrder));
      fields.push(`sort_order = $${values.length}`);
    }
    if (groupKey !== void 0) {
      values.push(groupKey.trim());
      fields.push(`group_key = $${values.length}`);
    }
    if (groupLabel !== void 0) {
      values.push(groupLabel.trim());
      fields.push(`group_label = $${values.length}`);
    }
    if (fields.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "bad_request",
        message: "Kh\xF4ng c\xF3 d\u1EEF li\u1EC7u c\u1EADp nh\u1EADt"
      });
    }
    values.push(id);
    const result = await query(
      `UPDATE vehicle_option_defs SET ${fields.join(", ")} WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y t\xF9y ch\u1ECDn xe"
      });
    }
    return res.status(200).json({
      ok: true,
      data: mapOptionRow(result.rows[0])
    });
  } catch (err) {
    console.error("[VehicleOptions Controller] updateVehicleOption error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt t\xF9y ch\u1ECDn xe"
    });
  }
}
async function deleteVehicleOption(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `DELETE FROM vehicle_option_defs WHERE id = $1 RETURNING id`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        ok: false,
        error: "not_found",
        message: "Kh\xF4ng t\xECm th\u1EA5y t\xF9y ch\u1ECDn xe \u0111\u1EC3 x\xF3a"
      });
    }
    return res.status(200).json({
      ok: true,
      message: "\u0110\xE3 x\xF3a t\xF9y ch\u1ECDn xe th\xE0nh c\xF4ng"
    });
  } catch (err) {
    console.error("[VehicleOptions Controller] deleteVehicleOption error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 x\xF3a t\xF9y ch\u1ECDn xe"
    });
  }
}

// gara-bot-server/src/routes/vehicleOptions.routes.ts
var router11 = Router11();
router11.get("/", authenticateJwt, requireStaffOrAdmin, getVehicleOptions);
router11.post("/", authenticateJwt, requireAdmin, createVehicleOption);
router11.put("/:id", authenticateJwt, requireAdmin, updateVehicleOption);
router11.delete("/:id", authenticateJwt, requireAdmin, deleteVehicleOption);
var vehicleOptions_routes_default = router11;

// gara-bot-server/src/routes/websiteSettings.routes.ts
import { Router as Router12 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/websiteSettings.controller.ts
import { z as z5 } from "npm:zod@4.6.7";

// gara-bot-server/src/utils/aboutConfig.ts
import { z as z3 } from "npm:zod@4.6.7";
var ABOUT_ASSET_PATH_RE = /^\/api\/branding-assets\/(?:site-[1-9]\d{0,17}|draft)\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:png|jpg|webp)$/;
function isSafeBannerImageUrl(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (ABOUT_ASSET_PATH_RE.test(trimmed)) return true;
  try {
    const url = new URL(trimmed);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}
var MAX_ABOUT_ALBUM_PHOTOS = 20;
var safeText = (max) => z3.string().max(max).refine((v) => !/<\s*script\b|javascript:/i.test(v), {
  message: "N\u1ED9i dung kh\xF4ng \u0111\u01B0\u1EE3c ch\u1EE9a m\xE3 th\u1EF1c thi kh\xF4ng an to\xE0n."
});
var safeImageField = z3.string().max(2048).refine((v) => v.trim() === "" || isSafeBannerImageUrl(v.trim()), {
  message: "\u0110\u01B0\u1EDDng d\u1EABn \u1EA3nh kh\xF4ng h\u1EE3p l\u1EC7."
});
var safeWebLinkField = z3.string().max(2048).refine((v) => {
  const trimmed = v.trim();
  if (!trimmed) return true;
  try {
    const url = new URL(trimmed);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}, { message: "Li\xEAn k\u1EBFt URL kh\xF4ng h\u1EE3p l\u1EC7." });
var aboutPageConfigSchema = z3.object({
  enabled: z3.boolean(),
  menuLabel: safeText(60),
  seoTitle: safeText(160),
  seoDescription: safeText(400),
  seoImageUrl: safeImageField,
  heroEnabled: z3.boolean(),
  heroTitle: safeText(180),
  heroBody: safeText(4e3),
  heroImageUrl: safeImageField,
  whyEnabled: z3.boolean(),
  whyTitle: safeText(120),
  whyItems: z3.array(
    z3.object({
      id: safeText(64),
      icon: z3.enum(["car", "shield-check", "wallet", "file-check", "search", "headphones"]),
      title: safeText(120),
      description: safeText(400),
      enabled: z3.boolean()
    }).strict()
  ).max(12),
  albumEnabled: z3.boolean(),
  albumTitle: safeText(120),
  albumPhotos: z3.array(
    z3.object({
      id: safeText(64),
      url: z3.string().trim().min(1).max(2048).refine(isSafeBannerImageUrl, { message: "\u0110\u01B0\u1EDDng d\u1EABn \u1EA3nh album kh\xF4ng h\u1EE3p l\u1EC7." }),
      caption: safeText(200),
      category: z3.enum(["office", "lot", "inspection", "handover"])
    }).strict()
  ).max(MAX_ABOUT_ALBUM_PHOTOS),
  processEnabled: z3.boolean(),
  processTitle: safeText(120),
  processSteps: z3.array(
    z3.object({
      id: safeText(64),
      title: safeText(120),
      description: safeText(400)
    }).strict()
  ).max(10),
  officesEnabled: z3.boolean(),
  officesTitle: safeText(120),
  officeExtras: z3.array(
    z3.object({
      slotIndex: z3.number().int().min(0).max(5),
      officeName: safeText(120),
      imageUrl: safeImageField,
      hours: safeText(120),
      mapUrl: safeWebLinkField,
      enabled: z3.boolean()
    }).strict()
  ).max(6),
  policiesEnabled: z3.boolean(),
  policiesTitle: safeText(120),
  policies: z3.array(
    z3.object({
      id: safeText(64),
      title: safeText(160),
      content: safeText(3e3),
      enabled: z3.boolean()
    }).strict()
  ).max(12),
  ctaEnabled: z3.boolean(),
  ctaTitle: safeText(180),
  ctaSubtitle: safeText(400)
}).strict();
function sanitizePublicAboutConfig(raw2) {
  if (!raw2 || typeof raw2 !== "object" || Array.isArray(raw2)) {
    return {};
  }
  const src = raw2;
  if (src.enabled === false) {
    return { enabled: false, menuLabel: typeof src.menuLabel === "string" ? src.menuLabel : "Gi\u1EDBi thi\u1EC7u" };
  }
  const parsed = aboutPageConfigSchema.safeParse(src);
  if (!parsed.success) {
    return {};
  }
  const c = parsed.data;
  return {
    ...c,
    heroImageUrl: c.heroEnabled ? c.heroImageUrl : "",
    heroBody: c.heroEnabled ? c.heroBody : "",
    whyItems: c.whyEnabled ? c.whyItems.filter((item) => item.enabled) : [],
    albumPhotos: c.albumEnabled ? c.albumPhotos : [],
    processSteps: c.processEnabled ? c.processSteps : [],
    officeExtras: c.officesEnabled ? c.officeExtras.filter((item) => item.enabled) : [],
    // Only expose policies explicitly enabled AND having real Admin-authored content
    policies: c.policiesEnabled ? c.policies.filter((item) => item.enabled && item.content.trim().length > 0) : []
  };
}

// gara-bot-server/src/middleware/white-label.middleware.ts
import { z as z4 } from "npm:zod@4.6.7";
import jwt3 from "npm:jsonwebtoken@9.0.2";
var MAX_BANNER_IMAGES = 10;
var BANNER_ASSET_PATH_RE = /^\/api\/branding-assets\/(?:site-[1-9]\d{0,17}|draft)\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:png|jpg|webp)$/;
function isSafeBannerImageUrl2(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (BANNER_ASSET_PATH_RE.test(trimmed)) return true;
  try {
    const url = new URL(trimmed);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}
var text = (max) => z4.string().max(max);
var webUrl = z4.string().max(2048).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
});
var bannerImageUrl = z4.string().trim().min(1).max(2048).refine(isSafeBannerImageUrl2, {
  message: "\u0110\u01B0\u1EDDng d\u1EABn \u1EA3nh banner kh\xF4ng h\u1EE3p l\u1EC7."
});
var hexColor = z4.string().regex(/^(?:#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|)$/);
var elementIdEnum = z4.enum([
  "page",
  "header",
  "logo",
  "navigation",
  "search-bar",
  "filter-section",
  "vehicle-listing",
  "vehicle-card",
  "vehicle-image",
  "vehicle-name",
  "vehicle-specs",
  "vehicle-price",
  "request-button",
  "contact-button",
  "footer",
  "footer-contact",
  "footer-addresses",
  "footer-social",
  "footer-copyright"
]);
var safeCssProp = z4.string().max(120).refine((v) => !/[<>;{}]|javascript:|expression\(/i.test(v));
var elementStyleSchema = z4.object({
  fontFamily: safeCssProp.optional(),
  fontSize: safeCssProp.optional(),
  fontWeight: safeCssProp.optional(),
  color: hexColor.optional(),
  textAlign: z4.enum(["left", "center", "right"]).optional(),
  lineHeight: safeCssProp.optional(),
  letterSpacing: safeCssProp.optional(),
  textTransform: z4.enum(["none", "uppercase", "capitalize"]).optional(),
  backgroundColor: hexColor.optional(),
  backgroundGradient: z4.string().max(300).refine((v) => !/[<>;{}]|javascript:|expression\(/i.test(v)).optional(),
  backgroundImage: webUrl.optional(),
  borderColor: hexColor.optional(),
  borderWidth: safeCssProp.optional(),
  borderStyle: z4.enum(["solid", "dashed", "none"]).optional(),
  borderRadius: safeCssProp.optional(),
  boxShadow: safeCssProp.optional(),
  opacity: z4.number().min(0).max(100).optional(),
  width: safeCssProp.optional(),
  height: safeCssProp.optional(),
  padding: safeCssProp.optional(),
  margin: safeCssProp.optional(),
  gap: safeCssProp.optional(),
  justifyContent: z4.enum(["flex-start", "center", "flex-end", "space-between"]).optional(),
  alignItems: z4.enum(["flex-start", "center", "flex-end"]).optional(),
  objectFit: z4.enum(["cover", "contain", "fill"]).optional(),
  objectPosition: z4.enum(["center", "top", "bottom", "left", "right"]).optional(),
  iconSize: z4.number().min(12).max(48).optional(),
  hidden: z4.boolean().optional()
}).strict();
var elementStyleMapSchema = z4.partialRecord(elementIdEnum, elementStyleSchema);
var designConfigSchema = z4.object({
  version: z4.literal(1),
  layout: z4.object({
    sectionOrder: z4.array(z4.enum(["search-filter", "vehicle-listing"])).max(2),
    footerColumnOrder: z4.array(z4.enum(["brand-contact", "addresses", "social"])).max(3),
    headerAlignment: z4.enum(["spread", "center", "left"]),
    elements: elementStyleMapSchema,
    responsive: z4.object({
      tablet: elementStyleMapSchema.optional(),
      mobile: elementStyleMapSchema.optional()
    }).strict(),
    customText: z4.object({
      listingHeading: text(120).optional(),
      footerAddressHeading: text(120).optional(),
      footerSocialHeading: text(120).optional(),
      requestButtonLabel: text(120).optional()
    }).strict().optional()
  }).strict()
}).strict();
var brandingFields = {
  siteName: text(120),
  tagline: text(250),
  slogan: text(250),
  logoUrl: webUrl,
  logoHeight: z4.number().min(20).max(120).optional(),
  faviconUrl: webUrl,
  primaryColor: hexColor,
  themePreset: z4.enum([
    "default",
    "neon-sport",
    "classic-navy",
    "royal-blue",
    "ocean-teal",
    "forest-green",
    "burgundy",
    "graphite",
    "royal-purple",
    "copper-brown",
    "sport-red",
    "midnight-gold"
  ]).optional(),
  themeSecondaryColor: hexColor.optional(),
  themeAccentColor: hexColor.optional(),
  themeSoftSurface: hexColor.optional(),
  themePageBackground: hexColor.optional(),
  themeFooterBackground: hexColor.optional(),
  themeTextColor: hexColor.optional(),
  themeGradient: z4.string().max(300).optional(),
  bgDesktopUrl: webUrl.optional(),
  bgMobileUrl: webUrl.optional(),
  bgHeaderUrl: webUrl.optional(),
  bgFooterUrl: webUrl.optional(),
  bgOpacity: z4.number().min(0).max(100).optional(),
  bgSize: z4.enum(["cover", "contain", "auto"]).optional(),
  bgPosition: z4.enum(["center", "top", "bottom", "left", "right"]).optional(),
  bgOverlayColor: hexColor.optional(),
  bgOverlayOpacity: z4.number().min(0).max(95).optional(),
  bgBlur: z4.number().min(0).max(16).optional(),
  bgAttachment: z4.enum(["scroll", "fixed"]).optional(),
  bgHeaderOpacity: z4.number().min(0).max(100).optional(),
  bgFooterOpacity: z4.number().min(0).max(100).optional(),
  designConfig: designConfigSchema.optional(),
  socialTitle: text(200),
  socialDescription: text(500),
  socialImageUrl: webUrl,
  address1: text(300),
  address2: text(300),
  phoneDisplay: text(80),
  phoneRaw: z4.string().max(40).regex(/^(?:\+?[0-9 ()-]+|)$/),
  kakaoUrl: webUrl,
  zaloUrl: webUrl,
  tiktokUrl: webUrl,
  tiktokDisplay: text(120),
  facebookUrl: webUrl,
  messengerUrl: webUrl,
  bannerEnabled: z4.boolean().optional(),
  bannerImages: z4.array(bannerImageUrl).max(MAX_BANNER_IMAGES, "T\u1ED1i \u0111a 10 \u1EA3nh banner trang ch\u1EE7.").optional(),
  aboutConfig: aboutPageConfigSchema.optional()
};
var brandingSchema = z4.object(brandingFields).partial().strict();
var concurrencyMetadataSchema = z4.object({
  baseUpdatedAt: z4.string().max(64).nullable().optional(),
  baseBranding: z4.record(z4.string(), z4.unknown()).nullable().optional(),
  baseName: z4.string().max(120).nullable().optional(),
  forceOverwrite: z4.boolean().optional()
}).strict();
function publicBranding(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value;
  const result = {};
  for (const [key, schema] of Object.entries(brandingFields)) {
    const parsed = schema.safeParse(source[key]);
    if (parsed.success && parsed.data !== void 0) {
      result[key] = parsed.data;
    } else if (key === "bannerImages" && Array.isArray(source.bannerImages)) {
      result.bannerImages = source.bannerImages.filter((item) => isSafeBannerImageUrl2(item)).slice(0, MAX_BANNER_IMAGES);
    }
  }
  return result;
}
function canonicalOrigin(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.hostname.includes("*") && url.origin === value ? value : null;
  } catch {
    return null;
  }
}
function originCandidates(origin) {
  const normalized = canonicalOrigin(origin);
  if (!normalized) return [];
  const candidates = [normalized];
  try {
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase();
    const isLocalOrIp = host === "localhost" || /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(":");
    if (!isLocalOrIp) {
      const altHost = host.startsWith("www.") ? host.slice(4) : `www.${host}`;
      url.hostname = altHost;
      const altOrigin = canonicalOrigin(url.origin);
      if (altOrigin && !candidates.includes(altOrigin)) {
        candidates.push(altOrigin);
      }
    }
  } catch {
  }
  return candidates;
}
async function findEnabledSite(origin) {
  const candidates = originCandidates(origin);
  if (!candidates.length) return null;
  const result = await query(
    "SELECT id, brand_key, origin, name, enabled, branding, ui_version, previous_ui_version, auto_update_ui FROM white_label_sites WHERE origin = ANY($1::text[]) AND enabled = true ORDER BY (origin = $2) DESC LIMIT 1",
    [candidates, candidates[0]]
  );
  return result.rows[0] || null;
}
function isReservedPrimaryOrigin(origin) {
  const candidates = originCandidates(origin);
  if (!candidates.length) return false;
  const reserved = /* @__PURE__ */ new Set();
  for (const raw2 of [
    ...DEFAULT_LEGACY_ORIGINS,
    config.cors.frontendUrl,
    process.env.VT_LEGACY_PUBLIC_ORIGIN,
    process.env.VITE_LEGACY_PUBLIC_ORIGIN
  ]) {
    const c = canonicalOrigin(raw2);
    if (c) {
      for (const item of originCandidates(c)) reserved.add(item);
    }
  }
  return candidates.some((c) => reserved.has(c));
}
async function findConflictingSiteByOrigin(origin, excludeSiteId) {
  const candidates = originCandidates(origin);
  if (!candidates.length) return null;
  const res = await query(
    excludeSiteId ? "SELECT id, name, origin FROM public.white_label_sites WHERE origin = ANY($1::text[]) AND id <> $2 LIMIT 1" : "SELECT id, name, origin FROM public.white_label_sites WHERE origin = ANY($1::text[]) LIMIT 1",
    excludeSiteId ? [candidates, excludeSiteId] : [candidates]
  );
  return res.rows[0] || null;
}
async function requirePublicSite(req, res, next) {
  res.vary("Origin");
  res.setHeader("Cache-Control", "no-store");
  const origin = canonicalOrigin(req.get("Origin") ?? req.query?.origin);
  if (!origin) return res.status(403).json({ ok: false, error: "unknown_origin" });
  try {
    const site = await findEnabledSite(origin);
    if (!site) return res.status(403).json({ ok: false, error: "unknown_origin" });
    req.whiteLabelSite = site;
    return next();
  } catch {
    return res.status(503).json({ ok: false, error: "site_unavailable" });
  }
}
function rejectPreviewCredentials(req, res, next) {
  const match = /^\s*Bearer\s+(\S+)\s*$/i.exec(req.get("Authorization") || "");
  const payload = match && jwt3.decode(match[1]);
  if (payload && typeof payload !== "string" && payload.scope === "white-label-preview") {
    return res.status(403).json({ ok: false, error: "preview_write_forbidden" });
  }
  return next();
}
var DEFAULT_LEGACY_ORIGINS = [
  "https://dxehan.click",
  "https://www.dxehan.click",
  "https://vtautocustomer.vercel.app",
  "https://admin-vtauto.vercel.app"
];
function isAllowedLegacyRequestOrigin(originHeader) {
  if (!originHeader) return true;
  const normalized = canonicalOrigin(originHeader);
  if (!normalized) return false;
  const allowed = new Set(DEFAULT_LEGACY_ORIGINS);
  for (const candidate of [
    config.cors.frontendUrl,
    process.env.VT_LEGACY_PUBLIC_ORIGIN,
    process.env.VITE_LEGACY_PUBLIC_ORIGIN
  ]) {
    const c = canonicalOrigin(candidate);
    if (c) allowed.add(c);
  }
  if (allowed.has(normalized)) return true;
  if (config.env !== "production") {
    try {
      const u = new URL(normalized);
      if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return true;
    } catch {
      return false;
    }
  }
  return false;
}
function signSiteAttributionToken(site) {
  if (!site.origin) {
    throw new Error("Cannot sign attribution token for site without origin");
  }
  const payload = {
    purpose: "public-site-attribution",
    siteId: String(site.id),
    brandKey: site.brand_key,
    origin: site.origin
  };
  return jwt3.sign(payload, config.jwt.secret, {
    algorithm: "HS256",
    expiresIn: "6h"
  });
}
function verifySiteAttributionToken(token) {
  try {
    const decoded = jwt3.verify(token, config.jwt.secret, { algorithms: ["HS256"] });
    if (!decoded || typeof decoded === "string" || decoded.purpose !== "public-site-attribution" || typeof decoded.siteId !== "string" || typeof decoded.brandKey !== "string" || typeof decoded.origin !== "string") {
      return null;
    }
    const origin = canonicalOrigin(decoded.origin);
    if (!origin || !/^[1-9]\d{0,17}$/.test(decoded.siteId)) {
      return null;
    }
    return {
      purpose: "public-site-attribution",
      siteId: decoded.siteId,
      brandKey: decoded.brandKey,
      origin
    };
  } catch {
    return null;
  }
}
async function resolveVehicleRequestSite(req, res, next) {
  const attributionHeader = (req.get("X-Site-Attribution") || "").trim();
  const originHeader = req.get("Origin");
  if (attributionHeader) {
    const attribution = verifySiteAttributionToken(attributionHeader);
    if (!attribution) {
      return res.status(403).json({ ok: false, error: "invalid_site_attribution" });
    }
    if (originHeader !== void 0) {
      const normalizedOrigin = canonicalOrigin(originHeader);
      if (!normalizedOrigin || normalizedOrigin !== attribution.origin) {
        return res.status(403).json({ ok: false, error: "origin_mismatch" });
      }
    }
    try {
      const candidates = originCandidates(attribution.origin);
      const result = await query(
        `SELECT id, brand_key, origin, name
         FROM public.white_label_sites
         WHERE id = $1 AND enabled = true AND origin = ANY($2::text[])
         LIMIT 1`,
        [attribution.siteId, candidates]
      );
      const site = result.rows[0];
      if (!site || !site.origin) {
        return res.status(403).json({ ok: false, error: "site_not_active" });
      }
      req.vehicleRequestSite = {
        id: String(site.id),
        brandKey: site.brand_key,
        name: site.name,
        origin: site.origin
      };
      return next();
    } catch {
      return res.status(503).json({ ok: false, error: "site_unavailable" });
    }
  }
  if (!isAllowedLegacyRequestOrigin(originHeader)) {
    return res.status(403).json({ ok: false, error: "vehicle_requests_origin_forbidden" });
  }
  req.vehicleRequestSite = null;
  return next();
}

// gara-bot-server/src/utils/uiVersionRegistry.ts
var SAFE_UI_VERSION_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;
var SAFE_UI_SHARE_CODE_RE = /^[a-z0-9][a-z0-9_:-]{1,79}$/;
var UI_VERSION_REGISTRY = [
  {
    id: "vtauto-v2",
    family: "v2",
    layoutPreset: "vtauto-v2",
    scope: "vtauto",
    name: "VT AUTO V2 (Mobile-first)",
    description: "Header tr\u1EAFng g\u1ECDn, t\xECm ki\u1EBFm + icon l\u1ECDc, s\u1EAFp x\u1EBFp gi\xE1, l\u1ECDc nhi\xEAn li\u1EC7u 1 h\xE0ng, th\u1EBB 3 c\u1ED9t \u0111\xE1y \u0111\u1ED3ng \u0111\u1EC1u.",
    released: true,
    isCustom: false,
    cloneTargetId: "vtauto-v2-r1"
  },
  {
    id: "vtauto-v2-r1",
    family: "v2",
    layoutPreset: "vtauto-v2",
    scope: "shared",
    name: "VT AUTO V2 (B\u1EA3n sao b\u1EA5t bi\u1EBFn R1)",
    description: "B\u1EA3n sao c\u1ED1 \u0111\u1ECBnh t\u1EEB giao di\u1EC7n VT AUTO V2 (header, footer, card 3 c\u1ED9t, t\xECm ki\u1EBFm/l\u1ECDc, chi ti\u1EBFt xe, tr\u1EA3 g\xF3p, gi\u1EDBi thi\u1EC7u). T\u1EF1 \u0111\u1ED9ng c\u1EADp nh\u1EADt m\u1EB7c \u0111\u1ECBnh T\u1EAET.",
    released: true,
    isCustom: true,
    immutable: true,
    revision: "r1",
    sourceVersionId: "vtauto-v2"
  },
  {
    id: "vtauto-v1",
    family: "v1",
    layoutPreset: "vtauto-v1",
    scope: "vtauto",
    name: "VT AUTO V1 (C\u1ED5 \u0111i\u1EC3n)",
    description: "Giao di\u1EC7n VT AUTO V1 nguy\xEAn b\u1EA3n tr\u01B0\u1EDBc \u0111\u1EE3t n\xE2ng c\u1EA5p V2.",
    released: true,
    isCustom: false,
    cloneTargetId: "v1"
  },
  {
    id: "tauto-v1",
    family: "v1",
    layoutPreset: "tauto-v1",
    scope: "t_auto",
    name: "T-AUTO V1 (\u0110\u1ED9c l\u1EADp)",
    description: "Giao di\u1EC7n V1 \u0111\u1ED9c l\u1EADp d\xE0nh ri\xEAng cho website T-AUTO, kh\xF4ng b\u1ECB \u1EA3nh h\u01B0\u1EDFng khi VT AUTO n\xE2ng c\u1EA5p V2.",
    released: true,
    isCustom: false
  },
  {
    id: "v1",
    family: "v1",
    layoutPreset: "v1",
    scope: "shared",
    name: "Giao di\u1EC7n V1 (Chu\u1EA9n \u0111\u1ED1i t\xE1c)",
    description: "B\u1ED1 c\u1EE5c V1 \u1ED5n \u0111\u1ECBnh d\xF9ng chung cho c\xE1c website \u0111\u1ED1i t\xE1c.",
    released: true,
    isCustom: false
  },
  {
    id: "v2",
    family: "v2",
    layoutPreset: "v2",
    scope: "shared",
    name: "Giao di\u1EC7n V2 (Mobile-first chu\u1EA9n)",
    description: "Phi\xEAn b\u1EA3n V2 Mobile-first c\xF3 th\u1EC3 \xE1p d\u1EE5ng th\u1EE7 c\xF4ng ho\u1EB7c \u0111\u1ED3ng b\u1ED9 t\u1EF1 \u0111\u1ED9ng khi Admin cho ph\xE9p.",
    released: true,
    isCustom: false
  }
];
var REGISTRY_BY_ID = new Map(UI_VERSION_REGISTRY.map((entry) => [entry.id, entry]));
function normalizeSiteCode(brandKey, isPrimaryVtAuto = false) {
  if (isPrimaryVtAuto) return "vtauto";
  const cleaned = typeof brandKey === "string" ? brandKey.trim().toLowerCase() : "";
  return cleaned || "partner";
}
function getDefaultUiVersionId(siteCode, isPrimaryVtAuto = false) {
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto);
  if (code === "vtauto") return "vtauto-v2";
  if (code === "t_auto") return "tauto-v1";
  return "v1";
}
function isVersionCompatibleWithSite(entry, siteCode, isPrimaryVtAuto = false) {
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto);
  return entry.scope === "shared" || entry.scope === code;
}
function getLatestAutoUpdateTarget(currentVersionId, siteCode, isPrimaryVtAuto = false) {
  const current = REGISTRY_BY_ID.get(currentVersionId);
  if (current?.isCustom) return null;
  const code = normalizeSiteCode(siteCode, isPrimaryVtAuto);
  if (code === "vtauto") return REGISTRY_BY_ID.get("vtauto-v2") ?? null;
  return REGISTRY_BY_ID.get("v2") ?? null;
}
function resolveSiteUiVersion(rawVersion, siteCode, isPrimaryVtAuto = false, autoUpdateUi = false) {
  const candidateId = typeof rawVersion === "string" ? rawVersion.trim().toLowerCase() : "";
  const candidate = SAFE_UI_VERSION_RE.test(candidateId) ? REGISTRY_BY_ID.get(candidateId) : void 0;
  const baseEntry = candidate && candidate.released && isVersionCompatibleWithSite(candidate, siteCode, isPrimaryVtAuto) ? candidate : REGISTRY_BY_ID.get(getDefaultUiVersionId(siteCode, isPrimaryVtAuto));
  if (autoUpdateUi && !baseEntry.isCustom) {
    const autoTarget = getLatestAutoUpdateTarget(baseEntry.id, siteCode, isPrimaryVtAuto);
    if (autoTarget) return autoTarget;
  }
  return baseEntry;
}
function validateRequestedUiVersion(versionId, siteCode, isPrimaryVtAuto = false) {
  if (typeof versionId !== "string") return null;
  const clean = versionId.trim().toLowerCase();
  if (!SAFE_UI_VERSION_RE.test(clean)) return null;
  const entry = REGISTRY_BY_ID.get(clean);
  if (!entry || !entry.released) return null;
  if (!isVersionCompatibleWithSite(entry, siteCode, isPrimaryVtAuto)) return null;
  return entry;
}
function parseAndResolveUiShareCode(rawCode, targetSiteCode, targetIsPrimaryVtAuto = false) {
  if (typeof rawCode !== "string") {
    return { ok: false, error: "invalid_ui_code", message: "M\xE3 giao di\u1EC7n kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const clean = rawCode.trim().toLowerCase();
  if (!SAFE_UI_SHARE_CODE_RE.test(clean)) {
    return {
      ok: false,
      error: "invalid_ui_code",
      message: 'M\xE3 giao di\u1EC7n ch\u1EC9 \u0111\u01B0\u1EE3c ch\u1EE9a ch\u1EEF th\u01B0\u1EDDng, s\u1ED1 v\xE0 k\xFD t\u1EF1 "-", "_", ":".'
    };
  }
  let sourceSiteCode = null;
  let versionPart = clean;
  if (clean.includes(":")) {
    const parts = clean.split(":");
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { ok: false, error: "invalid_ui_code", message: "\u0110\u1ECBnh d\u1EA1ng m\xE3 giao di\u1EC7n kh\xF4ng h\u1EE3p l\u1EC7 (v\xED d\u1EE5: vtauto:vtauto-v2-r1)." };
    }
    sourceSiteCode = parts[0];
    versionPart = parts[1];
  }
  if (!SAFE_UI_VERSION_RE.test(versionPart)) {
    return { ok: false, error: "invalid_ui_code", message: "M\xE3 phi\xEAn b\u1EA3n trong m\xE3 giao di\u1EC7n kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const rawEntry = REGISTRY_BY_ID.get(versionPart);
  if (!rawEntry || !rawEntry.released) {
    return { ok: false, error: "ui_code_not_found", message: "Kh\xF4ng t\xECm th\u1EA5y phi\xEAn b\u1EA3n giao di\u1EC7n t\u01B0\u01A1ng \u1EE9ng v\u1EDBi m\xE3 n\xE0y." };
  }
  const targetId = rawEntry.cloneTargetId || rawEntry.id;
  const targetEntry = REGISTRY_BY_ID.get(targetId);
  if (!targetEntry || !targetEntry.released || !isVersionCompatibleWithSite(targetEntry, targetSiteCode, targetIsPrimaryVtAuto)) {
    return {
      ok: false,
      error: "incompatible_ui_code",
      message: "Phi\xEAn b\u1EA3n giao di\u1EC7n n\xE0y kh\xF4ng kh\u1EA3 d\u1EE5ng \u0111\u1EC3 \xE1p d\u1EE5ng cho website \u0111\xEDch."
    };
  }
  return {
    ok: true,
    normalizedCode: sourceSiteCode ? `${sourceSiteCode}:${targetEntry.id}` : targetEntry.id,
    sourceSiteCode,
    requestedVersionId: versionPart,
    targetVersion: targetEntry
  };
}
function computeUiVersionUpdate(params) {
  const {
    currentVersion,
    previousVersion,
    currentAutoUpdate,
    siteCode,
    isPrimaryVtAuto = false,
    input
  } = params;
  const currentResolved = resolveSiteUiVersion(currentVersion, siteCode, isPrimaryVtAuto, false);
  const currentPrevClean = typeof previousVersion === "string" && SAFE_UI_VERSION_RE.test(previousVersion.trim().toLowerCase()) ? previousVersion.trim().toLowerCase() : null;
  if (input.rollback === true) {
    const prevEntry = validateRequestedUiVersion(currentPrevClean, siteCode, isPrimaryVtAuto);
    if (!prevEntry || prevEntry.id === currentResolved.id) {
      return {
        ok: false,
        error: "no_previous_ui_version",
        message: "Ch\u01B0a c\xF3 phi\xEAn b\u1EA3n giao di\u1EC7n tr\u01B0\u1EDBc \u0111\xF3 \u0111\u1EC3 quay l\u1EA1i."
      };
    }
    return {
      ok: true,
      nextUiVersion: prevEntry.id,
      nextPreviousUiVersion: currentResolved.id,
      nextAutoUpdateUi: false,
      resolved: prevEntry
    };
  }
  if (input.uiCode !== void 0) {
    const resolvedCode = parseAndResolveUiShareCode(input.uiCode, siteCode, isPrimaryVtAuto);
    if (!resolvedCode.ok) {
      return resolvedCode;
    }
    const target = resolvedCode.targetVersion;
    return {
      ok: true,
      nextUiVersion: target.id,
      nextPreviousUiVersion: target.id !== currentResolved.id ? currentResolved.id : currentPrevClean,
      nextAutoUpdateUi: false,
      resolved: target,
      clonedFromCode: resolvedCode.normalizedCode
    };
  }
  let nextAutoUpdateUi = typeof input.autoUpdateUi === "boolean" ? input.autoUpdateUi : Boolean(currentAutoUpdate);
  let nextUiVersion = currentResolved.id;
  let nextPreviousUiVersion = currentPrevClean;
  if (input.uiVersion !== void 0) {
    const requested = validateRequestedUiVersion(input.uiVersion, siteCode, isPrimaryVtAuto);
    if (!requested) {
      return {
        ok: false,
        error: "invalid_ui_version",
        message: "Phi\xEAn b\u1EA3n giao di\u1EC7n kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c kh\xF4ng kh\u1EA3 d\u1EE5ng cho website n\xE0y."
      };
    }
    if (requested.id !== currentResolved.id) {
      nextPreviousUiVersion = currentResolved.id;
      nextUiVersion = requested.id;
      if (input.autoUpdateUi === void 0) {
        nextAutoUpdateUi = false;
      }
    }
  }
  const afterManualEntry = REGISTRY_BY_ID.get(nextUiVersion) || currentResolved;
  if (nextAutoUpdateUi && !afterManualEntry.isCustom && input.uiVersion === void 0) {
    const target = getLatestAutoUpdateTarget(nextUiVersion, siteCode, isPrimaryVtAuto);
    if (target && target.id !== nextUiVersion) {
      nextPreviousUiVersion = nextUiVersion;
      nextUiVersion = target.id;
    }
  }
  const resolved = REGISTRY_BY_ID.get(nextUiVersion) || currentResolved;
  return {
    ok: true,
    nextUiVersion: resolved.id,
    nextPreviousUiVersion,
    nextAutoUpdateUi,
    resolved
  };
}

// gara-bot-server/src/controllers/websiteSettings.controller.ts
var uiVersionBodySchema = z5.object({
  uiVersion: z5.string().trim().min(1).max(49).optional(),
  uiCode: z5.string().trim().min(2).max(80).optional(),
  autoUpdateUi: z5.boolean().optional(),
  rollback: z5.boolean().optional()
}).strict();
function createWebsiteSettingsHandlers(dbQuery = query) {
  async function getWebsiteSettings2(_req, res) {
    try {
      const result = await dbQuery(
        `SELECT * FROM website_settings WHERE id = 1 LIMIT 1`
      );
      if (result.rows.length === 0) {
        return res.status(200).json({
          ok: true,
          data: null
        });
      }
      const row = result.rows[0];
      return res.status(200).json({
        ok: true,
        data: {
          ...row,
          site_code: row.site_code || "vtauto",
          ui_version: resolveSiteUiVersion(
            row.ui_version,
            row.site_code || "vtauto",
            true,
            Boolean(row.auto_update_ui)
          ).id,
          auto_update_ui: Boolean(row.auto_update_ui)
        }
      });
    } catch (err) {
      console.error("[WebsiteSettings Controller] getWebsiteSettings error:", err);
      return res.status(500).json({
        ok: false,
        error: "internal_error",
        message: "Kh\xF4ng th\u1EC3 t\u1EA3i c\u1EA5u h\xECnh website"
      });
    }
  }
  async function updateWebsiteSettings2(req, res) {
    try {
      const patch = req.body;
      const allowedKeys = [
        "site_name",
        "slogan",
        "logo_url",
        "logo_height",
        "office_address_1",
        "office_address_2",
        "phone_display",
        "phone_raw",
        "kakao_url",
        "zalo_url",
        "tiktok_url",
        "tiktok_display",
        "facebook_url",
        "messenger_url",
        "social_title",
        "social_description",
        "social_image_url",
        "favicon_url",
        "banner_enabled",
        "banner_images"
      ];
      const fields = [];
      const values = [];
      for (const key of allowedKeys) {
        if (patch[key] !== void 0) {
          if (key === "banner_enabled") {
            if (typeof patch[key] !== "boolean") {
              return res.status(400).json({
                ok: false,
                error: "invalid_banner_enabled",
                message: "Tr\u1EA1ng th\xE1i b\u1EADt/t\u1EAFt banner kh\xF4ng h\u1EE3p l\u1EC7."
              });
            }
            values.push(patch[key]);
            fields.push(`${key} = $${values.length}`);
            continue;
          }
          if (key === "banner_images") {
            if (!Array.isArray(patch[key])) {
              return res.status(400).json({
                ok: false,
                error: "invalid_banner_images",
                message: "Danh s\xE1ch \u1EA3nh banner ph\u1EA3i l\xE0 m\u1EA3ng h\u1EE3p l\u1EC7."
              });
            }
            if (patch[key].length > MAX_BANNER_IMAGES) {
              return res.status(400).json({
                ok: false,
                error: "banner_limit_exceeded",
                message: `T\u1ED1i \u0111a ${MAX_BANNER_IMAGES} \u1EA3nh banner trang ch\u1EE7.`
              });
            }
            const sanitized = [];
            for (const item of patch[key]) {
              if (!isSafeBannerImageUrl2(item)) {
                return res.status(400).json({
                  ok: false,
                  error: "invalid_banner_images",
                  message: "\u0110\u01B0\u1EDDng d\u1EABn \u1EA3nh banner kh\xF4ng h\u1EE3p l\u1EC7."
                });
              }
              sanitized.push(item.trim());
            }
            values.push(JSON.stringify(sanitized));
            fields.push(`${key} = $${values.length}::jsonb`);
            continue;
          }
          values.push(patch[key]);
          fields.push(`${key} = $${values.length}`);
        }
      }
      if (fields.length === 0) {
        return res.status(400).json({
          ok: false,
          error: "bad_request",
          message: "Kh\xF4ng c\xF3 d\u1EEF li\u1EC7u c\u1EADp nh\u1EADt"
        });
      }
      fields.push("updated_at = now()");
      const result = await dbQuery(
        `UPDATE website_settings SET ${fields.join(", ")} WHERE id = 1 RETURNING *`,
        values
      );
      return res.status(200).json({
        ok: true,
        data: result.rows[0] || null
      });
    } catch (err) {
      console.error("[WebsiteSettings Controller] updateWebsiteSettings error:", err);
      return res.status(500).json({
        ok: false,
        error: "internal_error",
        message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt c\u1EA5u h\xECnh website"
      });
    }
  }
  async function updateWebsiteUiVersion2(req, res) {
    const parsed = uiVersionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: "invalid_ui_version_payload",
        message: "D\u1EEF li\u1EC7u c\u1EADp nh\u1EADt phi\xEAn b\u1EA3n giao di\u1EC7n kh\xF4ng h\u1EE3p l\u1EC7."
      });
    }
    try {
      const currentRes = await dbQuery(`SELECT site_code, ui_version, previous_ui_version, auto_update_ui FROM website_settings WHERE id = 1 LIMIT 1`);
      const current = currentRes.rows[0] || {};
      const siteCode = typeof current.site_code === "string" && current.site_code.trim() ? current.site_code.trim().toLowerCase() : "vtauto";
      const computed = computeUiVersionUpdate({
        currentVersion: current.ui_version,
        previousVersion: current.previous_ui_version,
        currentAutoUpdate: Boolean(current.auto_update_ui),
        siteCode,
        isPrimaryVtAuto: true,
        input: parsed.data
      });
      if (!computed.ok) {
        return res.status(400).json({
          ok: false,
          error: computed.error,
          message: computed.message
        });
      }
      const updated = await dbQuery(
        `UPDATE website_settings
         SET ui_version = $1,
             previous_ui_version = $2,
             auto_update_ui = $3,
             updated_at = now()
         WHERE id = 1
         RETURNING *`,
        [computed.nextUiVersion, computed.nextPreviousUiVersion, computed.nextAutoUpdateUi]
      );
      return res.status(200).json({
        ok: true,
        data: updated.rows[0] || null
      });
    } catch (err) {
      console.error("[WebsiteSettings Controller] updateWebsiteUiVersion error:", err);
      return res.status(500).json({
        ok: false,
        error: "internal_error",
        message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt phi\xEAn b\u1EA3n giao di\u1EC7n web ch\xEDnh"
      });
    }
  }
  async function updateWebsiteAboutConfig2(req, res) {
    const parsed = aboutPageConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        error: "invalid_about_config",
        message: parsed.error.issues[0]?.message || "N\u1ED9i dung trang gi\u1EDBi thi\u1EC7u kh\xF4ng h\u1EE3p l\u1EC7."
      });
    }
    try {
      const updated = await dbQuery(
        `UPDATE website_settings
         SET about_config = $1::jsonb,
             updated_at = now()
         WHERE id = 1
         RETURNING *`,
        [JSON.stringify(parsed.data)]
      );
      return res.status(200).json({
        ok: true,
        data: updated.rows[0] || null
      });
    } catch (err) {
      console.error("[WebsiteSettings Controller] updateWebsiteAboutConfig error:", err);
      return res.status(500).json({
        ok: false,
        error: "internal_error",
        message: "Kh\xF4ng th\u1EC3 l\u01B0u n\u1ED9i dung trang gi\u1EDBi thi\u1EC7u."
      });
    }
  }
  return { getWebsiteSettings: getWebsiteSettings2, updateWebsiteSettings: updateWebsiteSettings2, updateWebsiteUiVersion: updateWebsiteUiVersion2, updateWebsiteAboutConfig: updateWebsiteAboutConfig2 };
}
var defaultHandlers = createWebsiteSettingsHandlers();
var getWebsiteSettings = defaultHandlers.getWebsiteSettings;
var updateWebsiteSettings = defaultHandlers.updateWebsiteSettings;
var updateWebsiteUiVersion = defaultHandlers.updateWebsiteUiVersion;
var updateWebsiteAboutConfig = defaultHandlers.updateWebsiteAboutConfig;

// gara-bot-server/src/routes/websiteSettings.routes.ts
var router12 = Router12();
router12.get("/", authenticateJwt, requireStaffOrAdmin, getWebsiteSettings);
router12.put("/", authenticateJwt, requireAdmin, updateWebsiteSettings);
router12.put("/ui-version", authenticateJwt, requireAdmin, updateWebsiteUiVersion);
router12.put("/about", authenticateJwt, requireAdmin, updateWebsiteAboutConfig);
var websiteSettings_routes_default = router12;

// gara-bot-server/src/api/telegram.routes.ts
init_bot_edge();
import { Router as Router13 } from "npm:express@4.21.2";

// gara-bot-server/src/supabase.ts
var isSupabaseConfigured = false;
function createSafeStub() {
  const chainable = () => new Proxy(() => Promise.resolve({ data: null, error: null }), {
    get: () => chainable,
    apply: () => chainable()
  });
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: () => Promise.resolve({ data: null, error: null }),
            single: () => Promise.resolve({ data: null, error: null })
          }),
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
          single: () => Promise.resolve({ data: null, error: null }),
          order: () => Promise.resolve({ data: [], error: null })
        }),
        order: () => Promise.resolve({ data: [], error: null }),
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        single: () => Promise.resolve({ data: null, error: null })
      }),
      insert: () => ({
        select: () => ({
          single: () => Promise.resolve({ data: null, error: null })
        })
      }),
      update: () => ({
        eq: () => Promise.resolve({ data: null, error: null })
      }),
      delete: () => ({
        eq: () => Promise.resolve({ data: null, error: null })
      })
    })
  };
}
var supabaseAdmin = createSafeStub();

// gara-bot-server/src/api/telegram.service.ts
async function getStatus() {
  const linked = await getLinked();
  const health = {
    ok: true,
    botConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    webhookConfigured: Boolean(process.env.TELEGRAM_WEBHOOK_URL),
    linkedUsersCount: linked.length,
    supabaseConnected: isSupabaseConfigured
  };
  return { ok: true, data: health };
}
async function getLinked() {
  if (!isSupabaseConfigured) return [];
  const rows = await supabaseAdmin.from("telegram_users").select("employee_id, telegram_user_id, chat_id, username, first_name, last_name, language_code, is_active, last_seen, created_at").order("created_at", { ascending: false });
  const linked = (rows.data ?? []).map((item) => ({
    ...item,
    id: `${item.telegram_user_id}`
  }));
  return linked;
}
async function testMessage(chatId, text2 = "\u{1F9EA} Tin nh\u1EAFn test t\u1EEB gara-bot-server") {
  const { bot } = await Promise.resolve().then(() => (init_bot_edge(), bot_edge_exports));
  await bot.telegram.sendMessage(chatId, text2);
  return { ok: true };
}

// gara-bot-server/src/api/telegram.routes.ts
var router13 = Router13();
router13.use(authenticateJwt, requireAdmin);
router13.get("/status", async (req, res) => {
  try {
    const data = await getStatus();
    res.json(data);
  } catch (err) {
    console.error("[api] status failed", err);
    res.status(500).json({ ok: false, error: "status_failed" });
  }
});
router13.get("/linked", async (req, res) => {
  try {
    const linked = await getLinked();
    res.json({ ok: true, data: linked });
  } catch (err) {
    console.error("[api] linked failed", err);
    res.status(500).json({ ok: false, error: "linked_failed" });
  }
});
router13.post("/test", async (req, res) => {
  try {
    const { chatId } = req.body ?? {};
    if (!chatId) {
      return res.status(400).json({ ok: false, error: "missing_chat_id" });
    }
    const result = await testMessage(Number(chatId));
    res.json(result);
  } catch (err) {
    console.error("[api] test failed", err);
    res.status(500).json({ ok: false, error: "test_failed" });
  }
});
router13.post("/notify", async (req, res) => {
  try {
    const { chatId, title, body, buttons, eventType } = req.body ?? {};
    if (!chatId || !title || !body) {
      return res.status(400).json({ ok: false, error: "missing_fields" });
    }
    const targetChatId = Number(chatId);
    if (!targetChatId) {
      return res.status(400).json({ ok: false, error: "invalid_chat_id" });
    }
    if (isSupabaseConfigured) {
      const linked = await supabaseAdmin.from("telegram_users").select("telegram_user_id, chat_id, is_active").eq("chat_id", targetChatId).eq("is_active", true).maybeSingle();
      if (linked.error || !linked.data) {
        return res.status(404).json({ ok: false, error: "not_linked" });
      }
    }
    await sendTaskNotification({
      chatId: targetChatId,
      title,
      body,
      buttons: Array.isArray(buttons) ? buttons : void 0
    });
    if (isSupabaseConfigured) {
      await supabaseAdmin.from("telegram_logs").insert({
        level: "sent",
        chat_id: targetChatId,
        event_type: eventType ?? null
      });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("[api] notify failed", err);
    res.status(500).json({ ok: false, error: "notify_failed" });
  }
});
router13.post("/answer", async (req, res) => {
  try {
    const { callbackQueryId, text: text2 } = req.body ?? {};
    if (!callbackQueryId) {
      return res.status(400).json({ ok: false, error: "missing_callback_query_id" });
    }
    await sendCallbackAnswer(callbackQueryId, text2);
    res.json({ ok: true });
  } catch (err) {
    console.error("[api] answer failed", err);
    res.status(500).json({ ok: false, error: "answer_failed" });
  }
});
var telegram_routes_default = router13;

// gara-bot-server/src/routes/public.routes.ts
import { Router as Router14 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/public.controller.ts
function isThumbnailRow2(r) {
  const p = String(r.path || r.url || "");
  return p.includes("_thumb_") || p.includes("/thumb_") || p.startsWith("thumb_");
}
function buildPublicVehicleSlugIndex(rows) {
  const groups = /* @__PURE__ */ new Map();
  for (const row of rows) {
    const model = String(row.model ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, "");
    const suffix = String(row.plate_suffix ?? "");
    if (!model || !/^\d{4}$/.test(suffix)) continue;
    const slug = `${model}.${suffix}`;
    const key = slug.toLowerCase();
    const group = groups.get(key) ?? [];
    group.push({ id: row.id, slug });
    groups.set(key, group);
  }
  const byId = /* @__PURE__ */ new Map();
  const bySlug = /* @__PURE__ */ new Map();
  for (const [key, group] of groups) {
    if (group.length !== 1) continue;
    byId.set(group[0].id, group[0].slug);
    bySlug.set(key, group[0].id);
  }
  return { byId, bySlug };
}
var PUBLIC_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var PUBLIC_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.\d{4}$/i;
function createPublicVehicleHandlers(dbQuery = query) {
  async function loadSlugIndex() {
    const result = await dbQuery(
      `SELECT id, model, RIGHT(TRIM(plate), 4) AS plate_suffix FROM vehicles`
    );
    return buildPublicVehicleSlugIndex(result.rows);
  }
  async function getPublicVehicles2(req, res) {
    try {
      const result = await dbQuery(
        `SELECT id, model, brand, year, fuel_type, mileage, color, sell_price, options, public_sort_order, is_coming_soon, updated_at 
         FROM public_vehicles 
         ORDER BY public_sort_order ASC NULLS LAST, updated_at DESC`
      );
      const { byId } = await loadSlugIndex();
      const data = result.rows.map((r) => ({
        id: r.id,
        publicSlug: byId.get(r.id) ?? null,
        model: r.model || "",
        brand: r.brand ?? null,
        year: r.year ? Number(r.year) : null,
        fuelType: r.fuel_type ?? null,
        mileage: r.mileage ?? null,
        color: r.color ?? null,
        // BẢO MẬT: Xe Sắp về (is_coming_soon = true) TUYỆT ĐỐI không trả giá nội bộ
        sellPrice: !r.is_coming_soon && r.sell_price != null && Number(r.sell_price) > 0 ? Number(r.sell_price) : null,
        options: r.options ?? null,
        publicSortOrder: r.public_sort_order != null ? Number(r.public_sort_order) : null,
        isPublic: true,
        isComingSoon: Boolean(r.is_coming_soon),
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : ""
      }));
      return res.status(200).json({
        ok: true,
        data
      });
    } catch (err) {
      console.error("[Public Controller] getPublicVehicles error:", err);
      return res.status(500).json({
        ok: false,
        error: "internal_error",
        message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch xe c\xF4ng khai"
      });
    }
  }
  async function getPublicUpcomingVehicles2(req, res) {
    try {
      const result = await dbQuery(
        `SELECT id, model, brand, year, fuel_type, mileage, color, options, public_sort_order, updated_at
         FROM vehicles
         WHERE status = 'available'
           AND COALESCE(is_public, false) = false
         ORDER BY public_sort_order ASC NULLS LAST, updated_at DESC`
      );
      const coverByVehicle = /* @__PURE__ */ new Map();
      if (result.rows.length > 0) {
        const vehicleIds = result.rows.map((r) => r.id);
        const imgResult = await dbQuery(
          `SELECT id, vehicle_id, url, thumbnail, sort_order
           FROM vehicle_images
           WHERE vehicle_id = ANY($1)
             AND category = 'website'
           ORDER BY vehicle_id, sort_order ASC, id ASC`,
          [vehicleIds]
        );
        const firstRowByVehicle = /* @__PURE__ */ new Map();
        for (const imgRow of imgResult.rows) {
          if (isThumbnailRow2(imgRow)) continue;
          if (!firstRowByVehicle.has(imgRow.vehicle_id)) {
            firstRowByVehicle.set(imgRow.vehicle_id, imgRow);
          }
        }
        const signedCovers = await Promise.all(
          Array.from(firstRowByVehicle.entries()).map(async ([vid, row]) => [vid, await signPublicImage(row)])
        );
        for (const [vid, signed] of signedCovers) {
          coverByVehicle.set(vid, signed);
        }
      }
      const data = result.rows.map((r) => ({
        id: r.id,
        model: r.model || "",
        brand: r.brand ?? null,
        year: r.year ? Number(r.year) : null,
        fuelType: r.fuel_type ?? null,
        mileage: r.mileage ?? null,
        color: r.color ?? null,
        // BẢO MẬT: Xe sắp về chưa bật Public (is_public = false) KHÔNG BAO GIỜ trả giá bán thực tế
        sellPrice: null,
        options: r.options ?? null,
        publicSortOrder: r.public_sort_order != null ? Number(r.public_sort_order) : null,
        isPublic: false,
        isComingSoon: true,
        cover: coverByVehicle.get(r.id) ?? null,
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : ""
      }));
      return res.status(200).json({
        ok: true,
        data
      });
    } catch (err) {
      console.error("[Public Controller] getPublicUpcomingVehicles error:", err);
      return res.status(500).json({
        ok: false,
        error: "internal_error",
        message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh s\xE1ch xe s\u1EAFp v\u1EC1"
      });
    }
  }
  async function getPublicVehicleById2(req, res) {
    try {
      const reference = String(req.params.id ?? "");
      const { byId, bySlug } = await loadSlugIndex();
      const id = PUBLIC_UUID_RE.test(reference) ? reference : PUBLIC_SLUG_RE.test(reference) && reference.length <= 85 ? bySlug.get(reference.toLowerCase()) : void 0;
      if (!id) {
        return res.status(404).json({ ok: false, error: "not_found", message: "Kh\xF4ng t\xECm th\u1EA5y xe c\xF4ng khai" });
      }
      const result = await dbQuery(
        `SELECT id, model, brand, year, fuel_type, mileage, color, sell_price, options, public_sort_order, is_coming_soon, updated_at 
         FROM public_vehicles 
         WHERE id = $1`,
        [id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({
          ok: false,
          error: "not_found",
          message: "Kh\xF4ng t\xECm th\u1EA5y xe c\xF4ng khai"
        });
      }
      const r = result.rows[0];
      const data = {
        id: r.id,
        publicSlug: byId.get(r.id) ?? null,
        model: r.model || "",
        brand: r.brand ?? null,
        year: r.year ? Number(r.year) : null,
        fuelType: r.fuel_type ?? null,
        mileage: r.mileage ?? null,
        color: r.color ?? null,
        // BẢO MẬT: Xe Sắp về (is_coming_soon = true) TUYỆT ĐỐI không trả giá nội bộ
        sellPrice: !r.is_coming_soon && r.sell_price != null && Number(r.sell_price) > 0 ? Number(r.sell_price) : null,
        options: r.options ?? null,
        publicSortOrder: r.public_sort_order != null ? Number(r.public_sort_order) : null,
        isPublic: true,
        isComingSoon: Boolean(r.is_coming_soon),
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : ""
      };
      return res.status(200).json({
        ok: true,
        data
      });
    } catch (err) {
      console.error("[Public Controller] getPublicVehicleById error:", err);
      return res.status(500).json({
        ok: false,
        error: "internal_error",
        message: "Kh\xF4ng th\u1EC3 t\u1EA3i th\xF4ng tin xe"
      });
    }
  }
  return { getPublicVehicles: getPublicVehicles2, getPublicUpcomingVehicles: getPublicUpcomingVehicles2, getPublicVehicleById: getPublicVehicleById2 };
}
var defaultVehicleHandlers = createPublicVehicleHandlers();
var getPublicVehicles = defaultVehicleHandlers.getPublicVehicles;
var getPublicUpcomingVehicles = defaultVehicleHandlers.getPublicUpcomingVehicles;
var getPublicVehicleById = defaultVehicleHandlers.getPublicVehicleById;
async function signPublicImage(r) {
  let downloadUrl = r.url;
  const isLegacySupabase = typeof r.url === "string" && r.url.includes(".supabase.co");
  const isHttpUrl = typeof r.url === "string" && (r.url.startsWith("http://") || r.url.startsWith("https://"));
  if (isR2Configured() && !isLegacySupabase && !isHttpUrl && r.url) {
    try {
      const presigned = await generatePresignedDownloadUrl("images", r.url);
      downloadUrl = presigned.url;
    } catch (err) {
      console.warn("[Public Controller] Failed to sign downloadUrl:", err.message);
    }
  }
  let thumbnailUrl = r.thumbnail;
  if (thumbnailUrl && isR2Configured()) {
    const isThumbHttp = thumbnailUrl.startsWith("http://") || thumbnailUrl.startsWith("https://");
    if (!isThumbHttp) {
      try {
        const presignedThumb = await generatePresignedDownloadUrl("images", thumbnailUrl);
        thumbnailUrl = presignedThumb.url;
      } catch (err) {
        console.warn("[Public Controller] Failed to sign thumbnailUrl:", err.message);
        thumbnailUrl = null;
      }
    }
  }
  const finalThumbnail = thumbnailUrl || downloadUrl;
  return {
    id: r.id,
    vehicleId: r.vehicle_id,
    url: downloadUrl,
    thumbnail: finalThumbnail,
    sortOrder: Number(r.sort_order ?? 0)
  };
}
async function getAllPublicImages(req, res) {
  try {
    const result = await query(
      `SELECT id, vehicle_id, url, thumbnail, sort_order 
       FROM public_vehicle_images 
       ORDER BY sort_order ASC, id ASC`
    );
    const validRows = result.rows.filter((r) => !isThumbnailRow2(r));
    const data = await Promise.all(validRows.map(signPublicImage));
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Public Controller] getAllPublicImages error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i \u1EA3nh c\xF4ng khai"
    });
  }
}
async function getPublicVehicleImages(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT id, vehicle_id, url, thumbnail, sort_order 
       FROM public_vehicle_images 
       WHERE vehicle_id = $1 
       ORDER BY sort_order ASC, id ASC`,
      [id]
    );
    const validRows = result.rows.filter((r) => !isThumbnailRow2(r));
    const data = await Promise.all(validRows.map(signPublicImage));
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Public Controller] getPublicVehicleImages error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i \u1EA3nh c\u1EE7a xe"
    });
  }
}
async function getPublicSettings(req, res) {
  try {
    const result = await query(`SELECT * FROM website_settings LIMIT 1`);
    const r = result.rows[0] || {};
    const carRequestEnabled = process.env.ENABLE_PUBLIC_CAR_REQUEST !== "false";
    const siteCode = typeof r.site_code === "string" && r.site_code.trim() ? r.site_code.trim().toLowerCase() : "vtauto";
    const resolvedUi = resolveSiteUiVersion(r.ui_version, siteCode, true, Boolean(r.auto_update_ui));
    return res.status(200).json({
      ok: true,
      data: {
        ...r,
        site_code: siteCode,
        ui_version: resolvedUi.id,
        ui_family: resolvedUi.family,
        auto_update_ui: Boolean(r.auto_update_ui),
        about_config: sanitizePublicAboutConfig(r.about_config),
        carRequestEnabled
      }
    });
  } catch (err) {
    console.error("[Public Controller] getPublicSettings error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i c\u1EA5u h\xECnh website"
    });
  }
}
async function getPublicOptionDefs(req, res) {
  try {
    const result = await query(`SELECT * FROM vehicle_option_defs ORDER BY sort_order ASC, id ASC`);
    const data = result.rows.map((r) => ({
      id: r.id,
      groupKey: r.group_key,
      groupLabel: r.group_label,
      key: r.key,
      label: r.label,
      sortOrder: Number(r.sort_order ?? 0)
    }));
    return res.status(200).json({
      ok: true,
      data
    });
  } catch (err) {
    console.error("[Public Controller] getPublicOptionDefs error:", err);
    return res.status(500).json({
      ok: false,
      error: "internal_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i danh m\u1EE5c t\xF9y ch\u1ECDn xe"
    });
  }
}

// gara-bot-server/src/controllers/publicVehicleRequests.controller.ts
import { z as z6, ZodError as ZodError2 } from "npm:zod@4.6.7";

// gara-bot-server/src/utils/carCatalog.ts
var SEAT_VALUES = ["4-5", "7", "9", "11-12", "any"];
var FUEL_VALUES = ["gasoline", "diesel", "lpg", "hybrid", "electric", "any"];
var PAYMENT_VALUES = ["cash", "installment", "downpayment_installment"];
var VISA_VALUES = [
  "D-4",
  "D-2",
  "D-10",
  "E-7",
  "E-9",
  "E-8",
  "E-10",
  "H-2",
  "F-1",
  "F-2",
  "F-3",
  "F-4",
  "F-5",
  "F-6",
  "G-1",
  "KR_CITIZEN",
  "other",
  "prefer_not_to_say"
];
var VEHICLE_REQUEST_STATUS_VALUES = [
  "new",
  "contacted",
  "searching",
  "suggested",
  "won",
  "cancelled"
];
var BUDGET_MIN_LIMIT_KRW = 0;
var BUDGET_MAX_LIMIT_KRW = 1e8;
var CAR_BRAND_CATALOG = [
  {
    id: "kia",
    label: "KIA",
    aliases: ["kia"],
    models: [
      "Morning",
      "Ray",
      "K3",
      "K5",
      "K7",
      "K8",
      "K9",
      "Sportage",
      "Sorento",
      "Carnival",
      "Seltos",
      "Niro",
      "Mohave"
    ]
  },
  {
    id: "hyundai",
    label: "HYUNDAI",
    aliases: ["hyundai"],
    models: [
      "Avante",
      "Sonata",
      "Grandeur",
      "Accent",
      "Tucson",
      "Santa Fe",
      "Palisade",
      "Kona",
      "Casper",
      "Starex",
      "Staria",
      "Venue"
    ]
  },
  {
    id: "chevrolet",
    label: "CHEVROLET",
    aliases: ["chevrolet", "chevy", "daewoo"],
    models: ["Spark", "Cruze", "Malibu", "Trax", "Orlando", "Impala", "Trailblazer"]
  },
  {
    id: "samsung_renault",
    label: "SAMSUNG / RENAULT",
    aliases: ["samsung", "renault", "samsung_renault", "renault samsung", "renault korea"],
    models: ["SM3", "SM5", "SM6", "SM7", "QM3", "QM5", "QM6", "XM3"]
  },
  {
    id: "ssangyong_kgm",
    label: "SSANGYONG / KGM",
    aliases: ["kgm", "ssangyong", "ssangyong_kgm"],
    models: ["Tivoli", "Korando", "Rexton", "Torres", "Actyon"]
  },
  {
    id: "genesis",
    label: "GENESIS",
    aliases: ["genesis"],
    models: ["G70", "G80", "G90", "GV70", "GV80"]
  },
  {
    id: "mercedes",
    label: "MERCEDES-BENZ",
    aliases: ["mercedes", "mercedes-benz", "benz"],
    models: ["A-Class", "C-Class", "E-Class", "S-Class", "GLA", "GLC", "GLE"]
  },
  {
    id: "bmw",
    label: "BMW",
    aliases: ["bmw"],
    models: ["3 Series", "5 Series", "7 Series", "X1", "X3", "X5"]
  },
  {
    id: "audi",
    label: "AUDI",
    aliases: ["audi"],
    models: ["A4", "A6", "A7", "A8", "Q3", "Q5", "Q7"]
  },
  {
    id: "volkswagen",
    label: "VOLKSWAGEN",
    aliases: ["volkswagen", "vw"],
    models: ["Golf", "Jetta", "Passat", "Tiguan"]
  },
  {
    id: "mini",
    label: "MINI",
    aliases: ["mini"],
    models: ["Cooper", "Countryman", "Clubman"]
  },
  {
    id: "porsche",
    label: "PORSCHE",
    aliases: ["porsche"],
    models: ["Cayenne", "Macan", "Panamera", "Taycan", "911", "718"]
  }
];
var BRAND_BY_ID = Object.fromEntries(
  CAR_BRAND_CATALOG.map((b) => [b.id, b])
);
var FUEL_ALIAS_MAP = {
  gasoline: { labelVi: "X\u0103ng", aliases: ["x\u0103ng", "xang", "gasoline", "petrol"] },
  diesel: { labelVi: "D\u1EA7u", aliases: ["d\u1EA7u", "dau", "diesel"] },
  lpg: { labelVi: "Ga (LPG)", aliases: ["ga", "lpg", "ga (lpg)"] },
  hybrid: { labelVi: "Hybrid", aliases: ["hybrid", "hev", "phev"] },
  electric: { labelVi: "\u0110i\u1EC7n", aliases: ["\u0111i\u1EC7n", "dien", "electric", "ev"] }
};
function parseModelKey(key) {
  const idx = key.indexOf("::");
  if (idx <= 0) return null;
  return { brandId: key.slice(0, idx), modelName: key.slice(idx + 2) };
}

// gara-bot-server/src/utils/phoneKr.ts
var VALID_AREA_OR_SERVICE_PREFIXES = [
  "010",
  "011",
  "016",
  "017",
  "018",
  "019",
  "02",
  "031",
  "032",
  "033",
  "041",
  "042",
  "043",
  "044",
  "051",
  "052",
  "053",
  "054",
  "055",
  "061",
  "062",
  "063",
  "064",
  "070"
];
function isTrivialFakePattern(digits) {
  const afterPrefix = digits.startsWith("010") ? digits.slice(3) : digits.slice(2);
  if (!afterPrefix) return true;
  if (/^(\d)\1+$/.test(afterPrefix)) return true;
  if (digits === "01012345678" || digits === "1234567890" || digits === "0987654321") {
    return false;
  }
  return false;
}
function normalizeKoreanPhoneDigits(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0082")) {
    digits = digits.slice(4);
    if (!digits.startsWith("0")) digits = `0${digits}`;
  } else if (trimmed.startsWith("+82") || digits.startsWith("82") && !digits.startsWith("0")) {
    digits = digits.slice(2);
    if (!digits.startsWith("0")) digits = `0${digits}`;
  }
  if (digits.startsWith("10") && (digits.length === 9 || digits.length === 10)) {
    digits = `0${digits}`;
  }
  return digits;
}
function formatKoreanPhone(digitsInput) {
  const digits = normalizeKoreanPhoneDigits(digitsInput);
  if (!digits) return "";
  if (digits.startsWith("02")) {
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
    if (digits.length <= 9) return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
    return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}`;
  }
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length <= 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`;
}
function parseAndValidateKoreanPhone(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: "",
      formatted: "",
      errorMessage: "Vui l\xF2ng nh\u1EADp s\u1ED1 \u0111i\u1EC7n tho\u1EA1i li\xEAn h\u1EC7."
    };
  }
  const digits = normalizeKoreanPhoneDigits(trimmed);
  const formatted = formatKoreanPhone(digits);
  if (!digits.startsWith("0")) {
    return {
      valid: false,
      normalized: digits,
      formatted,
      errorMessage: "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i H\xE0n Qu\u1ED1c c\u1EA7n b\u1EAFt \u0111\u1EA7u b\u1EB1ng 010 (ho\u1EB7c m\xE3 +82)."
    };
  }
  const matchedPrefix = VALID_AREA_OR_SERVICE_PREFIXES.find((p) => digits.startsWith(p));
  if (!matchedPrefix) {
    return {
      valid: false,
      normalized: digits,
      formatted,
      errorMessage: "\u0110\u1EA7u s\u1ED1 ch\u01B0a \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng s\u1ED1 \u0111i\u1EC7n tho\u1EA1i H\xE0n Qu\u1ED1c (v\xED d\u1EE5: 010-1234-5678)."
    };
  }
  if (digits.startsWith("010")) {
    if (digits.length !== 11) {
      return {
        valid: false,
        normalized: digits,
        formatted,
        errorMessage: "S\u1ED1 010 t\u1EA1i H\xE0n Qu\u1ED1c g\u1ED3m 11 ch\u1EEF s\u1ED1 (v\xED d\u1EE5: 010-1234-5678)."
      };
    }
  } else if (digits.startsWith("02")) {
    if (digits.length < 9 || digits.length > 10) {
      return {
        valid: false,
        normalized: digits,
        formatted,
        errorMessage: "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i ch\u01B0a \u0111\u1EE7 ch\u1EEF s\u1ED1 h\u1EE3p l\u1EC7."
      };
    }
  } else {
    if (digits.length < 10 || digits.length > 11) {
      return {
        valid: false,
        normalized: digits,
        formatted,
        errorMessage: "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i ch\u01B0a \u0111\u1EE7 ch\u1EEF s\u1ED1 h\u1EE3p l\u1EC7."
      };
    }
  }
  if (isTrivialFakePattern(digits)) {
    return {
      valid: false,
      normalized: digits,
      formatted,
      errorMessage: "Vui l\xF2ng nh\u1EADp s\u1ED1 \u0111i\u1EC7n tho\u1EA1i th\u1EF1c t\u1EBF \u0111\u1EC3 VT AUTO c\xF3 th\u1EC3 li\xEAn h\u1EC7 l\u1EA1i."
    };
  }
  return {
    valid: true,
    normalized: digits,
    formatted,
    errorMessage: null
  };
}

// gara-bot-server/src/services/vehicleRequest.service.ts
import crypto3 from "node:crypto";
function formatRequestSeatSummary(seats) {
  switch (seats) {
    case "4-5":
      return "4\u20135 ch\u1ED7";
    case "7":
      return "7 ch\u1ED7";
    case "9":
      return "9 ch\u1ED7";
    case "11-12":
      return "11\u201312 ch\u1ED7";
    case "any":
      return "Kh\xF4ng quan tr\u1ECDng";
    default:
      return "Ch\u01B0a ch\u1ECDn";
  }
}
function formatKrwCompact(krw) {
  if (krw === 0) return "0";
  if (krw % 1e6 === 0) return `${krw / 1e6} tri\u1EC7u`;
  if (krw % 1e5 === 0) return `${(krw / 1e6).toFixed(1).replace(".", ",")} tri\u1EC7u`;
  return Math.round(krw).toLocaleString("vi-VN");
}
function formatRequestBudgetSummary(minKrw, maxKrw) {
  return `${formatKrwCompact(minKrw)} \u2013 ${formatKrwCompact(maxKrw)} \u20A9`;
}
function formatRequestFuelsSummary(fuels) {
  if (!fuels || fuels.length === 0) return "Ch\u01B0a ch\u1ECDn";
  if (fuels.includes("any")) return "Kh\xF4ng quan tr\u1ECDng";
  const labels = {
    gasoline: "X\u0103ng",
    diesel: "D\u1EA7u",
    lpg: "Ga (LPG)",
    hybrid: "Hybrid",
    electric: "\u0110i\u1EC7n"
  };
  return fuels.flatMap((f) => Object.hasOwn(labels, f) ? [labels[f]] : []).join(", ") || "Ch\u01B0a ch\u1ECDn";
}
function formatRequestPaymentSummary(method) {
  switch (method) {
    case "cash":
      return "Tr\u1EA3 th\u1EB3ng";
    case "installment":
      return "Tr\u1EA3 g\xF3p";
    case "downpayment_installment":
      return "Tr\u1EA3 tr\u01B0\u1EDBc + g\xF3p";
    default:
      return "Ch\u01B0a ch\u1ECDn";
  }
}
var ServiceHttpError = class extends Error {
  statusCode;
  code;
  extra;
  constructor(statusCode, code, message, extra) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.extra = extra;
  }
};
var WINDOW_1M_SECONDS = 60;
var LIMIT_1M_MAX = 2;
var WINDOW_10M_SECONDS = 600;
var LIMIT_10M_MAX = 5;
var fallbackMemoryBuckets = /* @__PURE__ */ new Map();
function extractPublicClientIp(req) {
  const configuredHops = process.env.PUBLIC_TRUST_PROXY_HOPS ? Number(process.env.PUBLIC_TRUST_PROXY_HOPS) : config.env === "production" ? 1 : 0;
  const hops = Number.isFinite(configuredHops) && configuredHops > 0 ? Math.floor(configuredHops) : 0;
  const socketIp = (req.socket?.remoteAddress || "127.0.0.1").replace(/^::ffff:/, "").trim();
  if (hops > 0) {
    const rawXff = req.headers["x-forwarded-for"];
    const xffString = Array.isArray(rawXff) ? rawXff.join(",") : rawXff;
    if (typeof xffString === "string" && xffString.trim()) {
      const parts = xffString.split(",").map((p) => p.trim().replace(/^::ffff:/, "")).filter(Boolean);
      if (parts.length > 0) {
        const idx = Math.max(0, parts.length - hops);
        return parts[idx] || socketIp;
      }
    }
  }
  return socketIp || "127.0.0.1";
}
function hashClientIp(ip) {
  const salt = config.jwt.secret || "vtauto-rate-limit-salt";
  return crypto3.createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}
function getBucketWindowStart(windowSeconds, nowMs) {
  const bucketMs = Math.floor(nowMs / (windowSeconds * 1e3)) * (windowSeconds * 1e3);
  return new Date(bucketMs);
}
function hitFallbackMemoryBucket(bucketKey, windowStartIso, windowSeconds, nowMs) {
  const memKey = `${bucketKey}:${windowStartIso}`;
  if (fallbackMemoryBuckets.size > 500) {
    for (const [k, v] of fallbackMemoryBuckets.entries()) {
      if (v.expiresAtMs <= nowMs) fallbackMemoryBuckets.delete(k);
    }
  }
  const existing = fallbackMemoryBuckets.get(memKey);
  if (!existing || existing.expiresAtMs <= nowMs) {
    fallbackMemoryBuckets.set(memKey, {
      count: 1,
      expiresAtMs: nowMs + windowSeconds * 1e3
    });
    return 1;
  }
  existing.count += 1;
  return existing.count;
}
async function enforcePublicRateLimit(ipHash) {
  const nowMs = Date.now();
  const windows = [
    {
      name: "m1",
      seconds: WINDOW_1M_SECONDS,
      maxHits: LIMIT_1M_MAX,
      bucketKey: `pub_vr_m1:${ipHash}`,
      windowStart: getBucketWindowStart(WINDOW_1M_SECONDS, nowMs)
    },
    {
      name: "m10",
      seconds: WINDOW_10M_SECONDS,
      maxHits: LIMIT_10M_MAX,
      bucketKey: `pub_vr_m10:${ipHash}`,
      windowStart: getBucketWindowStart(WINDOW_10M_SECONDS, nowMs)
    }
  ];
  try {
    for (const w of windows) {
      const expiresAt = new Date(w.windowStart.getTime() + w.seconds * 1e3 + 6e4);
      const res = await query(
        `INSERT INTO public.public_rate_limits (bucket_key, window_start, hit_count, expires_at)
         VALUES ($1, $2, 1, $3)
         ON CONFLICT (bucket_key, window_start)
         DO UPDATE SET
           hit_count = public.public_rate_limits.hit_count + 1,
           expires_at = GREATEST(public.public_rate_limits.expires_at, EXCLUDED.expires_at)
         RETURNING hit_count`,
        [w.bucketKey, w.windowStart.toISOString(), expiresAt.toISOString()]
      );
      const hits = Number(res.rows[0]?.hit_count || 1);
      if (hits > w.maxHits) {
        const retryAfterSeconds = Math.max(
          5,
          Math.ceil((w.windowStart.getTime() + w.seconds * 1e3 - nowMs) / 1e3)
        );
        throw new ServiceHttpError(
          429,
          "rate_limit_exceeded",
          "B\u1EA1n v\u1EEBa g\u1EEDi nhi\u1EC1u y\xEAu c\u1EA7u li\xEAn ti\u1EBFp. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt.",
          { retryAfterSeconds }
        );
      }
    }
    query(`DELETE FROM public.public_rate_limits WHERE expires_at < now()`).catch(() => {
    });
  } catch (err) {
    if (err instanceof ServiceHttpError) throw err;
    for (const w of windows) {
      const hits = hitFallbackMemoryBucket(w.bucketKey, w.windowStart.toISOString(), w.seconds, nowMs);
      if (hits > w.maxHits) {
        const retryAfterSeconds = Math.max(
          5,
          Math.ceil((w.windowStart.getTime() + w.seconds * 1e3 - nowMs) / 1e3)
        );
        throw new ServiceHttpError(
          429,
          "rate_limit_exceeded",
          "B\u1EA1n v\u1EEBa g\u1EEDi nhi\u1EC1u y\xEAu c\u1EA7u li\xEAn ti\u1EBFp. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt.",
          { retryAfterSeconds }
        );
      }
    }
  }
}
function computeCanonicalPayloadHash(input) {
  const canonical = {
    seats: input.seats,
    brands: [...input.brands].sort(),
    otherBrand: input.otherBrand,
    models: [...input.models].sort(),
    otherModel: input.otherModel,
    budgetMinKrw: input.budgetMinKrw,
    budgetMaxKrw: input.budgetMaxKrw,
    fuels: [...input.fuels].sort(),
    paymentMethod: input.paymentMethod,
    downPaymentKrw: input.downPaymentKrw,
    otherNotes: input.otherNotes,
    fullName: input.fullName,
    visaType: input.visaType,
    otherVisa: input.otherVisa,
    needsCosigner: input.needsCosigner,
    phoneNormalized: input.phoneNormalized,
    consentAccepted: input.consentAccepted,
    privacyNoticeVersion: input.privacyNoticeVersion
  };
  return crypto3.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
async function createPublicVehicleRequest(input, idempotencyKey, clientIp, siteContext = null) {
  const payloadHash = computeCanonicalPayloadHash(input);
  const existing = await query(
    `SELECT id, request_code, payload_hash, created_at
     FROM public.vehicle_requests
     WHERE idempotency_key = $1
     LIMIT 1`,
    [idempotencyKey]
  );
  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    if (row.payload_hash !== payloadHash) {
      throw new ServiceHttpError(
        409,
        "idempotency_conflict",
        "Kh\xF3a phi\xEAn g\u1EEDi \u0111\xE3 t\u1ED3n t\u1EA1i nh\u01B0ng n\u1ED9i dung y\xEAu c\u1EA7u kh\xF4ng tr\xF9ng kh\u1EDBp."
      );
    }
    return {
      requestId: row.id,
      requestCode: row.request_code,
      createdAt: new Date(row.created_at).toISOString(),
      deduplicated: true
    };
  }
  await enforcePublicRateLimit(hashClientIp(clientIp));
  const pool2 = getDatabasePool();
  const client = await pool2.connect();
  try {
    await client.query("BEGIN");
    const insertRes = await client.query(
      `INSERT INTO public.vehicle_requests (
        status,
        idempotency_key,
        payload_hash,
        seat_preference,
        preferred_brands,
        preferred_models,
        custom_brand,
        custom_model,
        budget_min_krw,
        budget_max_krw,
        fuel_preferences,
        payment_method,
        down_payment_krw,
        customer_note,
        customer_name,
        phone_raw,
        phone_normalized,
        visa_type,
        custom_visa,
        needs_cosigner,
        consent_given,
        consent_at,
        privacy_policy_version,
        client_submitted_at,
        site_id
      )
      VALUES (
        'new',
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
        $14, $15, $16, $17, $18, $19, $20, now(), $21, $22, $23
      )
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id, request_code, created_at`,
      [
        idempotencyKey,
        payloadHash,
        input.seats,
        input.brands,
        input.models,
        input.otherBrand,
        input.otherModel,
        input.budgetMinKrw,
        input.budgetMaxKrw,
        input.fuels,
        input.paymentMethod,
        input.downPaymentKrw,
        input.otherNotes,
        input.fullName,
        input.phoneRaw,
        input.phoneNormalized,
        input.visaType,
        input.otherVisa,
        input.needsCosigner,
        input.consentAccepted,
        input.privacyNoticeVersion,
        input.submittedAt ? new Date(input.submittedAt).toISOString() : null,
        siteContext ? Number(siteContext.id) : null
      ]
    );
    if (insertRes.rows.length === 0) {
      await client.query("ROLLBACK");
      const raceExisting = await client.query(
        `SELECT id, request_code, payload_hash, created_at
         FROM public.vehicle_requests
         WHERE idempotency_key = $1
         LIMIT 1`,
        [idempotencyKey]
      );
      if (raceExisting.rows.length > 0) {
        const row = raceExisting.rows[0];
        if (row.payload_hash !== payloadHash) {
          throw new ServiceHttpError(
            409,
            "idempotency_conflict",
            "Kh\xF3a phi\xEAn g\u1EEDi \u0111\xE3 t\u1ED3n t\u1EA1i nh\u01B0ng n\u1ED9i dung y\xEAu c\u1EA7u kh\xF4ng tr\xF9ng kh\u1EDBp."
          );
        }
        return {
          requestId: row.id,
          requestCode: row.request_code,
          createdAt: new Date(row.created_at).toISOString(),
          deduplicated: true
        };
      }
      throw new ServiceHttpError(500, "internal_error", "Kh\xF4ng th\u1EC3 l\u01B0u y\xEAu c\u1EA7u t\xECm xe.");
    }
    const created = insertRes.rows[0];
    await client.query(
      `INSERT INTO public.vehicle_request_logs (
        request_id, actor_user_id, actor_name, action, to_status, note
      )
      VALUES ($1, NULL, 'Kh\xE1ch h\xE0ng (Public Web)', 'created', 'new', NULL)`,
      [created.id]
    );
    const baseNotificationPayload = {
      requestCode: created.request_code,
      seatsSummary: formatRequestSeatSummary(input.seats),
      preferredBrands: input.brands.filter((b) => b === "any" || b === "other" || Object.hasOwn(BRAND_BY_ID, b)),
      preferredModels: input.models.filter((m) => m === "any" || m === "other" || CAR_BRAND_CATALOG.some((b) => b.models.some((model) => m === `${b.id}::${model}`))),
      budgetSummary: formatRequestBudgetSummary(input.budgetMinKrw, input.budgetMaxKrw),
      fuelsSummary: formatRequestFuelsSummary(input.fuels),
      paymentSummary: formatRequestPaymentSummary(input.paymentMethod),
      downPaymentKrw: input.downPaymentKrw,
      occurredAt: new Date(created.created_at).toISOString(),
      ...siteContext ? {
        siteId: siteContext.id,
        siteName: siteContext.name,
        brandKey: siteContext.brandKey
      } : {}
    };
    await enqueueNotificationSafely(
      {
        eventType: "customer_request.created",
        entityId: created.id,
        idempotencyKey: `customer_request.created:${created.id}`,
        payload: baseNotificationPayload
      },
      { tx: client }
    );
    if (siteContext) {
      const copyRes = await client.query(
        `SELECT telegram_copy_primary
         FROM public.white_label_sites
         WHERE id = $1
         LIMIT 1`,
        [siteContext.id]
      );
      if (copyRes.rows[0]?.telegram_copy_primary === true) {
        await enqueueNotificationSafely(
          {
            eventType: "customer_request.created",
            entityId: created.id,
            idempotencyKey: `customer_request.created:${created.id}:primary_copy`,
            payload: {
              ...baseNotificationPayload,
              routeTarget: "primary_copy"
            }
          },
          { tx: client }
        );
      }
    }
    await client.query("COMMIT");
    return {
      requestId: created.id,
      requestCode: created.request_code,
      createdAt: new Date(created.created_at).toISOString(),
      deduplicated: false
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw err;
  } finally {
    client.release();
  }
}
async function getVehicleRequestStats() {
  const res = await query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'new')::int AS new_count,
       COUNT(*) FILTER (WHERE status IN ('contacted', 'searching', 'suggested'))::int AS processing_count,
       COUNT(*) FILTER (WHERE status = 'searching')::int AS searching_count,
       COUNT(*) FILTER (WHERE status = 'won')::int AS won_count,
       COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_count,
       COUNT(*)::int AS total_count
     FROM public.vehicle_requests`
  );
  const row = res.rows[0];
  return {
    newCount: row?.new_count ?? 0,
    processingCount: row?.processing_count ?? 0,
    searchingCount: row?.searching_count ?? 0,
    wonCount: row?.won_count ?? 0,
    cancelledCount: row?.cancelled_count ?? 0,
    totalCount: row?.total_count ?? 0
  };
}
function mapVehicleRequestRow(r) {
  const siteId = r.site_id != null ? String(r.site_id) : null;
  return {
    id: r.id,
    requestCode: r.request_code,
    siteId,
    siteName: siteId ? r.site_name || `Website #${siteId}` : "VT AUTO",
    brandKey: siteId ? r.site_brand_key || null : "vtauto",
    status: r.status,
    assignedTo: r.assigned_to || null,
    assignedToName: r.assigned_to_name || null,
    contactedAt: r.contacted_at ? new Date(r.contacted_at).toISOString() : null,
    completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
    seatPreference: r.seat_preference || null,
    preferredBrands: Array.isArray(r.preferred_brands) ? r.preferred_brands : [],
    preferredModels: Array.isArray(r.preferred_models) ? r.preferred_models : [],
    customBrand: r.custom_brand || null,
    customModel: r.custom_model || null,
    budgetMinKrw: Number(r.budget_min_krw),
    budgetMaxKrw: Number(r.budget_max_krw),
    fuelPreferences: Array.isArray(r.fuel_preferences) ? r.fuel_preferences : [],
    paymentMethod: r.payment_method || null,
    downPaymentKrw: r.down_payment_krw != null ? Number(r.down_payment_krw) : null,
    customerNote: r.customer_note || null,
    customerName: r.customer_name,
    phoneRaw: r.phone_raw,
    phoneNormalized: r.phone_normalized,
    phoneFormatted: formatKoreanPhone(r.phone_normalized),
    visaType: r.visa_type || null,
    customVisa: r.custom_visa || null,
    needsCosigner: Boolean(r.needs_cosigner),
    consentGiven: Boolean(r.consent_given),
    consentAt: new Date(r.consent_at).toISOString(),
    privacyPolicyVersion: r.privacy_policy_version,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString()
  };
}
async function listVehicleRequests(filters) {
  const whereClauses = [];
  const params = [];
  let idx = 1;
  if (filters.status) {
    whereClauses.push(`vr.status = $${idx}::public.vehicle_request_status`);
    params.push(filters.status);
    idx += 1;
  }
  if (filters.assignedTo === "unassigned") {
    whereClauses.push(`vr.assigned_to IS NULL`);
  } else if (filters.assignedTo) {
    whereClauses.push(`vr.assigned_to = $${idx}::uuid`);
    params.push(filters.assignedTo);
    idx += 1;
  }
  if (filters.siteId === "vt_auto") {
    whereClauses.push(`vr.site_id IS NULL`);
  } else if (filters.siteId && /^[1-9]\d{0,17}$/.test(filters.siteId)) {
    whereClauses.push(`vr.site_id = $${idx}::bigint`);
    params.push(filters.siteId);
    idx += 1;
  }
  if (filters.brand && filters.brand.trim()) {
    const brandTerm = filters.brand.trim().toLowerCase();
    const brandCatalogMatch = BRAND_BY_ID[brandTerm];
    if (brandCatalogMatch) {
      whereClauses.push(
        `($${idx} = ANY(vr.preferred_brands) OR LOWER(COALESCE(vr.custom_brand, '')) LIKE $${idx + 1})`
      );
      params.push(brandTerm, `%${brandCatalogMatch.label.toLowerCase()}%`);
      idx += 2;
    } else {
      whereClauses.push(
        `(EXISTS (SELECT 1 FROM unnest(vr.preferred_brands) pb WHERE LOWER(pb) LIKE $${idx}) OR LOWER(COALESCE(vr.custom_brand, '')) LIKE $${idx})`
      );
      params.push(`%${brandTerm}%`);
      idx += 1;
    }
  }
  if (filters.model && filters.model.trim()) {
    const modelTerm = `%${filters.model.trim().toLowerCase()}%`;
    whereClauses.push(
      `(EXISTS (SELECT 1 FROM unnest(vr.preferred_models) pm WHERE LOWER(pm) LIKE $${idx}) OR LOWER(COALESCE(vr.custom_model, '')) LIKE $${idx})`
    );
    params.push(modelTerm);
    idx += 1;
  }
  if (typeof filters.budgetMin === "number") {
    whereClauses.push(`vr.budget_max_krw >= $${idx}`);
    params.push(filters.budgetMin);
    idx += 1;
  }
  if (typeof filters.budgetMax === "number") {
    whereClauses.push(`vr.budget_min_krw <= $${idx}`);
    params.push(filters.budgetMax);
    idx += 1;
  }
  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim();
    const qDigits = q.replace(/\D/g, "");
    const likePattern = `%${q.toLowerCase()}%`;
    if (qDigits.length >= 3) {
      whereClauses.push(
        `(LOWER(vr.customer_name) LIKE $${idx}
          OR LOWER(vr.request_code) LIKE $${idx}
          OR vr.phone_normalized LIKE $${idx + 1}
          OR EXISTS (SELECT 1 FROM unnest(vr.preferred_brands) pb WHERE LOWER(pb) LIKE $${idx})
          OR EXISTS (SELECT 1 FROM unnest(vr.preferred_models) pm WHERE LOWER(pm) LIKE $${idx})
          OR LOWER(COALESCE(vr.custom_brand, '')) LIKE $${idx}
          OR LOWER(COALESCE(vr.custom_model, '')) LIKE $${idx})`
      );
      params.push(likePattern, `%${qDigits}%`);
      idx += 2;
    } else {
      whereClauses.push(
        `(LOWER(vr.customer_name) LIKE $${idx}
          OR LOWER(vr.request_code) LIKE $${idx}
          OR EXISTS (SELECT 1 FROM unnest(vr.preferred_brands) pb WHERE LOWER(pb) LIKE $${idx})
          OR EXISTS (SELECT 1 FROM unnest(vr.preferred_models) pm WHERE LOWER(pm) LIKE $${idx})
          OR LOWER(COALESCE(vr.custom_brand, '')) LIKE $${idx}
          OR LOWER(COALESCE(vr.custom_model, '')) LIKE $${idx})`
      );
      params.push(likePattern);
      idx += 1;
    }
  }
  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
  const offset = (filters.page - 1) * filters.limit;
  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM public.vehicle_requests vr ${whereSql}`,
    params
  );
  const total = countRes.rows[0]?.total ?? 0;
  const listParams = [...params, filters.limit, offset];
  const rowsRes = await query(
    `SELECT vr.*, u.name AS assigned_to_name,
            wls.name AS site_name, wls.brand_key AS site_brand_key
     FROM public.vehicle_requests vr
     LEFT JOIN public.users u ON u.id = vr.assigned_to
     LEFT JOIN public.white_label_sites wls ON wls.id = vr.site_id
     ${whereSql}
     ORDER BY vr.created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    listParams
  );
  return {
    items: rowsRes.rows.map(mapVehicleRequestRow),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit))
    }
  };
}
async function getVehicleRequestById(id) {
  const reqRes = await query(
    `SELECT vr.*, u.name AS assigned_to_name,
            wls.name AS site_name, wls.brand_key AS site_brand_key
     FROM public.vehicle_requests vr
     LEFT JOIN public.users u ON u.id = vr.assigned_to
     LEFT JOIN public.white_label_sites wls ON wls.id = vr.site_id
     WHERE vr.id = $1
     LIMIT 1`,
    [id]
  );
  if (reqRes.rows.length === 0) {
    throw new ServiceHttpError(404, "not_found", "Kh\xF4ng t\xECm th\u1EA5y y\xEAu c\u1EA7u t\xECm xe.");
  }
  const logsRes = await query(
    `SELECT
       l.id,
       l.request_id,
       l.actor_user_id,
       COALESCE(u.name, l.actor_name) AS actor_name,
       l.action,
       l.from_status,
       l.to_status,
       l.from_assigned_to,
       l.to_assigned_to,
       ua_from.name AS from_assigned_to_name,
       ua_to.name AS to_assigned_to_name,
       l.note,
       l.created_at
     FROM public.vehicle_request_logs l
     LEFT JOIN public.users u ON u.id = l.actor_user_id
     LEFT JOIN public.users ua_from ON ua_from.id = l.from_assigned_to
     LEFT JOIN public.users ua_to ON ua_to.id = l.to_assigned_to
     WHERE l.request_id = $1
     ORDER BY l.created_at DESC`,
    [id]
  );
  return {
    request: mapVehicleRequestRow(reqRes.rows[0]),
    logs: logsRes.rows.map((l) => ({
      id: l.id,
      requestId: l.request_id,
      actorUserId: l.actor_user_id || null,
      actorName: l.actor_name || "H\u1EC7 th\u1ED1ng",
      action: l.action,
      fromStatus: l.from_status || null,
      toStatus: l.to_status || null,
      fromAssignedTo: l.from_assigned_to || null,
      toAssignedTo: l.to_assigned_to || null,
      fromAssignedToName: l.from_assigned_to_name || null,
      toAssignedToName: l.to_assigned_to_name || null,
      note: l.note || null,
      createdAt: new Date(l.created_at).toISOString()
    }))
  };
}
async function updateVehicleRequestStatus(id, newStatus, note, actor) {
  const pool2 = getDatabasePool();
  const client = await pool2.connect();
  try {
    await client.query("BEGIN");
    const currentRes = await client.query(
      `SELECT status, contacted_at
       FROM public.vehicle_requests
       WHERE id = $1
       FOR UPDATE`,
      [id]
    );
    if (currentRes.rows.length === 0) {
      throw new ServiceHttpError(404, "not_found", "Kh\xF4ng t\xECm th\u1EA5y y\xEAu c\u1EA7u t\xECm xe.");
    }
    const current = currentRes.rows[0];
    const cleanNote = note?.trim() || null;
    const shouldSetContacted = newStatus !== "new" && current.contacted_at == null;
    const isCompleted = newStatus === "won" || newStatus === "cancelled";
    await client.query(
      `UPDATE public.vehicle_requests
       SET status = $2::public.vehicle_request_status,
           contacted_at = CASE WHEN $3 THEN COALESCE(contacted_at, now()) ELSE contacted_at END,
           completed_at = CASE WHEN $4 THEN now() ELSE NULL END
       WHERE id = $1`,
      [id, newStatus, shouldSetContacted, isCompleted]
    );
    if (current.status !== newStatus || cleanNote) {
      await client.query(
        `INSERT INTO public.vehicle_request_logs (
          request_id, actor_user_id, actor_name, action, from_status, to_status, note
        )
        VALUES ($1, $2, $3, 'status_change', $4::public.vehicle_request_status, $5::public.vehicle_request_status, $6)`,
        [id, actor.id, actor.name, current.status, newStatus, cleanNote]
      );
    }
    await client.query("COMMIT");
    return getVehicleRequestById(id);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw err;
  } finally {
    client.release();
  }
}
async function assignVehicleRequest(id, assignedTo, actor) {
  const pool2 = getDatabasePool();
  const client = await pool2.connect();
  try {
    await client.query("BEGIN");
    const currentRes = await client.query(
      `SELECT assigned_to FROM public.vehicle_requests WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (currentRes.rows.length === 0) {
      throw new ServiceHttpError(404, "not_found", "Kh\xF4ng t\xECm th\u1EA5y y\xEAu c\u1EA7u t\xECm xe.");
    }
    let assigneeName = null;
    if (assignedTo) {
      const userRes = await client.query(
        `SELECT id, name, status::text, disabled FROM public.users WHERE id = $1 LIMIT 1`,
        [assignedTo]
      );
      if (userRes.rows.length === 0) {
        throw new ServiceHttpError(400, "invalid_assignee", "Nh\xE2n vi\xEAn \u0111\u01B0\u1EE3c ph\xE2n c\xF4ng kh\xF4ng t\u1ED3n t\u1EA1i.");
      }
      const targetUser = userRes.rows[0];
      if (targetUser.disabled || targetUser.status !== "approved") {
        throw new ServiceHttpError(
          400,
          "invalid_assignee",
          "Ch\u1EC9 c\xF3 th\u1EC3 ph\xE2n c\xF4ng nh\xE2n vi\xEAn \u0111ang ho\u1EA1t \u0111\u1ED9ng (\u0111\xE3 ph\xEA duy\u1EC7t)."
        );
      }
      assigneeName = targetUser.name;
    }
    const previousAssignee = currentRes.rows[0].assigned_to || null;
    await client.query(`UPDATE public.vehicle_requests SET assigned_to = $2 WHERE id = $1`, [
      id,
      assignedTo
    ]);
    if (previousAssignee !== assignedTo) {
      await client.query(
        `INSERT INTO public.vehicle_request_logs (
          request_id, actor_user_id, actor_name, action, from_assigned_to, to_assigned_to, note
        )
        VALUES ($1, $2, $3, 'assign_change', $4, $5, $6)`,
        [
          id,
          actor.id,
          actor.name,
          previousAssignee,
          assignedTo,
          assignedTo ? `Ph\xE2n c\xF4ng cho ${assigneeName}` : "G\u1EE1 ph\xE2n c\xF4ng nh\xE2n vi\xEAn"
        ]
      );
    }
    await client.query("COMMIT");
    return getVehicleRequestById(id);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw err;
  } finally {
    client.release();
  }
}
async function addVehicleRequestNote(id, note, actor) {
  const cleanNote = note.trim();
  const exists = await query(
    `SELECT id FROM public.vehicle_requests WHERE id = $1 LIMIT 1`,
    [id]
  );
  if (exists.rows.length === 0) {
    throw new ServiceHttpError(404, "not_found", "Kh\xF4ng t\xECm th\u1EA5y y\xEAu c\u1EA7u t\xECm xe.");
  }
  await query(
    `INSERT INTO public.vehicle_request_logs (
      request_id, actor_user_id, actor_name, action, note
    )
    VALUES ($1, $2, $3, 'note', $4)`,
    [id, actor.id, actor.name, cleanNote]
  );
  return getVehicleRequestById(id);
}
function vehicleMatchesBrand(vehicleBrand, vehicleModel, brandId) {
  const cat = BRAND_BY_ID[brandId];
  if (!cat) return false;
  const vb = (vehicleBrand || "").trim().toLowerCase();
  const vm = vehicleModel.trim().toLowerCase();
  if (vb) {
    if (cat.aliases.some((alias) => vb === alias || vb.includes(alias))) {
      return true;
    }
  }
  return cat.aliases.some(
    (alias) => vm.startsWith(`${alias} `) || vm.includes(` ${alias} `) || cat.models.some((m) => vm.includes(m.toLowerCase()))
  );
}
function vehicleMatchesModelName(vehicleModel, modelName) {
  const vm = ` ${vehicleModel.toLowerCase()} `;
  const target = modelName.trim().toLowerCase();
  if (!target) return false;
  return vm.includes(` ${target} `) || vm.includes(target);
}
function vehicleMatchesFuel(vehicleFuel, requestedFuels) {
  if (requestedFuels.length === 0 || requestedFuels.includes("any")) return true;
  if (!vehicleFuel || !vehicleFuel.trim()) return null;
  const vf = vehicleFuel.trim().toLowerCase();
  return requestedFuels.some((fuelId) => {
    const def = FUEL_ALIAS_MAP[fuelId];
    if (!def) return false;
    return def.aliases.some((alias) => vf === alias || vf.includes(alias));
  });
}
async function findMatchingVehicles(requestId) {
  const reqRes = await query(
    `SELECT * FROM public.vehicle_requests WHERE id = $1 LIMIT 1`,
    [requestId]
  );
  if (reqRes.rows.length === 0) {
    throw new ServiceHttpError(404, "not_found", "Kh\xF4ng t\xECm th\u1EA5y y\xEAu c\u1EA7u t\xECm xe.");
  }
  const r = reqRes.rows[0];
  const reqBrands = Array.isArray(r.preferred_brands) ? r.preferred_brands : [];
  const reqModels = Array.isArray(r.preferred_models) ? r.preferred_models : [];
  const reqFuels = Array.isArray(r.fuel_preferences) ? r.fuel_preferences : [];
  const customBrand = r.custom_brand || null;
  const customModel = r.custom_model || null;
  const seatPreference = r.seat_preference || null;
  const budgetMin = Number(r.budget_min_krw);
  const budgetMax = Number(r.budget_max_krw);
  const seatRequiresManualCheck = seatPreference !== null && seatPreference !== "any";
  const vehRes = await query(
    `SELECT id, plate, brand, model, year, fuel_type, mileage, color,
            sell_price, status::text AS status, is_public, is_coming_soon
     FROM public.vehicles
     WHERE status = 'available'::public.vehicle_status
     ORDER BY is_public DESC, is_coming_soon ASC, updated_at DESC`
  );
  const hasBrandFilter = reqBrands.length > 0 && !reqBrands.includes("any");
  const catalogBrandIds = reqBrands.filter((b) => b !== "any" && b !== "other");
  const catalogModels = reqModels.map((m) => parseModelKey(m)).filter((x) => Boolean(x));
  const hasModelFilter = reqModels.length > 0 && !reqModels.includes("any");
  const hasFuelFilter = reqFuels.length > 0 && !reqFuels.includes("any");
  const exactGroup = [];
  const nearGroup = [];
  for (const v of vehRes.rows) {
    const sellPrice = v.sell_price != null ? Number(v.sell_price) : 0;
    const hasPrice = sellPrice > 0;
    const matchReasons = [];
    const mismatchReasons = [];
    let brandMatched = !hasBrandFilter;
    if (hasBrandFilter) {
      const matchedCatalog = catalogBrandIds.some(
        (bid) => vehicleMatchesBrand(v.brand, v.model || "", bid)
      );
      const matchedCustomBrand = Boolean(customBrand) && `${v.brand || ""} ${v.model || ""}`.toLowerCase().includes(customBrand.toLowerCase());
      brandMatched = matchedCatalog || matchedCustomBrand;
      if (brandMatched) {
        matchReasons.push(`Kh\u1EDBp h\xE3ng ${v.brand || "theo t\xEAn xe"}`);
      } else {
        mismatchReasons.push("Kh\xE1c h\xE3ng xe \u0111\xE3 ch\u1ECDn");
      }
    }
    let modelMatched = !hasModelFilter;
    if (hasModelFilter) {
      const matchedCatalogModel = catalogModels.some(
        (cm) => vehicleMatchesModelName(v.model || "", cm.modelName)
      );
      const matchedCustomModel = Boolean(customModel) && (v.model || "").toLowerCase().includes(customModel.toLowerCase());
      modelMatched = matchedCatalogModel || matchedCustomModel;
      if (modelMatched) {
        matchReasons.push(`Kh\u1EDBp d\xF2ng xe (${v.model})`);
      } else if (brandMatched && hasBrandFilter) {
        mismatchReasons.push("C\xF9ng h\xE3ng nh\u01B0ng kh\xE1c d\xF2ng xe c\u1EE5 th\u1EC3");
      } else {
        mismatchReasons.push("Kh\xE1c d\xF2ng xe \u0111\xE3 ch\u1ECDn");
      }
    }
    const tolerance = Math.max(2e6, Math.round((budgetMax - budgetMin) * 0.2));
    const exactPriceMatched = hasPrice && sellPrice >= budgetMin && sellPrice <= budgetMax;
    const nearPriceMatched = hasPrice && sellPrice >= Math.max(0, budgetMin - tolerance) && sellPrice <= budgetMax + tolerance;
    if (exactPriceMatched) {
      matchReasons.push("Gi\xE1 trong kho\u1EA3ng ng\xE2n s\xE1ch");
    } else if (!hasPrice) {
      mismatchReasons.push("Xe ch\u01B0a c\u1EADp nh\u1EADt gi\xE1 b\xE1n");
    } else if (nearPriceMatched) {
      mismatchReasons.push("Gi\xE1 g\u1EA7n kho\u1EA3ng ng\xE2n s\xE1ch (\xB120%)");
    } else {
      mismatchReasons.push("Gi\xE1 ngo\xE0i kho\u1EA3ng ng\xE2n s\xE1ch");
    }
    const fuelMatchResult = vehicleMatchesFuel(v.fuel_type, reqFuels);
    const fuelMatched = !hasFuelFilter || fuelMatchResult === true;
    if (hasFuelFilter) {
      if (fuelMatchResult === true) {
        matchReasons.push(`Kh\u1EDBp nhi\xEAn li\u1EC7u (${v.fuel_type})`);
      } else if (fuelMatchResult === null) {
        mismatchReasons.push("Xe ch\u01B0a c\u1EADp nh\u1EADt lo\u1EA1i nhi\xEAn li\u1EC7u");
      } else {
        mismatchReasons.push(`Kh\xE1c nhi\xEAn li\u1EC7u (${v.fuel_type})`);
      }
    }
    if (seatRequiresManualCheck) {
      mismatchReasons.push(`Ch\u01B0a x\xE1c minh s\u1ED1 ch\u1ED7 tr\xEAn DB (kh\xE1ch c\u1EA7n: ${seatPreference} ch\u1ED7)`);
    }
    const allMeasuredExact = brandMatched && modelMatched && exactPriceMatched && fuelMatched;
    const isNear = !allMeasuredExact && (hasModelFilter && modelMatched && (nearPriceMatched || !hasPrice) || hasBrandFilter && brandMatched && (exactPriceMatched || nearPriceMatched || !hasPrice) || !hasBrandFilter && !hasModelFilter && nearPriceMatched && (fuelMatched || fuelMatchResult === null));
    if (!allMeasuredExact && !isNear) continue;
    const matchCategory = allMeasuredExact ? seatRequiresManualCheck ? "matched_pending_seats" : "exact" : "near";
    let score = 0;
    if (brandMatched) score += 30;
    if (modelMatched) score += 30;
    if (exactPriceMatched) score += 25;
    else if (nearPriceMatched) score += 10;
    if (fuelMatched) score += 15;
    if (v.is_public && !v.is_coming_soon) score += 5;
    const item = {
      id: v.id,
      plate: v.plate,
      brand: v.brand || null,
      model: v.model,
      year: v.year ? Number(v.year) : null,
      fuelType: v.fuel_type || null,
      mileage: v.mileage || null,
      color: v.color || null,
      sellPrice: hasPrice ? sellPrice : null,
      isPublic: Boolean(v.is_public),
      isComingSoon: Boolean(v.is_coming_soon),
      matchCategory,
      score,
      matchReasons,
      mismatchReasons
    };
    if (allMeasuredExact) {
      exactGroup.push(item);
    } else {
      nearGroup.push(item);
    }
  }
  exactGroup.sort((a, b) => b.score - a.score);
  nearGroup.sort((a, b) => b.score - a.score);
  return {
    requestId: r.id,
    requestCode: r.request_code,
    seatPreference,
    seatVerificationRequired: seatRequiresManualCheck,
    seatVerificationNote: seatRequiresManualCheck ? `Kho xe hi\u1EC7n ch\u01B0a l\u01B0u c\u1ED9t s\u1ED1 ch\u1ED7. Kh\xE1ch \u0111ang mong mu\u1ED1n xe ${seatPreference} ch\u1ED7 \u2014 Admin vui l\xF2ng \u0111\u1ED1i chi\u1EBFu tr\u1EF1c ti\u1EBFp tr\u01B0\u1EDBc khi t\u01B0 v\u1EA5n.` : null,
    totalAvailableChecked: vehRes.rows.length,
    matchedVehicles: exactGroup,
    nearMatchedVehicles: nearGroup.slice(0, 20)
  };
}
async function getVehicleRequestStorageMetrics() {
  const res = await query(
    `SELECT
       pg_database_size(current_database())::text AS total_database_bytes,
       COALESCE(pg_total_relation_size('public.vehicle_requests'), 0)::text AS vr_total_bytes,
       COALESCE(pg_relation_size('public.vehicle_requests'), 0)::text AS vr_table_bytes,
       COALESCE(pg_indexes_size('public.vehicle_requests'), 0)::text AS vr_index_bytes,
       COALESCE(pg_total_relation_size('public.vehicle_request_logs'), 0)::text AS vrl_total_bytes,
       COALESCE(pg_relation_size('public.vehicle_request_logs'), 0)::text AS vrl_table_bytes,
       COALESCE(pg_indexes_size('public.vehicle_request_logs'), 0)::text AS vrl_index_bytes,
       COALESCE(pg_total_relation_size('public.public_rate_limits'), 0)::text AS prl_total_bytes,
       COALESCE(pg_relation_size('public.public_rate_limits'), 0)::text AS prl_table_bytes,
       COALESCE(pg_indexes_size('public.public_rate_limits'), 0)::text AS prl_index_bytes,
       (SELECT COUNT(*)::int FROM public.vehicle_requests) AS vr_rows,
       (SELECT COUNT(*)::int FROM public.vehicle_request_logs) AS vrl_rows,
       (SELECT COUNT(*)::int FROM public.public_rate_limits) AS prl_rows`
  );
  const row = res.rows[0];
  const totalDbBytes = Number(row.total_database_bytes);
  const totalDbMb = Number((totalDbBytes / (1024 * 1024)).toFixed(2));
  const warningLevel = totalDbMb >= 450 ? "critical_450mb" : totalDbMb >= 400 ? "high_400mb" : totalDbMb >= 300 ? "warn_300mb" : "ok";
  return {
    totalDatabaseBytes: totalDbBytes,
    totalDatabaseMb: totalDbMb,
    warningLevel,
    thresholdsMb: [300, 400, 450],
    tables: {
      vehicle_requests: {
        rows: row.vr_rows,
        totalBytes: Number(row.vr_total_bytes),
        tableBytes: Number(row.vr_table_bytes),
        indexBytes: Number(row.vr_index_bytes)
      },
      vehicle_request_logs: {
        rows: row.vrl_rows,
        totalBytes: Number(row.vrl_total_bytes),
        tableBytes: Number(row.vrl_table_bytes),
        indexBytes: Number(row.vrl_index_bytes)
      },
      public_rate_limits: {
        rows: row.prl_rows,
        totalBytes: Number(row.prl_total_bytes),
        tableBytes: Number(row.prl_table_bytes),
        indexBytes: Number(row.prl_index_bytes)
      }
    }
  };
}
async function enqueueCustomerRequestNotificationByCode(requestCode) {
  const normalizedCode = (requestCode || "").trim().toUpperCase();
  if (!/^VT-\d{1,10}$/.test(normalizedCode)) {
    throw new ServiceHttpError(400, "invalid_request_code", "M\xE3 y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7.");
  }
  const reqRes = await query(
    `SELECT id, request_code, seat_preference, preferred_brands, preferred_models,
            custom_brand, custom_model, budget_min_krw, budget_max_krw,
            fuel_preferences, payment_method, down_payment_krw, created_at
     FROM public.vehicle_requests
     WHERE request_code = $1
     LIMIT 1`,
    [normalizedCode]
  );
  if (reqRes.rows.length === 0) {
    return { found: false, alreadySent: false, enqueued: false, deduplicated: false };
  }
  const row = reqRes.rows[0];
  const existingCheck = await query(
    `SELECT o.id, o.status, o.last_error_code,
            EXISTS (
              SELECT 1 FROM public.notification_deliveries d
              WHERE d.outbox_id = o.id AND d.delivery_status = 'sent'
            ) AS has_sent_delivery
     FROM public.notification_outbox o
     WHERE o.event_type = 'customer_request.created'
       AND o.entity_id = $1
     ORDER BY o.created_at DESC
     LIMIT 1`,
    [row.id]
  );
  if (existingCheck.rows.length > 0) {
    const existing = existingCheck.rows[0];
    if (existing.status === "failed" && !existing.has_sent_delivery) {
      const retry = await query(
        `UPDATE public.notification_outbox o
         SET status = 'pending', next_retry_at = now(), completed_at = NULL
         WHERE o.id = $1 AND o.status = 'failed' AND o.attempt_count < o.max_attempts
           AND EXISTS (
             SELECT 1 FROM public.notification_deliveries d
             WHERE d.outbox_id = o.id AND d.attempt_number = o.attempt_count
               AND d.delivery_status = 'failed' AND (d.http_status = 429 OR d.http_status >= 500)
           )
           AND NOT EXISTS (
             SELECT 1 FROM public.notification_deliveries d
             WHERE d.outbox_id = o.id AND d.delivery_status IN ('sent', 'uncertain')
           )
         RETURNING o.id`,
        [existing.id]
      );
      if (retry.rows.length) {
        return {
          found: true,
          alreadySent: false,
          enqueued: false,
          deduplicated: true,
          requestId: row.id,
          requestCode: row.request_code,
          outboxId: existing.id,
          outboxStatus: "pending",
          lastErrorCode: existing.last_error_code,
          canProcess: true
        };
      }
    }
    return {
      found: true,
      alreadySent: existing.status === "sent" || existing.has_sent_delivery,
      enqueued: false,
      deduplicated: true,
      requestId: row.id,
      requestCode: row.request_code,
      outboxId: existing.id,
      outboxStatus: existing.status,
      lastErrorCode: existing.last_error_code,
      canProcess: existing.status === "pending" && !existing.has_sent_delivery
    };
  }
  const formattedInput = {
    seats: row.seat_preference,
    brands: Array.isArray(row.preferred_brands) ? row.preferred_brands : [],
    models: Array.isArray(row.preferred_models) ? row.preferred_models : [],
    otherBrand: row.custom_brand,
    otherModel: row.custom_model,
    budgetMinKrw: Number(row.budget_min_krw),
    budgetMaxKrw: Number(row.budget_max_krw),
    fuels: Array.isArray(row.fuel_preferences) ? row.fuel_preferences : [],
    paymentMethod: row.payment_method,
    downPaymentKrw: row.down_payment_krw !== null ? Number(row.down_payment_krw) : null,
    otherNotes: null,
    fullName: "",
    phoneRaw: "",
    phoneNormalized: "",
    visaType: "",
    otherVisa: null,
    needsCosigner: false,
    consentAccepted: true,
    privacyNoticeVersion: "1.0",
    submittedAt: null
  };
  const enqueueRes = await enqueueNotificationSafely({
    eventType: "customer_request.created",
    entityId: row.id,
    idempotencyKey: `customer_request.created:${row.id}`,
    payload: {
      requestCode: row.request_code,
      seatsSummary: formatRequestSeatSummary(formattedInput.seats),
      preferredBrands: formattedInput.brands.filter((b) => b === "any" || b === "other" || Object.hasOwn(BRAND_BY_ID, b)),
      preferredModels: formattedInput.models.filter((m) => m === "any" || m === "other" || CAR_BRAND_CATALOG.some((b) => b.models.some((model) => m === `${b.id}::${model}`))),
      budgetSummary: formatRequestBudgetSummary(formattedInput.budgetMinKrw, formattedInput.budgetMaxKrw),
      fuelsSummary: formatRequestFuelsSummary(formattedInput.fuels),
      paymentSummary: formatRequestPaymentSummary(formattedInput.paymentMethod),
      downPaymentKrw: formattedInput.downPaymentKrw,
      occurredAt: new Date(row.created_at).toISOString()
    }
  });
  if (!enqueueRes) {
    throw new ServiceHttpError(500, "notification_enqueue_failed", "Kh\xF4ng th\u1EC3 t\u1EA1o th\xF4ng b\xE1o; xem log OUTBOX_MISSED.");
  }
  return {
    found: true,
    alreadySent: false,
    enqueued: Boolean(enqueueRes.enqueued),
    deduplicated: Boolean(enqueueRes?.deduplicated),
    requestId: row.id,
    requestCode: row.request_code,
    outboxId: enqueueRes?.outboxId,
    skippedReason: enqueueRes?.skippedReason
  };
}

// gara-bot-server/src/notifications/messageRenderer.ts
function catalogSummary(brands, models) {
  if (!Array.isArray(brands) && !Array.isArray(models)) return null;
  const brandLabels = (Array.isArray(brands) ? brands : []).flatMap((id) => {
    if (id === "any") return ["Kh\xF4ng quan tr\u1ECDng"];
    if (id === "other") return ["H\xE3ng kh\xE1c"];
    const brand = CAR_BRAND_CATALOG.find((item) => item.id === id);
    return brand ? [brand.label] : [];
  });
  const modelLabels = (Array.isArray(models) ? models : []).flatMap((key) => {
    if (key === "any") return ["D\xF2ng xe: Kh\xF4ng quan tr\u1ECDng"];
    if (key === "other") return ["D\xF2ng xe kh\xE1c"];
    for (const brand of CAR_BRAND_CATALOG) {
      const model = brand.models.find((name) => key === `${brand.id}::${name}`);
      if (model) return [model];
    }
    return [];
  });
  return [brandLabels.join(", ") || "Ch\u01B0a ch\u1ECDn h\xE3ng", modelLabels.join(", ")].filter(Boolean).join(" | ");
}
var MAX_TELEGRAM_TEXT_LENGTH = 3800;
function escapeTelegramHtml(value) {
  const str = value === null || value === void 0 ? "" : String(value);
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function extractPlateLast4(plate2) {
  const raw2 = String(plate2 ?? "").trim();
  if (!raw2) return "";
  const digits = raw2.replace(/\D/g, "");
  if (digits.length >= 4) return digits.slice(-4);
  return raw2.slice(-4);
}
function formatVehicleShortName(model, plate2, fallbackLabel) {
  const m = String(model ?? "").trim();
  const last4 = extractPlateLast4(plate2);
  if (m && last4) return `${m} ${last4}`;
  if (m) return m;
  if (last4) return `Xe ${last4}`;
  const fb = String(fallbackLabel ?? "").trim();
  return fb || "Xe ch\u01B0a r\xF5 t\xEAn";
}
function formatKoreaDateTime(isoOrDate) {
  let dt = /* @__PURE__ */ new Date();
  if (isoOrDate !== void 0 && isoOrDate !== null && String(isoOrDate).trim() !== "") {
    const parsed = new Date(String(isoOrDate));
    if (!Number.isNaN(parsed.getTime())) dt = parsed;
  }
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(dt);
  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")} (KST)`;
}
function formatKrw(value, allowZero = false) {
  if (value === null || value === void 0 || value === "") return "Ch\u01B0a c\xF3";
  const num = Number(value);
  if (!Number.isFinite(num)) return "Ch\u01B0a c\xF3";
  if (num === 0 && !allowZero) return "Ch\u01B0a c\xF3";
  return `${Math.round(num).toLocaleString("vi-VN")} \u20A9`;
}
function formatPriceDiff(oldVal, newVal) {
  const o = Number(oldVal);
  const n = Number(newVal);
  if (!Number.isFinite(o) || !Number.isFinite(n)) return null;
  const diff = Math.round(n - o);
  if (diff > 0) return `T\u0103ng +${diff.toLocaleString("vi-VN")} \u20A9`;
  if (diff < 0) return `Gi\u1EA3m -${Math.abs(diff).toLocaleString("vi-VN")} \u20A9`;
  return "0 \u20A9";
}
function formatSignedKrw(diffVal) {
  const rounded = Math.round(diffVal);
  if (rounded > 0) return `+${rounded.toLocaleString("vi-VN")} \u20A9`;
  if (rounded < 0) return `-${Math.abs(rounded).toLocaleString("vi-VN")} \u20A9`;
  return "0 \u20A9";
}
function formatVehicleStatusVi(status) {
  switch (String(status ?? "").trim()) {
    case "available":
      return "Ch\u01B0a b\xE1n";
    case "deposited":
      return "\u0110\xE3 c\u1ECDc";
    case "sold":
      return "\u0110\xE3 b\xE1n";
    default:
      return String(status || "Kh\xF4ng r\xF5");
  }
}
function formatMileage(mileage) {
  if (mileage === null || mileage === void 0 || mileage === "") return null;
  const n = Number(mileage);
  if (Number.isFinite(n) && n >= 0) {
    return `${Math.round(n).toLocaleString("vi-VN")} km`;
  }
  return null;
}
function formatDisplayDateVi(dateStr) {
  const s = String(dateStr ?? "").trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s || "Ch\u01B0a r\xF5";
}
function formatClockHhMm(timeStr) {
  const s = String(timeStr ?? "").trim();
  if (!s) return null;
  const m = s.match(/^(\d{2}:\d{2})/);
  return m ? m[1] : s;
}
function safeLine(label, value) {
  if (value === null || value === void 0 || String(value).trim() === "") return null;
  return `\u2022 <b>${escapeTelegramHtml(label)}:</b> ${escapeTelegramHtml(value)}`;
}
function buildSafeAdminButton(adminBaseUrl, relativePath, buttonText = "M\u1EDF trong Admin") {
  try {
    const cleanBase = (adminBaseUrl || "").trim();
    if (!cleanBase) return null;
    const base = new URL(cleanBase);
    if (base.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(base.hostname)) {
      return null;
    }
    const target = new URL(relativePath, base);
    if (target.origin !== base.origin) return null;
    const lowerUrl = target.toString().toLowerCase();
    if (/(?:token|jwt|auth|secret|password|key)=/i.test(lowerUrl) || /eyJ[A-Za-z0-9_-]{10,}\./.test(lowerUrl)) {
      return null;
    }
    return {
      text: buttonText,
      url: target.toString()
    };
  } catch {
    return null;
  }
}
function clampHtmlLines(lines, maxLen = MAX_TELEGRAM_TEXT_LENGTH) {
  const nonEmpty = lines.filter((l) => Boolean(l));
  const kept = [];
  let len = 0;
  for (const line of nonEmpty) {
    const candidateLen = len + (kept.length > 0 ? 1 : 0) + line.length;
    if (candidateLen > maxLen - 30) {
      kept.push("<i>...(\u0111\xE3 r\xFAt g\u1ECDn n\u1ED9i dung d\xE0i)</i>");
      break;
    }
    kept.push(line);
    len = candidateLen;
  }
  return kept.join("\n");
}
function renderNotificationMessage(params) {
  const { eventType, entityId, payload, adminWebUrl, partnerLead } = params;
  const p = payload || {};
  const plateDigits = String(p.plate ?? "").replace(/\D/g, "");
  const vehicleName = plateDigits.length >= 4 ? `Xe ${plateDigits.slice(-4)}` : "Xe ch\u01B0a r\xF5 t\xEAn";
  const timeText = formatKoreaDateTime(p.occurredAt);
  const actorText = p.actorName || "H\u1EC7 th\u1ED1ng";
  switch (eventType) {
    case "vehicle.created":
      return {
        html: clampHtmlLines([
          `\u{1F698} <b>NH\u1EACP XE M\u1EDAI</b>`,
          safeLine("T\xEAn xe", vehicleName),
          safeLine("\u0110\u1EDDi xe", p.year),
          safeLine("ODO", formatMileage(p.mileage)),
          safeLine("Gi\xE1 nh\u1EADp", formatKrw(p.costPrice, true)),
          Number(p.sellPrice) > 0 ? safeLine("Gi\xE1 b\xE1n d\u1EF1 ki\u1EBFn", formatKrw(p.sellPrice)) : null,
          safeLine("Ng\u01B0\u1EDDi th\u1EF1c hi\u1EC7n", actorText),
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, "Xem chi ti\u1EBFt xe")
      };
    case "vehicle.deposited":
      return {
        html: clampHtmlLines([
          `\u{1F7E1} <b>XE \u0110\u1EB6T C\u1ECCC</b>`,
          safeLine("T\xEAn xe", vehicleName),
          safeLine("Gi\xE1 b\xE1n d\u1EF1 ki\u1EBFn", Number(p.sellPrice) > 0 ? formatKrw(p.sellPrice) : "Ch\u01B0a \u0111\u1EB7t"),
          p.depositAmountKrw != null && Number(p.depositAmountKrw) > 0 ? safeLine("Ti\u1EC1n \u0111\u1EB7t c\u1ECDc", formatKrw(p.depositAmountKrw)) : null,
          safeLine("Ng\u01B0\u1EDDi th\u1EF1c hi\u1EC7n", actorText),
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, "Xem xe")
      };
    case "vehicle.sold": {
      const hasCost = p.costPrice != null && Number(p.costPrice) > 0;
      const hasSell = p.sellPrice != null && Number(p.sellPrice) > 0;
      const priceDiff = hasCost && hasSell ? Number(p.sellPrice) - Number(p.costPrice) : null;
      return {
        html: clampHtmlLines([
          `\u{1F7E2} <b>XE \u0110\xC3 B\xC1N</b>`,
          safeLine("T\xEAn xe", vehicleName),
          safeLine("Gi\xE1 nh\u1EADp", hasCost ? formatKrw(p.costPrice) : "Ch\u01B0a c\xF3"),
          hasSell ? safeLine("Gi\xE1 b\xE1n th\u1EF1c t\u1EBF", formatKrw(p.sellPrice)) : null,
          priceDiff !== null ? safeLine("Ch\xEAnh l\u1EC7ch mua b\xE1n", formatSignedKrw(priceDiff)) : null,
          safeLine("Ng\u01B0\u1EDDi th\u1EF1c hi\u1EC7n", actorText),
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, "Xem l\u1ECBch s\u1EED xe")
      };
    }
    case "vehicle.purchase_price_changed":
      return {
        html: clampHtmlLines([
          `\u{1F4B1} <b>THAY \u0110\u1ED4I GI\xC1 NH\u1EACP</b>`,
          safeLine("T\xEAn xe", vehicleName),
          safeLine("Gi\xE1 c\u0169", formatKrw(p.oldPriceKrw, true)),
          safeLine("Gi\xE1 m\u1EDBi", formatKrw(p.newPriceKrw, true)),
          safeLine("Bi\u1EBFn \u0111\u1ED9ng", formatPriceDiff(p.oldPriceKrw, p.newPriceKrw)),
          safeLine("Ng\u01B0\u1EDDi ch\u1EC9nh s\u1EEDa", actorText),
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, "Xem xe")
      };
    case "vehicle.selling_price_changed":
      return {
        html: clampHtmlLines([
          `\u{1F3F7}\uFE0F <b>THAY \u0110\u1ED4I GI\xC1 B\xC1N</b>`,
          safeLine("T\xEAn xe", vehicleName),
          safeLine("Gi\xE1 c\u0169", formatKrw(p.oldPriceKrw, true)),
          safeLine("Gi\xE1 m\u1EDBi", formatKrw(p.newPriceKrw, true)),
          safeLine("Bi\u1EBFn \u0111\u1ED9ng", formatPriceDiff(p.oldPriceKrw, p.newPriceKrw)),
          safeLine("Ng\u01B0\u1EDDi ch\u1EC9nh s\u1EEDa", actorText),
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, "Xem xe")
      };
    case "vehicle.deleted":
      return {
        html: clampHtmlLines([
          `\u{1F5D1}\uFE0F <b>X\xD3A H\u1ED2 S\u01A0 XE</b>`,
          safeLine("T\xEAn xe", vehicleName),
          safeLine("Tr\u1EA1ng th\xE1i tr\u01B0\u1EDBc khi x\xF3a", formatVehicleStatusVi(p.previousStatus)),
          safeLine("Ng\u01B0\u1EDDi th\u1EF1c hi\u1EC7n", actorText),
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: null
      };
    case "customer_request.created": {
      const hasPartnerSite = Boolean(p.siteId);
      const isPrimaryCopy = p.routeTarget === "primary_copy";
      if (hasPartnerSite && !isPrimaryCopy && partnerLead) {
        const brandModelBase = catalogSummary(p.preferredBrands, p.preferredModels);
        const customParts = [
          partnerLead.customBrand ? `H\xE3ng kh\xE1c: ${partnerLead.customBrand}` : null,
          partnerLead.customModel ? `D\xF2ng kh\xE1c: ${partnerLead.customModel}` : null
        ].filter(Boolean);
        const fullBrandModel = customParts.length > 0 ? `${brandModelBase} (${customParts.join(" \u2022 ")})` : brandModelBase;
        return {
          html: clampHtmlLines([
            `\u{1F6CE}\uFE0F <b>KH\xC1CH T\xCCM XE M\u1EDAI</b>`,
            safeLine("Ngu\u1ED3n website", p.siteName || `Site #${p.siteId}`),
            safeLine("M\xE3 y\xEAu c\u1EA7u", p.requestCode || entityId),
            safeLine("Kh\xE1ch h\xE0ng", partnerLead.customerName),
            safeLine("S\u1ED1 \u0111i\u1EC7n tho\u1EA1i", partnerLead.phoneFormatted),
            safeLine("Visa / \u0110\u1EE9ng t\xEAn", partnerLead.visaSummary),
            safeLine("S\u1ED1 ch\u1ED7 mong mu\u1ED1n", p.seatsSummary),
            safeLine("H\xE3ng v\xE0 d\xF2ng xe", fullBrandModel),
            safeLine("Ng\xE2n s\xE1ch", p.budgetSummary),
            safeLine("Nhi\xEAn li\u1EC7u", p.fuelsSummary),
            safeLine("Thanh to\xE1n", p.paymentSummary),
            p.downPaymentKrw != null && Number(p.downPaymentKrw) > 0 ? safeLine("Tr\u1EA3 tr\u01B0\u1EDBc d\u1EF1 ki\u1EBFn", formatKrw(p.downPaymentKrw)) : null,
            partnerLead.customerNote ? safeLine("Ghi ch\xFA", partnerLead.customerNote) : null,
            safeLine("Th\u1EDDi gian g\u1EEDi", timeText)
          ]),
          inlineButton: null
        };
      }
      const title = isPrimaryCopy ? `\u{1F6CE}\uFE0F <b>KH\xC1CH T\xCCM XE M\u1EDAI (B\u1EA2N SAO \u0110\u1ED0I T\xC1C)</b>` : `\u{1F6CE}\uFE0F <b>KH\xC1CH T\xCCM XE M\u1EDAI</b>`;
      return {
        html: clampHtmlLines([
          title,
          hasPartnerSite ? safeLine("Ngu\u1ED3n website", p.siteName || `Site #${p.siteId}`) : null,
          safeLine("M\xE3 y\xEAu c\u1EA7u", p.requestCode || entityId),
          safeLine("S\u1ED1 ch\u1ED7 mong mu\u1ED1n", p.seatsSummary),
          safeLine("H\xE3ng v\xE0 d\xF2ng xe", catalogSummary(p.preferredBrands, p.preferredModels)),
          safeLine("Ng\xE2n s\xE1ch", p.budgetSummary),
          safeLine("Nhi\xEAn li\u1EC7u", p.fuelsSummary),
          safeLine("Thanh to\xE1n", p.paymentSummary),
          p.downPaymentKrw != null && Number(p.downPaymentKrw) > 0 ? safeLine("Tr\u1EA3 tr\u01B0\u1EDBc d\u1EF1 ki\u1EBFn", formatKrw(p.downPaymentKrw)) : null,
          safeLine("Th\u1EDDi gian g\u1EEDi", timeText)
        ]),
        inlineButton: hasPartnerSite && !isPrimaryCopy ? null : buildSafeAdminButton(
          adminWebUrl,
          `/khach-hang-tim-xe/${encodeURIComponent(entityId)}`,
          "M\u1EDF y\xEAu c\u1EA7u trong Admin"
        )
      };
    }
    case "attendance.clock_in":
      return {
        html: clampHtmlLines([
          `\u{1F7E2} <b>NH\xC2N VI\xCAN V\xC0O L\xC0M</b>`,
          safeLine("T\xEAn nh\xE2n vi\xEAn", p.employeeName || "Nh\xE2n vi\xEAn"),
          safeLine("Gi\u1EDD v\xE0o l\xE0m", formatClockHhMm(p.checkInTime)),
          safeLine("Ng\xE0y ch\u1EA5m c\xF4ng", formatDisplayDateVi(p.workDate))
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, "/cham-cong", "Xem ch\u1EA5m c\xF4ng")
      };
    case "attendance.clock_out":
      return {
        html: clampHtmlLines([
          `\u{1F535} <b>NH\xC2N VI\xCAN RA V\u1EC0</b>`,
          safeLine("T\xEAn nh\xE2n vi\xEAn", p.employeeName || "Nh\xE2n vi\xEAn"),
          safeLine("Gi\u1EDD v\xE0o", formatClockHhMm(p.checkInTime) || "Ch\u01B0a c\xF3"),
          safeLine("Gi\u1EDD ra", formatClockHhMm(p.checkOutTime)),
          p.presenceDurationText ? safeLine("Th\u1EDDi gian hi\u1EC7n di\u1EC7n", p.presenceDurationText) : null
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, "/cham-cong", "Xem ch\u1EA5m c\xF4ng")
      };
    case "task.overdue": {
      const taskList = Array.isArray(p.tasks) ? p.tasks : [];
      const totalOverdue = Number(p.totalOverdue ?? taskList.length ?? 0);
      const lines = [
        `\u26A0\uFE0F <b>C\xD4NG VI\u1EC6C QU\xC1 H\u1EA0N</b>`,
        safeLine("T\u1ED5ng s\u1ED1 c\xF4ng vi\u1EC7c qu\xE1 h\u1EA1n", `${totalOverdue} c\xF4ng vi\u1EC7c`)
      ];
      if (taskList.length > 0) {
        taskList.forEach((t, idx) => {
          const assignee = escapeTelegramHtml(t.assigneeName || "Ch\u01B0a ph\xE2n c\xF4ng");
          const deadline = escapeTelegramHtml(t.deadlineDisplay || "Ch\u01B0a r\xF5");
          const overdue = escapeTelegramHtml(t.overdueDurationText || "Qu\xE1 h\u1EA1n");
          lines.push(
            `${idx + 1}. <b>C\xF4ng vi\u1EC7c</b>
   Ph\u1EE5 tr\xE1ch: ${assignee} | H\u1EA1n: ${deadline} (${overdue})`
          );
        });
        const rem = Number(p.remainingCount ?? 0);
        if (rem > 0) {
          lines.push(`<i>...v\xE0 c\xF2n ${rem} c\xF4ng vi\u1EC7c qu\xE1 h\u1EA1n kh\xE1c.</i>`);
        }
      } else {
        lines.push(
          safeLine("Ph\u1EE5 tr\xE1ch", p.assigneeName || "Ch\u01B0a ph\xE2n c\xF4ng"),
          safeLine("Deadline", [p.dueDate, p.dueTime].filter(Boolean).join(" ")),
          safeLine("Qu\xE1 h\u1EA1n", p.overdueDurationText)
        );
      }
      lines.push(safeLine("Th\u1EDDi gian t\u1ED5ng h\u1EE3p", timeText));
      return {
        html: clampHtmlLines(lines),
        inlineButton: buildSafeAdminButton(adminWebUrl, "/nhiem-vu", "M\u1EDF danh s\xE1ch c\xF4ng vi\u1EC7c")
      };
    }
    case "checksheet.completed":
      return {
        html: clampHtmlLines([
          `\u2705 <b>HO\xC0N TH\xC0NH CHECKSHEET</b>`,
          safeLine("T\xEAn xe", vehicleName),
          safeLine("Lo\u1EA1i phi\u1EBFu", p.checkType === "out" ? "\u0110\u1EA7u ra" : "\u0110\u1EA7u v\xE0o"),
          safeLine("Ng\u01B0\u1EDDi ki\u1EC3m tra", p.checkerName || "Ch\u01B0a r\xF5"),
          safeLine("Th\u1EDDi gian ho\xE0n th\xE0nh", timeText),
          p.issueCount !== void 0 && p.issueCount !== null ? safeLine("S\u1ED1 v\u1EA5n \u0111\u1EC1 ph\xE1t hi\u1EC7n", `${p.issueCount} v\u1EA5n \u0111\u1EC1`) : null
        ]),
        inlineButton: buildSafeAdminButton(
          adminWebUrl,
          p.vehicleId ? `/xe/${encodeURIComponent(String(p.vehicleId))}?tab=${p.checkType === "out" ? "checkout" : "checkin"}` : "/xe",
          "M\u1EDF checksheet"
        )
      };
    case "account.pending_approval":
      return {
        html: clampHtmlLines([
          `\u{1F464} <b>T\xC0I KHO\u1EA2N M\u1EDAI CH\u1EDC DUY\u1EC6T</b>`,
          safeLine("T\xEAn hi\u1EC3n th\u1ECB", p.staffName),
          safeLine("Th\u1EDDi gian \u0111\u0103ng k\xFD", timeText),
          safeLine("Tr\u1EA1ng th\xE1i", "Ch\u1EDD duy\u1EC7t")
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, "/nhan-vien", "Qu\u1EA3n l\xFD t\xE0i kho\u1EA3n")
      };
    case "reminder.songnung_expiring":
      return {
        html: clampHtmlLines([
          `\u26A0\uFE0F <b>S\u1EAEP H\u1EBET H\u1EA0N SONG N\u01AFNG</b>`,
          safeLine("Xe", vehicleName),
          safeLine("Ng\xE0y h\u1EBFt h\u1EA1n", p.expiryDate),
          p.daysRemaining !== void 0 ? safeLine("C\xF2n l\u1EA1i", `${p.daysRemaining} ng\xE0y`) : null,
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, "M\u1EDF h\u1ED3 s\u01A1 xe")
      };
    case "reminder.inspection_expiring":
      return {
        html: clampHtmlLines([
          `\u{1F527} <b>S\u1EAEP H\u1EBET H\u1EA0N \u0110\u0102NG KI\u1EC2M</b>`,
          safeLine("Xe", vehicleName),
          safeLine("Ng\xE0y h\u1EBFt h\u1EA1n", p.expiryDate),
          p.daysRemaining !== void 0 ? safeLine("C\xF2n l\u1EA1i", `${p.daysRemaining} ng\xE0y`) : null,
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, `/xe/${encodeURIComponent(entityId)}`, "M\u1EDF h\u1ED3 s\u01A1 xe")
      };
    case "report.daily":
      return {
        html: clampHtmlLines([
          `\u{1F4CA} <b>B\xC1O C\xC1O V\u1EACN H\xC0NH NG\xC0Y ${escapeTelegramHtml(p.reportDate || "")}</b>`,
          safeLine("Xe \u0111ang s\u1EB5n b\xE1n", p.availableCount),
          safeLine("Xe \u0111ang \u0111\u1EB7t c\u1ECDc", p.depositedCount),
          safeLine("Xe b\xE1n h\xF4m nay", p.soldTodayCount),
          safeLine("Y\xEAu c\u1EA7u t\xECm xe m\u1EDBi", p.newRequestsCount),
          safeLine("Vi\u1EC7c \u0111ang t\u1ED3n / qu\xE1 h\u1EA1n", `${p.pendingTasksCount ?? 0} / ${p.overdueTasksCount ?? 0}`),
          safeLine("Th\u1EDDi gian", timeText)
        ]),
        inlineButton: buildSafeAdminButton(adminWebUrl, "/", "Xem Dashboard")
      };
  }
}

// gara-bot-server/src/notifications/topicRouter.ts
var TopicRoutingError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "TopicRoutingError";
    this.code = code;
  }
};
function parseStrictPositiveTopicId(raw2) {
  if (!raw2 || !/^\d+$/.test(raw2.trim())) return 0;
  const parsed = Number(raw2.trim());
  if (!Number.isSafeInteger(parsed) || parsed <= 1) return 0;
  return parsed;
}
function parseStrictGroupChatId(raw2) {
  if (!raw2 || !/^-\d+$/.test(raw2.trim())) return 0;
  const parsed = Number(raw2.trim());
  if (!Number.isSafeInteger(parsed) || parsed >= 0) return 0;
  return parsed;
}
function readRuntimeEnv2(key, env2) {
  if (env2 && env2 !== process.env) {
    return env2[key];
  }
  const denoEnvGet = globalThis?.Deno?.env?.get;
  if (typeof denoEnvGet === "function") {
    try {
      const val = denoEnvGet(key);
      if (val !== void 0) return val;
    } catch {
    }
  }
  return (env2 ?? process.env)[key];
}
function loadTelegramHubConfigFromEnv(env2) {
  return {
    enabled: readRuntimeEnv2("ENABLE_TELEGRAM_NOTIFICATION_HUB", env2) === "true",
    botToken: (readRuntimeEnv2("TELEGRAM_HUB_BOT_TOKEN", env2) || "").trim(),
    chatId: parseStrictGroupChatId(readRuntimeEnv2("TELEGRAM_HUB_CHAT_ID", env2)),
    adminWebUrl: (readRuntimeEnv2("ADMIN_WEB_URL", env2) || readRuntimeEnv2("FRONTEND_URL", env2) || "https://admin-vtauto.vercel.app").trim(),
    topics: {
      vehicles: parseStrictPositiveTopicId(readRuntimeEnv2("TELEGRAM_TOPIC_VEHICLES", env2)),
      customers: parseStrictPositiveTopicId(readRuntimeEnv2("TELEGRAM_TOPIC_CUSTOMERS", env2)),
      staff: parseStrictPositiveTopicId(readRuntimeEnv2("TELEGRAM_TOPIC_STAFF", env2)),
      reminders: parseStrictPositiveTopicId(readRuntimeEnv2("TELEGRAM_TOPIC_REMINDERS", env2)),
      reports: parseStrictPositiveTopicId(readRuntimeEnv2("TELEGRAM_TOPIC_REPORTS", env2))
    }
  };
}
function resolveTopicRoute(topicKey, hubConfig = loadTelegramHubConfigFromEnv()) {
  if (!hubConfig.botToken) {
    throw new TopicRoutingError("bot_token_missing", "Thi\u1EBFu TELEGRAM_HUB_BOT_TOKEN");
  }
  if (!Number.isSafeInteger(hubConfig.chatId) || hubConfig.chatId >= 0) {
    throw new TopicRoutingError(
      "chat_id_missing_or_invalid",
      "TELEGRAM_HUB_CHAT_ID kh\xF4ng h\u1EE3p l\u1EC7 (b\u1EAFt bu\u1ED9c l\xE0 ID nh\xF3m ri\xEAng t\u01B0 d\u1EA1ng s\u1ED1 \xE2m)"
    );
  }
  const topicId = hubConfig.topics[topicKey];
  if (!Number.isSafeInteger(topicId) || topicId <= 1) {
    throw new TopicRoutingError(
      "topic_id_missing_or_invalid",
      `Thi\u1EBFu ho\u1EB7c sai Topic ID cho nh\xE1nh '${topicKey}' (tuy\u1EC7t \u0111\u1ED1i kh\xF4ng fallback sang General)`
    );
  }
  return {
    botToken: hubConfig.botToken,
    chatId: hubConfig.chatId,
    messageThreadId: topicId,
    topicKey,
    adminWebUrl: hubConfig.adminWebUrl
  };
}

// gara-bot-server/src/notifications/notificationWorker.ts
function computeRetryDelaySeconds(attemptCount, retryAfterSeconds, randomFn = Math.random) {
  const jitterRatio = 0.2 * Math.min(1, Math.max(0, randomFn()));
  if (typeof retryAfterSeconds === "number" && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.ceil(retryAfterSeconds * (1 + jitterRatio)) + 1;
  }
  const baseSeconds = 15 * Math.pow(2, Math.max(0, attemptCount - 1));
  const capped = Math.min(300, baseSeconds);
  return Math.max(5, Math.round(capped * (1 + jitterRatio)));
}
async function claimOutboxBatch(params) {
  const db = params.db ?? getDatabasePool();
  const batchSize = Math.min(50, Math.max(1, Math.floor(params.batchSize ?? 10)));
  const leaseSeconds = Math.min(300, Math.max(10, Math.floor(params.leaseSeconds ?? 45)));
  await db.query(
    `UPDATE public.notification_outbox SET status = 'uncertain', last_error_code = 'lease_expired_delivery_unknown',
       locked_by = NULL, locked_until = NULL, completed_at = now()
     WHERE status = 'processing' AND locked_until < now()`
  );
  const res = await db.query(
    `WITH candidates AS (
       SELECT id
       FROM public.notification_outbox
       WHERE status = 'pending' AND next_retry_at <= now()
         AND ($4::uuid IS NULL OR id = $4::uuid)
         AND NOT EXISTS (SELECT 1 FROM public.notification_deliveries d
                         WHERE d.outbox_id = notification_outbox.id AND d.delivery_status IN ('sent', 'uncertain'))
       ORDER BY next_retry_at ASC, created_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     UPDATE public.notification_outbox o
     SET status = 'processing',
         locked_by = $2,
         locked_until = now() + ($3 * interval '1 second'),
         attempt_count = o.attempt_count + 1
     FROM candidates c
     WHERE o.id = c.id
     RETURNING o.*`,
    [batchSize, params.workerId.slice(0, 100), leaseSeconds, params.outboxId ?? null]
  );
  return res.rows;
}
async function recordDeliveryAttempt(params) {
  await params.db.query(
    `INSERT INTO public.notification_deliveries (
       outbox_id, event_type, topic_key, telegram_topic_id,
       attempt_number, delivery_status, telegram_message_id,
       silent_mode, http_status, sanitized_error_code
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      params.outbox.id,
      params.outbox.event_type,
      params.outbox.topic_key,
      params.telegramTopicId,
      Math.max(1, params.outbox.attempt_count),
      params.deliveryStatus,
      params.telegramMessageId ?? null,
      params.silentMode,
      params.httpStatus ?? null,
      params.sanitizedErrorCode ?? null
    ]
  );
}
async function finalizeOutboxRow(params) {
  const isTerminal = ["sent", "failed", "uncertain", "skipped"].includes(params.status);
  if (isTerminal) {
    await params.db.query(
      `UPDATE public.notification_outbox
       SET status = $2,
           locked_by = NULL,
           locked_until = NULL,
           last_error_code = $3,
           completed_at = now()
       WHERE id = $1 AND status = 'processing'`,
      [params.outboxId, params.status, params.errorCode ?? null]
    );
    return;
  }
  const delay = Math.max(1, Math.floor(params.retryDelaySeconds ?? 15));
  await params.db.query(
    `UPDATE public.notification_outbox
     SET status = 'pending',
         locked_by = NULL,
         locked_until = NULL,
         last_error_code = $2,
         next_retry_at = now() + ($3 * interval '1 second')
     WHERE id = $1 AND status = 'processing'`,
    [params.outboxId, params.errorCode ?? null, delay]
  );
}
async function processOutboxOnce(options = {}) {
  const env2 = options.env ?? process.env;
  if (!isNotificationHubEnabled(env2)) {
    return {
      hubEnabled: false,
      claimed: 0,
      sent: 0,
      retried: 0,
      failed: 0,
      uncertain: 0,
      skipped: 0
    };
  }
  const db = options.db ?? getDatabasePool();
  const transport = options.transport ?? new FetchTelegramTransport();
  const hubConfig = options.hubConfig ?? loadTelegramHubConfigFromEnv(env2);
  const workerId = options.workerId || `worker-${process.pid}`;
  const now = options.now ?? /* @__PURE__ */ new Date();
  const claimedRows = await claimOutboxBatch({
    workerId,
    batchSize: options.batchSize ?? 10,
    leaseSeconds: options.leaseSeconds ?? 45,
    outboxId: options.outboxId,
    db
  });
  const summary = {
    hubEnabled: true,
    claimed: claimedRows.length,
    sent: 0,
    retried: 0,
    failed: 0,
    uncertain: 0,
    skipped: 0
  };
  if (claimedRows.length === 0) return summary;
  const settings = await getNotificationSettings(db);
  for (const row of claimedRows) {
    if (!isEventEnabledInSettings(row.event_type, settings)) {
      await recordDeliveryAttempt({
        db,
        outbox: row,
        telegramTopicId: hubConfig.topics[row.topic_key] || 0,
        deliveryStatus: "skipped",
        silentMode: false,
        sanitizedErrorCode: settings.enabled ? "event_disabled" : "settings_hub_disabled"
      });
      await finalizeOutboxRow({
        db,
        outboxId: row.id,
        status: "skipped",
        errorCode: settings.enabled ? "event_disabled" : "settings_hub_disabled"
      });
      summary.skipped += 1;
      continue;
    }
    let route;
    const rowSiteId = row.event_type === "customer_request.created" && row.payload?.siteId != null && String(row.payload.siteId).trim() !== "" && row.payload?.routeTarget !== "primary_copy" ? String(row.payload.siteId).trim() : null;
    if (rowSiteId) {
      if (!hubConfig.botToken) {
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: 0,
          deliveryStatus: "failed",
          silentMode: false,
          sanitizedErrorCode: "bot_token_missing"
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: "failed",
          errorCode: "bot_token_missing"
        });
        summary.failed += 1;
        continue;
      }
      const siteRes = await db.query(
        `SELECT id, telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_confirmed_at
         FROM public.white_label_sites
         WHERE id = $1
         LIMIT 1`,
        [rowSiteId]
      );
      const partnerSite = siteRes.rows[0];
      if (!partnerSite) {
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: 0,
          deliveryStatus: "failed",
          silentMode: false,
          sanitizedErrorCode: "partner_site_not_found"
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: "failed",
          errorCode: "partner_site_not_found"
        });
        summary.failed += 1;
        continue;
      }
      if (!partnerSite.telegram_enabled) {
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: 0,
          deliveryStatus: "skipped",
          silentMode: false,
          sanitizedErrorCode: "partner_telegram_disabled"
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: "skipped",
          errorCode: "partner_telegram_disabled"
        });
        summary.skipped += 1;
        continue;
      }
      const rawChatId = (partnerSite.telegram_chat_id || "").trim();
      const parsedChatId = /^-?[1-9]\d{4,18}$/.test(rawChatId) ? Number(rawChatId) : 0;
      const parsedTopicId = partnerSite.telegram_topic_id != null && Number.isSafeInteger(Number(partnerSite.telegram_topic_id)) && Number(partnerSite.telegram_topic_id) > 1 ? Number(partnerSite.telegram_topic_id) : void 0;
      if (!Number.isSafeInteger(parsedChatId) || parsedChatId === 0 || !partnerSite.telegram_confirmed_at) {
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: parsedTopicId ?? 0,
          deliveryStatus: "failed",
          silentMode: false,
          sanitizedErrorCode: "partner_telegram_invalid_or_unconfirmed"
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: "failed",
          errorCode: "partner_telegram_invalid_or_unconfirmed"
        });
        summary.failed += 1;
        continue;
      }
      route = {
        botToken: hubConfig.botToken,
        chatId: parsedChatId,
        messageThreadId: parsedTopicId,
        adminWebUrl: hubConfig.adminWebUrl
      };
    } else {
      try {
        route = resolveTopicRoute(row.topic_key, hubConfig);
      } catch (err) {
        const code = err instanceof TopicRoutingError ? err.code : "topic_routing_error";
        await recordDeliveryAttempt({
          db,
          outbox: row,
          telegramTopicId: 0,
          deliveryStatus: "failed",
          silentMode: false,
          sanitizedErrorCode: code
        });
        await finalizeOutboxRow({
          db,
          outboxId: row.id,
          status: "failed",
          errorCode: code
        });
        summary.failed += 1;
        continue;
      }
    }
    const { disableNotification } = resolveSilentDelivery(row.event_type, settings, now);
    let partnerLead = null;
    if (rowSiteId && row.event_type === "customer_request.created") {
      const leadRes = await db.query(
        `SELECT customer_name, phone_raw, phone_normalized, visa_type, custom_visa,
                needs_cosigner, custom_brand, custom_model, customer_note
         FROM public.vehicle_requests
         WHERE id = $1 AND site_id = $2
         LIMIT 1`,
        [row.entity_id, rowSiteId]
      );
      const lead = leadRes.rows[0];
      if (lead) {
        const visaSummary = lead.needs_cosigner ? "Nh\u1EDD ng\u01B0\u1EDDi \u0111\u1EE9ng t\xEAn h\u1ED9" : lead.visa_type === "other" ? lead.custom_visa || "Kh\xE1c" : lead.visa_type || "Ch\u01B0a ch\u1ECDn";
        partnerLead = {
          customerName: lead.customer_name,
          phoneFormatted: lead.phone_normalized ? formatKoreanPhone(lead.phone_normalized) : lead.phone_raw,
          visaSummary,
          customBrand: lead.custom_brand || null,
          customModel: lead.custom_model || null,
          customerNote: lead.customer_note || null
        };
      }
    }
    const rendered = renderNotificationMessage({
      eventType: row.event_type,
      entityId: row.entity_id,
      payload: row.payload || {},
      adminWebUrl: route.adminWebUrl,
      partnerLead
    });
    const result = await transport.sendMessage({
      botToken: route.botToken,
      chatId: route.chatId,
      messageThreadId: route.messageThreadId,
      text: rendered.html,
      parseMode: "HTML",
      disableNotification,
      inlineButton: rendered.inlineButton
    });
    if (result.outcome === "sent") {
      await recordDeliveryAttempt({
        db,
        outbox: row,
        telegramTopicId: route.messageThreadId ?? 0,
        deliveryStatus: "sent",
        telegramMessageId: result.messageId,
        silentMode: disableNotification,
        httpStatus: 200
      });
      await finalizeOutboxRow({
        db,
        outboxId: row.id,
        status: "sent"
      });
      summary.sent += 1;
      continue;
    }
    if (result.outcome === "uncertain") {
      const cleanErr2 = sanitizeTelegramError(result.errorCode, route.botToken);
      await recordDeliveryAttempt({
        db,
        outbox: row,
        telegramTopicId: route.messageThreadId ?? 0,
        deliveryStatus: "uncertain",
        silentMode: disableNotification,
        httpStatus: result.httpStatus,
        sanitizedErrorCode: cleanErr2
      });
      await finalizeOutboxRow({
        db,
        outboxId: row.id,
        status: "uncertain",
        errorCode: cleanErr2
      });
      summary.uncertain += 1;
      continue;
    }
    if (result.outcome === "permanent_error" || row.attempt_count >= row.max_attempts) {
      const cleanErr2 = sanitizeTelegramError(result.errorCode, route.botToken);
      await recordDeliveryAttempt({
        db,
        outbox: row,
        telegramTopicId: route.messageThreadId ?? 0,
        deliveryStatus: "failed",
        silentMode: disableNotification,
        httpStatus: result.httpStatus,
        sanitizedErrorCode: cleanErr2
      });
      await finalizeOutboxRow({
        db,
        outboxId: row.id,
        status: "failed",
        errorCode: cleanErr2
      });
      summary.failed += 1;
      continue;
    }
    const retryAfter = result.outcome === "rate_limited" ? result.retryAfterSeconds : void 0;
    const delaySeconds = computeRetryDelaySeconds(row.attempt_count, retryAfter, options.randomFn);
    const cleanErr = sanitizeTelegramError(result.errorCode, route.botToken);
    await recordDeliveryAttempt({
      db,
      outbox: row,
      telegramTopicId: route.messageThreadId ?? 0,
      deliveryStatus: "retry_scheduled",
      silentMode: disableNotification,
      httpStatus: result.httpStatus,
      sanitizedErrorCode: cleanErr
    });
    await finalizeOutboxRow({
      db,
      outboxId: row.id,
      status: "pending",
      errorCode: cleanErr,
      retryDelaySeconds: delaySeconds
    });
    summary.retried += 1;
  }
  return summary;
}
async function purgeExpiredNotificationHistory(params) {
  const days = Math.max(1, Math.floor(params?.retentionDays ?? 7));
  const db = params?.db ?? getDatabasePool();
  const delDeliveries = await db.query(
    `DELETE FROM public.notification_deliveries d
     USING public.notification_outbox o
     WHERE d.outbox_id = o.id
       AND d.delivery_status IN ('sent', 'skipped')
       AND o.status IN ('sent', 'skipped')
       AND d.sent_at < now() - ($1 * interval '1 day')`,
    [days]
  );
  const delOutbox = await db.query(
    `DELETE FROM public.notification_outbox
     WHERE status IN ('sent', 'skipped')
       AND completed_at IS NOT NULL
       AND completed_at < now() - ($1 * interval '1 day')`,
    [days]
  );
  return {
    deletedDeliveries: delDeliveries.rowCount ?? 0,
    deletedOutbox: delOutbox.rowCount ?? 0
  };
}

// gara-bot-server/src/controllers/publicVehicleRequests.controller.ts
var brandIdSchema = z6.string().trim().min(1).max(40);
var modelKeySchema = z6.string().trim().min(1).max(100);
var publicCarRequestSchema = z6.object({
  seats: z6.enum(SEAT_VALUES).nullable().optional().default(null),
  brands: z6.array(brandIdSchema).max(15).optional().default([]),
  otherBrand: z6.string().trim().max(80, "T\xEAn h\xE3ng nh\u1EADp tay t\u1ED1i \u0111a 80 k\xFD t\u1EF1").nullable().optional().default(null),
  models: z6.array(modelKeySchema).max(40).optional().default([]),
  otherModel: z6.string().trim().max(120, "T\xEAn d\xF2ng xe nh\u1EADp tay t\u1ED1i \u0111a 120 k\xFD t\u1EF1").nullable().optional().default(null),
  budgetMinKrw: z6.number().int().min(BUDGET_MIN_LIMIT_KRW).max(BUDGET_MAX_LIMIT_KRW),
  budgetMaxKrw: z6.number().int().min(BUDGET_MIN_LIMIT_KRW).max(BUDGET_MAX_LIMIT_KRW),
  fuels: z6.array(z6.enum(FUEL_VALUES)).max(6).optional().default([]),
  paymentMethod: z6.enum(PAYMENT_VALUES).nullable().optional().default(null),
  downPaymentKrw: z6.number().int().min(BUDGET_MIN_LIMIT_KRW).max(BUDGET_MAX_LIMIT_KRW).nullable().optional().default(null),
  otherNotes: z6.string().trim().max(500, "Ghi ch\xFA t\u1ED1i \u0111a 500 k\xFD t\u1EF1").nullable().optional().default(null),
  fullName: z6.string().trim().min(1, "Vui l\xF2ng nh\u1EADp h\u1ECD t\xEAn").max(100, "H\u1ECD t\xEAn t\u1ED1i \u0111a 100 k\xFD t\u1EF1"),
  visaType: z6.enum(VISA_VALUES).nullable().optional().default(null),
  otherVisa: z6.string().trim().max(60, "Lo\u1EA1i visa nh\u1EADp tay t\u1ED1i \u0111a 60 k\xFD t\u1EF1").nullable().optional().default(null),
  needsCosigner: z6.boolean().optional().default(false),
  phoneRaw: z6.string().trim().min(8, "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i qu\xE1 ng\u1EAFn").max(30, "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i qu\xE1 d\xE0i"),
  phoneNormalized: z6.string().trim().max(20).optional(),
  consentAccepted: z6.boolean(),
  privacyNoticeVersion: z6.string().trim().min(1).max(50),
  submittedAt: z6.string().trim().max(40).nullable().optional().default(null),
  idempotencyKey: z6.string().trim().min(16).max(80).optional(),
  _hp: z6.string().max(100).optional()
}).strict();
function validateAndNormalizeDomainPayload(rawBody) {
  if (rawBody.consentAccepted !== true) {
    throw new ServiceHttpError(
      400,
      "consent_required",
      "Vui l\xF2ng x\xE1c nh\u1EADn \u0111\u1ED3ng \xFD cung c\u1EA5p th\xF4ng tin \u0111\u1EC3 ch\xFAng t\xF4i li\xEAn h\u1EC7 t\u01B0 v\u1EA5n."
    );
  }
  if (rawBody.budgetMinKrw > rawBody.budgetMaxKrw) {
    throw new ServiceHttpError(
      400,
      "invalid_budget",
      "Ng\xE2n s\xE1ch t\u1ED1i thi\u1EC3u kh\xF4ng \u0111\u01B0\u1EE3c l\u1EDBn h\u01A1n ng\xE2n s\xE1ch t\u1ED1i \u0111a."
    );
  }
  let normalizedDownPayment = null;
  if (rawBody.paymentMethod === "downpayment_installment") {
    normalizedDownPayment = rawBody.downPaymentKrw ?? null;
  } else if (rawBody.downPaymentKrw !== null) {
    throw new ServiceHttpError(
      400,
      "invalid_down_payment",
      "Kho\u1EA3n tr\u1EA3 tr\u01B0\u1EDBc ch\u1EC9 \xE1p d\u1EE5ng khi ch\u1ECDn ph\u01B0\u01A1ng th\u1EE9c Tr\u1EA3 tr\u01B0\u1EDBc + g\xF3p."
    );
  }
  const uniqueBrands = Array.from(new Set(rawBody.brands));
  if (uniqueBrands.includes("any") && uniqueBrands.length > 1) {
    throw new ServiceHttpError(
      400,
      "invalid_brands",
      "L\u1EF1a ch\u1ECDn Kh\xF4ng quan tr\u1ECDng kh\xF4ng th\u1EC3 k\u1EBFt h\u1EE3p v\u1EDBi h\xE3ng xe c\u1EE5 th\u1EC3."
    );
  }
  for (const b of uniqueBrands) {
    if (b !== "any" && b !== "other" && !BRAND_BY_ID[b]) {
      throw new ServiceHttpError(400, "invalid_brand", `H\xE3ng xe kh\xF4ng h\u1EE3p l\u1EC7: ${b}`);
    }
  }
  const hasOtherBrand = uniqueBrands.includes("other");
  const cleanOtherBrand = hasOtherBrand ? rawBody.otherBrand?.trim() || null : null;
  if (hasOtherBrand && !cleanOtherBrand) {
    throw new ServiceHttpError(400, "invalid_other_brand", "Vui l\xF2ng nh\u1EADp t\xEAn h\xE3ng xe kh\xE1c.");
  }
  if (!hasOtherBrand && rawBody.otherBrand?.trim()) {
    throw new ServiceHttpError(
      400,
      "invalid_other_brand",
      "H\xE3ng xe nh\u1EADp tay kh\xF4ng kh\u1EDBp danh s\xE1ch h\xE3ng \u0111\xE3 ch\u1ECDn."
    );
  }
  const uniqueModels = Array.from(new Set(rawBody.models));
  if (uniqueModels.includes("any") && uniqueModels.length > 1) {
    throw new ServiceHttpError(
      400,
      "invalid_models",
      "L\u1EF1a ch\u1ECDn d\xF2ng xe Kh\xF4ng quan tr\u1ECDng kh\xF4ng th\u1EC3 k\u1EBFt h\u1EE3p v\u1EDBi d\xF2ng xe c\u1EE5 th\u1EC3."
    );
  }
  for (const m of uniqueModels) {
    if (m === "any" || m === "other") continue;
    const parsed = parseModelKey(m);
    if (!parsed) {
      throw new ServiceHttpError(400, "invalid_model", "\u0110\u1ECBnh d\u1EA1ng d\xF2ng xe kh\xF4ng h\u1EE3p l\u1EC7.");
    }
    const brandDef = BRAND_BY_ID[parsed.brandId];
    if (!brandDef || !brandDef.models.includes(parsed.modelName)) {
      throw new ServiceHttpError(
        400,
        "invalid_model",
        "D\xF2ng xe kh\xF4ng t\u1ED3n t\u1EA1i trong danh m\u1EE5c h\xE3ng t\u01B0\u01A1ng \u1EE9ng."
      );
    }
    if (!uniqueBrands.includes(parsed.brandId)) {
      throw new ServiceHttpError(
        400,
        "brand_model_mismatch",
        "D\xF2ng xe \u0111\xE3 ch\u1ECDn kh\xF4ng thu\u1ED9c c\xE1c h\xE3ng xe b\u1EA1n \u0111\xE3 ch\u1ECDn."
      );
    }
  }
  const hasOtherModel = uniqueModels.includes("other");
  const cleanOtherModel = hasOtherModel ? rawBody.otherModel?.trim() || null : null;
  if (hasOtherModel && !cleanOtherModel) {
    throw new ServiceHttpError(400, "invalid_other_model", "Vui l\xF2ng nh\u1EADp d\xF2ng xe kh\xE1c.");
  }
  const uniqueFuels = Array.from(new Set(rawBody.fuels));
  if (uniqueFuels.includes("any") && uniqueFuels.length > 1) {
    throw new ServiceHttpError(
      400,
      "invalid_fuels",
      "L\u1EF1a ch\u1ECDn nhi\xEAn li\u1EC7u Kh\xF4ng quan tr\u1ECDng kh\xF4ng th\u1EC3 k\u1EBFt h\u1EE3p v\u1EDBi l\u1EF1a ch\u1ECDn kh\xE1c."
    );
  }
  if (rawBody.needsCosigner && rawBody.visaType !== null) {
    throw new ServiceHttpError(
      400,
      "invalid_visa",
      "Kh\xF4ng th\u1EC3 v\u1EEBa ch\u1ECDn Nh\u1EDD ng\u01B0\u1EDDi \u0111\u1EE9ng t\xEAn h\u1ED9 v\u1EEBa ch\u1ECDn m\xE3 Visa."
    );
  }
  const cleanOtherVisa = rawBody.visaType === "other" ? rawBody.otherVisa?.trim() || null : null;
  if (rawBody.visaType === "other" && !cleanOtherVisa) {
    throw new ServiceHttpError(400, "invalid_other_visa", "Vui l\xF2ng nh\u1EADp lo\u1EA1i visa c\u1EE7a b\u1EA1n.");
  }
  const phoneParsed = parseAndValidateKoreanPhone(rawBody.phoneRaw);
  if (!phoneParsed.valid) {
    throw new ServiceHttpError(
      400,
      "invalid_phone",
      phoneParsed.errorMessage || "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i H\xE0n Qu\u1ED1c kh\xF4ng h\u1EE3p l\u1EC7."
    );
  }
  let validSubmittedAt = null;
  if (rawBody.submittedAt) {
    const dt = new Date(rawBody.submittedAt);
    if (Number.isNaN(dt.getTime())) {
      throw new ServiceHttpError(400, "invalid_submitted_at", "Th\u1EDDi gian g\u1EEDi kh\xF4ng h\u1EE3p l\u1EC7.");
    }
    validSubmittedAt = dt.toISOString();
  }
  return {
    seats: rawBody.seats ?? null,
    brands: uniqueBrands,
    otherBrand: cleanOtherBrand,
    models: uniqueModels,
    otherModel: cleanOtherModel,
    budgetMinKrw: rawBody.budgetMinKrw,
    budgetMaxKrw: rawBody.budgetMaxKrw,
    fuels: uniqueFuels,
    paymentMethod: rawBody.paymentMethod ?? null,
    downPaymentKrw: normalizedDownPayment,
    otherNotes: rawBody.otherNotes?.trim() || null,
    fullName: rawBody.fullName.trim(),
    visaType: rawBody.visaType ?? null,
    otherVisa: cleanOtherVisa,
    needsCosigner: Boolean(rawBody.needsCosigner),
    phoneRaw: rawBody.phoneRaw.trim(),
    phoneNormalized: phoneParsed.normalized,
    consentAccepted: true,
    privacyNoticeVersion: rawBody.privacyNoticeVersion.trim(),
    submittedAt: validSubmittedAt
  };
}
function isPublicCarRequestEnabled() {
  return process.env.ENABLE_PUBLIC_CAR_REQUEST !== "false";
}
async function postPublicVehicleRequest(req, res) {
  if (!isPublicCarRequestEnabled()) {
    return res.status(503).json({
      ok: false,
      error: "feature_disabled",
      message: "T\xEDnh n\u0103ng g\u1EEDi y\xEAu c\u1EA7u t\xECm xe \u0111ang t\u1EA1m b\u1EA3o tr\xEC. Qu\xFD kh\xE1ch vui l\xF2ng li\xEAn h\u1EC7 tr\u1EF1c ti\u1EBFp qua hotline ho\u1EB7c Zalo/Kakao."
    });
  }
  try {
    const headerIdempotency = req.headers["idempotency-key"];
    const rawKey = (typeof headerIdempotency === "string" ? headerIdempotency.trim() : "") || (typeof req.body?.idempotencyKey === "string" ? req.body.idempotencyKey.trim() : "");
    if (!rawKey || !/^[A-Za-z0-9_-]{16,80}$/.test(rawKey)) {
      return res.status(400).json({
        ok: false,
        error: "missing_idempotency_key",
        message: "Thi\u1EBFu ho\u1EB7c sai \u0111\u1ECBnh d\u1EA1ng m\xE3 ch\u1ED1ng tr\xF9ng phi\xEAn g\u1EEDi (Idempotency-Key)."
      });
    }
    const parsedBody = publicCarRequestSchema.parse(req.body);
    if (parsedBody._hp && parsedBody._hp.trim().length > 0) {
      return res.status(202).json({
        ok: true,
        data: {
          requestId: "accepted",
          requestCode: "VT-0000",
          createdAt: (/* @__PURE__ */ new Date()).toISOString(),
          deduplicated: false
        }
      });
    }
    const validatedInput = validateAndNormalizeDomainPayload(parsedBody);
    const clientIp = extractPublicClientIp(req);
    const siteContext = req.vehicleRequestSite ? {
      id: req.vehicleRequestSite.id,
      brandKey: req.vehicleRequestSite.brandKey,
      name: req.vehicleRequestSite.name
    } : null;
    const result = await createPublicVehicleRequest(validatedInput, rawKey, clientIp, siteContext);
    if (!result.deduplicated && isNotificationHubEnabled()) {
      try {
        await processOutboxOnce({ batchSize: 5 });
      } catch (notifyErr) {
        console.warn("[PublicVehicleRequest] Immediate outbox flush failed (kept for retry):", notifyErr?.message || "unknown");
      }
    }
    return res.status(result.deduplicated ? 200 : 201).json({
      ok: true,
      data: result
    });
  } catch (err) {
    if (err instanceof ZodError2) {
      const fields = err.issues.map((i) => ({
        field: i.path.join(".") || "body",
        message: i.message
      }));
      console.warn(
        "[PublicVehicleRequest] Validation failed fields:",
        fields.map((f) => f.field).join(", ")
      );
      return res.status(400).json({
        ok: false,
        error: "validation_error",
        message: fields[0]?.message || "D\u1EEF li\u1EC7u y\xEAu c\u1EA7u ch\u01B0a h\u1EE3p l\u1EC7.",
        errors: fields
      });
    }
    if (err instanceof ServiceHttpError) {
      if (err.extra?.retryAfterSeconds) {
        res.setHeader("Retry-After", String(err.extra.retryAfterSeconds));
      }
      return res.status(err.statusCode).json({
        ok: false,
        error: err.code,
        message: err.message,
        ...err.extra || {}
      });
    }
    console.error("[PublicVehicleRequest] Unexpected error:", err?.code || err?.message);
    return res.status(500).json({
      ok: false,
      error: "internal_server_error",
      message: "H\u1EC7 th\u1ED1ng \u0111ang b\u1EADn. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt."
    });
  }
}

// gara-bot-server/src/controllers/analytics.controller.ts
import { z as z7 } from "npm:zod@4.6.7";
var BOT_UA_RE = /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|headless|playwright|puppeteer|lighthouse|curl|wget|python-requests|axios|node-fetch|postman/i;
var EVENT_TYPES = [
  "page_view",
  "vehicle_view",
  "upcoming_vehicle_view",
  "contact_hotline",
  "contact_facebook",
  "contact_tiktok",
  "contact_messenger",
  "contact_zalo",
  "request_form_open",
  "request_submit"
];
var analyticsEventSchema = z7.object({
  eventType: z7.enum(EVENT_TYPES),
  sessionId: z7.string().trim().min(8).max(80),
  visitorId: z7.string().trim().min(8).max(80),
  pagePath: z7.string().trim().max(240).optional().default("/"),
  vehicleId: z7.string().trim().max(80).nullable().optional().default(null),
  referrerHost: z7.string().trim().max(120).nullable().optional().default(null),
  utmSource: z7.string().trim().max(80).nullable().optional().default(null),
  utmMedium: z7.string().trim().max(80).nullable().optional().default(null),
  utmCampaign: z7.string().trim().max(120).nullable().optional().default(null),
  deviceType: z7.enum(["mobile", "tablet", "desktop"]).optional().default("desktop"),
  siteAttributionToken: z7.string().max(1024).optional()
}).strict();
var sessionRateMap = /* @__PURE__ */ new Map();
function checkSessionRateLimit(sessionId) {
  const now = Date.now();
  const entry = sessionRateMap.get(sessionId);
  if (!entry || now > entry.resetAt) {
    sessionRateMap.set(sessionId, { count: 1, resetAt: now + 6e4 });
    if (sessionRateMap.size > 5e3) {
      for (const [k, v] of sessionRateMap.entries()) {
        if (now > v.resetAt) sessionRateMap.delete(k);
      }
    }
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count += 1;
  return true;
}
function isLocalhostOrigin(origin) {
  try {
    const u = new URL(origin);
    return u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "0.0.0.0";
  } catch {
    return false;
  }
}
async function resolvePublicSiteKey(req, attributionToken) {
  const rawOrigin = req.get("Origin") || req.get("Referer") || "";
  const origin = canonicalOrigin(rawOrigin);
  if (origin && isLocalhostOrigin(origin)) {
    return null;
  }
  if (attributionToken) {
    const verified = verifySiteAttributionToken(attributionToken);
    if (verified) {
      const check = await query(
        `SELECT id, origin, enabled FROM white_label_sites WHERE id::text = $1 AND enabled = true LIMIT 1`,
        [verified.siteId]
      );
      const row = check.rows[0];
      if (row && row.origin) {
        const siteCandidates = originCandidates(row.origin);
        const tokenMatchesSite = originCandidates(verified.origin).some((c) => siteCandidates.includes(c));
        const originMatchesSite = !origin || originCandidates(origin).some((c) => siteCandidates.includes(c));
        if (tokenMatchesSite && originMatchesSite) {
          return { siteKey: String(row.id), siteOrigin: canonicalOrigin(row.origin) || verified.origin };
        }
      }
    }
  }
  if (!origin) return null;
  const site = await findEnabledSite(origin);
  if (site) {
    return { siteKey: String(site.id), siteOrigin: canonicalOrigin(site.origin) || origin };
  }
  const configuredPrimary = canonicalOrigin(process.env.PRIMARY_PUBLIC_ORIGIN || "");
  const primaryMatches = configuredPrimary && originCandidates(origin).some((c) => originCandidates(configuredPrimary).includes(c));
  if (isReservedPrimaryOrigin(origin) || primaryMatches) {
    return { siteKey: "vtauto", siteOrigin: origin };
  }
  return null;
}
async function postPublicAnalyticsEvent(req, res) {
  try {
    const ua = String(req.get("User-Agent") || "");
    if (!ua || BOT_UA_RE.test(ua)) {
      return res.status(202).json({ ok: true, ignored: true });
    }
    const parsed = analyticsEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "invalid_analytics_event" });
    }
    const ev = parsed.data;
    if (!checkSessionRateLimit(ev.sessionId)) {
      return res.status(429).json({ ok: false, error: "rate_limited" });
    }
    const resolved = await resolvePublicSiteKey(req, ev.siteAttributionToken);
    if (!resolved) {
      const rawOrigin = req.get("Origin") || req.get("Referer") || "";
      const origin = canonicalOrigin(rawOrigin);
      if (origin && isLocalhostOrigin(origin)) {
        return res.status(202).json({ ok: true, ignored: true });
      }
      return res.status(403).json({ ok: false, error: "unrecognized_site" });
    }
    if (ev.eventType === "page_view" || ev.eventType === "vehicle_view" || ev.eventType === "upcoming_vehicle_view") {
      const dup = await query(
        `SELECT 1 FROM public.website_analytics_events
         WHERE site_key = $1
           AND session_id = $2
           AND event_type = $3
           AND page_path = $4
           AND COALESCE(vehicle_id, '') = COALESCE($5, '')
           AND created_at >= now() - interval '3 seconds'
         LIMIT 1`,
        [resolved.siteKey, ev.sessionId, ev.eventType, ev.pagePath, ev.vehicleId]
      );
      if (dup.rows.length > 0) {
        return res.status(202).json({ ok: true, deduplicated: true });
      }
    }
    await query(
      `INSERT INTO public.website_analytics_events
         (site_key, site_origin, event_type, session_id, visitor_id, page_path, vehicle_id, referrer_host, utm_source, utm_medium, utm_campaign, device_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        resolved.siteKey,
        resolved.siteOrigin,
        ev.eventType,
        ev.sessionId,
        ev.visitorId,
        ev.pagePath,
        ev.vehicleId,
        ev.referrerHost,
        ev.utmSource,
        ev.utmMedium,
        ev.utmCampaign,
        ev.deviceType
      ]
    );
    if (Math.random() < 0.01) {
      void query(`DELETE FROM public.website_analytics_events WHERE created_at < now() - interval '180 days'`).catch(
        () => {
        }
      );
    }
    return res.status(202).json({ ok: true });
  } catch (err) {
    if (err?.code === "42P01") {
      return res.status(202).json({ ok: true, pendingMigration: true });
    }
    console.error("[Analytics] postPublicAnalyticsEvent error:", err?.message || err);
    return res.status(500).json({ ok: false, error: "analytics_error" });
  }
}
var VALID_TIMEZONES = /* @__PURE__ */ new Set(["Asia/Seoul", "Asia/Ho_Chi_Minh", "UTC"]);
function parseDateRange(reqQuery) {
  const tzRaw = typeof reqQuery.tz === "string" ? reqQuery.tz : "Asia/Seoul";
  const tz = VALID_TIMEZONES.has(tzRaw) ? tzRaw : "Asia/Seoul";
  const nowParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(/* @__PURE__ */ new Date());
  const todayStr = nowParts;
  const addDays = (ymd, delta) => {
    const [y, m, d] = ymd.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return dt.toISOString().slice(0, 10);
  };
  const preset = typeof reqQuery.preset === "string" ? reqQuery.preset : "7d";
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (preset === "today") return { preset, fromDate: todayStr, toDate: todayStr, tz };
  if (preset === "yesterday") {
    const y = addDays(todayStr, -1);
    return { preset, fromDate: y, toDate: y, tz };
  }
  if (preset === "30d") return { preset, fromDate: addDays(todayStr, -29), toDate: todayStr, tz };
  if (preset === "90d") return { preset, fromDate: addDays(todayStr, -89), toDate: todayStr, tz };
  if (preset === "custom") {
    const fromQ = typeof reqQuery.from === "string" && dateRe.test(reqQuery.from) ? reqQuery.from : addDays(todayStr, -6);
    const toQ = typeof reqQuery.to === "string" && dateRe.test(reqQuery.to) ? reqQuery.to : todayStr;
    return fromQ <= toQ ? { preset, fromDate: fromQ, toDate: toQ, tz } : { preset, fromDate: toQ, toDate: fromQ, tz };
  }
  return { preset: "7d", fromDate: addDays(todayStr, -6), toDate: todayStr, tz };
}
async function querySiteAnalyticsReport(opts) {
  const { preset, fromDate, toDate, tz } = parseDateRange({
    preset: opts.preset,
    from: opts.from,
    to: opts.to,
    tz: opts.tz
  });
  const siteFilterSql = opts.siteKeys ? `site_key = ANY($3)` : `TRUE`;
  const baseParams = [fromDate, toDate, ...opts.siteKeys ? [opts.siteKeys] : []];
  const dateCond = (alias) => {
    const col = alias ? `${alias}.created_at` : "created_at";
    return `(${col} AT TIME ZONE '${tz}')::date BETWEEN $1::date AND $2::date`;
  };
  const dateCondSql = dateCond();
  try {
    const [summaryRes, activeRes, startRes, trendsRes, sourcesRes, devicesRes, topVehiclesRes, hoursRes] = await Promise.all([
      query(
        `SELECT
             COUNT(*)::int AS total_events,
             COUNT(DISTINCT visitor_id)::int AS unique_visitors,
             COUNT(DISTINCT session_id)::int AS sessions,
             COUNT(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
             COUNT(*) FILTER (WHERE event_type = 'vehicle_view')::int AS vehicle_views,
             COUNT(*) FILTER (WHERE event_type = 'upcoming_vehicle_view')::int AS upcoming_vehicle_views,
             COUNT(*) FILTER (WHERE event_type = 'contact_hotline')::int AS contact_hotline,
             COUNT(*) FILTER (WHERE event_type = 'contact_facebook')::int AS contact_facebook,
             COUNT(*) FILTER (WHERE event_type = 'contact_tiktok')::int AS contact_tiktok,
             COUNT(*) FILTER (WHERE event_type = 'contact_messenger')::int AS contact_messenger,
             COUNT(*) FILTER (WHERE event_type = 'contact_zalo')::int AS contact_zalo,
             COUNT(*) FILTER (WHERE event_type = 'request_form_open')::int AS request_form_opens,
             COUNT(*) FILTER (WHERE event_type = 'request_submit')::int AS submitted_requests
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}`,
        baseParams
      ),
      query(
        `SELECT COUNT(DISTINCT session_id)::int AS active_visitors
           FROM public.website_analytics_events
           WHERE created_at >= now() - interval '5 minutes'
             AND ${opts.siteKeys ? `site_key = ANY($1)` : `TRUE`}`,
        opts.siteKeys ? [opts.siteKeys] : []
      ),
      query(
        `SELECT MIN(created_at) AS tracking_start_date
           FROM public.website_analytics_events
           WHERE ${opts.siteKeys ? `site_key = ANY($1)` : `TRUE`}`,
        opts.siteKeys ? [opts.siteKeys] : []
      ),
      query(
        `SELECT
             to_char((created_at AT TIME ZONE '${tz}')::date, 'YYYY-MM-DD') AS day,
             COUNT(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
             COUNT(DISTINCT session_id)::int AS sessions,
             COUNT(DISTINCT visitor_id)::int AS unique_visitors,
             COUNT(*) FILTER (WHERE event_type = 'vehicle_view')::int AS vehicle_views,
             COUNT(*) FILTER (WHERE event_type LIKE 'contact_%')::int AS contact_clicks,
             COUNT(*) FILTER (WHERE event_type = 'request_submit')::int AS submitted_requests
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}
           GROUP BY 1
           ORDER BY 1 ASC`,
        baseParams
      ),
      query(
        `SELECT
             COALESCE(NULLIF(utm_source, ''), NULLIF(referrer_host, ''), 'Tr\u1EF1c ti\u1EBFp (Direct)') AS source,
             COUNT(DISTINCT session_id)::int AS sessions,
             COUNT(*) FILTER (WHERE event_type = 'page_view')::int AS page_views
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}
           GROUP BY 1
           ORDER BY sessions DESC, page_views DESC
           LIMIT 10`,
        baseParams
      ),
      query(
        `SELECT
             device_type,
             COUNT(DISTINCT session_id)::int AS sessions
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}
           GROUP BY device_type`,
        baseParams
      ),
      query(
        `SELECT
             e.vehicle_id,
             COALESCE(v.model, 'Xe kh\xF4ng x\xE1c \u0111\u1ECBnh') AS model,
             v.brand,
             v.year,
             COUNT(*)::int AS views
           FROM public.website_analytics_events e
           LEFT JOIN public.vehicles v ON v.id::text = e.vehicle_id
           WHERE ${dateCond("e")}
             AND ${opts.siteKeys ? `e.site_key = ANY($3)` : `TRUE`}
             AND e.event_type IN ('vehicle_view', 'upcoming_vehicle_view')
             AND e.vehicle_id IS NOT NULL
           GROUP BY e.vehicle_id, v.model, v.brand, v.year
           ORDER BY views DESC
           LIMIT 10`,
        baseParams
      ),
      query(
        `SELECT
             EXTRACT(HOUR FROM (created_at AT TIME ZONE '${tz}'))::int AS hour,
             COUNT(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
             COUNT(DISTINCT session_id)::int AS sessions
           FROM public.website_analytics_events
           WHERE ${dateCondSql} AND ${siteFilterSql}
           GROUP BY 1
           ORDER BY 1 ASC`,
        baseParams
      )
    ]);
    const s = summaryRes.rows[0] || {};
    const sessions = Number(s.sessions || 0);
    const submittedRequests = Number(s.submitted_requests || 0);
    const requestFormOpens = Number(s.request_form_opens || 0);
    const contactBreakdown = {
      hotline: Number(s.contact_hotline || 0),
      facebook: Number(s.contact_facebook || 0),
      tiktok: Number(s.contact_tiktok || 0),
      messenger: Number(s.contact_messenger || 0),
      zalo: Number(s.contact_zalo || 0)
    };
    const contactClicks = contactBreakdown.hotline + contactBreakdown.facebook + contactBreakdown.tiktok + contactBreakdown.messenger + contactBreakdown.zalo;
    const deviceMap = { mobile: 0, tablet: 0, desktop: 0 };
    for (const row of devicesRes.rows) {
      const k = String(row.device_type);
      if (k in deviceMap) deviceMap[k] = Number(row.sessions || 0);
    }
    let siteComparison = [];
    if (opts.includeComparison) {
      const compRes = await query(
        `SELECT
           e.site_key,
           COALESCE(w.name, CASE WHEN e.site_key = 'vtauto' THEN 'VT AUTO (Web ch\xEDnh)' ELSE e.site_key END) AS site_name,
           COUNT(DISTINCT e.session_id)::int AS sessions,
           COUNT(*) FILTER (WHERE e.event_type = 'page_view')::int AS page_views,
           COUNT(DISTINCT e.visitor_id)::int AS unique_visitors,
           COUNT(*) FILTER (WHERE e.event_type LIKE 'contact_%')::int AS contact_clicks,
           COUNT(*) FILTER (WHERE e.event_type = 'request_submit')::int AS submitted_requests
         FROM public.website_analytics_events e
         LEFT JOIN public.white_label_sites w ON w.id::text = e.site_key
         WHERE ${dateCond("e")}
         GROUP BY e.site_key, site_name
         ORDER BY sessions DESC`,
        [fromDate, toDate]
      );
      siteComparison = compRes.rows.map((r) => {
        const sess = Number(r.sessions || 0);
        const reqs = Number(r.submitted_requests || 0);
        return {
          siteKey: String(r.site_key),
          siteName: String(r.site_name),
          sessions: sess,
          pageViews: Number(r.page_views || 0),
          uniqueVisitors: Number(r.unique_visitors || 0),
          contactClicks: Number(r.contact_clicks || 0),
          submittedRequests: reqs,
          conversionRate: sess > 0 ? Number((reqs / sess * 100).toFixed(2)) : 0
        };
      });
    }
    return {
      range: { preset, fromDate, toDate, tz },
      hasData: Number(s.total_events || 0) > 0,
      trackingStartDate: startRes.rows[0]?.tracking_start_date ? new Date(startRes.rows[0].tracking_start_date).toISOString() : null,
      retentionDays: 180,
      summary: {
        estimatedUniqueVisitors: Number(s.unique_visitors || 0),
        totalPageViews: Number(s.page_views || 0),
        sessions,
        estimatedActiveVisitors: Number(activeRes.rows[0]?.active_visitors || 0),
        vehicleDetailViews: Number(s.vehicle_views || 0),
        upcomingVehicleViews: Number(s.upcoming_vehicle_views || 0),
        contactClicks,
        contactBreakdown,
        requestFormOpens,
        submittedRequests,
        conversionRate: sessions > 0 ? Number((submittedRequests / sessions * 100).toFixed(2)) : 0,
        formCompletionRate: requestFormOpens > 0 ? Number((submittedRequests / requestFormOpens * 100).toFixed(2)) : 0
      },
      trends: trendsRes.rows.map((r) => ({
        date: String(r.day),
        pageViews: Number(r.page_views || 0),
        sessions: Number(r.sessions || 0),
        uniqueVisitors: Number(r.unique_visitors || 0),
        vehicleViews: Number(r.vehicle_views || 0),
        contactClicks: Number(r.contact_clicks || 0),
        submittedRequests: Number(r.submitted_requests || 0)
      })),
      trafficSources: sourcesRes.rows.map((r) => ({
        source: String(r.source),
        sessions: Number(r.sessions || 0),
        pageViews: Number(r.page_views || 0)
      })),
      devices: deviceMap,
      topVehicles: topVehiclesRes.rows.map((r) => ({
        vehicleId: String(r.vehicle_id),
        model: String(r.model || ""),
        brand: r.brand ? String(r.brand) : null,
        year: r.year != null ? Number(r.year) : null,
        views: Number(r.views || 0)
      })),
      peakHours: hoursRes.rows.map((r) => ({
        hour: Number(r.hour),
        pageViews: Number(r.page_views || 0),
        sessions: Number(r.sessions || 0)
      })),
      siteComparison
    };
  } catch (err) {
    if (err?.code === "42P01") {
      return {
        range: { preset, fromDate, toDate, tz },
        hasData: false,
        pendingMigration: true,
        trackingStartDate: null,
        retentionDays: 180,
        summary: {
          estimatedUniqueVisitors: 0,
          totalPageViews: 0,
          sessions: 0,
          estimatedActiveVisitors: 0,
          vehicleDetailViews: 0,
          upcomingVehicleViews: 0,
          contactClicks: 0,
          contactBreakdown: { hotline: 0, facebook: 0, tiktok: 0, messenger: 0, zalo: 0 },
          requestFormOpens: 0,
          submittedRequests: 0,
          conversionRate: 0,
          formCompletionRate: 0
        },
        trends: [],
        trafficSources: [],
        devices: { mobile: 0, tablet: 0, desktop: 0 },
        topVehicles: [],
        peakHours: [],
        siteComparison: []
      };
    }
    throw err;
  }
}

// gara-bot-server/src/routes/public.routes.ts
var router14 = Router14();
router14.get("/vehicles", getPublicVehicles);
router14.get("/upcoming-vehicles", getPublicUpcomingVehicles);
router14.get("/vehicles/:id", getPublicVehicleById);
router14.get("/images", getAllPublicImages);
router14.get("/vehicles/:id/images", getPublicVehicleImages);
router14.get("/settings", getPublicSettings);
router14.get("/options", getPublicOptionDefs);
router14.get("/branding", requirePublicSite, (req, res) => {
  const site = req.whiteLabelSite;
  const requestOrigin = canonicalOrigin(req.get("Origin") ?? req.query?.origin) || site.origin;
  const resolvedUi = resolveSiteUiVersion(site.ui_version, site.brand_key, false, Boolean(site.auto_update_ui));
  return res.json({
    ok: true,
    data: {
      id: site.id,
      brand_key: site.brand_key,
      origin: requestOrigin,
      name: site.name,
      enabled: site.enabled,
      uiVersion: resolvedUi.id,
      uiFamily: resolvedUi.family,
      autoUpdateUi: Boolean(site.auto_update_ui),
      branding: publicBranding(site.branding),
      carRequestEnabled: true,
      siteAttributionToken: signSiteAttributionToken({ ...site, origin: requestOrigin })
    }
  });
});
router14.post("/vehicle-requests", rejectPreviewCredentials, resolveVehicleRequestSite, postPublicVehicleRequest);
router14.post("/analytics/event", rejectPreviewCredentials, postPublicAnalyticsEvent);
var public_routes_default = router14;

// gara-bot-server/src/routes/vehicleRequests.routes.ts
import { Router as Router15 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/vehicleRequests.controller.ts
import { z as z8, ZodError as ZodError3 } from "npm:zod@4.6.7";
var uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function assertValidUuid(id) {
  if (!uuidRegex.test(id)) {
    throw new ServiceHttpError(400, "invalid_id", "M\xE3 \u0111\u1ECBnh danh y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7.");
  }
}
var listQuerySchema = z8.object({
  page: z8.coerce.number().int().min(1).max(1e3).optional().default(1),
  limit: z8.coerce.number().int().min(1).max(50).optional().default(20),
  search: z8.string().trim().max(100).optional(),
  status: z8.enum(VEHICLE_REQUEST_STATUS_VALUES).optional(),
  brand: z8.string().trim().max(40).optional(),
  model: z8.string().trim().max(60).optional(),
  budgetMin: z8.coerce.number().int().min(0).max(1e8).optional(),
  budgetMax: z8.coerce.number().int().min(0).max(1e8).optional(),
  assignedTo: z8.string().trim().max(40).optional(),
  siteId: z8.string().trim().max(30).optional()
});
var updateStatusSchema = z8.object({
  status: z8.enum(VEHICLE_REQUEST_STATUS_VALUES),
  note: z8.string().trim().max(500, "Ghi ch\xFA t\u1ED1i \u0111a 500 k\xFD t\u1EF1").nullable().optional()
});
var assignSchema = z8.object({
  assignedTo: z8.string().uuid("M\xE3 nh\xE2n vi\xEAn kh\xF4ng h\u1EE3p l\u1EC7").nullable()
});
var addNoteSchema = z8.object({
  note: z8.string().trim().min(1, "Vui l\xF2ng nh\u1EADp n\u1ED9i dung ghi ch\xFA").max(500, "Ghi ch\xFA t\u1ED1i \u0111a 500 k\xFD t\u1EF1")
});
function handleError(res, err, context) {
  if (err instanceof ZodError3) {
    return res.status(400).json({
      ok: false,
      error: "validation_error",
      message: err.issues[0]?.message || "D\u1EEF li\u1EC7u kh\xF4ng h\u1EE3p l\u1EC7."
    });
  }
  if (err instanceof ServiceHttpError) {
    return res.status(err.statusCode).json({
      ok: false,
      error: err.code,
      message: err.message
    });
  }
  console.error(`[VehicleRequestsAdmin:${context}] Error:`, err?.code || err?.message);
  return res.status(500).json({
    ok: false,
    error: "internal_server_error",
    message: "Kh\xF4ng th\u1EC3 x\u1EED l\xFD y\xEAu c\u1EA7u l\xFAc n\xE0y."
  });
}
async function getStats(req, res) {
  try {
    const data = await getVehicleRequestStats();
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, "getStats");
  }
}
async function getStorageMetrics(req, res) {
  try {
    const data = await getVehicleRequestStorageMetrics();
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, "getStorageMetrics");
  }
}
async function listRequests(req, res) {
  try {
    const parsed = listQuerySchema.parse(req.query);
    if (parsed.assignedTo && parsed.assignedTo !== "unassigned" && !uuidRegex.test(parsed.assignedTo)) {
      throw new ServiceHttpError(400, "invalid_assigned_to", "B\u1ED9 l\u1ECDc nh\xE2n vi\xEAn kh\xF4ng h\u1EE3p l\u1EC7.");
    }
    if (parsed.siteId && parsed.siteId !== "vt_auto" && !/^[1-9]\d{0,17}$/.test(parsed.siteId)) {
      throw new ServiceHttpError(400, "invalid_site_id", "B\u1ED9 l\u1ECDc website kh\xF4ng h\u1EE3p l\u1EC7.");
    }
    const data = await listVehicleRequests(parsed);
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, "listRequests");
  }
}
async function getRequestDetail(req, res) {
  try {
    assertValidUuid(req.params.id);
    const data = await getVehicleRequestById(req.params.id);
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, "getRequestDetail");
  }
}
async function patchRequestStatus(req, res) {
  try {
    assertValidUuid(req.params.id);
    const parsed = updateStatusSchema.parse(req.body);
    const actor = { id: req.user.id, name: req.user.name };
    const data = await updateVehicleRequestStatus(
      req.params.id,
      parsed.status,
      parsed.note ?? null,
      actor
    );
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, "patchRequestStatus");
  }
}
async function patchRequestAssign(req, res) {
  try {
    assertValidUuid(req.params.id);
    const parsed = assignSchema.parse(req.body);
    const actor = { id: req.user.id, name: req.user.name };
    const data = await assignVehicleRequest(req.params.id, parsed.assignedTo, actor);
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, "patchRequestAssign");
  }
}
async function postRequestNote(req, res) {
  try {
    assertValidUuid(req.params.id);
    const parsed = addNoteSchema.parse(req.body);
    const actor = { id: req.user.id, name: req.user.name };
    const data = await addVehicleRequestNote(req.params.id, parsed.note, actor);
    return res.status(201).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, "postRequestNote");
  }
}
async function getRequestMatches(req, res) {
  try {
    assertValidUuid(req.params.id);
    const data = await findMatchingVehicles(req.params.id);
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, "getRequestMatches");
  }
}

// gara-bot-server/src/routes/vehicleRequests.routes.ts
var router15 = Router15();
router15.use(authenticateJwt, requireAdmin);
router15.get("/stats", getStats);
router15.get("/storage-metrics", getStorageMetrics);
router15.get("/", listRequests);
router15.get("/:id", getRequestDetail);
router15.get("/:id/matches", getRequestMatches);
router15.patch("/:id/status", patchRequestStatus);
router15.patch("/:id/assign", patchRequestAssign);
router15.post("/:id/notes", postRequestNote);
var vehicleRequests_routes_default = router15;

// gara-bot-server/src/routes/branding.routes.ts
import { Router as Router16 } from "npm:express@4.21.2";
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import { z as z9 } from "npm:zod@4.6.7";

// gara-bot-server/src/utils/siteActivityLog.ts
var SITE_FIELD_LABELS = {
  brand_key: "M\xE3 th\u01B0\u01A1ng hi\u1EC7u",
  name: "T\xEAn website",
  origin: "T\xEAn mi\u1EC1n website",
  status: "Tr\u1EA1ng th\xE1i website",
  siteName: "T\xEAn th\u01B0\u01A1ng hi\u1EC7u",
  slogan: "Slogan",
  logoUrl: "Logo",
  faviconUrl: "Favicon",
  primaryColor: "M\xE0u ch\u1EE7 \u0111\u1EA1o",
  socialTitle: "Ti\xEAu \u0111\u1EC1 SEO",
  socialDescription: "M\xF4 t\u1EA3 SEO",
  socialImageUrl: "\u1EA2nh chia s\u1EBB (OG)",
  phoneDisplay: "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i",
  phoneRaw: "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i (g\u1ECDi)",
  address1: "\u0110\u1ECBa ch\u1EC9 1",
  address2: "\u0110\u1ECBa ch\u1EC9 2",
  facebookUrl: "Facebook",
  messengerUrl: "Messenger",
  zaloUrl: "Zalo",
  kakaoUrl: "KakaoTalk",
  tiktokUrl: "TikTok",
  tiktokDisplay: "TikTok hi\u1EC3n th\u1ECB",
  telegram_chat_id: "Telegram Chat ID",
  telegram_topic_id: "Telegram Topic ID",
  telegram_enabled: "B\u1EADt th\xF4ng b\xE1o Telegram",
  telegram_copy_primary: "G\u1EEDi b\u1EA3n sao v\u1EC1 VT AUTO"
};
function maskTelegramValue(value) {
  if (value === null || value === void 0) return null;
  const raw2 = String(value).trim();
  if (!raw2) return null;
  if (raw2.length <= 4) return "***";
  if (raw2.startsWith("-100") && raw2.length > 8) {
    return `-100***${raw2.slice(-4)}`;
  }
  if (raw2.length <= 6) {
    return `***${raw2.slice(-2)}`;
  }
  return `${raw2.slice(0, 2)}***${raw2.slice(-3)}`;
}
function normalizeComparable(value) {
  if (value === null || value === void 0) return null;
  if (typeof value === "boolean") return value;
  const s = String(value).trim();
  return s === "" ? null : s;
}
function buildSiteChangeEntries(previous, next, fields, options) {
  const sensitive = options?.sensitiveFields;
  const changes = [];
  for (const field of fields) {
    const prevVal = normalizeComparable(previous[field]);
    const nextVal = normalizeComparable(next[field]);
    if (prevVal === nextVal) continue;
    const kind = prevVal === null ? "added" : nextVal === null ? "removed" : "changed";
    const isSensitive = sensitive?.has(field) ?? false;
    changes.push({
      field,
      label: SITE_FIELD_LABELS[field] || field,
      kind,
      previous: isSensitive ? maskTelegramValue(prevVal) : prevVal,
      next: isSensitive ? maskTelegramValue(nextVal) : nextVal
    });
  }
  return changes;
}

// gara-bot-server/src/routes/branding.routes.ts
var router16 = Router16();
var ACTIVATION_OTP_TTL_HOURS = 24;
var RESET_OTP_TTL_MINUTES = 15;
var siteBaseShape = {
  brand_key: z9.string().trim().min(1).max(120),
  origin: z9.string().max(500).refine((value) => canonicalOrigin(value) !== null).nullable(),
  name: z9.string().trim().min(1).max(120),
  enabled: z9.boolean().optional(),
  status: z9.enum(["draft", "active", "disabled"]).optional(),
  branding: brandingSchema
};
function validateSiteLifecycle(site) {
  return (site.status !== void 0 || site.enabled !== void 0) && (site.status !== "active" || site.origin !== null) && (site.enabled !== true || site.origin !== null) && (site.status === void 0 || site.enabled === void 0 || site.enabled === (site.status === "active"));
}
var siteSchema = z9.object({
  ...siteBaseShape,
  ui_version: z9.string().trim().min(1).max(49).optional()
}).strict().refine(validateSiteLifecycle);
var siteUpdateSchema = z9.object({
  ...siteBaseShape,
  ...concurrencyMetadataSchema.shape
}).strict().refine(validateSiteLifecycle);
var inviteSchema = z9.object({
  email: z9.string().trim().email().max(200),
  purpose: z9.enum(["activation", "password_reset"]).optional()
}).strict();
function hashToken(rawToken) {
  return createHash("sha256").update(rawToken).digest("hex");
}
function generateInvitePin() {
  return String(randomInt(1e5, 1e6));
}
function hashOtp(siteId, email, purpose, otp) {
  return createHmac("sha256", config.jwt.secret).update(`${siteId}:${email.toLowerCase()}:${purpose}:${otp}`).digest("hex");
}
function isPrimarySiteRow(row) {
  return row.brand_key === "vtauto" || row.branding?.isPrimaryVtAuto === true;
}
async function logSiteActivity(siteId, actorUserId, actorEmail, action, details = {}) {
  await query(
    `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [siteId, actorUserId || null, actorEmail || null, action, JSON.stringify(details)]
  );
}
var uiVersionUpdateSchema = z9.object({
  uiVersion: z9.string().trim().min(1).max(49).optional(),
  uiCode: z9.string().trim().min(2).max(80).optional(),
  autoUpdateUi: z9.boolean().optional(),
  rollback: z9.boolean().optional()
}).strict();
var uiCloneResolveSchema = z9.object({
  uiCode: z9.string().trim().min(2).max(80),
  targetSiteId: z9.string().trim().min(1).max(40).optional()
}).strict();
router16.use(authenticateJwt, requireAdmin);
router16.get("/ui-registry", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json({ ok: true, data: UI_VERSION_REGISTRY });
});
router16.post("/ui-clone/resolve", async (req, res, next) => {
  const parsed = uiCloneResolveSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_ui_code",
      message: "M\xE3 giao di\u1EC7n kh\xF4ng h\u1EE3p l\u1EC7."
    });
  }
  try {
    let targetSiteCode = "partner";
    let targetIsPrimary = false;
    const targetSiteId = parsed.data.targetSiteId;
    if (targetSiteId === "vtauto") {
      targetSiteCode = "vtauto";
      targetIsPrimary = true;
    } else if (targetSiteId && /^[1-9]\d{0,17}$/.test(targetSiteId)) {
      const targetRes = await query(
        "SELECT brand_key, branding FROM white_label_sites WHERE id = $1 LIMIT 1",
        [targetSiteId]
      );
      if (!targetRes.rows.length) {
        return res.status(404).json({ ok: false, error: "not_found", message: "Kh\xF4ng t\xECm th\u1EA5y website \u0111\xEDch." });
      }
      targetIsPrimary = isPrimarySiteRow(targetRes.rows[0]);
      targetSiteCode = targetIsPrimary ? "vtauto" : targetRes.rows[0].brand_key;
    }
    const resolved = parseAndResolveUiShareCode(parsed.data.uiCode, targetSiteCode, targetIsPrimary);
    if (!resolved.ok) {
      return res.status(400).json({
        ok: false,
        error: resolved.error,
        message: resolved.message
      });
    }
    let sourceSiteName = resolved.sourceSiteCode || "H\u1EC7 th\u1ED1ng";
    if (resolved.sourceSiteCode === "vtauto") {
      const vtRes = await query("SELECT site_name FROM website_settings WHERE id = 1 LIMIT 1");
      sourceSiteName = (vtRes.rows[0]?.site_name || "").trim() || "DXEHAN";
    } else if (resolved.sourceSiteCode) {
      const srcRes = await query(
        "SELECT name FROM white_label_sites WHERE lower(brand_key) = $1 LIMIT 1",
        [resolved.sourceSiteCode]
      );
      if (srcRes.rows[0]?.name) {
        sourceSiteName = srcRes.rows[0].name;
      }
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      ok: true,
      data: {
        uiCode: resolved.normalizedCode,
        sourceSiteCode: resolved.sourceSiteCode,
        sourceSiteName,
        requestedVersionId: resolved.requestedVersionId,
        targetVersion: {
          id: resolved.targetVersion.id,
          name: resolved.targetVersion.name,
          family: resolved.targetVersion.family,
          description: resolved.targetVersion.description,
          immutable: Boolean(resolved.targetVersion.immutable),
          revision: resolved.targetVersion.revision || null,
          sourceVersionId: resolved.targetVersion.sourceVersionId || null
        }
      }
    });
  } catch (err) {
    return next(err);
  }
});
router16.get("/sites", async (_req, res, next) => {
  try {
    const result = await query("SELECT * FROM white_label_sites ORDER BY id");
    res.setHeader("Cache-Control", "no-store");
    const rows = result.rows.map((row) => ({
      ...row,
      ui_version: resolveSiteUiVersion(
        row.ui_version,
        row.brand_key,
        isPrimarySiteRow(row),
        Boolean(row.auto_update_ui)
      ).id,
      auto_update_ui: Boolean(row.auto_update_ui)
    }));
    return res.json({ ok: true, data: rows });
  } catch (err) {
    return next(err);
  }
});
router16.put("/sites/:id/ui-version", async (req, res, next) => {
  const parsed = uiVersionUpdateSchema.safeParse(req.body);
  if (!parsed.success || !/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({
      ok: false,
      error: "invalid_ui_version_payload",
      message: "Y\xEAu c\u1EA7u c\u1EADp nh\u1EADt phi\xEAn b\u1EA3n giao di\u1EC7n kh\xF4ng h\u1EE3p l\u1EC7."
    });
  }
  try {
    const prevRes = await query(
      "SELECT id, brand_key, branding, ui_version, previous_ui_version, auto_update_ui FROM white_label_sites WHERE id = $1 LIMIT 1",
      [req.params.id]
    );
    if (!prevRes.rows.length) return res.status(404).json({ ok: false, error: "not_found" });
    const prev = prevRes.rows[0];
    const isPrimary = isPrimarySiteRow(prev);
    const computed = computeUiVersionUpdate({
      currentVersion: prev.ui_version,
      previousVersion: prev.previous_ui_version,
      currentAutoUpdate: Boolean(prev.auto_update_ui),
      siteCode: prev.brand_key,
      isPrimaryVtAuto: isPrimary,
      input: parsed.data
    });
    if (!computed.ok) {
      return res.status(400).json({
        ok: false,
        error: computed.error,
        message: computed.message
      });
    }
    const updated = await query(
      `UPDATE white_label_sites
       SET ui_version = $1,
           previous_ui_version = $2,
           auto_update_ui = $3,
           updated_at = now()
       WHERE id = $4
       RETURNING *`,
      [computed.nextUiVersion, computed.nextPreviousUiVersion, computed.nextAutoUpdateUi, req.params.id]
    );
    await logSiteActivity(
      req.params.id,
      req.user?.id,
      req.user?.email,
      parsed.data.rollback ? "ui_version_rollback" : parsed.data.uiCode ? "ui_version_cloned" : "ui_version_updated",
      {
        previousVersion: prev.ui_version,
        nextVersion: computed.nextUiVersion,
        autoUpdateUi: computed.nextAutoUpdateUi,
        ...computed.clonedFromCode ? { uiCode: computed.clonedFromCode } : {}
      }
    );
    res.setHeader("Cache-Control", "no-store");
    return res.json({ ok: true, data: updated.rows[0] });
  } catch (err) {
    return next(err);
  }
});
router16.put("/sites/:id/about", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: "invalid_site_id", message: "ID website kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  const parsed = aboutPageConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_about_config",
      message: "D\u1EEF li\u1EC7u trang Gi\u1EDBi thi\u1EC7u kh\xF4ng h\u1EE3p l\u1EC7.",
      details: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
    });
  }
  try {
    const updated = await query(
      `UPDATE white_label_sites
       SET branding = jsonb_set(COALESCE(branding, '{}'::jsonb), '{aboutConfig}', $1::jsonb, true),
           updated_at = now()
       WHERE id = $2
       RETURNING *`,
      [JSON.stringify(parsed.data), req.params.id]
    );
    if (!updated.rows.length) {
      return res.status(404).json({ ok: false, error: "not_found" });
    }
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "about_updated", {
      menuLabel: parsed.data.menuLabel,
      enabled: parsed.data.enabled
    });
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      ok: true,
      data: {
        aboutConfig: parsed.data,
        site: updated.rows[0]
      }
    });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites", async (req, res, next) => {
  const parsed = siteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_site",
      message: "D\u1EEF li\u1EC7u t\u1EA1o website kh\xF4ng h\u1EE3p l\u1EC7."
    });
  }
  const rawKey = parsed.data.brand_key.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{1,58}$/.test(rawKey)) {
    return res.status(400).json({
      ok: false,
      error: "invalid_brand_key",
      message: "M\xE3 website ch\u1EC9 g\u1ED3m ch\u1EEF th\u01B0\u1EDDng a-z, s\u1ED1 0-9, d\u1EA5u g\u1EA1ch d\u01B0\u1EDBi (_) ho\u1EB7c g\u1EA1ch ngang (-), t\u1ED1i thi\u1EC3u 2 k\xFD t\u1EF1."
    });
  }
  if (rawKey === "vtauto") {
    return res.status(409).json({
      ok: false,
      error: "brand_key_exists",
      message: "M\xE3 website vtauto thu\u1ED9c website ch\xEDnh."
    });
  }
  const requestedUi = parsed.data.ui_version || "v1";
  const validatedUi = validateRequestedUiVersion(requestedUi, rawKey, false);
  if (!validatedUi) {
    return res.status(400).json({
      ok: false,
      error: "invalid_ui_version",
      message: "Giao di\u1EC7n kh\u1EDFi t\u1EA1o kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c kh\xF4ng t\u01B0\u01A1ng th\xEDch v\u1EDBi website \u0111\u1ED1i t\xE1c."
    });
  }
  const { origin, name, branding } = parsed.data;
  const status = parsed.data.status ?? (parsed.data.enabled ? "active" : "draft");
  const initialBranding = { siteName: name, ...branding || {} };
  try {
    if (origin) {
      if (isReservedPrimaryOrigin(origin)) {
        return res.status(409).json({ ok: false, error: "origin_reserved", message: "Kh\xF4ng th\u1EC3 s\u1EED d\u1EE5ng t\xEAn mi\u1EC1n c\u1EE7a website ch\xEDnh." });
      }
      const conflict = await findConflictingSiteByOrigin(origin);
      if (conflict) {
        return res.status(409).json({ ok: false, error: "origin_exists", message: `T\xEAn mi\u1EC1n n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c g\xE1n cho website ${conflict.name}.` });
      }
    }
    const result = await query(
      "INSERT INTO white_label_sites (brand_key, origin, name, enabled, status, branding, ui_version, auto_update_ui) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,false) RETURNING *",
      [rawKey, origin, name, status === "active", status, JSON.stringify(initialBranding), validatedUi.id]
    );
    await logSiteActivity(String(result.rows[0].id), req.user?.id, req.user?.email, "site_created", {
      brand_key: rawKey,
      ui_version: validatedUi.id,
      auto_update_ui: false
    });
    return res.status(201).json({ ok: true, data: result.rows[0] });
  } catch (err) {
    if (err.code === "23505") {
      return res.status(409).json({
        ok: false,
        error: err.constraint === "white_label_sites_brand_key_key" ? "brand_key_exists" : "origin_exists",
        message: err.constraint === "white_label_sites_brand_key_key" ? "M\xE3 website n\xE0y \u0111\xE3 t\u1ED3n t\u1EA1i. Vui l\xF2ng ch\u1ECDn m\xE3 kh\xE1c." : "T\xEAn mi\u1EC1n n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c s\u1EED d\u1EE5ng cho website kh\xE1c."
      });
    }
    return next(err);
  }
});
router16.put("/sites/:id", async (req, res, next) => {
  const parsed = siteUpdateSchema.safeParse(req.body);
  if (!parsed.success || !/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({
      ok: false,
      error: "invalid_site",
      message: "D\u1EEF li\u1EC7u website kh\xF4ng h\u1EE3p l\u1EC7.",
      details: parsed.success ? [{ path: "id", message: "Invalid site ID" }] : parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
    });
  }
  const { brand_key, origin, name, branding, baseUpdatedAt, baseBranding, baseName, forceOverwrite } = parsed.data;
  const status = parsed.data.status ?? (parsed.data.enabled ? "active" : "disabled");
  try {
    if (origin) {
      if (isReservedPrimaryOrigin(origin)) {
        return res.status(409).json({ ok: false, error: "origin_reserved", message: "Kh\xF4ng th\u1EC3 s\u1EED d\u1EE5ng t\xEAn mi\u1EC1n c\u1EE7a website ch\xEDnh." });
      }
      const conflict = await findConflictingSiteByOrigin(origin, req.params.id);
      if (conflict) {
        return res.status(409).json({ ok: false, error: "origin_exists", message: `T\xEAn mi\u1EC1n n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c g\xE1n cho website ${conflict.name}.` });
      }
    }
    const prevRes = await query(
      "SELECT brand_key, origin, name, status, branding, updated_at FROM white_label_sites WHERE id = $1 LIMIT 1",
      [req.params.id]
    );
    if (!prevRes.rows.length) return res.status(404).json({ ok: false, error: "not_found" });
    const prev = prevRes.rows[0];
    let finalName = name;
    let finalBranding = branding;
    let autoMergedFields = [];
    if (baseUpdatedAt) {
      const allKeys = Array.from(/* @__PURE__ */ new Set([...Object.keys(prev.branding || {}), ...Object.keys(branding || {}), ...Object.keys(baseBranding || {})]));
      const { mergeConcurrentBranding: mergeConcurrentBranding2 } = await Promise.resolve().then(() => (init_brandingMerge(), brandingMerge_exports));
      const mergeRes = mergeConcurrentBranding2({
        currentName: prev.name,
        currentBranding: prev.branding || {},
        currentUpdatedAt: prev.updated_at,
        incomingName: name,
        incomingBranding: finalBranding,
        baseUpdatedAt,
        baseBranding,
        baseName,
        allowedKeys: allKeys,
        forceOverwrite
      });
      if (!mergeRes.ok) {
        return res.status(409).json({
          ok: false,
          error: "branding_conflict",
          message: "Website v\u1EEBa \u0111\u01B0\u1EE3c \u0111\u1ED1i t\xE1c ho\u1EB7c qu\u1EA3n tr\u1ECB vi\xEAn kh\xE1c c\u1EADp nh\u1EADt \u1EDF c\xF9ng m\u1EE5c d\u1EEF li\u1EC7u.",
          conflicts: mergeRes.conflicts,
          serverSite: prev
        });
      }
      finalName = mergeRes.mergedName;
      finalBranding = mergeRes.mergedBranding;
      autoMergedFields = mergeRes.autoMergedFields;
    }
    const result = await query(
      "UPDATE white_label_sites SET brand_key=$1, origin=$2, name=$3, enabled=$4, status=$5, branding=$6::jsonb, updated_at=now() WHERE id=$7 RETURNING *",
      [brand_key, origin, finalName, status === "active", status, JSON.stringify(finalBranding), req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ ok: false, error: "not_found" });
    const brandingFields2 = Array.from(/* @__PURE__ */ new Set([...Object.keys(prev.branding || {}), ...Object.keys(finalBranding || {})]));
    const changes = buildSiteChangeEntries(
      { brand_key: prev.brand_key, origin: prev.origin, name: prev.name, status: prev.status, ...prev.branding || {} },
      { brand_key, origin, name: finalName, status, ...finalBranding || {} },
      ["brand_key", "origin", "name", "status", ...brandingFields2]
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "site_updated", { changes, autoMergedFields });
    return res.json({ ok: true, data: result.rows[0], autoMergedFields });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ ok: false, error: err.constraint === "white_label_sites_brand_key_key" ? "brand_key_exists" : "origin_exists" });
    return next(err);
  }
});
router16.get("/sites/:id/history", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: "invalid_site" });
  try {
    const result = await query(
      `SELECT id, actor_user_id, actor_email, action, details, created_at
       FROM public.white_label_activity_logs
       WHERE site_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.params.id]
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});
router16.get("/sites/:id/managers", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: "invalid_site" });
  try {
    const siteCheck = await query("SELECT id FROM public.white_label_sites WHERE id = $1", [req.params.id]);
    if (!siteCheck.rows.length) return res.status(404).json({ ok: false, error: "not_found" });
    await query(
      `UPDATE public.white_label_invitations
       SET status = 'expired'
       WHERE site_id = $1 AND status = 'pending' AND expires_at <= now()`,
      [req.params.id]
    );
    const [invitations, members, activityLogs] = await Promise.all([
      query(
        `SELECT id, site_id, email, COALESCE(purpose, 'activation') AS purpose, status, expires_at, accepted_at, revoked_at, created_at
         FROM public.white_label_invitations
         WHERE site_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [req.params.id]
      ),
      query(
        `SELECT m.id, m.site_id, m.user_id, m.role, m.status, m.accepted_at, m.revoked_at, m.created_at,
                u.name AS user_name, u.email AS user_email, u.role AS user_role
         FROM public.white_label_site_members m
         JOIN public.users u ON u.id = m.user_id
         WHERE m.site_id = $1
         ORDER BY m.created_at DESC`,
        [req.params.id]
      ),
      query(
        `SELECT id, site_id, actor_email, action, details, created_at
         FROM public.white_label_activity_logs
         WHERE site_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [req.params.id]
      )
    ]);
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      ok: true,
      data: {
        invitations: invitations.rows,
        members: members.rows,
        activityLogs: activityLogs.rows
      }
    });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites/:id/invitations", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: "invalid_site" });
  const parsed = inviteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "invalid_email" });
  const email = parsed.data.email.toLowerCase();
  const purpose = parsed.data.purpose || "activation";
  try {
    const siteCheck = await query(
      "SELECT id, name, brand_key, branding FROM public.white_label_sites WHERE id = $1",
      [req.params.id]
    );
    if (!siteCheck.rows.length) return res.status(404).json({ ok: false, error: "not_found" });
    if (isPrimarySiteRow(siteCheck.rows[0])) {
      return res.status(403).json({
        ok: false,
        error: "primary_site_forbidden",
        message: "Kh\xF4ng m\u1EDF \u0111\u0103ng k\xFD ho\u1EB7c c\u1EA5p OTP Partner cho website ch\xEDnh."
      });
    }
    const existingUserRes = await query(
      "SELECT id, role, disabled FROM public.users WHERE lower(email) = $1 LIMIT 1",
      [email]
    );
    const existingUser = existingUserRes.rows[0] || null;
    if (existingUser?.disabled) {
      return res.status(409).json({
        ok: false,
        error: "account_disabled",
        message: "T\xE0i kho\u1EA3n n\xE0y \u0111ang b\u1ECB v\xF4 hi\u1EC7u h\xF3a."
      });
    }
    if (purpose === "password_reset") {
      if (!existingUser) {
        return res.status(404).json({
          ok: false,
          error: "user_not_found",
          message: "Email n\xE0y ch\u01B0a c\xF3 t\xE0i kho\u1EA3n ho\u1EA1t \u0111\u1ED9ng tr\xEAn h\u1EC7 th\u1ED1ng."
        });
      }
      const memberRes = await query(
        `SELECT id FROM public.white_label_site_members
         WHERE site_id = $1 AND user_id = $2 AND revoked_at IS NULL
         LIMIT 1`,
        [req.params.id, existingUser.id]
      );
      if (!memberRes.rows.length) {
        return res.status(403).json({
          ok: false,
          error: "not_site_member",
          message: "T\xE0i kho\u1EA3n n\xE0y kh\xF4ng c\xF3 quy\u1EC1n qu\u1EA3n l\xFD website n\xE0y."
        });
      }
    }
    await query(
      `UPDATE public.white_label_invitations
       SET status = 'revoked', revoked_at = now()
       WHERE site_id = $1 AND lower(email) = $2 AND COALESCE(purpose, 'activation') = $3 AND status = 'pending'`,
      [req.params.id, email, purpose]
    );
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const otp = generateInvitePin();
    const pinHash = hashOtp(req.params.id, email, purpose, otp);
    const ttlMs = purpose === "password_reset" ? RESET_OTP_TTL_MINUTES * 60 * 1e3 : ACTIVATION_OTP_TTL_HOURS * 3600 * 1e3;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    const inserted = await query(
      `INSERT INTO public.white_label_invitations (site_id, email, purpose, token_hash, pin_hash, pin_attempts, status, expires_at, invited_by_user_id)
       VALUES ($1, $2, $3, $4, $5, 0, 'pending', $6, $7)
       RETURNING id, site_id, email, COALESCE(purpose, 'activation') AS purpose, status, expires_at, created_at`,
      [req.params.id, email, purpose, tokenHash, pinHash, expiresAt, req.user?.id || null]
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, purpose === "password_reset" ? "reset_otp_created" : "activation_otp_created", {
      email,
      purpose,
      targetRole: existingUser?.role || "partner",
      existingAccount: Boolean(existingUser)
    });
    res.setHeader("Cache-Control", "no-store");
    return res.status(201).json({
      ok: true,
      data: {
        invitation: inserted.rows[0],
        otp,
        invitePin: otp,
        purpose,
        expiresAt
      }
    });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites/:id/invitations/:invitationId/resend", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.invitationId)) {
    return res.status(400).json({ ok: false, error: "invalid_request", message: "Y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  try {
    const existing = await query(
      `SELECT i.id, i.email, COALESCE(i.purpose, 'activation') AS purpose, i.status, s.name AS site_name
       FROM public.white_label_invitations i
       JOIN public.white_label_sites s ON s.id = i.site_id
       WHERE i.id = $1 AND i.site_id = $2
       LIMIT 1`,
      [req.params.invitationId, req.params.id]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ ok: false, error: "invitation_not_found", message: "Kh\xF4ng t\xECm th\u1EA5y m\xE3 OTP n\xE0y." });
    }
    if (existing.rows[0].status === "accepted") {
      return res.status(409).json({ ok: false, error: "invitation_already_accepted", message: "M\xE3 OTP n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c s\u1EED d\u1EE5ng." });
    }
    const email = existing.rows[0].email.toLowerCase();
    const purpose = existing.rows[0].purpose === "password_reset" ? "password_reset" : "activation";
    await query(
      `UPDATE public.white_label_invitations
       SET status = 'revoked', revoked_at = now()
       WHERE site_id = $1 AND lower(email) = $2 AND COALESCE(purpose, 'activation') = $3 AND status = 'pending'`,
      [req.params.id, email, purpose]
    );
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const otp = generateInvitePin();
    const pinHash = hashOtp(req.params.id, email, purpose, otp);
    const ttlMs = purpose === "password_reset" ? RESET_OTP_TTL_MINUTES * 60 * 1e3 : ACTIVATION_OTP_TTL_HOURS * 3600 * 1e3;
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    const inserted = await query(
      `INSERT INTO public.white_label_invitations (site_id, email, purpose, token_hash, pin_hash, pin_attempts, status, expires_at, invited_by_user_id)
       VALUES ($1, $2, $3, $4, $5, 0, 'pending', $6, $7)
       RETURNING id, site_id, email, COALESCE(purpose, 'activation') AS purpose, status, expires_at, created_at`,
      [req.params.id, email, purpose, tokenHash, pinHash, expiresAt, req.user?.id || null]
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "otp_regenerated", { email, purpose });
    res.setHeader("Cache-Control", "no-store");
    return res.status(201).json({
      ok: true,
      data: {
        invitation: inserted.rows[0],
        otp,
        invitePin: otp,
        purpose,
        expiresAt
      }
    });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites/:id/invitations/:invitationId/revoke", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.invitationId)) {
    return res.status(400).json({ ok: false, error: "invalid_request", message: "Y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  try {
    const existing = await query(
      `SELECT id, email, status FROM public.white_label_invitations WHERE id = $1 AND site_id = $2 LIMIT 1`,
      [req.params.invitationId, req.params.id]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ ok: false, error: "invitation_not_found", message: "Kh\xF4ng t\xECm th\u1EA5y l\u1EDDi m\u1EDDi n\xE0y. Danh s\xE1ch s\u1EBD \u0111\u01B0\u1EE3c l\xE0m m\u1EDBi." });
    }
    const current = existing.rows[0];
    if (current.status === "accepted") {
      return res.status(409).json({ ok: false, error: "invitation_already_accepted", message: "L\u1EDDi m\u1EDDi n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c \u0111\u1ED1i t\xE1c ch\u1EA5p nh\u1EADn n\xEAn kh\xF4ng th\u1EC3 thu h\u1ED3i." });
    }
    if (current.status === "revoked") {
      return res.json({ ok: true, data: { id: current.id, email: current.email, status: "revoked" } });
    }
    const updated = await query(
      `UPDATE public.white_label_invitations
       SET status = 'revoked', revoked_at = now()
       WHERE id = $1 AND site_id = $2
       RETURNING id, email`,
      [req.params.invitationId, req.params.id]
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "invitation_revoked", {
      email: updated.rows[0].email
    });
    return res.json({ ok: true, data: { ...updated.rows[0], status: "revoked" } });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites/:id/invitations/:invitationId/archive", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.invitationId)) {
    return res.status(400).json({ ok: false, error: "invalid_request", message: "Y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  try {
    const existing = await query(
      `SELECT id, email, status, expires_at FROM public.white_label_invitations WHERE id = $1 AND site_id = $2 LIMIT 1`,
      [req.params.invitationId, req.params.id]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ ok: false, error: "invitation_not_found", message: "Kh\xF4ng t\xECm th\u1EA5y l\u1EDDi m\u1EDDi n\xE0y." });
    }
    const current = existing.rows[0];
    const isExpired = current.status === "pending" && new Date(current.expires_at).getTime() <= Date.now();
    if (!["expired", "revoked"].includes(current.status) && !isExpired) {
      return res.status(409).json({
        ok: false,
        error: "invitation_not_archivable",
        message: "Ch\u1EC9 c\xF3 th\u1EC3 l\u01B0u tr\u1EEF l\u1EDDi m\u1EDDi \u0111\xE3 h\u1EBFt h\u1EA1n ho\u1EB7c \u0111\xE3 thu h\u1ED3i."
      });
    }
    await query(
      `DELETE FROM public.white_label_invitations WHERE id = $1 AND site_id = $2`,
      [req.params.invitationId, req.params.id]
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "invitation_archived", {
      email: current.email,
      previousStatus: isExpired ? "expired" : current.status
    });
    return res.json({ ok: true, data: { id: current.id, archived: true } });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites/:id/members/:memberId/revoke", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.memberId)) {
    return res.status(400).json({ ok: false, error: "invalid_request", message: "Y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  try {
    const updated = await query(
      `UPDATE public.white_label_site_members
       SET status = 'revoked', revoked_at = now(), updated_at = now()
       WHERE id = $1 AND site_id = $2 AND status = 'active'
       RETURNING id, user_id`,
      [req.params.memberId, req.params.id]
    );
    if (!updated.rows.length) {
      return res.status(404).json({ ok: false, error: "member_not_found", message: "Kh\xF4ng t\xECm th\u1EA5y quy\u1EC1n truy c\u1EADp \u0111ang ho\u1EA1t \u0111\u1ED9ng." });
    }
    const userId = updated.rows[0].user_id;
    const otherActive = await query(
      `SELECT 1 FROM public.white_label_site_members WHERE user_id = $1 AND status = 'active' LIMIT 1`,
      [userId]
    );
    if (!otherActive.rows.length) {
      await query(
        `UPDATE public.users SET disabled = true WHERE id = $1 AND role = 'partner'`,
        [userId]
      );
    }
    const userRow = await query("SELECT email FROM public.users WHERE id = $1 LIMIT 1", [userId]);
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "access_revoked", {
      email: userRow.rows[0]?.email || ""
    });
    return res.json({ ok: true, data: { id: updated.rows[0].id, status: "revoked" } });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites/:id/members/:memberId/restore", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.memberId)) {
    return res.status(400).json({ ok: false, error: "invalid_request", message: "Y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  try {
    const updated = await query(
      `UPDATE public.white_label_site_members
       SET status = 'active', revoked_at = NULL, updated_at = now()
       WHERE id = $1 AND site_id = $2 AND status = 'revoked'
       RETURNING id, user_id`,
      [req.params.memberId, req.params.id]
    );
    if (!updated.rows.length) {
      return res.status(404).json({ ok: false, error: "member_not_found", message: "Kh\xF4ng t\xECm th\u1EA5y quy\u1EC1n truy c\u1EADp \u0111\xE3 thu h\u1ED3i \u0111\u1EC3 kh\xF4i ph\u1EE5c." });
    }
    const userId = updated.rows[0].user_id;
    await query(
      `UPDATE public.users SET disabled = false, status = 'approved' WHERE id = $1 AND role = 'partner'`,
      [userId]
    );
    const userRow = await query("SELECT email FROM public.users WHERE id = $1 LIMIT 1", [userId]);
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "access_restored", {
      email: userRow.rows[0]?.email || ""
    });
    return res.json({ ok: true, data: { id: updated.rows[0].id, status: "active" } });
  } catch (err) {
    return next(err);
  }
});
router16.delete("/sites/:id/members/:memberId", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id) || !/^[0-9a-f-]{36}$/i.test(req.params.memberId)) {
    return res.status(400).json({ ok: false, error: "invalid_request", message: "Y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const memberRes = await client.query(
      `SELECT m.id, m.user_id, m.status, u.email
       FROM public.white_label_site_members m
       JOIN public.users u ON u.id = m.user_id
       WHERE m.id = $1 AND m.site_id = $2
       FOR UPDATE OF m`,
      [req.params.memberId, req.params.id]
    );
    if (!memberRes.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ ok: false, error: "member_not_found", message: "Kh\xF4ng t\xECm th\u1EA5y \u0111\u1ED1i t\xE1c n\xE0y tr\xEAn website." });
    }
    const member = memberRes.rows[0];
    if (member.status !== "revoked") {
      await client.query("ROLLBACK");
      return res.status(409).json({
        ok: false,
        error: "member_not_revoked",
        message: "Ch\u1EC9 c\xF3 th\u1EC3 x\xF3a \u0111\u1ED1i t\xE1c \u0111\xE3 b\u1ECB thu h\u1ED3i quy\u1EC1n truy c\u1EADp."
      });
    }
    await client.query(
      `DELETE FROM public.white_label_site_members WHERE id = $1 AND site_id = $2`,
      [member.id, req.params.id]
    );
    if (member.email) {
      await client.query(
        `UPDATE public.white_label_invitations
         SET status = 'revoked', revoked_at = now()
         WHERE site_id = $1 AND lower(email) = $2 AND status = 'pending'`,
        [req.params.id, member.email.toLowerCase()]
      );
    }
    const otherActive = await client.query(
      `SELECT 1 FROM public.white_label_site_members WHERE user_id = $1 AND status = 'active' LIMIT 1`,
      [member.user_id]
    );
    if (!otherActive.rows.length) {
      await client.query(
        `UPDATE public.users SET disabled = true WHERE id = $1 AND role = 'partner'`,
        [member.user_id]
      );
    }
    await client.query(
      `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
       VALUES ($1, $2, $3, 'partner_deleted', $4::jsonb)`,
      [
        req.params.id,
        req.user?.id || null,
        req.user?.email || null,
        JSON.stringify({ email: member.email || "", memberId: member.id })
      ]
    );
    await client.query("COMMIT");
    return res.json({ ok: true, data: { id: member.id, deleted: true, email: member.email } });
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
    }
    return next(err);
  } finally {
    client.release();
  }
});
var telegramConfigSchema = z9.object({
  telegram_chat_id: z9.string().trim().regex(/^-?[1-9]\d{4,18}$/).nullable(),
  telegram_topic_id: z9.number().int().min(2).max(2147483647).nullable().optional().default(null),
  telegram_enabled: z9.boolean(),
  telegram_copy_primary: z9.boolean().optional().default(false)
}).strict();
var telegramTestSchema = z9.object({
  telegram_chat_id: z9.string().trim().regex(/^-?[1-9]\d{4,18}$/).nullable().optional(),
  telegram_topic_id: z9.number().int().min(2).max(2147483647).nullable().optional()
}).strict();
router16.put("/sites/:id/telegram", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: "invalid_site", message: "M\xE3 website kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  const parsed = telegramConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_telegram_config",
      message: "Telegram Chat ID ho\u1EB7c Topic ID kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng (vd: -1001234567890 ho\u1EB7c ID s\u1ED1)."
    });
  }
  const { telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_copy_primary } = parsed.data;
  const nextTopicId = telegram_chat_id ? telegram_topic_id ?? null : null;
  try {
    const existingRes = await query(
      `SELECT id, telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_copy_primary, telegram_confirmed_at, telegram_last_status, telegram_last_error
       FROM public.white_label_sites
       WHERE id = $1
       LIMIT 1`,
      [req.params.id]
    );
    if (!existingRes.rows.length) {
      return res.status(404).json({ ok: false, error: "not_found", message: "Kh\xF4ng t\xECm th\u1EA5y website." });
    }
    const current = existingRes.rows[0];
    const destinationChanged = (current.telegram_chat_id || null) !== telegram_chat_id || (current.telegram_topic_id ?? null) !== nextTopicId;
    const nextConfirmedAt = !telegram_chat_id || destinationChanged ? null : current.telegram_confirmed_at;
    const nextLastStatus = !telegram_chat_id ? null : destinationChanged ? "untested" : current.telegram_last_status;
    const nextLastError = !telegram_chat_id || destinationChanged ? null : current.telegram_last_error;
    if (telegram_enabled && (!telegram_chat_id || !nextConfirmedAt)) {
      return res.status(400).json({
        ok: false,
        error: "telegram_destination_unconfirmed",
        message: "Vui l\xF2ng g\u1EEDi th\xF4ng b\xE1o th\u1EED th\xE0nh c\xF4ng tr\u01B0\u1EDBc khi b\u1EADt th\xF4ng b\xE1o kh\xE1ch h\xE0ng cho website n\xE0y."
      });
    }
    const updatedRes = await query(
      `UPDATE public.white_label_sites
       SET telegram_chat_id = $1,
           telegram_topic_id = $2,
           telegram_enabled = $3,
           telegram_copy_primary = $4,
           telegram_confirmed_at = $5,
           telegram_last_status = $6,
           telegram_last_error = $7,
           updated_at = now()
       WHERE id = $8
       RETURNING *`,
      [
        telegram_chat_id,
        nextTopicId,
        telegram_enabled,
        telegram_copy_primary,
        nextConfirmedAt,
        nextLastStatus,
        nextLastError,
        req.params.id
      ]
    );
    const changes = buildSiteChangeEntries(
      {
        telegram_chat_id: current.telegram_chat_id,
        telegram_topic_id: current.telegram_topic_id,
        telegram_enabled: current.telegram_enabled,
        telegram_copy_primary: current.telegram_copy_primary
      },
      {
        telegram_chat_id,
        telegram_topic_id: nextTopicId,
        telegram_enabled,
        telegram_copy_primary
      },
      ["telegram_chat_id", "telegram_topic_id", "telegram_enabled", "telegram_copy_primary"],
      { sensitiveFields: /* @__PURE__ */ new Set(["telegram_chat_id", "telegram_topic_id"]) }
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "telegram_config_updated", {
      changes
    });
    return res.json({ ok: true, data: updatedRes.rows[0] });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites/:id/telegram/test", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: "invalid_site", message: "M\xE3 website kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  const parsed = telegramTestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_telegram_config",
      message: "Telegram Chat ID ho\u1EB7c Topic ID kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng."
    });
  }
  try {
    const siteRes = await query(
      `SELECT id, name, telegram_chat_id, telegram_topic_id
       FROM public.white_label_sites
       WHERE id = $1
       LIMIT 1`,
      [req.params.id]
    );
    if (!siteRes.rows.length) {
      return res.status(404).json({ ok: false, error: "not_found", message: "Kh\xF4ng t\xECm th\u1EA5y website." });
    }
    const site = siteRes.rows[0];
    const targetChatId = parsed.data.telegram_chat_id !== void 0 ? parsed.data.telegram_chat_id : site.telegram_chat_id;
    const targetTopicId = parsed.data.telegram_topic_id !== void 0 ? parsed.data.telegram_topic_id : site.telegram_topic_id;
    if (!targetChatId || !/^-?[1-9]\d{4,18}$/.test(targetChatId)) {
      return res.status(400).json({
        ok: false,
        error: "telegram_chat_id_missing",
        message: "Vui l\xF2ng nh\u1EADp Telegram Chat ID h\u1EE3p l\u1EC7 tr\u01B0\u1EDBc khi g\u1EEDi th\u1EED."
      });
    }
    const hubConfig = loadTelegramHubConfigFromEnv();
    if (!hubConfig.botToken) {
      return res.status(503).json({
        ok: false,
        error: "bot_token_missing",
        message: "H\u1EC7 th\u1ED1ng ch\u01B0a c\u1EA5u h\xECnh TELEGRAM_HUB_BOT_TOKEN."
      });
    }
    const transport = new FetchTelegramTransport();
    const testResult = await transport.sendMessage({
      botToken: hubConfig.botToken,
      chatId: Number(targetChatId),
      messageThreadId: targetTopicId ?? void 0,
      text: [
        "\u{1F9EA} <b>KI\u1EC2M TRA K\u1EBET N\u1ED0I TELEGRAM</b>",
        `\u2022 <b>Website:</b> ${escapeTelegramHtml(site.name)}`,
        "\u2022 <b>Tr\u1EA1ng th\xE1i:</b> K\u1EBFt n\u1ED1i th\xE0nh c\xF4ng",
        "\u2022 <i>Th\xF4ng b\xE1o ki\u1EC3m tra kh\xF4ng ch\u1EE9a d\u1EEF li\u1EC7u kh\xE1ch h\xE0ng.</i>"
      ].join("\n"),
      parseMode: "HTML",
      disableNotification: false
    });
    if (testResult.outcome === "sent") {
      const updatedRes = await query(
        `UPDATE public.white_label_sites
         SET telegram_chat_id = $1,
             telegram_topic_id = $2,
             telegram_confirmed_at = now(),
             telegram_last_status = 'confirmed',
             telegram_last_error = NULL,
             telegram_last_tested_at = now(),
             updated_at = now()
         WHERE id = $3
         RETURNING *`,
        [targetChatId, targetTopicId ?? null, req.params.id]
      );
      await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "telegram_test_succeeded", {
        chatId: maskTelegramValue(targetChatId),
        topicId: maskTelegramValue(targetTopicId ?? null)
      });
      return res.json({ ok: true, data: { confirmed: true, site: updatedRes.rows[0] } });
    }
    const cleanErr = sanitizeTelegramError(testResult.errorCode, hubConfig.botToken);
    const failedRes = await query(
      `UPDATE public.white_label_sites
       SET telegram_chat_id = $1,
           telegram_topic_id = $2,
           telegram_confirmed_at = NULL,
           telegram_enabled = false,
           telegram_last_status = 'failed',
           telegram_last_error = $3,
           telegram_last_tested_at = now(),
           updated_at = now()
       WHERE id = $4
       RETURNING *`,
      [targetChatId, targetTopicId ?? null, cleanErr, req.params.id]
    );
    await logSiteActivity(req.params.id, req.user?.id, req.user?.email, "telegram_test_failed", {
      errorCode: cleanErr,
      chatId: maskTelegramValue(targetChatId),
      topicId: maskTelegramValue(targetTopicId ?? null)
    });
    return res.status(400).json({
      ok: false,
      error: "telegram_test_failed",
      message: `Kh\xF4ng th\u1EC3 g\u1EEDi th\xF4ng b\xE1o th\u1EED t\u1EDBi Telegram (${cleanErr}). Vui l\xF2ng ki\u1EC3m tra Chat ID v\xE0 \u0111\u1EA3m b\u1EA3o bot \u0111\xE3 \u0111\u01B0\u1EE3c th\xEAm v\xE0o nh\xF3m/cu\u1ED9c tr\xF2 chuy\u1EC7n.`,
      data: { confirmed: false, errorCode: cleanErr, site: failedRes.rows[0] }
    });
  } catch (err) {
    return next(err);
  }
});
router16.post("/sites/:id/verify-domain", async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({ ok: false, error: "invalid_site", message: "M\xE3 website kh\xF4ng h\u1EE3p l\u1EC7." });
  }
  const rawOrigin = typeof req.body?.origin === "string" ? req.body.origin.trim() : "";
  const origin = canonicalOrigin(rawOrigin);
  if (!origin) {
    return res.status(400).json({ ok: false, error: "invalid_origin", message: "T\xEAn mi\u1EC1n kh\xF4ng h\u1EE3p l\u1EC7 (v\xED d\u1EE5: https://tauto.fun)." });
  }
  if (isReservedPrimaryOrigin(origin)) {
    return res.status(409).json({ ok: false, error: "origin_reserved", message: "Kh\xF4ng th\u1EC3 s\u1EED d\u1EE5ng t\xEAn mi\u1EC1n c\u1EE7a website ch\xEDnh." });
  }
  try {
    const conflict = await findConflictingSiteByOrigin(origin, req.params.id);
    if (conflict) {
      return res.status(409).json({ ok: false, error: "origin_exists", message: `T\xEAn mi\u1EC1n n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c g\xE1n cho website ${conflict.name}.` });
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8e3);
    try {
      const probe = await fetch(origin, { method: "HEAD", redirect: "follow", signal: ac.signal });
      const ok = probe.status >= 200 && probe.status < 400;
      return res.json({
        ok: true,
        data: {
          reachable: ok,
          statusCode: probe.status,
          finalUrl: probe.url || origin
        }
      });
    } catch {
      return res.json({
        ok: true,
        data: {
          reachable: false,
          statusCode: null,
          finalUrl: origin
        }
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return next(err);
  }
});
router16.get("/analytics", async (req, res, next) => {
  try {
    const rawKey = typeof req.query.siteKey === "string" ? req.query.siteKey.trim() : "all";
    let siteKeys = null;
    if (rawKey && rawKey !== "all") {
      if (rawKey === "vtauto") {
        siteKeys = ["vtauto"];
      } else if (/^[1-9]\d{0,17}$/.test(rawKey)) {
        siteKeys = [rawKey];
      } else {
        return res.status(400).json({ ok: false, error: "invalid_site", message: "M\xE3 website kh\xF4ng h\u1EE3p l\u1EC7." });
      }
    }
    const report = await querySiteAnalyticsReport({
      siteKeys,
      preset: typeof req.query.preset === "string" ? req.query.preset : void 0,
      from: typeof req.query.from === "string" ? req.query.from : void 0,
      to: typeof req.query.to === "string" ? req.query.to : void 0,
      tz: typeof req.query.tz === "string" ? req.query.tz : "Asia/Seoul",
      includeComparison: rawKey === "all"
    });
    return res.json({ ok: true, data: report });
  } catch (err) {
    return next(err);
  }
});
var branding_routes_default = router16;

// gara-bot-server/src/routes/branding-assets.routes.ts
import { Buffer as Buffer2 } from "node:buffer";
import { Router as Router17, raw } from "npm:express@4.21.2";
import { PutObjectCommand as PutObjectCommand2 } from "npm:@aws-sdk/client-s3@3.700.0";
import { randomUUID as randomUUID2 } from "node:crypto";
import { z as z10 } from "npm:zod@4.6.7";
var types = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
var mimeToExt = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp"
};
var MAX_BRANDING_BYTES = 2 * 1024 * 1024;
var R2_TIMEOUT_MS = 15e3;
var BACKEND_DEADLINE_MS = 2e4;
var SITE_SCOPED_KEY_RE = /^branding\/(site-[1-9]\d{0,17}|draft)\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp))$/;
var LEGACY_FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp)$/;
var presignedBrandingSchema = z10.object({
  siteId: z10.string().regex(/^[1-9]\d{0,17}$/).optional().nullable(),
  fileName: z10.string().trim().min(1).max(255),
  fileSize: z10.number().int().positive().max(MAX_BRANDING_BYTES),
  mimeType: z10.enum(["image/png", "image/jpeg", "image/webp"])
});
var confirmBrandingSchema = z10.object({
  key: z10.string().regex(SITE_SCOPED_KEY_RE)
});
function detectBrandingImage(data) {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer2.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (data.length >= 3 && data[0] === 255 && data[1] === 216 && data[2] === 255) return "jpg";
  if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}
function createBrandingAssetsRouter(deps) {
  const r2TimeoutMs = deps.r2TimeoutMs ?? R2_TIMEOUT_MS;
  const backendDeadlineMs = deps.backendDeadlineMs ?? BACKEND_DEADLINE_MS;
  const router22 = Router17();
  router22.post("/presigned-upload", deps.authenticate, requireAdmin, async (req, res, next) => {
    if (!deps.configured()) {
      return res.status(503).json({ ok: false, error: "storage_not_configured", message: "M\xE1y ch\u1EE7 l\u01B0u tr\u1EEF \u1EA3nh ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh." });
    }
    const parsed = presignedBrandingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "invalid_image", message: "Ch\u1EC9 h\u1ED7 tr\u1EE3 \u1EA3nh PNG, JPEG ho\u1EB7c WebP dung l\u01B0\u1EE3ng t\u1ED1i \u0111a 2 MB." });
    }
    const { siteId, mimeType } = parsed.data;
    const ext = mimeToExt[mimeType];
    const scope = siteId ? `site-${siteId}` : "draft";
    const objectKey = `branding/${scope}/${randomUUID2()}.${ext}`;
    try {
      const presigned = await deps.presignPut(objectKey, mimeType, {
        sitescope: scope,
        uploadedby: String(req.user?.id || "admin")
      });
      return res.status(200).json({
        ok: true,
        data: {
          uploadUrl: presigned.uploadUrl,
          key: objectKey,
          path: `/api/branding-assets/${scope}/${objectKey.split("/").pop()}`,
          expiresInSeconds: presigned.expiresInSeconds
        }
      });
    } catch (err) {
      return next(err);
    }
  });
  router22.post("/confirm-upload", deps.authenticate, requireAdmin, async (req, res, next) => {
    if (!deps.configured()) {
      return res.status(503).json({ ok: false, error: "storage_not_configured", message: "M\xE1y ch\u1EE7 l\u01B0u tr\u1EEF \u1EA3nh ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh." });
    }
    const parsed = confirmBrandingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ ok: false, error: "invalid_key", message: "\u0110\u1ECBnh danh \u1EA3nh th\u01B0\u01A1ng hi\u1EC7u kh\xF4ng h\u1EE3p l\u1EC7." });
    }
    const { key } = parsed.data;
    const match = SITE_SCOPED_KEY_RE.exec(key);
    const scope = match[1];
    const fileName = match[2];
    const expectedExt = match[3];
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error("r2_timeout")), r2TimeoutMs);
    const onResClose = () => {
      if (!res.writableEnded) ac.abort(new Error("client_aborted"));
    };
    res.on("close", onResClose);
    try {
      const signedGetUrl = await deps.presignGet(key);
      const obj = await deps.fetchObject(signedGetUrl, { range: "bytes=0-15", signal: ac.signal });
      if (obj.status === 404 || !obj.ok) {
        return res.status(404).json({ ok: false, error: "object_not_found", message: "Kh\xF4ng t\xECm th\u1EA5y \u1EA3nh \u0111\xE3 t\u1EA3i l\xEAn tr\xEAn m\xE1y ch\u1EE7 l\u01B0u tr\u1EEF." });
      }
      let totalSize = obj.contentLength ?? obj.bytes.length;
      if (obj.contentRange) {
        const rangeTotal = Number(obj.contentRange.split("/").pop());
        if (Number.isFinite(rangeTotal) && rangeTotal > 0) totalSize = rangeTotal;
      }
      if (totalSize <= 0 || totalSize > MAX_BRANDING_BYTES) {
        return res.status(400).json({ ok: false, error: "invalid_size", message: "Dung l\u01B0\u1EE3ng \u1EA3nh v\u01B0\u1EE3t qu\xE1 gi\u1EDBi h\u1EA1n 2 MB." });
      }
      if (obj.contentType && obj.contentType !== types[expectedExt]) {
        return res.status(400).json({ ok: false, error: "invalid_image", message: "\u0110\u1ECBnh d\u1EA1ng \u1EA3nh kh\xF4ng kh\u1EDBp v\u1EDBi lo\u1EA1i t\u1EC7p cho ph\xE9p." });
      }
      const detected = detectBrandingImage(Buffer2.from(obj.bytes));
      if (detected !== expectedExt) {
        return res.status(400).json({ ok: false, error: "invalid_image", message: "N\u1ED9i dung t\u1EC7p kh\xF4ng ph\u1EA3i \u1EA3nh PNG, JPEG ho\u1EB7c WebP h\u1EE3p l\u1EC7." });
      }
      return res.status(200).json({
        ok: true,
        data: {
          verified: true,
          key,
          path: `/api/branding-assets/${scope}/${fileName}`
        }
      });
    } catch (err) {
      if (res.headersSent) return;
      if (ac.signal.aborted && String(ac.signal.reason || "").includes("r2_timeout")) {
        return res.status(504).json({ ok: false, error: "storage_timeout", message: "X\xE1c minh \u1EA3nh tr\xEAn m\xE1y ch\u1EE7 l\u01B0u tr\u1EEF b\u1ECB qu\xE1 th\u1EDDi gian." });
      }
      return next(err);
    } finally {
      clearTimeout(timer);
      res.off("close", onResClose);
    }
  });
  if (deps.put) {
    router22.post("/", deps.authenticate, requireAdmin, raw({ type: ["image/png", "image/jpeg", "image/webp"], limit: "2mb" }), async (req, res, next) => {
      if (!deps.configured()) return res.status(503).json({ ok: false, error: "storage_not_configured", message: "M\xE1y ch\u1EE7 l\u01B0u tr\u1EEF \u1EA3nh ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh." });
      if (!Buffer2.isBuffer(req.body)) return res.status(400).json({ ok: false, error: "invalid_image", message: "D\u1EEF li\u1EC7u \u1EA3nh kh\xF4ng h\u1EE3p l\u1EC7." });
      const ext = detectBrandingImage(req.body);
      if (!ext || req.get("content-type") !== types[ext]) return res.status(400).json({ ok: false, error: "invalid_image", message: "Ch\u1EC9 h\u1ED7 tr\u1EE3 \u1EA3nh PNG, JPEG ho\u1EB7c WebP h\u1EE3p l\u1EC7." });
      const key = `${randomUUID2()}.${ext}`;
      const ac = new AbortController();
      const r2Timer = setTimeout(() => ac.abort(new Error("r2_timeout")), r2TimeoutMs);
      const backendTimer = setTimeout(() => {
        ac.abort(new Error("backend_deadline"));
        if (!res.headersSent) {
          res.status(504).json({ ok: false, error: "storage_timeout", message: "Y\xEAu c\u1EA7u t\u1EA3i \u1EA3nh v\u01B0\u1EE3t qu\xE1 th\u1EDDi gian x\u1EED l\xFD. Vui l\xF2ng th\u1EED l\u1EA1i." });
        }
      }, backendDeadlineMs);
      const onResClose = () => {
        if (!res.writableEnded) ac.abort(new Error("client_aborted"));
      };
      res.on("close", onResClose);
      try {
        await deps.put(key, req.body, types[ext], ac.signal);
        if (res.headersSent) return;
        return res.status(201).json({ ok: true, data: { path: `/api/branding-assets/${key}` } });
      } catch (err) {
        if (res.headersSent) return;
        const reason = String(ac.signal.reason || "");
        if (reason.includes("client_aborted")) return;
        if (ac.signal.aborted && err?.name === "AbortError" || reason.includes("r2_timeout") || reason.includes("backend_deadline")) {
          return res.status(504).json({ ok: false, error: "storage_timeout", message: "T\u1EA3i \u1EA3nh l\xEAn m\xE1y ch\u1EE7 l\u01B0u tr\u1EEF b\u1ECB qu\xE1 th\u1EDDi gian. Vui l\xF2ng th\u1EED l\u1EA1i." });
        }
        return next(err);
      } finally {
        clearTimeout(r2Timer);
        clearTimeout(backendTimer);
        res.off("close", onResClose);
      }
    });
  }
  async function serveBrandingKey(objectKey, ext, res, next) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error("r2_timeout")), r2TimeoutMs);
    try {
      if (deps.get && !objectKey.includes("/", "branding/".length)) {
        const bytes = await deps.get(objectKey.slice("branding/".length), ac.signal);
        res.set({
          "Content-Type": types[ext],
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "public, max-age=31536000, immutable",
          "Content-Security-Policy": "default-src 'none'; sandbox"
        });
        if (!bytes) return res.sendStatus(404);
        return res.send(Buffer2.from(bytes));
      }
      const signedGetUrl = await deps.presignGet(objectKey);
      const obj = await deps.fetchObject(signedGetUrl, { signal: ac.signal });
      if (obj.status === 404 || !obj.ok) return res.sendStatus(404);
      res.set({
        "Content-Type": types[ext],
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Security-Policy": "default-src 'none'; sandbox"
      });
      return res.send(Buffer2.from(obj.bytes));
    } catch (err) {
      if (err?.name === "NoSuchKey" || err?.$metadata?.httpStatusCode === 404) return res.sendStatus(404);
      if (ac.signal.aborted) return res.status(504).json({ ok: false, error: "storage_timeout", message: "\u0110\u1ECDc \u1EA3nh t\u1EEB m\xE1y ch\u1EE7 l\u01B0u tr\u1EEF b\u1ECB qu\xE1 th\u1EDDi gian." });
      return next(err);
    } finally {
      clearTimeout(timer);
    }
  }
  router22.get("/:scope/:file", async (req, res, next) => {
    const objectKey = `branding/${req.params.scope}/${req.params.file}`;
    const match = SITE_SCOPED_KEY_RE.exec(objectKey);
    if (!match) return res.sendStatus(404);
    return serveBrandingKey(objectKey, match[3], res, next);
  });
  router22.get("/:key", async (req, res, next) => {
    if (!LEGACY_FILE_RE.test(req.params.key)) return res.sendStatus(404);
    const ext = req.params.key.split(".").pop();
    return serveBrandingKey(`branding/${req.params.key}`, ext, res, next);
  });
  return router22;
}
var branding_assets_routes_default = createBrandingAssetsRouter({
  authenticate: authenticateJwt,
  configured: isR2Configured,
  async presignPut(objectKey, mimeType, metadata) {
    const res = await generatePresignedUploadUrl("images", objectKey, mimeType, metadata, 300);
    return { uploadUrl: res.url, expiresInSeconds: res.expiresInSeconds };
  },
  async presignGet(objectKey) {
    const res = await generatePresignedDownloadUrl("images", objectKey, 300);
    return res.url;
  },
  async fetchObject(signedUrl, { range, signal }) {
    const headers = {};
    if (range) headers.Range = range;
    const res = await fetch(signedUrl, { method: "GET", headers, signal });
    const bytes = new Uint8Array(await res.arrayBuffer());
    const lenHeader = res.headers.get("content-length");
    return {
      status: res.status,
      ok: res.ok,
      contentType: res.headers.get("content-type"),
      contentLength: lenHeader ? Number(lenHeader) : null,
      contentRange: res.headers.get("content-range"),
      bytes
    };
  },
  async put(key, body, type, signal) {
    await getR2Client().send(new PutObjectCommand2({ Bucket: resolveBucketName("images"), Key: `branding/${key}`, Body: body, ContentType: type }), { abortSignal: signal });
  }
});

// gara-bot-server/src/routes/preview.routes.ts
import { Router as Router18 } from "npm:express@4.21.2";
import { createHmac as createHmac2 } from "node:crypto";
import jwt4 from "npm:jsonwebtoken@9.0.2";
var router17 = Router18();
var expiresIn = 900;
function previewSecret() {
  const secret = config.jwt.secret;
  return secret ? createHmac2("sha256", secret).update("white-label-preview-v1").digest("hex") : null;
}
router17.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
router17.post("/sites/:id/token", authenticateJwt, requireAdmin, async (req, res, next) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) return res.status(400).json({ ok: false, error: "invalid_site" });
  const secret = previewSecret();
  if (!secret) return res.status(503).json({ ok: false, error: "preview_unavailable" });
  try {
    const result = await query("SELECT id FROM white_label_sites WHERE id=$1", [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ ok: false, error: "not_found" });
    const token = jwt4.sign({ siteId: req.params.id, scope: "white-label-preview" }, secret, { algorithm: "HS256", expiresIn, audience: "white-label-preview" });
    return res.json({ ok: true, data: { token, expiresIn } });
  } catch (err) {
    return next(err);
  }
});
router17.get("/branding", async (req, res, next) => {
  const secret = previewSecret();
  if (!secret) return res.status(503).json({ ok: false, error: "preview_unavailable" });
  const match = /^Bearer ([^\s]+)$/.exec(req.get("Authorization") || "");
  let siteId;
  let partnerUserId = null;
  let adminUserId = null;
  try {
    const payload = jwt4.verify(match?.[1] || "", secret, { algorithms: ["HS256"], audience: "white-label-preview" });
    if (typeof payload === "string" || payload.scope !== "white-label-preview" || typeof payload.siteId !== "string" || !/^[1-9]\d{0,17}$/.test(payload.siteId)) throw new Error("invalid");
    siteId = payload.siteId;
    if (typeof payload.adminUserId === "string" && payload.adminUserId) {
      adminUserId = payload.adminUserId;
    } else if (typeof payload.partnerUserId === "string" && payload.partnerUserId) {
      partnerUserId = payload.partnerUserId;
    }
  } catch {
    return res.status(401).json({ ok: false, error: "invalid_preview_token" });
  }
  try {
    if (adminUserId) {
      const adminAccess = await query(
        `SELECT 1 FROM public.users WHERE id = $1 AND role = 'admin' AND disabled = false LIMIT 1`,
        [adminUserId]
      );
      if (!adminAccess.rows.length) {
        return res.status(401).json({ ok: false, error: "preview_access_revoked" });
      }
    } else if (partnerUserId) {
      const access = await query(
        `SELECT 1
         FROM public.white_label_site_members m
         JOIN public.users u ON u.id = m.user_id
         WHERE m.site_id = $1 AND m.user_id = $2 AND m.status = 'active' AND u.role IN ('partner', 'staff') AND u.disabled = false
         LIMIT 1`,
        [siteId, partnerUserId]
      );
      if (!access.rows.length) {
        return res.status(401).json({ ok: false, error: "preview_access_revoked" });
      }
    }
    const result = await query("SELECT id, brand_key, name, branding, ui_version, previous_ui_version, auto_update_ui FROM white_label_sites WHERE id=$1", [siteId]);
    const site = result.rows[0];
    if (!site) return res.status(404).json({ ok: false, error: "not_found" });
    const resolvedUi = resolveSiteUiVersion(site.ui_version, site.brand_key, false, Boolean(site.auto_update_ui));
    return res.json({
      ok: true,
      data: {
        id: site.id,
        brand_key: site.brand_key,
        name: site.name,
        uiVersion: resolvedUi.id,
        uiFamily: resolvedUi.family,
        autoUpdateUi: Boolean(site.auto_update_ui),
        branding: publicBranding(site.branding),
        preview: true
      }
    });
  } catch (err) {
    return next(err);
  }
});
var preview_routes_default = router17;

// gara-bot-server/src/routes/partner.routes.ts
import { Buffer as Buffer3 } from "node:buffer";
import { createHash as createHash2, createHmac as createHmac3, randomUUID as randomUUID3, timingSafeEqual } from "node:crypto";
import { Router as Router19 } from "npm:express@4.21.2";
import bcrypt2 from "npm:bcryptjs@3.0.3";
import jwt5 from "npm:jsonwebtoken@9.0.2";
import { z as z11 } from "npm:zod@4.6.7";
init_brandingMerge();
var router18 = Router19();
var ALLOWED_PARTNER_BRANDING_KEYS = [
  "siteName",
  "slogan",
  "logoUrl",
  "logoHeight",
  "faviconUrl",
  "primaryColor",
  "themePreset",
  "themeSecondaryColor",
  "themeAccentColor",
  "themeSoftSurface",
  "themePageBackground",
  "themeFooterBackground",
  "themeTextColor",
  "themeGradient",
  "bgDesktopUrl",
  "bgMobileUrl",
  "bgHeaderUrl",
  "bgFooterUrl",
  "bgOpacity",
  "bgSize",
  "bgPosition",
  "bgOverlayColor",
  "bgOverlayOpacity",
  "bgBlur",
  "bgAttachment",
  "bgHeaderOpacity",
  "bgFooterOpacity",
  "designConfig",
  "socialTitle",
  "socialDescription",
  "socialImageUrl",
  "phoneDisplay",
  "phoneRaw",
  "address1",
  "address2",
  "facebookUrl",
  "messengerUrl",
  "zaloUrl",
  "kakaoUrl",
  "tiktokUrl",
  "tiktokDisplay",
  "bannerEnabled",
  "bannerImages",
  "aboutConfig"
];
var MAX_BRANDING_BYTES2 = 2 * 1024 * 1024;
var R2_TIMEOUT_MS2 = 15e3;
var types2 = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
var mimeToExt2 = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp"
};
var partnerPresignedSchema = z11.object({
  fileName: z11.string().trim().min(1).max(255),
  fileSize: z11.number().int().positive().max(MAX_BRANDING_BYTES2),
  mimeType: z11.enum(["image/png", "image/jpeg", "image/webp"])
}).strict();
var partnerConfirmSchema = z11.object({
  key: z11.string().min(10).max(200)
}).strict();
var PARTNER_SITE_COLUMNS = `id, brand_key, origin, name, status, branding, ui_version, previous_ui_version, auto_update_ui, updated_at, telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_confirmed_at, telegram_last_status, telegram_last_error, telegram_last_tested_at`;
var PARTNER_SITE_COLUMNS_ALIASED = `s.id, s.brand_key, s.origin, s.name, s.status, s.branding, s.ui_version, s.previous_ui_version, s.auto_update_ui, s.updated_at, s.telegram_chat_id, s.telegram_topic_id, s.telegram_enabled, s.telegram_confirmed_at, s.telegram_last_status, s.telegram_last_error, s.telegram_last_tested_at`;
var partnerBrandingUpdateSchema = z11.object({
  siteName: z11.string().trim().min(1).max(120),
  origin: z11.string().max(500).nullable().optional(),
  branding: brandingSchema,
  ...concurrencyMetadataSchema.shape
}).strict();
var partnerTelegramConfigSchema = z11.object({
  telegram_chat_id: z11.string().trim().regex(/^-?[1-9]\d{4,18}$/).nullable(),
  telegram_topic_id: z11.number().int().min(2).max(2147483647).nullable().optional().default(null),
  telegram_enabled: z11.boolean()
}).strict();
var partnerTelegramTestSchema = z11.object({
  telegram_chat_id: z11.string().trim().regex(/^-?[1-9]\d{4,18}$/).nullable().optional(),
  telegram_topic_id: z11.number().int().min(2).max(2147483647).nullable().optional()
}).strict();
var acceptInviteSchema = z11.object({
  token: z11.string().trim().min(32).max(200),
  email: z11.string().trim().email().max(200),
  name: z11.string().trim().max(100).optional().default(""),
  password: z11.string().min(6).max(128),
  pin: z11.string().trim().regex(/^\d{6}$/).optional()
}).strict();
function hashToken2(rawToken) {
  return createHash2("sha256").update(rawToken).digest("hex");
}
function hashInvitePin(pin, tokenHash) {
  return createHash2("sha256").update(`${pin}:${tokenHash}`).digest("hex");
}
function verifyInvitePin(pin, tokenHash, expectedPinHash) {
  const actual = Buffer3.from(hashInvitePin(pin, tokenHash), "hex");
  const expected = Buffer3.from(expectedPinHash, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}
function previewSecret2() {
  const secret = config.jwt.secret;
  return secret ? createHmac3("sha256", secret).update("white-label-preview-v1").digest("hex") : null;
}
async function logActivity2(siteId, actorUserId, actorEmail, action, details = {}) {
  await query(
    `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [siteId, actorUserId || null, actorEmail || null, action, JSON.stringify(details)]
  );
}
function createRequirePartnerSiteAccess(dbQuery = query) {
  return async function requirePartnerSiteAccess2(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ ok: false, error: "unauthorized" });
    }
    const siteId = req.params.siteId;
    if (!/^[1-9]\d{0,17}$/.test(siteId)) {
      return res.status(400).json({ ok: false, error: "invalid_site" });
    }
    if (req.user.role === "admin") {
      return next();
    }
    if (req.user.role !== "partner" && req.user.role !== "staff") {
      return res.status(403).json({ ok: false, error: "partner_role_required" });
    }
    try {
      const member = await dbQuery(
        `SELECT id FROM public.white_label_site_members
         WHERE site_id = $1 AND user_id = $2 AND status = 'active'
         LIMIT 1`,
        [siteId, req.user.id]
      );
      if (!member.rows.length) {
        return res.status(403).json({ ok: false, error: "site_access_denied" });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
var requirePartnerSiteAccess = createRequirePartnerSiteAccess();
router18.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
router18.get("/invitations/verify", async (req, res, next) => {
  const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
  if (!token || token.length < 32) {
    return res.status(400).json({ ok: false, error: "invalid_invitation" });
  }
  try {
    const result = await query(
      `SELECT i.id, i.site_id, i.email, i.status, i.expires_at, i.pin_hash, s.name AS site_name
       FROM public.white_label_invitations i
       JOIN public.white_label_sites s ON s.id = i.site_id
       WHERE i.token_hash = $1
       LIMIT 1`,
      [hashToken2(token)]
    );
    const inv = result.rows[0];
    if (!inv) return res.status(404).json({ ok: false, error: "invitation_not_found" });
    if (inv.status !== "pending") {
      return res.status(410).json({ ok: false, error: `invitation_${inv.status}` });
    }
    if (new Date(inv.expires_at).getTime() <= Date.now()) {
      return res.status(410).json({ ok: false, error: "invitation_expired" });
    }
    const existingUser = await query(
      "SELECT id, role FROM public.users WHERE lower(email) = lower($1) LIMIT 1",
      [inv.email]
    );
    return res.json({
      ok: true,
      data: {
        email: inv.email,
        siteName: inv.site_name,
        expiresAt: inv.expires_at,
        accountExists: existingUser.rows.length > 0,
        accountRole: existingUser.rows[0]?.role || null,
        requiresPin: Boolean(inv.pin_hash)
      }
    });
  } catch (err) {
    return next(err);
  }
});
router18.post("/invitations/accept", async (req, res, next) => {
  const parsed = acceptInviteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: "invalid_accept_payload" });
  }
  const { token, email, name, password, pin } = parsed.data;
  const normalizedEmail = email.toLowerCase();
  const tokenHash = hashToken2(token);
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const lockedInv = await client.query(
      `SELECT id, site_id, email, pin_hash, COALESCE(pin_attempts, 0) AS pin_attempts
       FROM public.white_label_invitations
       WHERE token_hash = $1
         AND lower(email) = $2
         AND status = 'pending'
         AND expires_at > now()
       FOR UPDATE`,
      [tokenHash, normalizedEmail]
    );
    if (!lockedInv.rows.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        ok: false,
        error: "invitation_invalid_or_expired",
        message: "Li\xEAn k\u1EBFt m\u1EDDi kh\xF4ng h\u1EE3p l\u1EC7, \u0111\xE3 h\u1EBFt h\u1EA1n, \u0111\xE3 s\u1EED d\u1EE5ng ho\u1EB7c email kh\xF4ng kh\u1EDBp."
      });
    }
    const invitation = lockedInv.rows[0];
    if (invitation.pin_hash) {
      if (!pin) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          ok: false,
          error: "pin_required",
          message: "Vui l\xF2ng nh\u1EADp m\xE3 PIN 6 ch\u1EEF s\u1ED1 \u0111\u01B0\u1EE3c c\u1EA5p ri\xEAng cho l\u1EDDi m\u1EDDi n\xE0y."
        });
      }
      if (!verifyInvitePin(pin, tokenHash, invitation.pin_hash)) {
        const nextAttempts = Number(invitation.pin_attempts || 0) + 1;
        if (nextAttempts >= 5) {
          await client.query(
            `UPDATE public.white_label_invitations
             SET pin_attempts = $1, status = 'revoked', revoked_at = now()
             WHERE id = $2`,
            [nextAttempts, invitation.id]
          );
          await client.query("COMMIT");
          return res.status(401).json({
            ok: false,
            error: "invalid_invite_pin",
            message: "M\xE3 PIN kh\xF4ng \u0111\xFAng. Li\xEAn k\u1EBFt m\u1EDDi \u0111\xE3 b\u1ECB v\xF4 hi\u1EC7u h\xF3a do nh\u1EADp sai qu\xE1 5 l\u1EA7n."
          });
        }
        await client.query(
          `UPDATE public.white_label_invitations SET pin_attempts = $1 WHERE id = $2`,
          [nextAttempts, invitation.id]
        );
        await client.query("COMMIT");
        return res.status(401).json({
          ok: false,
          error: "invalid_invite_pin",
          message: `M\xE3 PIN kh\xF4ng \u0111\xFAng. C\xF2n ${5 - nextAttempts} l\u1EA7n th\u1EED.`
        });
      }
    }
    const existingUser = await client.query(
      "SELECT id, role, name, status, disabled, password_hash FROM public.users WHERE lower(email) = $1 FOR UPDATE",
      [normalizedEmail]
    );
    let userId;
    let displayName;
    let userRole;
    let userStatus;
    if (existingUser.rows.length > 0) {
      const existing = existingUser.rows[0];
      if (existing.disabled) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          ok: false,
          error: "account_disabled",
          message: "T\xE0i kho\u1EA3n n\xE0y \u0111ang b\u1ECB v\xF4 hi\u1EC7u h\xF3a. Vui l\xF2ng li\xEAn h\u1EC7 Qu\u1EA3n tr\u1ECB vi\xEAn."
        });
      }
      const passwordOk = await bcrypt2.compare(password, existing.password_hash);
      if (!passwordOk) {
        await client.query("ROLLBACK");
        return res.status(401).json({
          ok: false,
          error: "existing_account_password_mismatch",
          message: "T\xE0i kho\u1EA3n \u0111\xE3 t\u1ED3n t\u1EA1i. Vui l\xF2ng nh\u1EADp \u0111\xFAng m\u1EADt kh\u1EA9u hi\u1EC7n t\u1EA1i \u0111\u1EC3 k\xEDch ho\u1EA1t quy\u1EC1n qu\u1EA3n l\xFD website."
        });
      }
      userId = existing.id;
      displayName = existing.name;
      userRole = existing.role;
      userStatus = existing.role === "partner" ? "approved" : existing.status;
      if (existing.role === "partner") {
        await client.query(
          `UPDATE public.users SET status = 'approved', disabled = false WHERE id = $1`,
          [userId]
        );
      }
    } else {
      if (password.length < 8) {
        await client.query("ROLLBACK");
        return res.status(400).json({ ok: false, error: "password_too_short", message: "M\u1EADt kh\u1EA9u ph\u1EA3i c\xF3 \xEDt nh\u1EA5t 8 k\xFD t\u1EF1." });
      }
      if (!name.trim()) {
        await client.query("ROLLBACK");
        return res.status(400).json({ ok: false, error: "name_required", message: "Vui l\xF2ng nh\u1EADp t\xEAn hi\u1EC3n th\u1ECB." });
      }
      const passwordHash = await bcrypt2.hash(password, 10);
      displayName = name.trim();
      userRole = "partner";
      userStatus = "approved";
      const created = await client.query(
        `INSERT INTO public.users (id, name, email, password_hash, role, status, disabled)
         VALUES ($1, $2, $3, $4, 'partner', 'approved', false)
         RETURNING id`,
        [randomUUID3(), displayName, normalizedEmail, passwordHash]
      );
      userId = created.rows[0].id;
    }
    await client.query(
      `UPDATE public.white_label_invitations
       SET status = 'accepted', accepted_at = now(), accepted_by_user_id = $1
       WHERE id = $2`,
      [userId, invitation.id]
    );
    await client.query(
      `INSERT INTO public.white_label_site_members (site_id, user_id, role, status, accepted_at, revoked_at)
       VALUES ($1, $2, 'partner_manager', 'active', now(), NULL)
       ON CONFLICT (site_id, user_id)
       DO UPDATE SET status = 'active', accepted_at = now(), revoked_at = NULL, updated_at = now()`,
      [invitation.site_id, userId]
    );
    await client.query(
      `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
       VALUES ($1, $2, $3, 'invitation_accepted', $4::jsonb)`,
      [
        invitation.site_id,
        userId,
        normalizedEmail,
        JSON.stringify({
          name: displayName,
          userRole,
          existingAccount: existingUser.rows.length > 0
        })
      ]
    );
    await client.query("COMMIT");
    const jwtToken = jwt5.sign(
      { id: userId, email: normalizedEmail, name: displayName, role: userRole },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );
    return res.json({
      ok: true,
      data: {
        token: jwtToken,
        user: { id: userId, name: displayName, email: normalizedEmail, role: userRole, status: userStatus }
      }
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    return next(err);
  } finally {
    client.release();
  }
});
var partnerAuthAttempts = /* @__PURE__ */ new Map();
function checkPartnerAuthRateLimit(req, email) {
  const now = Date.now();
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip || "unknown";
  const key = `${ip}:${email.toLowerCase()}`;
  const entry = partnerAuthAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    partnerAuthAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1e3 });
    return true;
  }
  entry.count += 1;
  return entry.count <= 10;
}
function hashOtp2(siteId, email, purpose, otp) {
  return createHmac3("sha256", config.jwt.secret).update(`${siteId}:${email.toLowerCase()}:${purpose}:${otp}`).digest("hex");
}
function verifyOtpHash(siteId, email, purpose, otp, storedHash) {
  const expected = hashOtp2(siteId, email, purpose, otp);
  const a = Buffer3.from(expected, "hex");
  const b = Buffer3.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
async function resolvePartnerSiteFromRequest(req) {
  const rawOrigin = typeof req.body?.origin === "string" && req.body.origin || req.get("origin") || req.get("referer") || "";
  const candidates = originCandidates(rawOrigin);
  if (!candidates.length) return null;
  for (const c of candidates) {
    if (isReservedPrimaryOrigin(c)) return null;
  }
  let site = null;
  for (const c of candidates) {
    site = await findEnabledSite(c);
    if (site) break;
  }
  if (!site) return null;
  if (site.brand_key === "vtauto" || site.branding?.isPrimaryVtAuto === true) {
    return null;
  }
  return site;
}
var partnerRegisterSchema = z11.object({
  name: z11.string().trim().min(1).max(120),
  email: z11.string().trim().email().max(200),
  otp: z11.string().trim().regex(/^\d{6}$/),
  password: z11.string().min(1).max(200),
  origin: z11.string().max(500).optional()
}).strict();
router18.post("/auth/register", async (req, res, next) => {
  const parsed = partnerRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_request",
      message: "Vui l\xF2ng nh\u1EADp \u0111\u1EA7y \u0111\u1EE7 H\u1ECD t\xEAn, Email, m\xE3 OTP 6 ch\u1EEF s\u1ED1 v\xE0 M\u1EADt kh\u1EA9u."
    });
  }
  const normalizedEmail = parsed.data.email.toLowerCase();
  if (!checkPartnerAuthRateLimit(req, normalizedEmail)) {
    return res.status(429).json({
      ok: false,
      error: "rate_limited",
      message: "Thao t\xE1c qu\xE1 nhi\u1EC1u l\u1EA7n. Vui l\xF2ng th\u1EED l\u1EA1i sau 15 ph\xFAt."
    });
  }
  const site = await resolvePartnerSiteFromRequest(req);
  if (!site) {
    return res.status(403).json({
      ok: false,
      error: "invalid_site_origin",
      message: "T\xEAn mi\u1EC1n n\xE0y kh\xF4ng h\u1ED7 tr\u1EE3 \u0111\u0103ng k\xFD t\xE0i kho\u1EA3n \u0111\u1ED1i t\xE1c."
    });
  }
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const lockedOtp = await client.query(
      `SELECT id, pin_hash, COALESCE(pin_attempts, 0) AS pin_attempts
       FROM public.white_label_invitations
       WHERE site_id = $1
         AND lower(email) = $2
         AND COALESCE(purpose, 'activation') = 'activation'
         AND status = 'pending'
         AND expires_at > now()
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [site.id, normalizedEmail]
    );
    if (!lockedOtp.rows.length || !lockedOtp.rows[0].pin_hash) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        ok: false,
        error: "otp_invalid_or_expired",
        message: "Email ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5p quy\u1EC1n ho\u1EB7c m\xE3 OTP k\xEDch ho\u1EA1t kh\xF4ng h\u1EE3p l\u1EC7 / \u0111\xE3 h\u1EBFt h\u1EA1n."
      });
    }
    const otpRow = lockedOtp.rows[0];
    if (!verifyOtpHash(String(site.id), normalizedEmail, "activation", parsed.data.otp, otpRow.pin_hash)) {
      const nextAttempts = Number(otpRow.pin_attempts || 0) + 1;
      if (nextAttempts >= 5) {
        await client.query(
          `UPDATE public.white_label_invitations SET pin_attempts = $1, status = 'revoked', revoked_at = now() WHERE id = $2`,
          [nextAttempts, otpRow.id]
        );
        await client.query("COMMIT");
        return res.status(401).json({
          ok: false,
          error: "invalid_otp",
          message: "M\xE3 OTP kh\xF4ng \u0111\xFAng. M\xE3 OTP \u0111\xE3 b\u1ECB v\xF4 hi\u1EC7u h\xF3a do nh\u1EADp sai qu\xE1 5 l\u1EA7n."
        });
      }
      await client.query(`UPDATE public.white_label_invitations SET pin_attempts = $1 WHERE id = $2`, [nextAttempts, otpRow.id]);
      await client.query("COMMIT");
      return res.status(401).json({
        ok: false,
        error: "invalid_otp",
        message: `M\xE3 OTP kh\xF4ng \u0111\xFAng. C\xF2n ${5 - nextAttempts} l\u1EA7n th\u1EED.`
      });
    }
    const existingUser = await client.query(
      "SELECT id, role, name, status, disabled, password_hash FROM public.users WHERE lower(email) = $1 FOR UPDATE",
      [normalizedEmail]
    );
    let userId;
    let displayName;
    let userRole;
    let userStatus;
    if (existingUser.rows.length > 0) {
      const existing = existingUser.rows[0];
      if (existing.disabled) {
        await client.query("ROLLBACK");
        return res.status(403).json({ ok: false, error: "account_disabled", message: "T\xE0i kho\u1EA3n n\xE0y \u0111ang b\u1ECB v\xF4 hi\u1EC7u h\xF3a." });
      }
      const passwordOk = await bcrypt2.compare(parsed.data.password, existing.password_hash);
      if (!passwordOk) {
        await client.query("ROLLBACK");
        return res.status(401).json({
          ok: false,
          error: "existing_account_password_mismatch",
          message: "T\xE0i kho\u1EA3n \u0111\xE3 t\u1ED3n t\u1EA1i. Vui l\xF2ng nh\u1EADp \u0111\xFAng m\u1EADt kh\u1EA9u hi\u1EC7n t\u1EA1i \u0111\u1EC3 k\xEDch ho\u1EA1t quy\u1EC1n qu\u1EA3n l\xFD website n\xE0y."
        });
      }
      userId = existing.id;
      displayName = existing.name;
      userRole = existing.role;
      userStatus = existing.role === "partner" ? "approved" : existing.status;
      if (existing.role === "partner") {
        await client.query(`UPDATE public.users SET status = 'approved', disabled = false WHERE id = $1`, [userId]);
      }
    } else {
      if (parsed.data.password.length < 8) {
        await client.query("ROLLBACK");
        return res.status(400).json({ ok: false, error: "password_too_short", message: "M\u1EADt kh\u1EA9u ph\u1EA3i c\xF3 \xEDt nh\u1EA5t 8 k\xFD t\u1EF1." });
      }
      const passwordHash = await bcrypt2.hash(parsed.data.password, 10);
      displayName = parsed.data.name.trim();
      userRole = "partner";
      userStatus = "approved";
      const created = await client.query(
        `INSERT INTO public.users (id, name, email, password_hash, role, status, disabled)
         VALUES ($1, $2, $3, $4, 'partner', 'approved', false)
         RETURNING id`,
        [randomUUID3(), displayName, normalizedEmail, passwordHash]
      );
      userId = created.rows[0].id;
    }
    await client.query(
      `UPDATE public.white_label_invitations SET status = 'accepted', accepted_at = now(), accepted_by_user_id = $1 WHERE id = $2`,
      [userId, otpRow.id]
    );
    await client.query(
      `INSERT INTO public.white_label_site_members (site_id, user_id, role, status, accepted_at, revoked_at)
       VALUES ($1, $2, 'partner_manager', 'active', now(), NULL)
       ON CONFLICT (site_id, user_id)
       DO UPDATE SET status = 'active', accepted_at = now(), revoked_at = NULL, updated_at = now()`,
      [site.id, userId]
    );
    await client.query(
      `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
       VALUES ($1, $2, $3, 'partner_otp_activated', $4::jsonb)`,
      [site.id, userId, normalizedEmail, JSON.stringify({ name: displayName, userRole, existingAccount: existingUser.rows.length > 0 })]
    );
    await client.query("COMMIT");
    const jwtToken = jwt5.sign(
      { id: userId, email: normalizedEmail, name: displayName, role: userRole },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );
    return res.json({
      ok: true,
      data: {
        token: jwtToken,
        user: { id: userId, name: displayName, email: normalizedEmail, role: userRole, status: userStatus }
      }
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    return next(err);
  } finally {
    client.release();
  }
});
var partnerResetPasswordSchema = z11.object({
  email: z11.string().trim().email().max(200),
  otp: z11.string().trim().regex(/^\d{6}$/),
  newPassword: z11.string().min(8).max(200),
  origin: z11.string().max(500).optional()
}).strict();
router18.post("/auth/reset-password", async (req, res, next) => {
  const parsed = partnerResetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_request",
      message: "Vui l\xF2ng nh\u1EADp Email, m\xE3 OTP 6 ch\u1EEF s\u1ED1 v\xE0 m\u1EADt kh\u1EA9u m\u1EDBi t\u1ED1i thi\u1EC3u 8 k\xFD t\u1EF1."
    });
  }
  const normalizedEmail = parsed.data.email.toLowerCase();
  if (!checkPartnerAuthRateLimit(req, normalizedEmail)) {
    return res.status(429).json({
      ok: false,
      error: "rate_limited",
      message: "Thao t\xE1c qu\xE1 nhi\u1EC1u l\u1EA7n. Vui l\xF2ng th\u1EED l\u1EA1i sau 15 ph\xFAt."
    });
  }
  const site = await resolvePartnerSiteFromRequest(req);
  if (!site) {
    return res.status(403).json({
      ok: false,
      error: "invalid_site_origin",
      message: "T\xEAn mi\u1EC1n n\xE0y kh\xF4ng h\u1ED7 tr\u1EE3 \u0111\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u \u0111\u1ED1i t\xE1c."
    });
  }
  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    const lockedOtp = await client.query(
      `SELECT id, pin_hash, COALESCE(pin_attempts, 0) AS pin_attempts
       FROM public.white_label_invitations
       WHERE site_id = $1
         AND lower(email) = $2
         AND COALESCE(purpose, 'activation') = 'password_reset'
         AND status = 'pending'
         AND expires_at > now()
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [site.id, normalizedEmail]
    );
    if (!lockedOtp.rows.length || !lockedOtp.rows[0].pin_hash) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        ok: false,
        error: "otp_invalid_or_expired",
        message: "M\xE3 OTP \u0111\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n."
      });
    }
    const otpRow = lockedOtp.rows[0];
    if (!verifyOtpHash(String(site.id), normalizedEmail, "password_reset", parsed.data.otp, otpRow.pin_hash)) {
      const nextAttempts = Number(otpRow.pin_attempts || 0) + 1;
      if (nextAttempts >= 5) {
        await client.query(
          `UPDATE public.white_label_invitations SET pin_attempts = $1, status = 'revoked', revoked_at = now() WHERE id = $2`,
          [nextAttempts, otpRow.id]
        );
        await client.query("COMMIT");
        return res.status(401).json({
          ok: false,
          error: "invalid_otp",
          message: "M\xE3 OTP kh\xF4ng \u0111\xFAng. M\xE3 OTP \u0111\xE3 b\u1ECB v\xF4 hi\u1EC7u h\xF3a do nh\u1EADp sai qu\xE1 5 l\u1EA7n."
        });
      }
      await client.query(`UPDATE public.white_label_invitations SET pin_attempts = $1 WHERE id = $2`, [nextAttempts, otpRow.id]);
      await client.query("COMMIT");
      return res.status(401).json({
        ok: false,
        error: "invalid_otp",
        message: `M\xE3 OTP kh\xF4ng \u0111\xFAng. C\xF2n ${5 - nextAttempts} l\u1EA7n th\u1EED.`
      });
    }
    const userRes = await client.query(
      `SELECT u.id, u.disabled
       FROM public.users u
       JOIN public.white_label_site_members m ON m.user_id = u.id
       WHERE lower(u.email) = $1
         AND m.site_id = $2
         AND m.revoked_at IS NULL
       LIMIT 1
       FOR UPDATE OF u`,
      [normalizedEmail, site.id]
    );
    if (!userRes.rows.length || userRes.rows[0].disabled) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        ok: false,
        error: "account_not_eligible",
        message: "T\xE0i kho\u1EA3n kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 b\u1ECB thu h\u1ED3i quy\u1EC1n qu\u1EA3n l\xFD website n\xE0y."
      });
    }
    const newHash = await bcrypt2.hash(parsed.data.newPassword, 10);
    await client.query(
      `UPDATE public.users SET password_hash = $1, password_changed_at = now() WHERE id = $2`,
      [newHash, userRes.rows[0].id]
    );
    await client.query(
      `UPDATE public.white_label_invitations SET status = 'accepted', accepted_at = now(), accepted_by_user_id = $1 WHERE id = $2`,
      [userRes.rows[0].id, otpRow.id]
    );
    await client.query(
      `INSERT INTO public.white_label_activity_logs (site_id, actor_user_id, actor_email, action, details)
       VALUES ($1, $2, $3, 'partner_password_reset', '{}'::jsonb)`,
      [site.id, userRes.rows[0].id, normalizedEmail]
    );
    await client.query("COMMIT");
    return res.json({
      ok: true,
      data: { message: "\u0110\u1EB7t l\u1EA1i m\u1EADt kh\u1EA9u th\xE0nh c\xF4ng. Vui l\xF2ng \u0111\u0103ng nh\u1EADp b\u1EB1ng m\u1EADt kh\u1EA9u m\u1EDBi." }
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    return next(err);
  } finally {
    client.release();
  }
});
router18.get("/sites", authenticateJwt, async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ ok: false, error: "unauthorized" });
  }
  const rawOrigin = typeof req.query.origin === "string" ? req.query.origin.trim() : "";
  const requestedOrigin = rawOrigin ? canonicalOrigin(rawOrigin) : null;
  try {
    const isSuperAdmin = req.user.role === "admin";
    const result = isSuperAdmin ? await query(
      `SELECT ${PARTNER_SITE_COLUMNS}
           FROM public.white_label_sites
           ORDER BY id`
    ) : await query(
      `SELECT ${PARTNER_SITE_COLUMNS_ALIASED}
           FROM public.white_label_sites s
           JOIN public.white_label_site_members m ON m.site_id = s.id
           WHERE m.user_id = $1 AND m.status = 'active'
           ORDER BY s.id`,
      [req.user.id]
    );
    let rows = result.rows;
    if (requestedOrigin) {
      const reqUrl = new URL(requestedOrigin);
      const reqHost = reqUrl.hostname.replace(/^www\./, "");
      rows = rows.filter((row) => {
        if (!row.origin) return false;
        try {
          const siteHost = new URL(row.origin).hostname.replace(/^www\./, "");
          return siteHost === reqHost;
        } catch {
          return false;
        }
      });
    }
    return res.json({ ok: true, data: rows });
  } catch (err) {
    return next(err);
  }
});
router18.get("/sites/:siteId/history", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, actor_user_id, actor_email, action, details, created_at
       FROM public.white_label_activity_logs
       WHERE site_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.params.siteId]
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});
router18.put("/sites/:siteId/branding", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const parsed = partnerBrandingUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_branding",
      message: "D\u1EEF li\u1EC7u th\u01B0\u01A1ng hi\u1EC7u kh\xF4ng h\u1EE3p l\u1EC7.",
      details: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
    });
  }
  try {
    const currentRes = await query(
      "SELECT id, name, origin, status, branding, updated_at FROM public.white_label_sites WHERE id = $1 LIMIT 1",
      [req.params.siteId]
    );
    if (!currentRes.rows.length) return res.status(404).json({ ok: false, error: "not_found" });
    const current = currentRes.rows[0];
    let nextOrigin = current.origin;
    if (parsed.data.origin !== void 0) {
      if (parsed.data.origin === null || parsed.data.origin.trim() === "") {
        if (current.status === "active") {
          return res.status(400).json({
            ok: false,
            error: "origin_required_for_active_site",
            message: "Website \u0111ang ho\u1EA1t \u0111\u1ED9ng c\xF4ng khai c\u1EA7n c\xF3 t\xEAn mi\u1EC1n h\u1EE3p l\u1EC7."
          });
        }
        nextOrigin = null;
      } else {
        const normalizedOrigin = canonicalOrigin(parsed.data.origin);
        if (!normalizedOrigin) {
          return res.status(400).json({
            ok: false,
            error: "invalid_origin",
            message: "T\xEAn mi\u1EC1n kh\xF4ng h\u1EE3p l\u1EC7. Vui l\xF2ng nh\u1EADp d\u1EA1ng https://ten-mien.com."
          });
        }
        if (isReservedPrimaryOrigin(normalizedOrigin)) {
          return res.status(409).json({
            ok: false,
            error: "origin_reserved",
            message: "Kh\xF4ng th\u1EC3 s\u1EED d\u1EE5ng t\xEAn mi\u1EC1n ch\xEDnh c\u1EE7a VT AUTO."
          });
        }
        const conflict = await findConflictingSiteByOrigin(normalizedOrigin, req.params.siteId);
        if (conflict) {
          return res.status(409).json({
            ok: false,
            error: "origin_exists",
            message: "T\xEAn mi\u1EC1n n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c s\u1EED d\u1EE5ng cho m\u1ED9t website kh\xE1c."
          });
        }
        nextOrigin = normalizedOrigin;
      }
    }
    const existingBranding = current.branding || {};
    const mergeResult = mergeConcurrentBranding({
      currentName: current.name,
      currentBranding: existingBranding,
      currentUpdatedAt: current.updated_at,
      incomingName: parsed.data.siteName,
      incomingBranding: parsed.data.branding,
      baseUpdatedAt: parsed.data.baseUpdatedAt,
      baseBranding: parsed.data.baseBranding,
      baseName: parsed.data.baseName,
      allowedKeys: ALLOWED_PARTNER_BRANDING_KEYS,
      forceOverwrite: parsed.data.forceOverwrite
    });
    if (!mergeResult.ok) {
      return res.status(409).json({
        ok: false,
        error: "branding_conflict",
        message: "Website v\u1EEBa \u0111\u01B0\u1EE3c qu\u1EA3n tr\u1ECB vi\xEAn kh\xE1c c\u1EADp nh\u1EADt \u1EDF c\xF9ng m\u1EE5c d\u1EEF li\u1EC7u. Vui l\xF2ng t\u1EA3i l\u1EA1i b\u1EA3n m\u1EDBi nh\u1EA5t ho\u1EB7c ch\u1ECDn ghi \u0111\xE8.",
        conflicts: mergeResult.conflicts,
        serverSite: current
      });
    }
    const mergedBranding = mergeResult.mergedBranding;
    mergedBranding.siteName = mergeResult.mergedName;
    mergedBranding.tagline = "";
    const updated = await query(
      `UPDATE public.white_label_sites
       SET name = $1, origin = $2, branding = $3::jsonb, updated_at = now()
       WHERE id = $4
       RETURNING ${PARTNER_SITE_COLUMNS}`,
      [mergeResult.mergedName, nextOrigin, JSON.stringify(mergedBranding), req.params.siteId]
    );
    const changes = buildSiteChangeEntries(
      { name: current.name, origin: current.origin, ...existingBranding },
      { name: mergeResult.mergedName, origin: nextOrigin, ...mergedBranding },
      ["name", "origin", ...ALLOWED_PARTNER_BRANDING_KEYS]
    );
    await logActivity2(req.params.siteId, req.user?.id, req.user?.email, "branding_updated", {
      siteName: mergeResult.mergedName,
      changes,
      autoMergedFields: mergeResult.autoMergedFields
    });
    return res.json({
      ok: true,
      data: updated.rows[0],
      autoMergedFields: mergeResult.autoMergedFields
    });
  } catch (err) {
    if (err?.code === "23505") {
      return res.status(409).json({
        ok: false,
        error: "origin_exists",
        message: "T\xEAn mi\u1EC1n n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c s\u1EED d\u1EE5ng cho m\u1ED9t website kh\xE1c."
      });
    }
    return next(err);
  }
});
router18.put("/sites/:siteId/about", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const parsed = aboutPageConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_about_config",
      message: "D\u1EEF li\u1EC7u trang Gi\u1EDBi thi\u1EC7u kh\xF4ng h\u1EE3p l\u1EC7.",
      details: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))
    });
  }
  try {
    const updated = await query(
      `UPDATE public.white_label_sites
       SET branding = jsonb_set(COALESCE(branding, '{}'::jsonb), '{aboutConfig}', $1::jsonb, true),
           updated_at = now()
       WHERE id = $2
       RETURNING ${PARTNER_SITE_COLUMNS}`,
      [JSON.stringify(parsed.data), req.params.siteId]
    );
    if (!updated.rows.length) {
      return res.status(404).json({ ok: false, error: "not_found" });
    }
    await logActivity2(req.params.siteId, req.user?.id, req.user?.email, "about_updated", {
      menuLabel: parsed.data.menuLabel,
      enabled: parsed.data.enabled
    });
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      ok: true,
      data: {
        aboutConfig: parsed.data,
        site: updated.rows[0]
      }
    });
  } catch (err) {
    return next(err);
  }
});
router18.put("/sites/:siteId/telegram", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const parsed = partnerTelegramConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_telegram_config",
      message: "Telegram Chat ID ho\u1EB7c Topic ID kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng (vd: -1001234567890 ho\u1EB7c ID s\u1ED1)."
    });
  }
  const { telegram_chat_id, telegram_topic_id, telegram_enabled } = parsed.data;
  const nextTopicId = telegram_chat_id ? telegram_topic_id ?? null : null;
  try {
    const existingRes = await query(
      `SELECT id, telegram_chat_id, telegram_topic_id, telegram_enabled, telegram_confirmed_at, telegram_last_status, telegram_last_error
       FROM public.white_label_sites
       WHERE id = $1
       LIMIT 1`,
      [req.params.siteId]
    );
    if (!existingRes.rows.length) {
      return res.status(404).json({ ok: false, error: "not_found", message: "Kh\xF4ng t\xECm th\u1EA5y website." });
    }
    const current = existingRes.rows[0];
    const destinationChanged = (current.telegram_chat_id || null) !== telegram_chat_id || (current.telegram_topic_id ?? null) !== nextTopicId;
    const nextConfirmedAt = !telegram_chat_id || destinationChanged ? null : current.telegram_confirmed_at;
    const nextLastStatus = !telegram_chat_id ? null : destinationChanged ? "untested" : current.telegram_last_status;
    const nextLastError = !telegram_chat_id || destinationChanged ? null : current.telegram_last_error;
    if (telegram_enabled && (!telegram_chat_id || !nextConfirmedAt)) {
      return res.status(400).json({
        ok: false,
        error: "telegram_destination_unconfirmed",
        message: "Vui l\xF2ng g\u1EEDi th\xF4ng b\xE1o th\u1EED th\xE0nh c\xF4ng tr\u01B0\u1EDBc khi b\u1EADt th\xF4ng b\xE1o kh\xE1ch h\xE0ng cho website n\xE0y."
      });
    }
    const updatedRes = await query(
      `UPDATE public.white_label_sites
       SET telegram_chat_id = $1,
           telegram_topic_id = $2,
           telegram_enabled = $3,
           telegram_confirmed_at = $4,
           telegram_last_status = $5,
           telegram_last_error = $6,
           updated_at = now()
       WHERE id = $7
       RETURNING ${PARTNER_SITE_COLUMNS}`,
      [
        telegram_chat_id,
        nextTopicId,
        telegram_enabled,
        nextConfirmedAt,
        nextLastStatus,
        nextLastError,
        req.params.siteId
      ]
    );
    const changes = buildSiteChangeEntries(
      {
        telegram_chat_id: current.telegram_chat_id,
        telegram_topic_id: current.telegram_topic_id,
        telegram_enabled: current.telegram_enabled
      },
      {
        telegram_chat_id,
        telegram_topic_id: nextTopicId,
        telegram_enabled
      },
      ["telegram_chat_id", "telegram_topic_id", "telegram_enabled"],
      { sensitiveFields: /* @__PURE__ */ new Set(["telegram_chat_id", "telegram_topic_id"]) }
    );
    await logActivity2(req.params.siteId, req.user?.id, req.user?.email, "telegram_config_updated", {
      changes
    });
    return res.json({ ok: true, data: updatedRes.rows[0] });
  } catch (err) {
    return next(err);
  }
});
router18.post("/sites/:siteId/telegram/test", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const parsed = partnerTelegramTestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      error: "invalid_telegram_config",
      message: "Telegram Chat ID ho\u1EB7c Topic ID kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng."
    });
  }
  try {
    const siteRes = await query(
      `SELECT id, name, telegram_chat_id, telegram_topic_id
       FROM public.white_label_sites
       WHERE id = $1
       LIMIT 1`,
      [req.params.siteId]
    );
    if (!siteRes.rows.length) {
      return res.status(404).json({ ok: false, error: "not_found", message: "Kh\xF4ng t\xECm th\u1EA5y website." });
    }
    const site = siteRes.rows[0];
    const targetChatId = parsed.data.telegram_chat_id !== void 0 ? parsed.data.telegram_chat_id : site.telegram_chat_id;
    const targetTopicId = parsed.data.telegram_topic_id !== void 0 ? parsed.data.telegram_topic_id : site.telegram_topic_id;
    if (!targetChatId || !/^-?[1-9]\d{4,18}$/.test(targetChatId)) {
      return res.status(400).json({
        ok: false,
        error: "telegram_chat_id_missing",
        message: "Vui l\xF2ng nh\u1EADp Telegram Chat ID h\u1EE3p l\u1EC7 tr\u01B0\u1EDBc khi g\u1EEDi th\u1EED."
      });
    }
    const hubConfig = loadTelegramHubConfigFromEnv();
    if (!hubConfig.botToken) {
      return res.status(503).json({
        ok: false,
        error: "bot_token_missing",
        message: "H\u1EC7 th\u1ED1ng ch\u01B0a c\u1EA5u h\xECnh TELEGRAM_HUB_BOT_TOKEN."
      });
    }
    const transport = new FetchTelegramTransport();
    const testResult = await transport.sendMessage({
      botToken: hubConfig.botToken,
      chatId: Number(targetChatId),
      messageThreadId: targetTopicId ?? void 0,
      text: [
        "\u{1F9EA} <b>KI\u1EC2M TRA K\u1EBET N\u1ED0I TELEGRAM</b>",
        `\u2022 <b>Website:</b> ${escapeTelegramHtml(site.name)}`,
        "\u2022 <b>Tr\u1EA1ng th\xE1i:</b> K\u1EBFt n\u1ED1i th\xE0nh c\xF4ng",
        "\u2022 <i>Th\xF4ng b\xE1o ki\u1EC3m tra kh\xF4ng ch\u1EE9a d\u1EEF li\u1EC7u kh\xE1ch h\xE0ng.</i>"
      ].join("\n"),
      parseMode: "HTML",
      disableNotification: false
    });
    const maskedChat = maskTelegramValue(targetChatId);
    const maskedTopic = maskTelegramValue(targetTopicId ?? null);
    if (testResult.outcome === "sent") {
      const updatedRes = await query(
        `UPDATE public.white_label_sites
         SET telegram_chat_id = $1,
             telegram_topic_id = $2,
             telegram_confirmed_at = now(),
             telegram_last_status = 'confirmed',
             telegram_last_error = NULL,
             telegram_last_tested_at = now(),
             updated_at = now()
         WHERE id = $3
         RETURNING ${PARTNER_SITE_COLUMNS}`,
        [targetChatId, targetTopicId ?? null, req.params.siteId]
      );
      await logActivity2(req.params.siteId, req.user?.id, req.user?.email, "telegram_test_succeeded", {
        chatId: maskedChat,
        topicId: maskedTopic
      });
      return res.json({ ok: true, data: { confirmed: true, site: updatedRes.rows[0] } });
    }
    const cleanErr = sanitizeTelegramError(testResult.errorCode, hubConfig.botToken);
    const failedRes = await query(
      `UPDATE public.white_label_sites
       SET telegram_chat_id = $1,
           telegram_topic_id = $2,
           telegram_confirmed_at = NULL,
           telegram_enabled = false,
           telegram_last_status = 'failed',
           telegram_last_error = $3,
           telegram_last_tested_at = now(),
           updated_at = now()
       WHERE id = $4
       RETURNING ${PARTNER_SITE_COLUMNS}`,
      [targetChatId, targetTopicId ?? null, cleanErr, req.params.siteId]
    );
    await logActivity2(req.params.siteId, req.user?.id, req.user?.email, "telegram_test_failed", {
      errorCode: cleanErr,
      chatId: maskedChat,
      topicId: maskedTopic
    });
    return res.status(400).json({
      ok: false,
      error: "telegram_test_failed",
      message: `Kh\xF4ng th\u1EC3 g\u1EEDi th\xF4ng b\xE1o th\u1EED t\u1EDBi Telegram (${cleanErr}). Vui l\xF2ng ki\u1EC3m tra Chat ID v\xE0 \u0111\u1EA3m b\u1EA3o bot \u0111\xE3 \u0111\u01B0\u1EE3c th\xEAm v\xE0o nh\xF3m/cu\u1ED9c tr\xF2 chuy\u1EC7n.`,
      data: { confirmed: false, errorCode: cleanErr, site: failedRes.rows[0] }
    });
  } catch (err) {
    return next(err);
  }
});
router18.post("/sites/:siteId/assets/presigned-upload", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  if (!isR2Configured()) {
    return res.status(503).json({ ok: false, error: "storage_not_configured", message: "M\xE1y ch\u1EE7 l\u01B0u tr\u1EEF \u1EA3nh ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh." });
  }
  const parsed = partnerPresignedSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: "invalid_image", message: "Ch\u1EC9 h\u1ED7 tr\u1EE3 \u1EA3nh PNG, JPEG ho\u1EB7c WebP dung l\u01B0\u1EE3ng t\u1ED1i \u0111a 2 MB." });
  }
  const scope = `site-${req.params.siteId}`;
  const ext = mimeToExt2[parsed.data.mimeType];
  const objectKey = `branding/${scope}/${randomUUID3()}.${ext}`;
  try {
    const presigned = await generatePresignedUploadUrl(
      "images",
      objectKey,
      parsed.data.mimeType,
      { sitescope: scope, uploadedby: String(req.user?.id || "partner") },
      300
    );
    return res.status(200).json({
      ok: true,
      data: {
        uploadUrl: presigned.url,
        key: objectKey,
        path: `/api/branding-assets/${scope}/${objectKey.split("/").pop()}`,
        expiresInSeconds: presigned.expiresInSeconds
      }
    });
  } catch (err) {
    return next(err);
  }
});
router18.post("/sites/:siteId/assets/confirm-upload", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  if (!isR2Configured()) {
    return res.status(503).json({ ok: false, error: "storage_not_configured", message: "M\xE1y ch\u1EE7 l\u01B0u tr\u1EEF \u1EA3nh ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh." });
  }
  const parsed = partnerConfirmSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: "invalid_key" });
  }
  const scope = `site-${req.params.siteId}`;
  const scopedRe = new RegExp(`^branding\\/${scope}\\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.(png|jpg|webp))$`);
  const match = scopedRe.exec(parsed.data.key);
  if (!match) {
    return res.status(403).json({ ok: false, error: "asset_ownership_denied", message: "B\u1EA1n kh\xF4ng c\xF3 quy\u1EC1n x\xE1c nh\u1EADn t\u1EC7p n\xE0y." });
  }
  const fileName = match[1];
  const expectedExt = match[2];
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error("r2_timeout")), R2_TIMEOUT_MS2);
  try {
    const signedGet = await generatePresignedDownloadUrl("images", parsed.data.key, 60);
    const r2Res = await fetch(signedGet.url, { method: "GET", headers: { Range: "bytes=0-15" }, signal: ac.signal });
    if (r2Res.status === 404 || !r2Res.ok) {
      return res.status(404).json({ ok: false, error: "object_not_found" });
    }
    const bytes = new Uint8Array(await r2Res.arrayBuffer());
    const contentRange = r2Res.headers.get("content-range");
    const lenHeader = r2Res.headers.get("content-length");
    let totalSize = lenHeader ? Number(lenHeader) : bytes.length;
    if (contentRange) {
      const rangeTotal = Number(contentRange.split("/").pop());
      if (Number.isFinite(rangeTotal) && rangeTotal > 0) totalSize = rangeTotal;
    }
    if (totalSize <= 0 || totalSize > MAX_BRANDING_BYTES2) {
      return res.status(400).json({ ok: false, error: "invalid_size" });
    }
    const ct = r2Res.headers.get("content-type");
    if (ct && ct !== types2[expectedExt]) {
      return res.status(400).json({ ok: false, error: "invalid_image" });
    }
    if (detectBrandingImage(Buffer3.from(bytes)) !== expectedExt) {
      return res.status(400).json({ ok: false, error: "invalid_image" });
    }
    const assetPath = `/api/branding-assets/${scope}/${fileName}`;
    await logActivity2(req.params.siteId, req.user?.id, req.user?.email, "asset_uploaded", { path: assetPath });
    return res.status(200).json({ ok: true, data: { verified: true, key: parsed.data.key, path: assetPath } });
  } catch (err) {
    if (ac.signal.aborted) {
      return res.status(504).json({ ok: false, error: "storage_timeout" });
    }
    return next(err);
  } finally {
    clearTimeout(timer);
  }
});
router18.post("/sites/:siteId/preview-token", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  const secret = previewSecret2();
  if (!secret) return res.status(503).json({ ok: false, error: "preview_unavailable" });
  try {
    const token = jwt5.sign(
      {
        siteId: req.params.siteId,
        scope: "white-label-preview",
        ...req.user.role === "admin" ? { adminUserId: req.user.id } : { partnerUserId: req.user.id }
      },
      secret,
      { algorithm: "HS256", expiresIn: 900, audience: "white-label-preview" }
    );
    await logActivity2(req.params.siteId, req.user?.id, req.user?.email, "preview_opened");
    return res.json({ ok: true, data: { token, expiresIn: 900 } });
  } catch (err) {
    return next(err);
  }
});
router18.get("/sites/:siteId/analytics", authenticateJwt, requirePartnerSiteAccess, async (req, res, next) => {
  try {
    const report = await querySiteAnalyticsReport({
      siteKeys: [String(req.params.siteId)],
      preset: typeof req.query.preset === "string" ? req.query.preset : void 0,
      from: typeof req.query.from === "string" ? req.query.from : void 0,
      to: typeof req.query.to === "string" ? req.query.to : void 0,
      tz: typeof req.query.tz === "string" ? req.query.tz : "Asia/Seoul",
      includeComparison: false
    });
    return res.json({ ok: true, data: report });
  } catch (err) {
    return next(err);
  }
});
router18.put("/sites/:siteId/ui-version", authenticateJwt, (_req, res) => {
  return res.status(403).json({
    ok: false,
    error: "forbidden",
    message: "Ch\u1EC9 qu\u1EA3n tr\u1ECB vi\xEAn VT AUTO m\u1EDBi c\xF3 quy\u1EC1n thay \u0111\u1ED5i phi\xEAn b\u1EA3n giao di\u1EC7n."
  });
});
var partner_routes_default = router18;

// gara-bot-server/src/routes/storageUsage.routes.ts
import { Router as Router20 } from "npm:express@4.21.2";

// gara-bot-server/src/controllers/storageUsage.controller.ts
var CACHE_TTL_MS = 30 * 60 * 1e3;
var SUPABASE_PROJECT_REF = "yagemqvxkgowmjemzxzo";
var cachedReport = null;
function extractCloudflareAccountId() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID?.trim()) {
    return process.env.CLOUDFLARE_ACCOUNT_ID.trim();
  }
  const endpoint = process.env.R2_ENDPOINT?.trim() || "";
  const m = endpoint.match(/^https?:\/\/([a-f0-9]{32})\.r2\.cloudflarestorage\.com/i);
  return m?.[1] || null;
}
function getSupabaseQuotas(plan) {
  const normalized = (plan || "").toLowerCase();
  if (normalized === "pro") {
    return {
      dbBytes: 8 * 1024 * 1024 * 1024,
      storageBytes: 100 * 1024 * 1024 * 1024,
      egressBytes: 250 * 1024 * 1024 * 1024,
      cachedEgressBytes: 250 * 1024 * 1024 * 1024,
      edgeInvocations: 2e6
    };
  }
  if (normalized === "free") {
    return {
      dbBytes: 500 * 1024 * 1024,
      storageBytes: 1 * 1024 * 1024 * 1024,
      egressBytes: 5 * 1024 * 1024 * 1024,
      cachedEgressBytes: 5 * 1024 * 1024 * 1024,
      edgeInvocations: 5e5
    };
  }
  return null;
}
var R2_FREE_TIER = {
  storageGbMonth: 10,
  classAOps: 1e6,
  classBOps: 1e7,
  storageRatePerGbMonthUsd: 0.015,
  classARatePerMillionUsd: 4.5,
  classBRatePerMillionUsd: 0.36
};
async function fetchPostgresUsage() {
  const [dbSizeRes, tablesRes, storageRes] = await Promise.all([
    query(`SELECT pg_database_size(current_database())::bigint AS db_bytes`),
    query(
      `SELECT schemaname || '.' || relname AS table_name,
              pg_total_relation_size(relid)::bigint AS total_bytes,
              pg_relation_size(relid)::bigint AS table_bytes,
              n_live_tup::bigint AS row_estimate
       FROM pg_stat_user_tables
       ORDER BY pg_total_relation_size(relid) DESC
       LIMIT 25`
    ),
    query(
      `SELECT bucket_id,
              COUNT(*)::bigint AS object_count,
              COALESCE(SUM((metadata->>'size')::bigint), 0)::bigint AS total_bytes
       FROM storage.objects
       GROUP BY bucket_id`
    ).catch(() => ({ rows: [] }))
  ]);
  const dbUsedBytes = Number(dbSizeRes.rows[0]?.db_bytes || 0);
  const tables = tablesRes.rows.map((r) => ({
    tableName: r.table_name,
    totalBytes: Number(r.total_bytes || 0),
    tableBytes: Number(r.table_bytes || 0),
    rowEstimate: Number(r.row_estimate || 0)
  }));
  const storageBuckets = storageRes.rows.map((r) => ({
    bucketId: r.bucket_id,
    objectCount: Number(r.object_count || 0),
    totalBytes: Number(r.total_bytes || 0)
  }));
  const storageUsedBytes = storageBuckets.reduce((sum, b) => sum + b.totalBytes, 0);
  return { dbUsedBytes, tables, storageUsedBytes, storageBuckets };
}
async function fetchSupabaseManagementUsage() {
  const token = process.env.VT_SUPABASE_ACCESS_TOKEN?.trim() || process.env.SUPABASE_ACCESS_TOKEN?.trim() || process.env.SUPABASE_MANAGEMENT_TOKEN?.trim() || "";
  if (!token) {
    return {
      configured: false,
      secretName: "VT_SUPABASE_ACCESS_TOKEN",
      planName: null,
      organizationId: null,
      region: null,
      billingPeriodStart: null,
      billingPeriodEnd: null,
      edgeInvocations: null,
      egressBytes: null,
      cachedEgressBytes: null,
      overageCostUsd: null,
      diagnostics: {
        status: "missing_token",
        detail: "Ch\u01B0a c\u1EA5u h\xECnh secret VT_SUPABASE_ACCESS_TOKEN.",
        apiCountsAvailable: false,
        billingMetricsReason: "missing_token"
      },
      error: null
    };
  }
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  try {
    const projRes = await fetch(`https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}`, { headers });
    if (!projRes.ok) {
      const statusReason = projRes.status === 401 || projRes.status === 403 ? "insufficient_permission" : "query_error";
      return {
        configured: true,
        secretName: "VT_SUPABASE_ACCESS_TOKEN",
        planName: null,
        organizationId: null,
        region: null,
        billingPeriodStart: null,
        billingPeriodEnd: null,
        edgeInvocations: null,
        egressBytes: null,
        cachedEgressBytes: null,
        overageCostUsd: null,
        diagnostics: {
          status: statusReason,
          detail: `Supabase Management API /projects tr\u1EA3 v\u1EC1 HTTP ${projRes.status}.`,
          apiCountsAvailable: false,
          billingMetricsReason: statusReason
        },
        error: `Supabase Management API HTTP ${projRes.status}`
      };
    }
    const proj = await projRes.json();
    const orgId = proj?.organization_id ? String(proj.organization_id) : null;
    let planName = null;
    let orgDetail = "";
    if (orgId) {
      const orgRes = await fetch(`https://api.supabase.com/v1/organizations/${encodeURIComponent(orgId)}`, { headers });
      if (orgRes.ok) {
        const org = await orgRes.json();
        if (org?.plan) planName = String(org.plan);
      } else {
        orgDetail = `Organization API HTTP ${orgRes.status}`;
      }
    }
    const now = /* @__PURE__ */ new Date();
    const billingPeriodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
    const billingPeriodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    let edgeInvocations = null;
    let egressBytes = null;
    let cachedEgressBytes = null;
    let overageCostUsd = null;
    let apiCountsAvailable = false;
    let usageDetail = "";
    try {
      const countsRes = await fetch(
        `https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}/analytics/endpoints/usage.api-counts?interval=1day`,
        { headers }
      );
      if (countsRes.ok) {
        const countsJson = await countsRes.json();
        const rows = Array.isArray(countsJson?.result) ? countsJson.result : [];
        apiCountsAvailable = true;
        const monthPrefix = billingPeriodStart.slice(0, 7);
        let funcSum = 0;
        let hasFuncField = false;
        for (const r of rows) {
          const ts = String(r?.timestamp || "");
          if (ts && !ts.startsWith(monthPrefix)) continue;
          if (r?.total_func_invocations != null) {
            hasFuncField = true;
            funcSum += Number(r.total_func_invocations || 0);
          }
        }
        if (hasFuncField) edgeInvocations = funcSum;
      } else {
        usageDetail = `usage.api-counts HTTP ${countsRes.status}`;
      }
    } catch (e) {
      usageDetail = e?.message || "usage.api-counts failed";
    }
    const billingMetricsReason = egressBytes == null || cachedEgressBytes == null || overageCostUsd == null ? "api_unsupported" : "ok";
    return {
      configured: true,
      secretName: "VT_SUPABASE_ACCESS_TOKEN",
      planName,
      organizationId: orgId,
      region: proj?.region ? String(proj.region) : null,
      billingPeriodStart,
      billingPeriodEnd,
      edgeInvocations,
      egressBytes,
      cachedEgressBytes,
      overageCostUsd,
      diagnostics: {
        status: "ok",
        detail: [orgDetail, usageDetail].filter(Boolean).join("; ") || "K\u1EBFt n\u1ED1i Supabase Management API th\xE0nh c\xF4ng.",
        apiCountsAvailable,
        billingMetricsReason
      },
      error: null
    };
  } catch (err) {
    return {
      configured: true,
      secretName: "VT_SUPABASE_ACCESS_TOKEN",
      planName: null,
      organizationId: null,
      region: null,
      billingPeriodStart: null,
      billingPeriodEnd: null,
      edgeInvocations: null,
      egressBytes: null,
      cachedEgressBytes: null,
      overageCostUsd: null,
      diagnostics: {
        status: "query_error",
        detail: err?.message || "Supabase Management API error",
        apiCountsAvailable: false,
        billingMetricsReason: "query_error"
      },
      error: err?.message || "Supabase Management API error"
    };
  }
}
function describeBucketPurpose(name) {
  if (name === process.env.R2_BUCKET_IMAGES) return "\u1EA2nh xe & T\xE0i nguy\xEAn website \u0111\u1ED1i t\xE1c";
  if (name === process.env.R2_BUCKET_PHOTOS) return "\u1EA2nh checksheet";
  if (name === process.env.R2_BUCKET_DOCUMENTS) return "T\xE0i li\u1EC7u xe";
  return "Bucket R2";
}
async function runCloudflareGraphql(headers, queryText, variables) {
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers,
    body: JSON.stringify({ query: queryText, variables })
  });
  const httpStatus = res.status;
  let json = null;
  try {
    json = await res.json();
  } catch {
    return { data: null, errors: [`HTTP ${httpStatus} (non-JSON response)`], httpStatus };
  }
  const errors = Array.isArray(json?.errors) ? json.errors.map((e) => String(e?.message || JSON.stringify(e))) : !res.ok ? [`HTTP ${httpStatus}`] : [];
  return { data: json?.data ?? null, errors, httpStatus };
}
async function fetchCloudflareR2Usage() {
  const accountId = extractCloudflareAccountId();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim() || "";
  const configuredBuckets = [
    process.env.R2_BUCKET_IMAGES?.trim(),
    process.env.R2_BUCKET_PHOTOS?.trim(),
    process.env.R2_BUCKET_DOCUMENTS?.trim()
  ].filter((v) => Boolean(v));
  if (!token || !accountId) {
    return {
      configured: false,
      accountId,
      billingPeriodStart: null,
      billingPeriodEnd: null,
      currentStorageBytes: null,
      gbMonthUsed: null,
      totalObjects: null,
      classAOps: null,
      classBOps: null,
      overageCostUsd: null,
      diagnostics: {
        restStatus: "missing_token",
        graphqlStorageStatus: "missing_token",
        graphqlOpsStatus: "missing_token",
        errors: []
      },
      buckets: configuredBuckets.map((name) => ({
        name,
        purpose: describeBucketPurpose(name),
        currentBytes: null,
        objectCount: null,
        gbMonth: null,
        classAOps: null,
        classBOps: null
      })),
      error: null
    };
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json"
  };
  try {
    const now = /* @__PURE__ */ new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
    const billingPeriodStart = monthStart.toISOString().slice(0, 10);
    const billingPeriodEnd = monthEnd.toISOString().slice(0, 10);
    const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
    const elapsedDays = Math.max(1 / 24, (now.getTime() - monthStart.getTime()) / 864e5);
    const listRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets`,
      { headers }
    );
    const bucketNames = new Set(configuredBuckets);
    let restStatus = "ok";
    const diagErrors = [];
    if (listRes.ok) {
      const listJson = await listRes.json();
      const rawBuckets = listJson?.result?.buckets || listJson?.result || [];
      if (Array.isArray(rawBuckets)) {
        for (const b of rawBuckets) {
          if (b?.name) bucketNames.add(String(b.name));
        }
      }
    } else {
      restStatus = listRes.status === 401 || listRes.status === 403 ? "insufficient_permission" : "query_error";
      diagErrors.push(`R2 REST /buckets HTTP ${listRes.status}`);
    }
    const bucketUsageEntries = await Promise.all(
      Array.from(bucketNames).map(async (name) => {
        try {
          const uRes = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets/${encodeURIComponent(name)}/usage`,
            { headers }
          );
          if (!uRes.ok) return { name, currentBytes: null, objectCount: null };
          const uJson = await uRes.json();
          const r = uJson?.result;
          const payload = r?.payloadSize != null ? Number(r.payloadSize) : null;
          const meta = r?.metadataSize != null ? Number(r.metadataSize) : 0;
          const objs = r?.objectCount != null ? Number(r.objectCount) : null;
          return {
            name,
            currentBytes: payload != null ? payload + meta : null,
            objectCount: objs
          };
        } catch {
          return { name, currentBytes: null, objectCount: null };
        }
      })
    );
    const storageGql = `
      query R2StorageUsage($accountTag: string!, $start: Time!, $end: Time!) {
        viewer {
          accounts(filter: { accountTag: $accountTag }) {
            r2StorageAdaptiveGroups(limit: 5000, filter: { datetime_geq: $start, datetime_leq: $end }) {
              dimensions { bucketName date }
              max { payloadSize metadataSize }
            }
          }
        }
      }
    `;
    const opsGql = `
      query R2OperationsUsage($accountTag: string!, $start: Time!, $end: Time!) {
        viewer {
          accounts(filter: { accountTag: $accountTag }) {
            r2OperationsAdaptiveGroups(limit: 5000, filter: { datetime_geq: $start, datetime_leq: $end }) {
              dimensions { bucketName actionType }
              sum { requests }
            }
          }
        }
      }
    `;
    const vars = {
      accountTag: accountId,
      start: monthStart.toISOString(),
      end: now.toISOString()
    };
    const [storageRes, opsRes] = await Promise.all([
      runCloudflareGraphql(headers, storageGql, vars),
      runCloudflareGraphql(headers, opsGql, vars)
    ]);
    const classifyGqlError = (errors, httpStatus) => {
      if (httpStatus === 401 || httpStatus === 403) return "insufficient_permission";
      const joined = errors.join(" ").toLowerCase();
      if (joined.includes("not authorized") || joined.includes("permission") || joined.includes("auth")) {
        return "insufficient_permission";
      }
      return "query_error";
    };
    const gbMonthByBucket = /* @__PURE__ */ new Map();
    let graphqlStorageStatus = "ok";
    if (storageRes.errors.length > 0) {
      graphqlStorageStatus = classifyGqlError(storageRes.errors, storageRes.httpStatus);
      diagErrors.push(`GraphQL r2StorageAdaptiveGroups: ${storageRes.errors.join(" | ")}`);
    } else {
      const storageRows = storageRes.data?.viewer?.accounts?.[0]?.r2StorageAdaptiveGroups;
      if (Array.isArray(storageRows)) {
        const dailyByBucket = /* @__PURE__ */ new Map();
        for (const g of storageRows) {
          const bName = String(g?.dimensions?.bucketName || "");
          const day = String(g?.dimensions?.date || "");
          const bytes = Number(g?.max?.payloadSize || 0) + Number(g?.max?.metadataSize || 0);
          if (!bName) continue;
          const dayMap = dailyByBucket.get(bName) || /* @__PURE__ */ new Map();
          dayMap.set(day || "0", Math.max(dayMap.get(day || "0") || 0, bytes));
          dailyByBucket.set(bName, dayMap);
        }
        for (const [bName, dayMap] of dailyByBucket.entries()) {
          const values = Array.from(dayMap.values());
          const avgBytes = values.reduce((s, v) => s + v, 0) / Math.max(1, values.length);
          const gbMonth = avgBytes / 1e9 * (elapsedDays / daysInMonth);
          gbMonthByBucket.set(bName, Number(gbMonth.toFixed(4)));
        }
      }
    }
    const CLASS_A_ACTIONS = /* @__PURE__ */ new Set([
      "PutObject",
      "CopyObject",
      "CompleteMultipartUpload",
      "CreateMultipartUpload",
      "UploadPart",
      "UploadPartCopy",
      "ListBuckets",
      "ListObjects",
      "ListObjectsV2",
      "ListMultipartUploads",
      "ListParts",
      "PutBucketCors",
      "PutBucketEncryption",
      "PutBucketLifecycle",
      "CreateBucket",
      "DeleteBucket"
    ]);
    let totalClassA = null;
    let totalClassB = null;
    const opsByBucket = /* @__PURE__ */ new Map();
    let graphqlOpsStatus = "ok";
    if (opsRes.errors.length > 0) {
      graphqlOpsStatus = classifyGqlError(opsRes.errors, opsRes.httpStatus);
      diagErrors.push(`GraphQL r2OperationsAdaptiveGroups: ${opsRes.errors.join(" | ")}`);
    } else {
      const opsRows = opsRes.data?.viewer?.accounts?.[0]?.r2OperationsAdaptiveGroups;
      if (Array.isArray(opsRows)) {
        totalClassA = 0;
        totalClassB = 0;
        for (const g of opsRows) {
          const bName = String(g?.dimensions?.bucketName || "");
          const action = String(g?.dimensions?.actionType || "");
          const count = Number(g?.sum?.requests || 0);
          const cur = opsByBucket.get(bName) || { classA: 0, classB: 0 };
          if (CLASS_A_ACTIONS.has(action)) {
            cur.classA += count;
            totalClassA += count;
          } else {
            cur.classB += count;
            totalClassB += count;
          }
          opsByBucket.set(bName, cur);
        }
      }
    }
    const currentStorageBytes = bucketUsageEntries.every((b) => b.currentBytes == null) ? null : bucketUsageEntries.reduce((s, b) => s + (b.currentBytes || 0), 0);
    const totalObjects = bucketUsageEntries.every((b) => b.objectCount == null) ? null : bucketUsageEntries.reduce((s, b) => s + (b.objectCount || 0), 0);
    const gbMonthUsed = gbMonthByBucket.size > 0 ? Number(Array.from(gbMonthByBucket.values()).reduce((s, v) => s + v, 0).toFixed(4)) : null;
    let overageCostUsd = null;
    if (gbMonthUsed != null && totalClassA != null && totalClassB != null) {
      const storageOver = Math.max(0, gbMonthUsed - R2_FREE_TIER.storageGbMonth);
      const classAOver = Math.max(0, totalClassA - R2_FREE_TIER.classAOps);
      const classBOver = Math.max(0, totalClassB - R2_FREE_TIER.classBOps);
      overageCostUsd = Number(
        (storageOver * R2_FREE_TIER.storageRatePerGbMonthUsd + classAOver / 1e6 * R2_FREE_TIER.classARatePerMillionUsd + classBOver / 1e6 * R2_FREE_TIER.classBRatePerMillionUsd).toFixed(4)
      );
    }
    return {
      configured: true,
      accountId,
      billingPeriodStart,
      billingPeriodEnd,
      currentStorageBytes,
      gbMonthUsed,
      totalObjects,
      classAOps: totalClassA,
      classBOps: totalClassB,
      overageCostUsd,
      diagnostics: {
        restStatus,
        graphqlStorageStatus,
        graphqlOpsStatus,
        errors: diagErrors
      },
      buckets: bucketUsageEntries.map((b) => {
        const ops = opsByBucket.get(b.name);
        return {
          name: b.name,
          purpose: describeBucketPurpose(b.name),
          currentBytes: b.currentBytes,
          objectCount: b.objectCount,
          gbMonth: gbMonthByBucket.get(b.name) ?? null,
          classAOps: ops ? ops.classA : graphqlOpsStatus === "ok" ? 0 : null,
          classBOps: ops ? ops.classB : graphqlOpsStatus === "ok" ? 0 : null
        };
      }),
      error: diagErrors.length > 0 ? diagErrors.join(" ; ") : null
    };
  } catch (err) {
    return {
      configured: true,
      accountId,
      billingPeriodStart: null,
      billingPeriodEnd: null,
      currentStorageBytes: null,
      gbMonthUsed: null,
      totalObjects: null,
      classAOps: null,
      classBOps: null,
      overageCostUsd: null,
      diagnostics: {
        restStatus: "query_error",
        graphqlStorageStatus: "query_error",
        graphqlOpsStatus: "query_error",
        errors: [err?.message || "Cloudflare R2 API error"]
      },
      buckets: configuredBuckets.map((name) => ({
        name,
        purpose: describeBucketPurpose(name),
        currentBytes: null,
        objectCount: null,
        gbMonth: null,
        classAOps: null,
        classBOps: null
      })),
      error: err?.message || "Cloudflare R2 API error"
    };
  }
}
async function getStorageUsageReport(req, res) {
  try {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const now = Date.now();
    if (!forceRefresh && cachedReport && now - cachedReport.fetchedAt < CACHE_TTL_MS) {
      return res.json({
        ok: true,
        data: {
          ...cachedReport.data,
          cached: true
        }
      });
    }
    const [pg2, supaMgmt, r2] = await Promise.all([
      fetchPostgresUsage(),
      fetchSupabaseManagementUsage(),
      fetchCloudflareR2Usage()
    ]);
    const quotas = getSupabaseQuotas(supaMgmt.planName);
    const payload = {
      fetchedAt: new Date(now).toISOString(),
      cacheTtlMinutes: 30,
      cached: false,
      supabase: {
        projectRef: SUPABASE_PROJECT_REF,
        dashboardUrl: `https://supabase.com/dashboard/project/${SUPABASE_PROJECT_REF}`,
        managementConfigured: supaMgmt.configured,
        secretName: supaMgmt.secretName,
        planName: supaMgmt.planName,
        organizationId: supaMgmt.organizationId,
        region: supaMgmt.region,
        billingPeriodStart: supaMgmt.billingPeriodStart,
        billingPeriodEnd: supaMgmt.billingPeriodEnd,
        dbUsedBytes: pg2.dbUsedBytes,
        dbQuotaBytes: quotas?.dbBytes ?? null,
        storageUsedBytes: pg2.storageUsedBytes,
        storageQuotaBytes: quotas?.storageBytes ?? null,
        storageBuckets: pg2.storageBuckets,
        edgeInvocations: supaMgmt.edgeInvocations,
        edgeInvocationsQuota: quotas?.edgeInvocations ?? null,
        egressBytes: supaMgmt.egressBytes,
        egressQuotaBytes: quotas?.egressBytes ?? null,
        cachedEgressBytes: supaMgmt.cachedEgressBytes,
        cachedEgressQuotaBytes: quotas?.cachedEgressBytes ?? null,
        overageCostUsd: supaMgmt.overageCostUsd,
        tables: pg2.tables,
        diagnostics: supaMgmt.diagnostics,
        error: supaMgmt.error
      },
      cloudflareR2: {
        dashboardUrl: r2.accountId ? `https://dash.cloudflare.com/${r2.accountId}/r2/overview` : "https://dash.cloudflare.com",
        freeTier: R2_FREE_TIER,
        ...r2
      }
    };
    cachedReport = { fetchedAt: now, data: payload };
    return res.json({ ok: true, data: payload });
  } catch (err) {
    console.error("[StorageUsage] getStorageUsageReport error:", err?.message || err);
    return res.status(500).json({
      ok: false,
      error: "storage_usage_error",
      message: "Kh\xF4ng th\u1EC3 t\u1EA3i th\u1ED1ng k\xEA l\u01B0u tr\u1EEF."
    });
  }
}

// gara-bot-server/src/routes/storageUsage.routes.ts
var router19 = Router20();
router19.use(authenticateJwt, requireAdmin);
router19.get("/", getStorageUsageReport);
var storageUsage_routes_default = router19;

// gara-bot-server/src/routes/index.ts
var router20 = Router21();
router20.use("/health", health_routes_default);
router20.use("/api/public", public_routes_default);
router20.use("/api/branding", branding_routes_default);
router20.use("/api/branding-assets", branding_assets_routes_default);
router20.use("/api/preview", preview_routes_default);
router20.use("/api/partner", partner_routes_default);
router20.use("/api/auth", auth_routes_default);
router20.use("/api/storage", storage_routes_default);
router20.use("/api/storage-usage", storageUsage_routes_default);
router20.use("/api/positions", positions_routes_default);
router20.use("/api/vehicles", vehicles_routes_default);
router20.use("/api/vehicle-options", vehicleOptions_routes_default);
router20.use("/api/website-settings", websiteSettings_routes_default);
router20.use("/api/checksheets", checksheets_routes_default);
router20.use("/api/tasks", tasks_routes_default);
router20.use("/api/employees", employees_routes_default);
router20.use("/api/move-logs", move_logs_routes_default);
router20.use("/api/attendance", attendance_routes_default);
router20.use("/api/vehicle-requests", vehicleRequests_routes_default);
router20.use("/api/telegram", telegram_routes_default);
var routes_default = router20;

// gara-bot-server/src/middleware/error.middleware.ts
function errorHandler(err, req, res, next) {
  const sanitizedMessage = (err.message || "L\u1ED7i m\xE1y ch\u1EE7 n\u1ED9i b\u1ED9").replace(/(password|secret|key|token)=[^& ]+/gi, "$1=***").replace(/postgresql:\/\/[^@]+@/gi, "postgresql://***@");
  console.error("[Server Error]", sanitizedMessage);
  const statusCode = err.statusCode || err.status || 500;
  res.status(statusCode).json({
    ok: false,
    error: err.code || "internal_server_error",
    message: statusCode === 500 ? "\u0110\xE3 x\u1EA3y ra l\u1ED7i h\u1EC7 th\u1ED1ng. Vui l\xF2ng th\u1EED l\u1EA1i sau." : sanitizedMessage
  });
}

// gara-bot-server/src/notifications/taskOverdue.service.ts
function getSeoulClockParts(now) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value || "00";
  const y = Number(get("year"));
  const m = Number(get("month"));
  const d = Number(get("day"));
  let hh = Number(get("hour"));
  if (hh === 24) hh = 0;
  const mm = Number(get("minute"));
  const ss = Number(get("second"));
  return {
    dateStr: `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    year: y,
    month: m,
    day: d,
    hour: hh,
    minute: mm,
    second: ss
  };
}
function normalizeDateStr(val) {
  if (!val) return null;
  if (typeof val === "string") {
    const m = val.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return getSeoulClockParts(val).dateStr;
  }
  return null;
}
function normalizeTimeStr(val) {
  if (!val || typeof val !== "string") return null;
  const m = val.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return `${m[1]}:${m[2]}`;
}
function formatOverdueDurationVi(diffMs) {
  const totalMinutes = Math.max(1, Math.floor(diffMs / 6e4));
  const days = Math.floor(totalMinutes / (24 * 60));
  const remHours = Math.floor(totalMinutes % (24 * 60) / 60);
  const remMins = totalMinutes % 60;
  if (days > 0) {
    return remHours > 0 ? `Qu\xE1 h\u1EA1n ${days} ng\xE0y ${remHours} gi\u1EDD` : `Qu\xE1 h\u1EA1n ${days} ng\xE0y`;
  }
  if (remHours > 0) {
    return remMins > 0 ? `Qu\xE1 h\u1EA1n ${remHours} gi\u1EDD ${remMins} ph\xFAt` : `Qu\xE1 h\u1EA1n ${remHours} gi\u1EDD`;
  }
  return `Qu\xE1 h\u1EA1n ${remMins} ph\xFAt`;
}
async function queryOverdueTasksForSummary(params) {
  const now = params?.now ?? /* @__PURE__ */ new Date();
  const db = params?.db ?? getDatabasePool();
  const seoul = getSeoulClockParts(now);
  const res = await db.query(
    `SELECT t.id, t.title, t.status::text AS status, t.due_date, t.due_time,
            t.vehicle_model_snapshot, t.vehicle_plate_snapshot,
            v.model AS vehicle_model, v.plate AS vehicle_plate,
            u.name AS assignee_name
     FROM public.tasks t
     LEFT JOIN public.vehicles v ON v.id = t.vehicle_id
     LEFT JOIN public.users u ON u.id = t.assignee_id
     WHERE t.status <> 'done'
       AND t.due_date IS NOT NULL
     ORDER BY t.due_date ASC, t.due_time ASC NULLS LAST, t.created_at ASC`
  );
  const overdueItems = [];
  for (const row of res.rows) {
    const dueDateStr = normalizeDateStr(row.due_date);
    if (!dueDateStr) continue;
    const dueTimeStr = normalizeTimeStr(row.due_time);
    const deadlineIso = dueTimeStr ? `${dueDateStr}T${dueTimeStr}:00+09:00` : `${dueDateStr}T23:59:59+09:00`;
    const deadlineDate = new Date(deadlineIso);
    if (Number.isNaN(deadlineDate.getTime())) continue;
    const diffMs = now.getTime() - deadlineDate.getTime();
    if (diffMs <= 0) continue;
    const [yy, mm, dd] = dueDateStr.split("-");
    const deadlineDisplay = dueTimeStr ? `${dd}/${mm}/${yy} ${dueTimeStr}` : `${dd}/${mm}/${yy}`;
    const vehicleLabel = row.vehicle_model || row.vehicle_plate || row.vehicle_model_snapshot || row.vehicle_plate_snapshot ? formatVehicleShortName(
      row.vehicle_model ?? row.vehicle_model_snapshot,
      row.vehicle_plate ?? row.vehicle_plate_snapshot
    ) : "Kh\xF4ng g\u1EAFn xe";
    overdueItems.push({
      taskId: row.id,
      title: String(row.title || "C\xF4ng vi\u1EC7c kh\xF4ng t\xEAn"),
      vehicleLabel,
      assigneeName: row.assignee_name ? String(row.assignee_name) : "Ch\u01B0a ph\xE2n c\xF4ng",
      deadlineDisplay,
      overdueDurationText: formatOverdueDurationVi(diffMs)
    });
  }
  return {
    seoulDate: seoul.dateStr,
    totalOverdue: overdueItems.length,
    items: overdueItems
  };
}
async function enqueueDailyOverdueTasksSummary(params) {
  const summary = await queryOverdueTasksForSummary({
    now: params?.now,
    db: params?.tx ?? params?.db
  });
  if (summary.totalOverdue === 0) {
    return {
      enqueued: false,
      deduplicated: false,
      totalOverdue: 0,
      skippedReason: "no_overdue_tasks"
    };
  }
  const maxPreview = 10;
  const previewItems = summary.items.slice(0, maxPreview).map((item) => ({
    title: item.title,
    vehicleLabel: item.vehicleLabel,
    assigneeName: item.assigneeName,
    deadlineDisplay: item.deadlineDisplay,
    overdueDurationText: item.overdueDurationText
  }));
  const enq = await enqueueNotificationSafely(
    {
      eventType: "task.overdue",
      entityId: `overdue:${summary.seoulDate}`,
      entityType: "daily_report",
      idempotencyKey: `task.overdue:daily:${summary.seoulDate}`,
      payload: {
        reportDate: summary.seoulDate,
        totalOverdue: summary.totalOverdue,
        tasks: previewItems,
        remainingCount: Math.max(0, summary.totalOverdue - previewItems.length),
        occurredAt: (params?.now ?? /* @__PURE__ */ new Date()).toISOString()
      }
    },
    { tx: params?.tx, db: params?.db, env: params?.env }
  );
  return {
    ...enq,
    totalOverdue: summary.totalOverdue,
    seoulDate: summary.seoulDate
  };
}

// gara-bot-server/src/notifications/scheduledProducers.service.ts
async function runScheduledNotificationProducers(options = {}) {
  const now = options.now ?? /* @__PURE__ */ new Date();
  if (Number.isNaN(now.getTime())) throw new Error("Invalid scheduler time");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);
  const part = (name) => parts.find((p) => p.type === name).value;
  const date = `${part("year")}-${part("month")}-${part("day")}`;
  const time = `${part("hour")}:${part("minute")}`;
  if (!isNotificationHubEnabled(options.env) || time < "08:00") {
    return { date, time, ran: false };
  }
  const activationRaw = options.env?.NOTIFICATION_SCHEDULE_ACTIVATED_AT ?? globalThis.Deno?.env?.get?.("NOTIFICATION_SCHEDULE_ACTIVATED_AT") ?? process.env.NOTIFICATION_SCHEDULE_ACTIVATED_AT;
  const activation = new Date(activationRaw || "").getTime();
  if (!Number.isFinite(activation)) return { date, time, ran: false };
  const midnight = (/* @__PURE__ */ new Date(`${date}T00:00:00+09:00`)).getTime();
  const morningEligible = activation <= midnight + 8 * 36e5;
  const eveningEligible = activation <= midnight + 21 * 36e5;
  const db = options.db ?? getDatabasePool();
  const morning = morningEligible ? await (async () => {
    const vehicles = await db.query(
      `SELECT id, model, plate, song_nung_expiry_date::text, registration_expiry_date::text
       FROM public.vehicles
       WHERE status <> 'sold' AND (song_nung_expiry_date = $1::date OR registration_expiry_date = $1::date)
       ORDER BY id`,
      [date]
    );
    const results = [];
    for (const vehicle of vehicles.rows) {
      const kinds = [
        ["reminder.songnung_expiring", vehicle.song_nung_expiry_date],
        ["reminder.inspection_expiring", vehicle.registration_expiry_date]
      ];
      for (const [eventType, expiryDate] of kinds) {
        if (expiryDate !== date) continue;
        results.push(await enqueueNotification({
          eventType,
          entityId: String(vehicle.id),
          idempotencyKey: buildDeterministicIdempotencyKey(eventType, String(vehicle.id), date),
          payload: { vehicleId: vehicle.id, model: vehicle.model, plate: vehicle.plate, expiryDate: date, daysRemaining: 0, occurredAt: now.toISOString() }
        }, { db, env: options.env }));
      }
    }
    const overdue2 = await enqueueDailyOverdueTasksSummary({ now, db, env: options.env });
    return { reminders: results, overdue: overdue2 };
  })() : {};
  if (time < "21:00" || !eveningEligible) return { date, time, ran: morningEligible, ...morning };
  const counts = await db.query(
    `SELECT
       (SELECT count(*) FROM public.vehicles WHERE status = 'available') AS available_count,
       (SELECT count(*) FROM public.vehicles WHERE status = 'deposited') AS deposited_count,
       (SELECT count(*) FROM public.vehicles WHERE status = 'sold' AND sold_date = $1::date) AS sold_today_count,
       (SELECT count(*) FROM public.vehicle_requests WHERE created_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Seoul') AND created_at < (($1::date + 1)::timestamp AT TIME ZONE 'Asia/Seoul')) AS new_requests_count,
       (SELECT count(*) FROM public.tasks WHERE status <> 'done') AS pending_tasks_count`,
    [date]
  );
  const overdue = await queryOverdueTasksForSummary({ now, db });
  const row = counts.rows[0];
  const report = await enqueueNotification({
    eventType: "report.daily",
    entityId: date,
    idempotencyKey: buildDeterministicIdempotencyKey("report.daily", date),
    payload: { reportDate: date, availableCount: Number(row.available_count), depositedCount: Number(row.deposited_count), soldTodayCount: Number(row.sold_today_count), newRequestsCount: Number(row.new_requests_count), pendingTasksCount: Number(row.pending_tasks_count), overdueTasksCount: overdue.totalOverdue, occurredAt: now.toISOString() }
  }, { db, env: options.env });
  return { date, time, ran: true, ...morning, report };
}

// gara-bot-server/src/telegram/queryWebhook.ts
import { Router as Router22 } from "npm:express@4.21.2";
import { timingSafeEqual as timingSafeEqual2 } from "node:crypto";
var router21 = Router22();
var help = "Tra c\u1EE9u: \u201Cxe 30A-12345\u201D, \u201Cxe Hyundai\u201D, \u201Cxe s\u1EAFp h\u1EBFt \u0111\u0103ng ki\u1EC3m\u201D ho\u1EB7c \u201Cxe qu\xE1 h\u1EA1n \uC131\uB2A5\u201D. S\u1EAFp h\u1EBFt t\xEDnh 30 ng\xE0y g\u1ED3m h\xF4m nay, theo gi\u1EDD H\xE0n Qu\u1ED1c.";
var escapeHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function displayDate(v) {
  const m = String(v ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "Ch\u01B0a c\u1EADp nh\u1EADt";
}
function carName(v) {
  return escapeHtml(([v.brand, v.model].filter(Boolean).join(" ") || "Xe").slice(0, 100));
}
function plate(v) {
  return escapeHtml(String(v.plate || "Ch\u01B0a c\xF3 bi\u1EC3n s\u1ED1").slice(0, 40));
}
function adminLink(id) {
  return { text: "M\u1EDF h\u1ED3 s\u01A1 xe", url: `${(env("ADMIN_WEB_URL") || "https://admin-vtauto.vercel.app").replace(/\/$/, "")}/xe/${encodeURIComponent(id)}` };
}
function parseIntent(text2) {
  const normalized = text2.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
  const plateMatch = text2.toUpperCase().match(/(?:^|\s)(\d{2,3}[A-Z가-힣]{1,3}[- .]?\d{2,5}(?:[. -]\d{2,3})?)(?=$|\s|[?!,])/u)?.[1];
  if (plateMatch) return { type: "vehicle", plate: plateMatch.replace(/[^A-Z0-9가-힣]/gu, "") };
  const suffix = normalized.match(/(?:^|\D)(\d{4})(?!\d)/)?.[1];
  const explicitList = /\b(?:xe nao|danh sach|nhung xe|cac xe|xe sap het|xe qua han|xe het han|xe da het han)\b/.test(normalized);
  const afterXe = text2.match(/\bxe\s+([^?!,.]+)/i)?.[1]?.trim();
  const vehicleName = afterXe?.replace(/\b\d{4}\b/g, "").replace(/\s+/g, " ").trim();
  const usableName = vehicleName && !/^(?:nào|nao|đã|da|đang|dang|sắp|sap|hết|het|quá|qua|có|co)\b/i.test(vehicleName) ? vehicleName : void 0;
  if (suffix) return { type: "vehicle_suffix", suffix, ...usableName ? { name: usableName } : {} };
  if (!explicitList && usableName && usableName.length <= 100) return { type: "model", name: usableName };
  const period = /qua han|het han|da het|expired/.test(normalized) && !/sap het han/.test(normalized) ? "expired" : "upcoming";
  const all = /tat ca trang thai|bao gom xe da ban|ca xe da ban/.test(normalized);
  if (explicitList && /dang kiem|dang ky/.test(normalized)) return { type: "expiry", column: "registration_expiry_date", period, all };
  if (explicitList && (/song nung/.test(normalized) || text2.includes("\uC131\uB2A5"))) return { type: "expiry", column: "song_nung_expiry_date", period, all };
  if (/bao nhieu|so luong|tong so/.test(normalized) && /xe/.test(normalized)) return { type: "count" };
  return { type: "help" };
}
async function answerQuery(text2, db = query, callback) {
  const pageMatch = callback?.match(/^exp:([rs]):([eu]):([01]):(\d{1,5})$/);
  const vehicleMatch = callback?.match(/^car:([0-9a-f-]{36})$/i);
  const intent = pageMatch ? { type: "expiry", column: pageMatch[1] === "r" ? "registration_expiry_date" : "song_nung_expiry_date", period: pageMatch[2] === "e" ? "expired" : "upcoming", all: pageMatch[3] === "1" } : parseIntent(text2);
  const page = pageMatch ? Math.max(1, Number(pageMatch[4])) : 1;
  if (vehicleMatch) {
    const result2 = await db("SELECT id, plate, brand, model, registration_expiry_date::text, song_nung_expiry_date::text FROM vehicles WHERE id::text = $1 AND status <> $2", [vehicleMatch[1], "sold"]);
    const v = result2.rows[0];
    return v ? { text: `<b>${carName(v)} \xB7 ${plate(v)}</b>
\u0110\u0103ng ki\u1EC3m: ${displayDate(v.registration_expiry_date)}
\uC131\uB2A5: ${displayDate(v.song_nung_expiry_date)}`, buttons: [[adminLink(String(v.id))]] } : { text: "Kh\xF4ng t\xECm th\u1EA5y h\u1ED3 s\u01A1 xe \u0111ang qu\u1EA3n l\xFD." };
  }
  if (callback && !pageMatch) return { text: "L\u1EF1a ch\u1ECDn kh\xF4ng h\u1EE3p l\u1EC7." };
  if (intent.type === "help") return { text: escapeHtml(help) };
  if (intent.type === "count") {
    const result2 = await db("SELECT count(*)::int AS count FROM vehicles WHERE status <> 'sold'");
    return { text: `<b>\u{1F698} XE \u0110ANG QU\u1EA2N L\xDD</b>
T\u1ED5ng s\u1ED1: ${Number(result2.rows[0].count)}` };
  }
  if (intent.type === "vehicle" || intent.type === "vehicle_suffix" || intent.type === "model") {
    let where;
    let params;
    if (intent.type === "vehicle") {
      where = "regexp_replace(upper(plate), '[^A-Z0-9\uAC00-\uD7A3]', '', 'g') = $1";
      params = [intent.plate];
    } else if (intent.type === "vehicle_suffix") {
      where = "right(regexp_replace(plate, '[^0-9]', '', 'g'), 4) = $1";
      params = [intent.suffix];
      if (intent.name) {
        where += " AND (brand ILIKE $2 ESCAPE '\\' OR model ILIKE $2 ESCAPE '\\')";
        params.push(`%${intent.name.replace(/[\\%_]/g, "\\$&")}%`);
      }
    } else {
      where = "(brand ILIKE $1 ESCAPE '\\' OR model ILIKE $1 ESCAPE '\\')";
      params = [`%${intent.name.replace(/[\\%_]/g, "\\$&")}%`];
    }
    const result2 = await db(`SELECT id, plate, brand, model, registration_expiry_date::text, song_nung_expiry_date::text FROM vehicles WHERE ${where} AND status <> 'sold' ORDER BY created_at DESC LIMIT 11`, params);
    if (!result2.rows.length) return { text: "Kh\xF4ng t\xECm th\u1EA5y h\u1ED3 s\u01A1 xe \u0111ang qu\u1EA3n l\xFD." };
    if (result2.rows.length === 1) {
      const v = result2.rows[0];
      return { text: `<b>\u{1F698} ${carName(v)} \xB7 ${plate(v)}</b>
\u0110\u0103ng ki\u1EC3m: ${displayDate(v.registration_expiry_date)}
\uC131\uB2A5: ${displayDate(v.song_nung_expiry_date)}`, buttons: [[adminLink(String(v.id))]] };
    }
    return { text: `<b>\u{1F50E} NHI\u1EC0U XE PH\xD9 H\u1EE2P</b>
Ch\u1ECDn xe \u0111\u1EC3 xem chi ti\u1EBFt:

${result2.rows.slice(0, 10).map((v, i) => `${i + 1}. <b>${carName(v)} \xB7 ${plate(v)}</b>`).join("\n\n")}${result2.rows.length > 10 ? "\n\nC\xF2n k\u1EBFt qu\u1EA3 kh\xE1c, h\xE3y t\xECm c\u1EE5 th\u1EC3 h\u01A1n." : ""}`, buttons: result2.rows.slice(0, 10).map((v, i) => [{ text: `Ch\u1ECDn xe ${i + 1}`, callback_data: `car:${v.id}` }]) };
  }
  const column = intent.column;
  const condition = intent.period === "expired" ? `${column} < (now() AT TIME ZONE 'Asia/Seoul')::date` : `${column} >= (now() AT TIME ZONE 'Asia/Seoul')::date AND ${column} < (now() AT TIME ZONE 'Asia/Seoul')::date + 30`;
  const filter = `${condition}${intent.all ? "" : " AND status <> 'sold'"}`;
  const totalResult = await db(`SELECT count(*)::int AS total FROM vehicles WHERE ${filter}`);
  const total = Number(totalResult.rows[0].total);
  const maxPage = Math.max(1, Math.ceil(total / 10));
  const current = Math.min(page, maxPage);
  const result = await db(`SELECT id, plate, brand, model, ${column}::text AS expiry, ((now() AT TIME ZONE 'Asia/Seoul')::date - ${column})::int AS days_overdue FROM vehicles WHERE ${filter} ORDER BY ${column} ASC, id ASC LIMIT 10 OFFSET $1`, [(current - 1) * 10]);
  const label = column === "registration_expiry_date" ? "\u0110\u0102NG KI\u1EC2M" : "\uC131\uB2A5";
  const title = intent.period === "expired" ? "\u0110\xC3 H\u1EBET H\u1EA0N" : "S\u1EAEP H\u1EBET H\u1EA0N";
  const rows = result.rows.map((v, i) => `${(current - 1) * 10 + i + 1}. <b>${carName(v)} \xB7 ${plate(v)}</b>
H\u1EA1n ${escapeHtml(label)}: ${displayDate(v.expiry)}
${Number(v.days_overdue) > 0 ? `Qu\xE1 h\u1EA1n ${Number(v.days_overdue)} ng\xE0y` : Number(v.days_overdue) === 0 ? "H\u1EBFt h\u1EA1n h\xF4m nay" : `C\xF2n ${-Number(v.days_overdue)} ng\xE0y`}`);
  const code = `exp:${column === "registration_expiry_date" ? "r" : "s"}:${intent.period === "expired" ? "e" : "u"}:${intent.all ? "1" : "0"}`;
  const nav = [];
  if (current > 1) nav.push({ text: "\u2039 Tr\u01B0\u1EDBc", callback_data: `${code}:${current - 1}` });
  if (current < maxPage) nav.push({ text: "Sau \u203A", callback_data: `${code}:${current + 1}` });
  return { text: `<b>\u{1F4CB} ${escapeHtml(label)} ${title}</b>
T\u1ED5ng: ${total} xe \xB7 Trang ${current}/${maxPage}${intent.all ? " \xB7 M\u1ECDi tr\u1EA1ng th\xE1i" : " \xB7 \u0110ang qu\u1EA3n l\xFD"}${rows.length ? `

${rows.join("\n\n")}` : "\n\nKh\xF4ng c\xF3 xe ph\xF9 h\u1EE3p."}`, buttons: [...result.rows.map((v, i) => [{ ...adminLink(String(v.id)), text: `M\u1EDF xe ${(current - 1) * 10 + i + 1}` }]), ...nav.length ? [nav] : []] };
}
function env(name) {
  try {
    return globalThis.Deno?.env?.get?.(name) ?? process.env[name] ?? "";
  } catch {
    return process.env[name] ?? "";
  }
}
router21.post("/api/telegram/webhook", async (req, res) => {
  const secret = env("TELEGRAM_WEBHOOK_SECRET");
  const chatId = env("TELEGRAM_HUB_CHAT_ID").trim();
  const token = env("TELEGRAM_HUB_BOT_TOKEN").trim();
  const allowedUserId = env("TELEGRAM_QUERY_ALLOWED_USER_ID").trim();
  if (!secret || !/^-[0-9]+$/.test(chatId) || !token || !/^[1-9][0-9]*$/.test(allowedUserId)) return res.status(503).json({ ok: false });
  const supplied = req.get("X-Telegram-Bot-Api-Secret-Token") || "";
  const expectedBytes = new TextEncoder().encode(secret);
  const suppliedBytes = new TextEncoder().encode(supplied);
  if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual2(expectedBytes, suppliedBytes)) return res.status(401).json({ ok: false });
  const callback = req.body?.callback_query;
  const message = callback?.message ?? req.body?.message;
  const sender = callback?.from ?? message?.from;
  const privateChat = message?.chat?.type === "private" && String(message.chat.id) === allowedUserId;
  const authorizedGroup = ["group", "supergroup"].includes(message?.chat?.type) && String(message.chat.id) === chatId;
  if (!message || String(sender?.id) !== allowedUserId || sender?.is_bot !== false || !privateChat && !authorizedGroup || (callback ? typeof callback.data !== "string" : typeof message.text !== "string" || !message.text.trim())) return res.json({ ok: true });
  try {
    const answer = await answerQuery((message.text || "").slice(0, 1e3), query, callback?.data);
    const payload = { chat_id: message.chat.id, text: answer.text, parse_mode: "HTML" };
    if (answer.buttons?.length) payload.reply_markup = { inline_keyboard: answer.buttons };
    if (callback) payload.message_id = message.message_id;
    else {
      payload.reply_to_message_id = message.message_id;
      if (Number.isSafeInteger(message.message_thread_id) && message.message_thread_id > 0) payload.message_thread_id = message.message_thread_id;
    }
    const method = callback ? "editMessageText" : "sendMessage";
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(1e4) });
    if (!response.ok || !(await response.json()).ok) throw new Error("telegram_send_failed");
    if (callback?.id) await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ callback_query_id: callback.id }), signal: AbortSignal.timeout(1e4) }).catch(() => {
    });
    return res.json({ ok: true });
  } catch {
    console.error("[telegram-query] request failed");
    return res.status(500).json({ ok: false });
  }
});
var queryWebhook_default = router21;

// gara-bot-server/src/edge.ts
var app = express();
app.use(
  cors({
    origin: (_origin, cb) => cb(null, true),
    credentials: true
  })
);
app.use((req, _res, next) => {
  if (req.url === "/vtauto-api" || req.url.startsWith("/vtauto-api/")) {
    req.url = req.url.slice("/vtauto-api".length) || "/";
  }
  next();
});
app.use("/api/public/vehicle-requests", express.json({ limit: "16kb" }));
app.use(express.json());
app.use(queryWebhook_default);
app.use((req, res, next) => {
  if (process.env.MAINTENANCE_WRITE_LOCK === "true" && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return res.status(503).json({
      ok: false,
      error: "maintenance_write_lock",
      message: "H\u1EC7 th\u1ED1ng \u0111ang b\u1EA3o tr\xEC chuy\u1EC3n \u0111\u1ED5i c\u01A1 s\u1EDF d\u1EEF li\u1EC7u, t\u1EA1m kh\xF3a thao t\xE1c ghi."
    });
  }
  return next();
});
app.use("/api/telegram", (_req, res) => res.status(503).json({ ok: false, error: "telegram_disabled" }));
async function runNotificationTick() {
  const scheduled = await runScheduledNotificationProducers();
  if (scheduled.ran && scheduled.time === "21:00") await purgeExpiredNotificationHistory();
  const summary = await processOutboxOnce();
  return { scheduled, ...summary };
}
app.post("/api/notifications/process-outbox", async (req, res, next) => {
  if (!isNotificationHubEnabled()) {
    return res.status(503).json({ ok: false, error: "notification_hub_disabled" });
  }
  const denoCron = globalThis?.Deno?.env?.get?.("NOTIFICATION_CRON_SECRET");
  const cronSecret = denoCron ?? process.env.NOTIFICATION_CRON_SECRET;
  const headerSecret = req.headers["x-cron-secret"];
  if (cronSecret && headerSecret === cronSecret) {
    try {
      const summary = await runNotificationTick();
      return res.json({ ok: true, data: summary });
    } catch (err) {
      return next(err);
    }
  }
  return authenticateJwt(
    req,
    res,
    () => requireAdmin(req, res, async () => {
      try {
        const summary = await runNotificationTick();
        return res.json({ ok: true, data: summary });
      } catch (err) {
        return next(err);
      }
    })
  );
});
app.post("/api/notifications/resend-customer-request/:requestCode", authenticateJwt, requireAdmin, async (req, res, next) => {
  if (!isNotificationHubEnabled() || !isEventAllowedByEnv("customer_request.created")) {
    return res.status(503).json({ ok: false, error: "notification_hub_disabled" });
  }
  try {
    const enqueueResult = await enqueueCustomerRequestNotificationByCode(req.params.requestCode);
    if (!enqueueResult.found) {
      return res.status(404).json({ ok: false, error: "not_found", message: "Kh\xF4ng t\xECm th\u1EA5y m\xE3 y\xEAu c\u1EA7u." });
    }
    if (!enqueueResult.enqueued && !enqueueResult.canProcess || !enqueueResult.outboxId) {
      return res.json({ ok: true, data: { ...enqueueResult, processSummary: null } });
    }
    const processSummary = await processOutboxOnce({ batchSize: 1, outboxId: enqueueResult.outboxId });
    return res.json({ ok: true, data: { ...enqueueResult, processSummary } });
  } catch (err) {
    return next(err);
  }
});
app.use(routes_default);
app.use(errorHandler);
app.listen(8e3);
export {
  app
};
