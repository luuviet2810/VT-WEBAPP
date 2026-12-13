import crypto from 'crypto';
import type { Request } from 'express';
import { getDatabasePool, query } from '../database/index.js';
import { config } from '../config/index.js';
import {
  BRAND_BY_ID,
  CAR_BRAND_CATALOG,
  FUEL_ALIAS_MAP,
  parseModelKey,
  type VehicleRequestStatus,
} from '../utils/carCatalog.js';
import { formatKoreanPhone, parseAndValidateKoreanPhone } from '../utils/phoneKr.js';
import { enqueueNotificationSafely } from '../notifications/notificationDispatcher.js';

function formatRequestSeatSummary(seats: ValidatedPublicCarRequestInput['seats']): string {
  switch (seats) {
    case '4-5':
      return '4–5 chỗ';
    case '7':
      return '7 chỗ';
    case '9':
      return '9 chỗ';
    case '11-12':
      return '11–12 chỗ';
    case 'any':
      return 'Không quan trọng';
    default:
      return 'Chưa chọn';
  }
}

function formatKrwCompact(krw: number): string {
  if (krw === 0) return '0';
  if (krw % 1_000_000 === 0) return `${krw / 1_000_000} triệu`;
  if (krw % 100_000 === 0) return `${(krw / 1_000_000).toFixed(1).replace('.', ',')} triệu`;
  return Math.round(krw).toLocaleString('vi-VN');
}

function formatRequestBudgetSummary(minKrw: number, maxKrw: number): string {
  return `${formatKrwCompact(minKrw)} – ${formatKrwCompact(maxKrw)} ₩`;
}

function formatRequestFuelsSummary(fuels: string[]): string {
  if (!fuels || fuels.length === 0) return 'Chưa chọn';
  if (fuels.includes('any')) return 'Không quan trọng';
  const labels: Record<string, string> = {
    gasoline: 'Xăng',
    diesel: 'Dầu',
    lpg: 'Ga (LPG)',
    hybrid: 'Hybrid',
    electric: 'Điện',
  };
  return fuels.map((f) => labels[f] || f).join(', ');
}

function formatRequestPaymentSummary(
  method: ValidatedPublicCarRequestInput['paymentMethod'],
): string {
  switch (method) {
    case 'cash':
      return 'Trả thẳng';
    case 'installment':
      return 'Trả góp';
    case 'downpayment_installment':
      return 'Trả trước + góp';
    default:
      return 'Chưa chọn';
  }
}

function formatRequestBrandsModelsSummary(input: ValidatedPublicCarRequestInput): string {
  const brandParts: string[] = [];
  if (input.brands.includes('any')) {
    brandParts.push('Không quan trọng');
  } else {
    for (const b of input.brands) {
      if (b === 'other') {
        brandParts.push(input.otherBrand ? `Hãng khác (${input.otherBrand})` : 'Hãng khác');
      } else {
        brandParts.push(BRAND_BY_ID[b]?.label || b.toUpperCase());
      }
    }
  }

  const modelParts: string[] = [];
  if (input.models.includes('any')) {
    modelParts.push('Dòng xe: Không quan trọng');
  } else {
    for (const m of input.models) {
      if (m === 'other') {
        modelParts.push(input.otherModel ? `Dòng khác (${input.otherModel})` : 'Dòng xe khác');
      } else {
        const parsed = parseModelKey(m);
        modelParts.push(parsed ? parsed.modelName : m);
      }
    }
  }

  const bStr = brandParts.length > 0 ? brandParts.join(', ') : 'Chưa chọn hãng';
  return modelParts.length > 0 ? `${bStr} | ${modelParts.join(', ')}` : bStr;
}

export interface ValidatedPublicCarRequestInput {
  seats: '4-5' | '7' | '9' | '11-12' | 'any' | null;
  brands: string[];
  otherBrand: string | null;
  models: string[];
  otherModel: string | null;
  budgetMinKrw: number;
  budgetMaxKrw: number;
  fuels: string[];
  paymentMethod: 'cash' | 'installment' | 'downpayment_installment' | null;
  downPaymentKrw: number | null;
  otherNotes: string | null;
  fullName: string;
  visaType: string | null;
  otherVisa: string | null;
  needsCosigner: boolean;
  phoneRaw: string;
  phoneNormalized: string;
  consentAccepted: boolean;
  privacyNoticeVersion: string;
  submittedAt: string | null;
}

export interface CreatePublicRequestResult {
  requestId: string;
  requestCode: string;
  createdAt: string;
  deduplicated: boolean;
}

export class ServiceHttpError extends Error {
  public statusCode: number;
  public code: string;
  public extra?: Record<string, unknown>;

  constructor(statusCode: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.extra = extra;
  }
}

// ============================================================================
// IP Extraction & Anti-Spoof Rate Limiter (chỉ dùng cho Public Endpoint)
// ============================================================================

const WINDOW_1M_SECONDS = 60;
const LIMIT_1M_MAX = 2;
const WINDOW_10M_SECONDS = 600;
const LIMIT_10M_MAX = 5;

const fallbackMemoryBuckets = new Map<string, { count: number; expiresAtMs: number }>();

