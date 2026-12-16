import type { Request, Response } from 'express';
import { query } from '../database/index.js';

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const SUPABASE_PROJECT_REF = 'yagemqvxkgowmjemzxzo';

interface CachedEntry {
  fetchedAt: number;
  data: any;
}

let cachedReport: CachedEntry | null = null;

function extractCloudflareAccountId(): string | null {
  if (process.env.CLOUDFLARE_ACCOUNT_ID?.trim()) {
    return process.env.CLOUDFLARE_ACCOUNT_ID.trim();
  }
  const endpoint = process.env.R2_ENDPOINT?.trim() || '';
  const m = endpoint.match(/^https?:\/\/([a-f0-9]{32})\.r2\.cloudflarestorage\.com/i);
  return m?.[1] || null;
}

function getSupabaseQuotas(plan: string | null) {
  const normalized = (plan || '').toLowerCase();
  if (normalized === 'pro') {
    return {
      dbBytes: 8 * 1024 * 1024 * 1024,
      storageBytes: 100 * 1024 * 1024 * 1024,
      egressBytes: 250 * 1024 * 1024 * 1024,
      cachedEgressBytes: 250 * 1024 * 1024 * 1024,
      edgeInvocations: 2_000_000,
    };
  }
  if (normalized === 'free') {
    return {
      dbBytes: 500 * 1024 * 1024,
      storageBytes: 1 * 1024 * 1024 * 1024,
      egressBytes: 5 * 1024 * 1024 * 1024,
      cachedEgressBytes: 5 * 1024 * 1024 * 1024,
      edgeInvocations: 500_000,
    };
  }
  return null;
}

const R2_FREE_TIER = {
  storageGbMonth: 10,
  classAOps: 1_000_000,
  classBOps: 10_000_000,
  storageRatePerGbMonthUsd: 0.015,
  classARatePerMillionUsd: 4.5,
  classBRatePerMillionUsd: 0.36,
};

async function fetchPostgresUsage() {
  const [dbSizeRes, tablesRes, storageRes] = await Promise.all([
    query<{ db_bytes: string }>(`SELECT pg_database_size(current_database())::bigint AS db_bytes`),
    query<{ table_name: string; total_bytes: string; table_bytes: string; row_estimate: string }>(
      `SELECT schemaname || '.' || relname AS table_name,
              pg_total_relation_size(relid)::bigint AS total_bytes,
              pg_relation_size(relid)::bigint AS table_bytes,
              n_live_tup::bigint AS row_estimate
       FROM pg_stat_user_tables
       ORDER BY pg_total_relation_size(relid) DESC
       LIMIT 25`,
    ),
    query<{ bucket_id: string; object_count: string; total_bytes: string }>(
      `SELECT bucket_id,
              COUNT(*)::bigint AS object_count,
              COALESCE(SUM((metadata->>'size')::bigint), 0)::bigint AS total_bytes
       FROM storage.objects
       GROUP BY bucket_id`,
    ).catch(() => ({ rows: [] as Array<{ bucket_id: string; object_count: string; total_bytes: string }> })),
  ]);

  const dbUsedBytes = Number(dbSizeRes.rows[0]?.db_bytes || 0);
  const tables = tablesRes.rows.map((r) => ({
    tableName: r.table_name,
    totalBytes: Number(r.total_bytes || 0),
    tableBytes: Number(r.table_bytes || 0),
    rowEstimate: Number(r.row_estimate || 0),
  }));

  const storageBuckets = storageRes.rows.map((r) => ({
    bucketId: r.bucket_id,
    objectCount: Number(r.object_count || 0),
    totalBytes: Number(r.total_bytes || 0),
  }));
  const storageUsedBytes = storageBuckets.reduce((sum, b) => sum + b.totalBytes, 0);

  return { dbUsedBytes, tables, storageUsedBytes, storageBuckets };
}

async function fetchSupabaseManagementUsage() {
  const token = process.env.SUPABASE_ACCESS_TOKEN?.trim() || process.env.SUPABASE_MANAGEMENT_TOKEN?.trim() || '';
  if (!token) {
    return {
      configured: false,
      planName: null as string | null,
      organizationId: null as string | null,
      region: null as string | null,
      billingPeriodStart: null as string | null,
      billingPeriodEnd: null as string | null,
      edgeInvocations: null as number | null,
      egressBytes: null as number | null,
      cachedEgressBytes: null as number | null,
      overageCostUsd: null as number | null,
      error: null as string | null,
    };
  }

  try {
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
    const projRes = await fetch(`https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}`, { headers });
    if (!projRes.ok) {
      return {
        configured: true,
        planName: null,
        organizationId: null,
        region: null,
        billingPeriodStart: null,
        billingPeriodEnd: null,
        edgeInvocations: null,
        egressBytes: null,
        cachedEgressBytes: null,
        overageCostUsd: null,
        error: `Supabase Management API HTTP ${projRes.status}`,
      };
    }
    const proj: any = await projRes.json();
    const orgId = proj?.organization_id ? String(proj.organization_id) : null;

    let planName: string | null = null;
    if (orgId) {
      const orgRes = await fetch(`https://api.supabase.com/v1/organizations/${encodeURIComponent(orgId)}`, { headers });
      if (orgRes.ok) {
        const org: any = await orgRes.json();
        if (org?.plan) planName = String(org.plan);
      }
    }

    // Current billing month (UTC)
    const now = new Date();
    const billingPeriodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
    const billingPeriodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);

    return {
      configured: true,
      planName,
      organizationId: orgId,
      region: proj?.region ? String(proj.region) : null,
      billingPeriodStart,
      billingPeriodEnd,
      edgeInvocations: null as number | null,
      egressBytes: null as number | null,
      cachedEgressBytes: null as number | null,
      overageCostUsd: null as number | null,
      error: null,
    };
  } catch (err: any) {
    return {
      configured: true,
      planName: null,
      organizationId: null,
      region: null,
      billingPeriodStart: null,
      billingPeriodEnd: null,
      edgeInvocations: null,
      egressBytes: null,
      cachedEgressBytes: null,
      overageCostUsd: null,
      error: err?.message || 'Supabase Management API error',
    };
  }
}

function describeBucketPurpose(name: string): string {
  if (name === process.env.R2_BUCKET_IMAGES) return 'Ảnh xe & Tài nguyên website đối tác';
  if (name === process.env.R2_BUCKET_PHOTOS) return 'Ảnh checksheet';
  if (name === process.env.R2_BUCKET_DOCUMENTS) return 'Tài liệu xe';
  return 'Bucket R2';
}