/**
 * Xác định IP client cho endpoint công khai:
 * - Trên Render (hoặc khi bật PUBLIC_TRUST_PROXY_HOPS > 0), Render edge proxy luôn
 *   nối IP TCP thực vào CUỐI header X-Forwarded-For. Lấy từ cuối chuỗi (rightmost untrusted hop)
 *   giúp client KHÔNG thể giả mạo X-Forwarded-For để vượt rate limit.
 * - Trên localhost / kết nối trực tiếp không qua proxy (hops = 0), bỏ qua hoàn toàn
 *   X-Forwarded-For để client không thể tự chèn header giả IP.
 */
export function extractPublicClientIp(req: Request): string {
  const configuredHops = process.env.PUBLIC_TRUST_PROXY_HOPS
    ? Number(process.env.PUBLIC_TRUST_PROXY_HOPS)
    : config.env === 'production'
      ? 1
      : 0;

  const hops = Number.isFinite(configuredHops) && configuredHops > 0 ? Math.floor(configuredHops) : 0;
  const socketIp = (req.socket?.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '').trim();

  if (hops > 0) {
    const rawXff = req.headers['x-forwarded-for'];
    const xffString = Array.isArray(rawXff) ? rawXff.join(',') : rawXff;
    if (typeof xffString === 'string' && xffString.trim()) {
      const parts = xffString
        .split(',')
        .map((p) => p.trim().replace(/^::ffff:/, ''))
        .filter(Boolean);

      if (parts.length > 0) {
        // Với 1 trusted proxy ở edge (Render), IP ngay trước proxy là phần tử cuối cùng
        const idx = Math.max(0, parts.length - hops);
        return parts[idx] || socketIp;
      }
    }
  }

  return socketIp || '127.0.0.1';
}

export function hashClientIp(ip: string): string {
  const salt = config.jwt.secret || 'vtauto-rate-limit-salt';
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex');
}

function getBucketWindowStart(windowSeconds: number, nowMs: number): Date {
  const bucketMs = Math.floor(nowMs / (windowSeconds * 1000)) * (windowSeconds * 1000);
  return new Date(bucketMs);
}

function hitFallbackMemoryBucket(
  bucketKey: string,
  windowStartIso: string,
  windowSeconds: number,
  nowMs: number,
): number {
  const memKey = `${bucketKey}:${windowStartIso}`;
  // Dọn các key hết hạn nhẹ nhàng
  if (fallbackMemoryBuckets.size > 500) {
    for (const [k, v] of fallbackMemoryBuckets.entries()) {
      if (v.expiresAtMs <= nowMs) fallbackMemoryBuckets.delete(k);
    }
  }
  const existing = fallbackMemoryBuckets.get(memKey);
  if (!existing || existing.expiresAtMs <= nowMs) {
    fallbackMemoryBuckets.set(memKey, {
      count: 1,
      expiresAtMs: nowMs + windowSeconds * 1000,
    });
    return 1;
  }
  existing.count += 1;
  return existing.count;
}

/**
 * Atomic upsert rate-limit theo 2 cửa sổ (2 req/phút, 5 req/10 phút) chống race condition.
 */
async function enforcePublicRateLimit(ipHash: string): Promise<void> {
  const nowMs = Date.now();
  const windows = [
    {
      name: 'm1',
      seconds: WINDOW_1M_SECONDS,
      maxHits: LIMIT_1M_MAX,
      bucketKey: `pub_vr_m1:${ipHash}`,
      windowStart: getBucketWindowStart(WINDOW_1M_SECONDS, nowMs),
    },
    {
      name: 'm10',
      seconds: WINDOW_10M_SECONDS,
      maxHits: LIMIT_10M_MAX,
      bucketKey: `pub_vr_m10:${ipHash}`,
      windowStart: getBucketWindowStart(WINDOW_10M_SECONDS, nowMs),
    },
  ];

  try {
    for (const w of windows) {
      const expiresAt = new Date(w.windowStart.getTime() + w.seconds * 1000 + 60_000);
      const res = await query<{ hit_count: number }>(
        `INSERT INTO public.public_rate_limits (bucket_key, window_start, hit_count, expires_at)
         VALUES ($1, $2, 1, $3)
         ON CONFLICT (bucket_key, window_start)
         DO UPDATE SET
           hit_count = public.public_rate_limits.hit_count + 1,
           expires_at = GREATEST(public.public_rate_limits.expires_at, EXCLUDED.expires_at)
         RETURNING hit_count`,
        [w.bucketKey, w.windowStart.toISOString(), expiresAt.toISOString()],
      );

      const hits = Number(res.rows[0]?.hit_count || 1);
      if (hits > w.maxHits) {
        const retryAfterSeconds = Math.max(
          5,
          Math.ceil((w.windowStart.getTime() + w.seconds * 1000 - nowMs) / 1000),
        );
        throw new ServiceHttpError(
          429,
          'rate_limit_exceeded',
          'Bạn vừa gửi nhiều yêu cầu liên tiếp. Vui lòng thử lại sau ít phút.',
          { retryAfterSeconds },
        );
      }
    }

    // Dọn ngầm các rate-limit record hết hạn để bảng không phình dung lượng
    query(`DELETE FROM public.public_rate_limits WHERE expires_at < now()`).catch(() => {});
  } catch (err) {
    if (err instanceof ServiceHttpError) throw err;
    // Fallback an toàn nếu DB tạm gặp sự cố ghi bucket
    for (const w of windows) {
      const hits = hitFallbackMemoryBucket(w.bucketKey, w.windowStart.toISOString(), w.seconds, nowMs);
      if (hits > w.maxHits) {
        const retryAfterSeconds = Math.max(
          5,
          Math.ceil((w.windowStart.getTime() + w.seconds * 1000 - nowMs) / 1000),
        );
        throw new ServiceHttpError(
          429,
          'rate_limit_exceeded',
          'Bạn vừa gửi nhiều yêu cầu liên tiếp. Vui lòng thử lại sau ít phút.',
          { retryAfterSeconds },
        );
      }
    }
  }
}