async function fetchCloudflareR2Usage() {
  const accountId = extractCloudflareAccountId();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim() || '';
  const configuredBuckets = [
    process.env.R2_BUCKET_IMAGES?.trim(),
    process.env.R2_BUCKET_PHOTOS?.trim(),
    process.env.R2_BUCKET_DOCUMENTS?.trim(),
  ].filter((v): v is string => Boolean(v));

  if (!token || !accountId) {
    return {
      configured: false,
      accountId,
      billingPeriodStart: null as string | null,
      billingPeriodEnd: null as string | null,
      currentStorageBytes: null as number | null,
      gbMonthUsed: null as number | null,
      totalObjects: null as number | null,
      classAOps: null as number | null,
      classBOps: null as number | null,
      overageCostUsd: null as number | null,
      buckets: configuredBuckets.map((name) => ({
        name,
        purpose: describeBucketPurpose(name),
        currentBytes: null as number | null,
        objectCount: null as number | null,
        gbMonth: null as number | null,
        classAOps: null as number | null,
        classBOps: null as number | null,
      })),
      error: null as string | null,
    };
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  try {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
    const billingPeriodStart = monthStart.toISOString().slice(0, 10);
    const billingPeriodEnd = monthEnd.toISOString().slice(0, 10);

    // 1. Discover actual buckets via Cloudflare R2 REST API
    const listRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets`,
      { headers },
    );
    const bucketNames = new Set<string>(configuredBuckets);
    if (listRes.ok) {
      const listJson: any = await listRes.json();
      const rawBuckets = listJson?.result?.buckets || listJson?.result || [];
      if (Array.isArray(rawBuckets)) {
        for (const b of rawBuckets) {
          if (b?.name) bucketNames.add(String(b.name));
        }
      }
    }

    // 2. Fetch per-bucket instantaneous usage (no object scanning)
    const bucketUsageEntries = await Promise.all(
      Array.from(bucketNames).map(async (name) => {
        try {
          const uRes = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets/${encodeURIComponent(name)}/usage`,
            { headers },
          );
          if (!uRes.ok) return { name, currentBytes: null, objectCount: null };
          const uJson: any = await uRes.json();
          const r = uJson?.result;
          const payload = r?.payloadSize != null ? Number(r.payloadSize) : null;
          const meta = r?.metadataSize != null ? Number(r.metadataSize) : 0;
          const objs = r?.objectCount != null ? Number(r.objectCount) : null;
          return {
            name,
            currentBytes: payload != null ? payload + meta : null,
            objectCount: objs,
          };
        } catch {
          return { name, currentBytes: null, objectCount: null };
        }
      }),
    );

    // 3. Query Cloudflare GraphQL Analytics for billing-period GB-month & Class A/B ops
    const gqlQuery = `
      query R2AccountUsage($accountTag: string!, $start: Time!, $end: Time!) {
        viewer {
          accounts(filter: { accountTag: $accountTag }) {
            r2StorageAdaptiveGroups(limit: 1000, filter: { datetime_geq: $start, datetime_leq: $end }) {
              dimensions { bucketName }
              max { payloadSize metadataSize }
              avg { payloadSize metadataSize }
            }
            r2OperationsAdaptiveGroups(limit: 1000, filter: { datetime_geq: $start, datetime_leq: $end }) {
              dimensions { bucketName actionType }
              sum { requests }
            }
          }
        }
      }
    `;

    let totalClassA: number | null = null;
    let totalClassB: number | null = null;
    const opsByBucket = new Map<string, { classA: number; classB: number }>();
    const gbMonthByBucket = new Map<string, number>();
    const elapsedDays = Math.max(1, (now.getTime() - monthStart.getTime()) / 86400_000);
    const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();

    const gqlRes = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: gqlQuery,
        variables: {
          accountTag: accountId,
          start: monthStart.toISOString(),
          end: now.toISOString(),
        },
      }),
    });

    const CLASS_A_ACTIONS = new Set([
      'PutObject',
      'CopyObject',
      'CompleteMultipartUpload',
      'CreateMultipartUpload',
      'UploadPart',
      'UploadPartCopy',
      'ListBuckets',
      'ListObjects',
      'ListObjectsV2',
      'ListMultipartUploads',
      'ListParts',
      'PutBucketCors',
      'PutBucketEncryption',
      'PutBucketLifecycle',
    ]);

    if (gqlRes.ok) {
      const gqlJson: any = await gqlRes.json();
      const acct = gqlJson?.data?.viewer?.accounts?.[0];
      if (acct) {
        if (Array.isArray(acct.r2OperationsAdaptiveGroups)) {
          totalClassA = 0;
          totalClassB = 0;
          for (const g of acct.r2OperationsAdaptiveGroups) {
            const bName = String(g?.dimensions?.bucketName || '');
            const action = String(g?.dimensions?.actionType || '');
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

        if (Array.isArray(acct.r2StorageAdaptiveGroups)) {
          for (const g of acct.r2StorageAdaptiveGroups) {
            const bName = String(g?.dimensions?.bucketName || '');
            const avgBytes = Number(g?.avg?.payloadSize || 0) + Number(g?.avg?.metadataSize || 0);
            const gbMonth = (avgBytes / 1_000_000_000) * (elapsedDays / daysInMonth);
            gbMonthByBucket.set(bName, Number(gbMonth.toFixed(4)));
          }
        }
      }
    }

    const currentStorageBytes = bucketUsageEntries.every((b) => b.currentBytes == null)
      ? null
      : bucketUsageEntries.reduce((s, b) => s + (b.currentBytes || 0), 0);

    const totalObjects = bucketUsageEntries.every((b) => b.objectCount == null)
      ? null
      : bucketUsageEntries.reduce((s, b) => s + (b.objectCount || 0), 0);

    const gbMonthUsed =
      gbMonthByBucket.size > 0
        ? Number(Array.from(gbMonthByBucket.values()).reduce((s, v) => s + v, 0).toFixed(4))
        : currentStorageBytes != null
          ? Number(((currentStorageBytes / 1_000_000_000) * (elapsedDays / daysInMonth)).toFixed(4))
          : null;

    let overageCostUsd: number | null = null;
    if (gbMonthUsed != null || totalClassA != null || totalClassB != null) {
      const storageOver = Math.max(0, (gbMonthUsed || 0) - R2_FREE_TIER.storageGbMonth);
      const classAOver = Math.max(0, (totalClassA || 0) - R2_FREE_TIER.classAOps);
      const classBOver = Math.max(0, (totalClassB || 0) - R2_FREE_TIER.classBOps);
      overageCostUsd = Number(
        (
          storageOver * R2_FREE_TIER.storageRatePerGbMonthUsd +
          (classAOver / 1_000_000) * R2_FREE_TIER.classARatePerMillionUsd +
          (classBOver / 1_000_000) * R2_FREE_TIER.classBRatePerMillionUsd
        ).toFixed(4),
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
      buckets: bucketUsageEntries.map((b) => {
        const ops = opsByBucket.get(b.name);
        return {
          name: b.name,
          purpose: describeBucketPurpose(b.name),
          currentBytes: b.currentBytes,
          objectCount: b.objectCount,
          gbMonth: gbMonthByBucket.get(b.name) ?? null,
          classAOps: ops ? ops.classA : null,
          classBOps: ops ? ops.classB : null,
        };
      }),
      error: null,
    };
  } catch (err: any) {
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
      buckets: configuredBuckets.map((name) => ({
        name,
        purpose: describeBucketPurpose(name),
        currentBytes: null,
        objectCount: null,
        gbMonth: null,
        classAOps: null,
        classBOps: null,
      })),
      error: err?.message || 'Cloudflare R2 API error',
    };
  }
}

export async function getStorageUsageReport(req: Request, res: Response) {
  try {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const now = Date.now();
    if (!forceRefresh && cachedReport && now - cachedReport.fetchedAt < CACHE_TTL_MS) {
      return res.json({
        ok: true,
        data: {
          ...cachedReport.data,
          cached: true,
        },
      });
    }

    const [pg, supaMgmt, r2] = await Promise.all([
      fetchPostgresUsage(),
      fetchSupabaseManagementUsage(),
      fetchCloudflareR2Usage(),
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
        planName: supaMgmt.planName,
        organizationId: supaMgmt.organizationId,
        region: supaMgmt.region,
        billingPeriodStart: supaMgmt.billingPeriodStart,
        billingPeriodEnd: supaMgmt.billingPeriodEnd,
        dbUsedBytes: pg.dbUsedBytes,
        dbQuotaBytes: quotas?.dbBytes ?? null,
        storageUsedBytes: pg.storageUsedBytes,
        storageQuotaBytes: quotas?.storageBytes ?? null,
        storageBuckets: pg.storageBuckets,
        edgeInvocations: supaMgmt.edgeInvocations,
        edgeInvocationsQuota: quotas?.edgeInvocations ?? null,
        egressBytes: supaMgmt.egressBytes,
        egressQuotaBytes: quotas?.egressBytes ?? null,
        cachedEgressBytes: supaMgmt.cachedEgressBytes,
        cachedEgressQuotaBytes: quotas?.cachedEgressBytes ?? null,
        overageCostUsd: supaMgmt.overageCostUsd,
        tables: pg.tables,
        error: supaMgmt.error,
      },
      cloudflareR2: {
        dashboardUrl: r2.accountId
          ? `https://dash.cloudflare.com/${r2.accountId}/r2/overview`
          : 'https://dash.cloudflare.com',
        freeTier: R2_FREE_TIER,
        ...r2,
      },
    };

    cachedReport = { fetchedAt: now, data: payload };
    return res.json({ ok: true, data: payload });
  } catch (err: any) {
    console.error('[StorageUsage] getStorageUsageReport error:', err?.message || err);
    return res.status(500).json({
      ok: false,
      error: 'storage_usage_error',
      message: 'Không thể tải thống kê lưu trữ.',
    });
  }
}