export function computeCanonicalPayloadHash(input: ValidatedPublicCarRequestInput): string {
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
    privacyNoticeVersion: input.privacyNoticeVersion,
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

export async function createPublicVehicleRequest(
  input: ValidatedPublicCarRequestInput,
  idempotencyKey: string,
  clientIp: string,
): Promise<CreatePublicRequestResult> {
  const payloadHash = computeCanonicalPayloadHash(input);

  // 1. Kiểm tra Idempotency trước rate limit để retry khi rớt mạng không bị tính nhầm là spam
  const existing = await query<{
    id: string;
    request_code: string;
    payload_hash: string;
    created_at: Date | string;
  }>(
    `SELECT id, request_code, payload_hash, created_at
     FROM public.vehicle_requests
     WHERE idempotency_key = $1
     LIMIT 1`,
    [idempotencyKey],
  );

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    if (row.payload_hash !== payloadHash) {
      throw new ServiceHttpError(
        409,
        'idempotency_conflict',
        'Khóa phiên gửi đã tồn tại nhưng nội dung yêu cầu không trùng khớp.',
      );
    }
    return {
      requestId: row.id,
      requestCode: row.request_code,
      createdAt: new Date(row.created_at).toISOString(),
      deduplicated: true,
    };
  }

  // 2. Chống spam theo IP băm (chỉ áp cho yêu cầu tạo mới thực sự)
  await enforcePublicRateLimit(hashClientIp(clientIp));

  // 3. Giao dịch ghi đồng thời bảng vehicle_requests + log khởi tạo, xử lý tranh chấp idempotency đồng thời
  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const insertRes = await client.query<{
      id: string;
      request_code: string;
      created_at: Date | string;
    }>(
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
        client_submitted_at
      )
      VALUES (
        'new',
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
        $14, $15, $16, $17, $18, $19, $20, now(), $21, $22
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
      ],
    );

    if (insertRes.rows.length === 0) {
      await client.query('ROLLBACK');
      const raceExisting = await client.query<{
        id: string;
        request_code: string;
        payload_hash: string;
        created_at: Date | string;
      }>(
        `SELECT id, request_code, payload_hash, created_at
         FROM public.vehicle_requests
         WHERE idempotency_key = $1
         LIMIT 1`,
        [idempotencyKey],
      );
      if (raceExisting.rows.length > 0) {
        const row = raceExisting.rows[0];
        if (row.payload_hash !== payloadHash) {
          throw new ServiceHttpError(
            409,
            'idempotency_conflict',
            'Khóa phiên gửi đã tồn tại nhưng nội dung yêu cầu không trùng khớp.',
          );
        }
        return {
          requestId: row.id,
          requestCode: row.request_code,
          createdAt: new Date(row.created_at).toISOString(),
          deduplicated: true,
        };
      }
      throw new ServiceHttpError(500, 'internal_error', 'Không thể lưu yêu cầu tìm xe.');
    }

    const created = insertRes.rows[0];

    await client.query(
      `INSERT INTO public.vehicle_request_logs (
        request_id, actor_user_id, actor_name, action, to_status, note
      )
      VALUES ($1, NULL, 'Khách hàng (Public Web)', 'created', 'new', NULL)`,
      [created.id],
    );

    // Ghi outbox thông báo khách tìm xe mới trong cùng transaction (TUYỆT ĐỐI KHÔNG gửi SĐT/tên/visa/ghi chú)
    await enqueueNotificationSafely(
      {
        eventType: 'customer_request.created',
        entityId: created.id,
        idempotencyKey: `customer_request.created:${created.id}`,
        payload: {
          requestCode: created.request_code,
          seatsSummary: formatRequestSeatSummary(input.seats),
          brandsModelsSummary: formatRequestBrandsModelsSummary(input),
          budgetSummary: formatRequestBudgetSummary(input.budgetMinKrw, input.budgetMaxKrw),
          fuelsSummary: formatRequestFuelsSummary(input.fuels),
          paymentSummary: formatRequestPaymentSummary(input.paymentMethod),
          downPaymentKrw: input.downPaymentKrw,
          occurredAt: new Date(created.created_at).toISOString(),
        },
      },
      { tx: client },
    );

    await client.query('COMMIT');

    return {
      requestId: created.id,
      requestCode: created.request_code,
      createdAt: new Date(created.created_at).toISOString(),
      deduplicated: false,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ============================================================================
// Admin CRM Queries & Mutations
// ============================================================================

export async function getVehicleRequestStats() {
  const res = await query<{
    new_count: number;
    processing_count: number;
    searching_count: number;
    won_count: number;
    cancelled_count: number;
    total_count: number;
  }>(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'new')::int AS new_count,
       COUNT(*) FILTER (WHERE status IN ('contacted', 'searching', 'suggested'))::int AS processing_count,
       COUNT(*) FILTER (WHERE status = 'searching')::int AS searching_count,
       COUNT(*) FILTER (WHERE status = 'won')::int AS won_count,
       COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_count,
       COUNT(*)::int AS total_count
     FROM public.vehicle_requests`,
  );

  const row = res.rows[0];
  return {
    newCount: row?.new_count ?? 0,
    processingCount: row?.processing_count ?? 0,
    searchingCount: row?.searching_count ?? 0,
    wonCount: row?.won_count ?? 0,
    cancelledCount: row?.cancelled_count ?? 0,
    totalCount: row?.total_count ?? 0,
  };
}

export interface ListVehicleRequestsFilter {
  page: number;
  limit: number;
  search?: string;
  status?: VehicleRequestStatus;
  brand?: string;
  model?: string;
  budgetMin?: number;
  budgetMax?: number;
  assignedTo?: string; // UUID or 'unassigned'
}

function mapVehicleRequestRow(r: any) {
  return {
    id: r.id,
    requestCode: r.request_code,
    status: r.status as VehicleRequestStatus,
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
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export async function listVehicleRequests(filters: ListVehicleRequestsFilter) {
  const whereClauses: string[] = [];
  const params: any[] = [];
  let idx = 1;

  if (filters.status) {
    whereClauses.push(`vr.status = $${idx}::public.vehicle_request_status`);
    params.push(filters.status);
    idx += 1;
  }

  if (filters.assignedTo === 'unassigned') {
    whereClauses.push(`vr.assigned_to IS NULL`);
  } else if (filters.assignedTo) {
    whereClauses.push(`vr.assigned_to = $${idx}::uuid`);
    params.push(filters.assignedTo);
    idx += 1;
  }

  if (filters.brand && filters.brand.trim()) {
    const brandTerm = filters.brand.trim().toLowerCase();
    const brandCatalogMatch = BRAND_BY_ID[brandTerm];
    if (brandCatalogMatch) {
      whereClauses.push(
        `($${idx} = ANY(vr.preferred_brands) OR LOWER(COALESCE(vr.custom_brand, '')) LIKE $${idx + 1})`,
      );
      params.push(brandTerm, `%${brandCatalogMatch.label.toLowerCase()}%`);
      idx += 2;
    } else {
      whereClauses.push(
        `(EXISTS (SELECT 1 FROM unnest(vr.preferred_brands) pb WHERE LOWER(pb) LIKE $${idx}) OR LOWER(COALESCE(vr.custom_brand, '')) LIKE $${idx})`,
      );
      params.push(`%${brandTerm}%`);
      idx += 1;
    }
  }

  if (filters.model && filters.model.trim()) {
    const modelTerm = `%${filters.model.trim().toLowerCase()}%`;
    whereClauses.push(
      `(EXISTS (SELECT 1 FROM unnest(vr.preferred_models) pm WHERE LOWER(pm) LIKE $${idx}) OR LOWER(COALESCE(vr.custom_model, '')) LIKE $${idx})`,
    );
    params.push(modelTerm);
    idx += 1;
  }

  if (typeof filters.budgetMin === 'number') {
    whereClauses.push(`vr.budget_max_krw >= $${idx}`);
    params.push(filters.budgetMin);
    idx += 1;
  }

  if (typeof filters.budgetMax === 'number') {
    whereClauses.push(`vr.budget_min_krw <= $${idx}`);
    params.push(filters.budgetMax);
    idx += 1;
  }

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim();
    const qDigits = q.replace(/\D/g, '');
    const likePattern = `%${q.toLowerCase()}%`;

    if (qDigits.length >= 3) {
      whereClauses.push(
        `(LOWER(vr.customer_name) LIKE $${idx}
          OR LOWER(vr.request_code) LIKE $${idx}
          OR vr.phone_normalized LIKE $${idx + 1}
          OR EXISTS (SELECT 1 FROM unnest(vr.preferred_brands) pb WHERE LOWER(pb) LIKE $${idx})
          OR EXISTS (SELECT 1 FROM unnest(vr.preferred_models) pm WHERE LOWER(pm) LIKE $${idx})
          OR LOWER(COALESCE(vr.custom_brand, '')) LIKE $${idx}
          OR LOWER(COALESCE(vr.custom_model, '')) LIKE $${idx})`,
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
          OR LOWER(COALESCE(vr.custom_model, '')) LIKE $${idx})`,
      );
      params.push(likePattern);
      idx += 1;
    }
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const offset = (filters.page - 1) * filters.limit;

  const countRes = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM public.vehicle_requests vr ${whereSql}`,
    params,
  );
  const total = countRes.rows[0]?.total ?? 0;

  const listParams = [...params, filters.limit, offset];
  const rowsRes = await query(
    `SELECT vr.*, u.name AS assigned_to_name
     FROM public.vehicle_requests vr
     LEFT JOIN public.users u ON u.id = vr.assigned_to
     ${whereSql}
     ORDER BY vr.created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    listParams,
  );

  return {
    items: rowsRes.rows.map(mapVehicleRequestRow),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

export async function getVehicleRequestById(id: string) {
  const reqRes = await query(
    `SELECT vr.*, u.name AS assigned_to_name
     FROM public.vehicle_requests vr
     LEFT JOIN public.users u ON u.id = vr.assigned_to
     WHERE vr.id = $1
     LIMIT 1`,
    [id],
  );

  if (reqRes.rows.length === 0) {
    throw new ServiceHttpError(404, 'not_found', 'Không tìm thấy yêu cầu tìm xe.');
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
    [id],
  );

  return {
    request: mapVehicleRequestRow(reqRes.rows[0]),
    logs: logsRes.rows.map((l) => ({
      id: l.id,
      requestId: l.request_id,
      actorUserId: l.actor_user_id || null,
      actorName: l.actor_name || 'Hệ thống',
      action: l.action,
      fromStatus: l.from_status || null,
      toStatus: l.to_status || null,
      fromAssignedTo: l.from_assigned_to || null,
      toAssignedTo: l.to_assigned_to || null,
      fromAssignedToName: l.from_assigned_to_name || null,
      toAssignedToName: l.to_assigned_to_name || null,
      note: l.note || null,
      createdAt: new Date(l.created_at).toISOString(),
    })),
  };
}

export async function updateVehicleRequestStatus(
  id: string,
  newStatus: VehicleRequestStatus,
  note: string | null,
  actor: { id: string; name: string },
) {
  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const currentRes = await client.query<{ status: VehicleRequestStatus; contacted_at: Date | null }>(
      `SELECT status, contacted_at
       FROM public.vehicle_requests
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );

    if (currentRes.rows.length === 0) {
      throw new ServiceHttpError(404, 'not_found', 'Không tìm thấy yêu cầu tìm xe.');
    }

    const current = currentRes.rows[0];
    const cleanNote = note?.trim() || null;

    const shouldSetContacted = newStatus !== 'new' && current.contacted_at == null;
    const isCompleted = newStatus === 'won' || newStatus === 'cancelled';

    await client.query(
      `UPDATE public.vehicle_requests
       SET status = $2::public.vehicle_request_status,
           contacted_at = CASE WHEN $3 THEN COALESCE(contacted_at, now()) ELSE contacted_at END,
           completed_at = CASE WHEN $4 THEN now() ELSE NULL END
       WHERE id = $1`,
      [id, newStatus, shouldSetContacted, isCompleted],
    );

    if (current.status !== newStatus || cleanNote) {
      await client.query(
        `INSERT INTO public.vehicle_request_logs (
          request_id, actor_user_id, actor_name, action, from_status, to_status, note
        )
        VALUES ($1, $2, $3, 'status_change', $4::public.vehicle_request_status, $5::public.vehicle_request_status, $6)`,
        [id, actor.id, actor.name, current.status, newStatus, cleanNote],
      );
    }

    await client.query('COMMIT');
    return getVehicleRequestById(id);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function assignVehicleRequest(
  id: string,
  assignedTo: string | null,
  actor: { id: string; name: string },
) {
  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const currentRes = await client.query<{ assigned_to: string | null }>(
      `SELECT assigned_to FROM public.vehicle_requests WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (currentRes.rows.length === 0) {
      throw new ServiceHttpError(404, 'not_found', 'Không tìm thấy yêu cầu tìm xe.');
    }

    let assigneeName: string | null = null;
    if (assignedTo) {
      const userRes = await client.query<{ id: string; name: string; status: string; disabled: boolean }>(
        `SELECT id, name, status::text, disabled FROM public.users WHERE id = $1 LIMIT 1`,
        [assignedTo],
      );
      if (userRes.rows.length === 0) {
        throw new ServiceHttpError(400, 'invalid_assignee', 'Nhân viên được phân công không tồn tại.');
      }
      const targetUser = userRes.rows[0];
      if (targetUser.disabled || targetUser.status !== 'approved') {
        throw new ServiceHttpError(
          400,
          'invalid_assignee',
          'Chỉ có thể phân công nhân viên đang hoạt động (đã phê duyệt).',
        );
      }
      assigneeName = targetUser.name;
    }

    const previousAssignee = currentRes.rows[0].assigned_to || null;
    await client.query(`UPDATE public.vehicle_requests SET assigned_to = $2 WHERE id = $1`, [
      id,
      assignedTo,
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
          assignedTo ? `Phân công cho ${assigneeName}` : 'Gỡ phân công nhân viên',
        ],
      );
    }

    await client.query('COMMIT');
    return getVehicleRequestById(id);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function addVehicleRequestNote(
  id: string,
  note: string,
  actor: { id: string; name: string },
) {
  const cleanNote = note.trim();
  const exists = await query<{ id: string }>(
    `SELECT id FROM public.vehicle_requests WHERE id = $1 LIMIT 1`,
    [id],
  );
  if (exists.rows.length === 0) {
    throw new ServiceHttpError(404, 'not_found', 'Không tìm thấy yêu cầu tìm xe.');
  }

  await query(
    `INSERT INTO public.vehicle_request_logs (
      request_id, actor_user_id, actor_name, action, note
    )
    VALUES ($1, $2, $3, 'note', $4)`,
    [id, actor.id, actor.name, cleanNote],
  );

  return getVehicleRequestById(id);
}

// ============================================================================
// Vehicle Matching Engine (đối chiếu bảng vehicles thực tế — chỉ status='available')
// ============================================================================

function vehicleMatchesBrand(
  vehicleBrand: string | null,
  vehicleModel: string,
  brandId: string,
): boolean {
  const cat = BRAND_BY_ID[brandId];
  if (!cat) return false;
  const vb = (vehicleBrand || '').trim().toLowerCase();
  const vm = vehicleModel.trim().toLowerCase();

  if (vb) {
    if (cat.aliases.some((alias) => vb === alias || vb.includes(alias))) {
      return true;
    }
  }
  // Nhiều xe trong DB có brand = NULL và tên hãng nằm trong model
  return cat.aliases.some(
    (alias) =>
      vm.startsWith(`${alias} `) ||
      vm.includes(` ${alias} `) ||
      cat.models.some((m) => vm.includes(m.toLowerCase())),
  );
}

function vehicleMatchesModelName(vehicleModel: string, modelName: string): boolean {
  const vm = ` ${vehicleModel.toLowerCase()} `;
  const target = modelName.trim().toLowerCase();
  if (!target) return false;
  return vm.includes(` ${target} `) || vm.includes(target);
}

function vehicleMatchesFuel(vehicleFuel: string | null, requestedFuels: string[]): boolean | null {
  if (requestedFuels.length === 0 || requestedFuels.includes('any')) return true;
  if (!vehicleFuel || !vehicleFuel.trim()) return null; // Chưa rõ nhiên liệu trong DB
  const vf = vehicleFuel.trim().toLowerCase();
  return requestedFuels.some((fuelId) => {
    const def = FUEL_ALIAS_MAP[fuelId];
    if (!def) return false;
    return def.aliases.some((alias) => vf === alias || vf.includes(alias));
  });
}

export async function findMatchingVehicles(requestId: string) {
  const reqRes = await query<any>(
    `SELECT * FROM public.vehicle_requests WHERE id = $1 LIMIT 1`,
    [requestId],
  );
  if (reqRes.rows.length === 0) {
    throw new ServiceHttpError(404, 'not_found', 'Không tìm thấy yêu cầu tìm xe.');
  }
  const r = reqRes.rows[0];

  const reqBrands: string[] = Array.isArray(r.preferred_brands) ? r.preferred_brands : [];
  const reqModels: string[] = Array.isArray(r.preferred_models) ? r.preferred_models : [];
  const reqFuels: string[] = Array.isArray(r.fuel_preferences) ? r.fuel_preferences : [];
  const customBrand: string | null = r.custom_brand || null;
  const customModel: string | null = r.custom_model || null;
  const seatPreference: string | null = r.seat_preference || null;
  const budgetMin = Number(r.budget_min_krw);
  const budgetMax = Number(r.budget_max_krw);
  const seatRequiresManualCheck = seatPreference !== null && seatPreference !== 'any';

  // CHỈ lấy xe sẵn bán (loại bỏ 'sold' và 'deposited')
  const vehRes = await query<any>(
    `SELECT id, plate, brand, model, year, fuel_type, mileage, color,
            sell_price, status::text AS status, is_public, is_coming_soon
     FROM public.vehicles
     WHERE status = 'available'::public.vehicle_status
     ORDER BY is_public DESC, is_coming_soon ASC, updated_at DESC`,
  );

  const hasBrandFilter =
    reqBrands.length > 0 && !reqBrands.includes('any');
  const catalogBrandIds = reqBrands.filter((b) => b !== 'any' && b !== 'other');
  const catalogModels = reqModels
    .map((m) => parseModelKey(m))
    .filter((x): x is { brandId: string; modelName: string } => Boolean(x));
  const hasModelFilter = reqModels.length > 0 && !reqModels.includes('any');
  const hasFuelFilter = reqFuels.length > 0 && !reqFuels.includes('any');

  const exactGroup: any[] = [];
  const nearGroup: any[] = [];

  for (const v of vehRes.rows) {
    const sellPrice = v.sell_price != null ? Number(v.sell_price) : 0;
    const hasPrice = sellPrice > 0;
    const matchReasons: string[] = [];
    const mismatchReasons: string[] = [];

    // 1. Đánh giá Hãng
    let brandMatched = !hasBrandFilter;
    if (hasBrandFilter) {
      const matchedCatalog = catalogBrandIds.some((bid) =>
        vehicleMatchesBrand(v.brand, v.model || '', bid),
      );
      const matchedCustomBrand =
        Boolean(customBrand) &&
        `${v.brand || ''} ${v.model || ''}`.toLowerCase().includes(customBrand!.toLowerCase());

      brandMatched = matchedCatalog || matchedCustomBrand;
      if (brandMatched) {
        matchReasons.push(`Khớp hãng ${v.brand || 'theo tên xe'}`);
      } else {
        mismatchReasons.push('Khác hãng xe đã chọn');
      }
    }

    // 2. Đánh giá Dòng xe
    let modelMatched = !hasModelFilter;
    if (hasModelFilter) {
      const matchedCatalogModel = catalogModels.some((cm) =>
        vehicleMatchesModelName(v.model || '', cm.modelName),
      );
      const matchedCustomModel =
        Boolean(customModel) &&
        (v.model || '').toLowerCase().includes(customModel!.toLowerCase());
      modelMatched = matchedCatalogModel || matchedCustomModel;
      if (modelMatched) {
        matchReasons.push(`Khớp dòng xe (${v.model})`);
      } else if (brandMatched && hasBrandFilter) {
        mismatchReasons.push('Cùng hãng nhưng khác dòng xe cụ thể');
      } else {
        mismatchReasons.push('Khác dòng xe đã chọn');
      }
    }

    // 3. Đánh giá Ngân sách (biên nới ±20% hoặc tối thiểu 2 triệu cho gần phù hợp)
    const tolerance = Math.max(2_000_000, Math.round((budgetMax - budgetMin) * 0.2));
    const exactPriceMatched = hasPrice && sellPrice >= budgetMin && sellPrice <= budgetMax;
    const nearPriceMatched =
      hasPrice &&
      sellPrice >= Math.max(0, budgetMin - tolerance) &&
      sellPrice <= budgetMax + tolerance;

    if (exactPriceMatched) {
      matchReasons.push('Giá trong khoảng ngân sách');
    } else if (!hasPrice) {
      mismatchReasons.push('Xe chưa cập nhật giá bán');
    } else if (nearPriceMatched) {
      mismatchReasons.push('Giá gần khoảng ngân sách (±20%)');
    } else {
      mismatchReasons.push('Giá ngoài khoảng ngân sách');
    }

    // 4. Đánh giá Nhiên liệu
    const fuelMatchResult = vehicleMatchesFuel(v.fuel_type, reqFuels);
    const fuelMatched = !hasFuelFilter || fuelMatchResult === true;
    if (hasFuelFilter) {
      if (fuelMatchResult === true) {
        matchReasons.push(`Khớp nhiên liệu (${v.fuel_type})`);
      } else if (fuelMatchResult === null) {
        mismatchReasons.push('Xe chưa cập nhật loại nhiên liệu');
      } else {
        mismatchReasons.push(`Khác nhiên liệu (${v.fuel_type})`);
      }
    }

    // 5. Số chỗ: Không suy đoán
    if (seatRequiresManualCheck) {
      mismatchReasons.push(`Chưa xác minh số chỗ trên DB (khách cần: ${seatPreference} chỗ)`);
    }

    // Phân loại nhóm
    const allMeasuredExact = brandMatched && modelMatched && exactPriceMatched && fuelMatched;
    const isNear =
      !allMeasuredExact &&
      ((hasModelFilter && modelMatched && (nearPriceMatched || !hasPrice)) ||
        (hasBrandFilter && brandMatched && (exactPriceMatched || nearPriceMatched || !hasPrice)) ||
        (!hasBrandFilter && !hasModelFilter && nearPriceMatched && (fuelMatched || fuelMatchResult === null)));

    if (!allMeasuredExact && !isNear) continue;

    // Không bao giờ gán nhãn "Phù hợp đầy đủ" nếu chưa xác minh được số chỗ khách yêu cầu!
    const matchCategory = allMeasuredExact
      ? seatRequiresManualCheck
        ? 'matched_pending_seats'
        : 'exact'
      : 'near';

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
      mismatchReasons,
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
    seatVerificationNote: seatRequiresManualCheck
      ? `Kho xe hiện chưa lưu cột số chỗ. Khách đang mong muốn xe ${seatPreference} chỗ — Admin vui lòng đối chiếu trực tiếp trước khi tư vấn.`
      : null,
    totalAvailableChecked: vehRes.rows.length,
    matchedVehicles: exactGroup,
    nearMatchedVehicles: nearGroup.slice(0, 20),
  };
}

// ============================================================================
// Kiểm tra dung lượng phát sinh trên PostgreSQL (tiết kiệm Supabase Free)
// ============================================================================

export async function getVehicleRequestStorageMetrics() {
  const res = await query<{
    total_database_bytes: string;
    vr_total_bytes: string;
    vr_table_bytes: string;
    vr_index_bytes: string;
    vrl_total_bytes: string;
    vrl_table_bytes: string;
    vrl_index_bytes: string;
    prl_total_bytes: string;
    prl_table_bytes: string;
    prl_index_bytes: string;
    vr_rows: number;
    vrl_rows: number;
    prl_rows: number;
  }>(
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
       (SELECT COUNT(*)::int FROM public.public_rate_limits) AS prl_rows`,
  );

  const row = res.rows[0];
  const totalDbBytes = Number(row.total_database_bytes);
  const totalDbMb = Number((totalDbBytes / (1024 * 1024)).toFixed(2));
  const warningLevel =
    totalDbMb >= 450 ? 'critical_450mb' : totalDbMb >= 400 ? 'high_400mb' : totalDbMb >= 300 ? 'warn_300mb' : 'ok';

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
        indexBytes: Number(row.vr_index_bytes),
      },
      vehicle_request_logs: {
        rows: row.vrl_rows,
        totalBytes: Number(row.vrl_total_bytes),
        tableBytes: Number(row.vrl_table_bytes),
        indexBytes: Number(row.vrl_index_bytes),
      },
      public_rate_limits: {
        rows: row.prl_rows,
        totalBytes: Number(row.prl_total_bytes),
        tableBytes: Number(row.prl_table_bytes),
        indexBytes: Number(row.prl_index_bytes),
      },
    },
  };
}

/**
 * Đưa 1 yêu cầu khách hàng cụ thể (theo request_code, vd 'VT-0005') vào outbox
 * CHỈ KHI yêu cầu đó chưa từng có outbox/delivery gửi thành công trước đó.
 * Không gửi các yêu cầu cũ khác và không đưa SĐT/họ tên/visa vào payload.
 */
export async function deleteVehicleRequests(ids: string[]): Promise<{ deletedCount: number }> {
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    const rows = await client.query('SELECT id FROM public.vehicle_requests WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE', [ids]);
    if (rows.rowCount !== ids.length) throw new ServiceHttpError(404, 'not_found', 'Một hoặc nhiều yêu cầu không còn tồn tại.');
    const outbox = await client.query<{ status: string }>(
      `SELECT status FROM public.notification_outbox WHERE event_type = 'customer_request.created' AND entity_id = ANY($1::text[]) FOR UPDATE`, [ids],
    );
    if (outbox.rows.some((row) => row.status === 'processing')) {
      throw new ServiceHttpError(409, 'notification_processing', 'Thông báo đang được xử lý. Vui lòng thử xóa lại sau.');
    }
    await client.query(`DELETE FROM public.notification_outbox WHERE event_type = 'customer_request.created' AND entity_id = ANY($1::text[]) AND status IN ('pending', 'failed', 'skipped')`, [ids]);
    const deleted = await client.query('DELETE FROM public.vehicle_requests WHERE id = ANY($1::uuid[]) RETURNING id', [ids]);
    await client.query('COMMIT');
    return { deletedCount: deleted.rowCount ?? 0 };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

export async function enqueueCustomerRequestNotificationByCode(requestCode: string) {
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    const result = await enqueueCustomerRequestNotificationByCodeInTransaction(requestCode, client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally { client.release(); }
}

async function enqueueCustomerRequestNotificationByCodeInTransaction(requestCode: string, client: import('pg').PoolClient): Promise<{
  found: boolean;
  alreadySent: boolean;
  enqueued: boolean;
  deduplicated: boolean;
  requestId?: string;
  requestCode?: string;
  outboxId?: string;
  skippedReason?: string;
  outboxStatus?: string;
  lastErrorCode?: string | null;
  canProcess?: boolean;
}> {
  const normalizedCode = (requestCode || '').trim().toUpperCase();
  if (!/^VT-\d{1,10}$/.test(normalizedCode)) {
    throw new ServiceHttpError(400, 'invalid_request_code', 'Mã yêu cầu không hợp lệ.');
  }

  const reqRes = await client.query<{
    id: string;
    request_code: string;
    seat_preference: ValidatedPublicCarRequestInput['seats'];
    preferred_brands: string[] | null;
    preferred_models: string[] | null;
    custom_brand: string | null;
    custom_model: string | null;
    budget_min_krw: number;
    budget_max_krw: number;
    fuel_preferences: string[] | null;
    payment_method: ValidatedPublicCarRequestInput['paymentMethod'];
    down_payment_krw: number | null;
    created_at: Date | string;
  }>(
    `SELECT id, request_code, seat_preference, preferred_brands, preferred_models,
            custom_brand, custom_model, budget_min_krw, budget_max_krw,
            fuel_preferences, payment_method, down_payment_krw, created_at
     FROM public.vehicle_requests
     WHERE request_code = $1
     LIMIT 1 FOR UPDATE`,
    [normalizedCode],
  );

  if (reqRes.rows.length === 0) {
    return { found: false, alreadySent: false, enqueued: false, deduplicated: false };
  }

  const row = reqRes.rows[0];
  const existingCheck = await client.query<{ id: string; status: string; last_error_code: string | null; has_sent_delivery: boolean }>(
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
    [row.id],
  );

  if (existingCheck.rows.length > 0) {
    const existing = existingCheck.rows[0];
    // Chỉ mở lại lỗi thất bại có bằng chứng HTTP tạm thời, còn lượt thử,
    // và không có lần gửi thành công hoặc kết quả không chắc chắn.
    if (existing.status === 'failed' && !existing.has_sent_delivery) {
      const retry = await client.query<{ id: string }>(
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
        [existing.id],
      );
      if (retry.rows.length) {
        return { found: true, alreadySent: false, enqueued: false, deduplicated: true,
          requestId: row.id, requestCode: row.request_code, outboxId: existing.id,
          outboxStatus: 'pending', lastErrorCode: existing.last_error_code, canProcess: true };
      }
    }
    return {
      found: true,
      alreadySent: existing.status === 'sent' || existing.has_sent_delivery,
      enqueued: false,
      deduplicated: true,
      requestId: row.id,
      requestCode: row.request_code,
      outboxId: existing.id,
      outboxStatus: existing.status,
      lastErrorCode: existing.last_error_code,
      canProcess: existing.status === 'pending' && !existing.has_sent_delivery,
    };
  }

  const formattedInput: ValidatedPublicCarRequestInput = {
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
    fullName: '',
    phoneRaw: '',
    phoneNormalized: '',
    visaType: '',
    otherVisa: null,
    needsCosigner: false,
    consentAccepted: true,
    privacyNoticeVersion: '1.0',
    submittedAt: null,
  };

  const enqueueRes = await enqueueNotificationSafely({
    eventType: 'customer_request.created',
    entityId: row.id,
    idempotencyKey: `customer_request.created:${row.id}`,
    payload: {
      requestCode: row.request_code,
      seatsSummary: formatRequestSeatSummary(formattedInput.seats),
      brandsModelsSummary: formatRequestBrandsModelsSummary(formattedInput),
      budgetSummary: formatRequestBudgetSummary(formattedInput.budgetMinKrw, formattedInput.budgetMaxKrw),
      fuelsSummary: formatRequestFuelsSummary(formattedInput.fuels),
      paymentSummary: formatRequestPaymentSummary(formattedInput.paymentMethod),
      downPaymentKrw: formattedInput.downPaymentKrw,
      occurredAt: new Date(row.created_at).toISOString(),
    },
  }, { tx: client });

  if (!enqueueRes) {
    throw new ServiceHttpError(500, 'notification_enqueue_failed', 'Không thể tạo thông báo; xem log OUTBOX_MISSED.');
  }

  return {
    found: true,
    alreadySent: false,
    enqueued: Boolean(enqueueRes.enqueued),
    deduplicated: Boolean(enqueueRes?.deduplicated),
    requestId: row.id,
    requestCode: row.request_code,
    outboxId: enqueueRes?.outboxId,
    skippedReason: enqueueRes?.skippedReason,
  };
}
