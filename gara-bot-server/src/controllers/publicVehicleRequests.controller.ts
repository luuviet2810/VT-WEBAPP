import { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import {
  BRAND_BY_ID,
  BUDGET_MAX_LIMIT_KRW,
  BUDGET_MIN_LIMIT_KRW,
  FUEL_VALUES,
  PAYMENT_VALUES,
  SEAT_VALUES,
  VISA_VALUES,
  parseModelKey,
} from '../utils/carCatalog.js';
import { parseAndValidateKoreanPhone } from '../utils/phoneKr.js';
import {
  createPublicVehicleRequest,
  extractPublicClientIp,
  ServiceHttpError,
  type ValidatedPublicCarRequestInput,
} from '../services/vehicleRequest.service.js';
import { processOutboxOnce } from '../notifications/notificationWorker.js';
import { isNotificationHubEnabled } from '../notifications/notificationSettings.service.js';

const brandIdSchema = z.string().trim().min(1).max(40);
const modelKeySchema = z.string().trim().min(1).max(100);

export const publicCarRequestSchema = z
  .object({
    seats: z.enum(SEAT_VALUES).nullable().optional().default(null),
    brands: z.array(brandIdSchema).max(15).optional().default([]),
    otherBrand: z.string().trim().max(80, 'Tên hãng nhập tay tối đa 80 ký tự').nullable().optional().default(null),
    models: z.array(modelKeySchema).max(40).optional().default([]),
    otherModel: z.string().trim().max(120, 'Tên dòng xe nhập tay tối đa 120 ký tự').nullable().optional().default(null),
    budgetMinKrw: z.number().int().min(BUDGET_MIN_LIMIT_KRW).max(BUDGET_MAX_LIMIT_KRW),
    budgetMaxKrw: z.number().int().min(BUDGET_MIN_LIMIT_KRW).max(BUDGET_MAX_LIMIT_KRW),
    fuels: z.array(z.enum(FUEL_VALUES)).max(6).optional().default([]),
    paymentMethod: z.enum(PAYMENT_VALUES).nullable().optional().default(null),
    downPaymentKrw: z
      .number()
      .int()
      .min(BUDGET_MIN_LIMIT_KRW)
      .max(BUDGET_MAX_LIMIT_KRW)
      .nullable()
      .optional()
      .default(null),
    otherNotes: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').nullable().optional().default(null),
    fullName: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(100, 'Họ tên tối đa 100 ký tự'),
    visaType: z.enum(VISA_VALUES).nullable().optional().default(null),
    otherVisa: z.string().trim().max(60, 'Loại visa nhập tay tối đa 60 ký tự').nullable().optional().default(null),
    needsCosigner: z.boolean().optional().default(false),
    phoneRaw: z.string().trim().min(8, 'Số điện thoại quá ngắn').max(30, 'Số điện thoại quá dài'),
    phoneNormalized: z.string().trim().max(20).optional(),
    consentAccepted: z.boolean(),
    privacyNoticeVersion: z.string().trim().min(1).max(50),
    submittedAt: z.string().trim().max(40).nullable().optional().default(null),
    idempotencyKey: z.string().trim().min(16).max(80).optional(),
    _hp: z.string().max(100).optional(),
  })
  .strict();

function validateAndNormalizeDomainPayload(
  rawBody: z.infer<typeof publicCarRequestSchema>,
): ValidatedPublicCarRequestInput {
  // 1. Consent bắt buộc
  if (rawBody.consentAccepted !== true) {
    throw new ServiceHttpError(
      400,
      'consent_required',
      'Vui lòng xác nhận đồng ý cung cấp thông tin để chúng tôi liên hệ tư vấn.',
    );
  }

  // 2. Ngân sách hợp lệ
  if (rawBody.budgetMinKrw > rawBody.budgetMaxKrw) {
    throw new ServiceHttpError(
      400,
      'invalid_budget',
      'Ngân sách tối thiểu không được lớn hơn ngân sách tối đa.',
    );
  }

  // 3. Khoản trả trước phải khớp phương thức thanh toán
  let normalizedDownPayment: number | null = null;
  if (rawBody.paymentMethod === 'downpayment_installment') {
    normalizedDownPayment = rawBody.downPaymentKrw ?? null;
  } else if (rawBody.downPaymentKrw !== null) {
    throw new ServiceHttpError(
      400,
      'invalid_down_payment',
      'Khoản trả trước chỉ áp dụng khi chọn phương thức Trả trước + góp.',
    );
  }

  // 4. Validate Hãng xe & 'any' / 'other'
  const uniqueBrands = Array.from(new Set(rawBody.brands));
  if (uniqueBrands.includes('any') && uniqueBrands.length > 1) {
    throw new ServiceHttpError(
      400,
      'invalid_brands',
      'Lựa chọn Không quan trọng không thể kết hợp với hãng xe cụ thể.',
    );
  }
  for (const b of uniqueBrands) {
    if (b !== 'any' && b !== 'other' && !BRAND_BY_ID[b]) {
      throw new ServiceHttpError(400, 'invalid_brand', `Hãng xe không hợp lệ: ${b}`);
    }
  }
  const hasOtherBrand = uniqueBrands.includes('other');
  const cleanOtherBrand = hasOtherBrand ? rawBody.otherBrand?.trim() || null : null;
  if (hasOtherBrand && !cleanOtherBrand) {
    throw new ServiceHttpError(400, 'invalid_other_brand', 'Vui lòng nhập tên hãng xe khác.');
  }
  if (!hasOtherBrand && rawBody.otherBrand?.trim()) {
    throw new ServiceHttpError(
      400,
      'invalid_other_brand',
      'Hãng xe nhập tay không khớp danh sách hãng đã chọn.',
    );
  }

  // 5. Validate Dòng xe & quan hệ Hãng - Dòng xe
  const uniqueModels = Array.from(new Set(rawBody.models));
  if (uniqueModels.includes('any') && uniqueModels.length > 1) {
    throw new ServiceHttpError(
      400,
      'invalid_models',
      'Lựa chọn dòng xe Không quan trọng không thể kết hợp với dòng xe cụ thể.',
    );
  }
  for (const m of uniqueModels) {
    if (m === 'any' || m === 'other') continue;
    const parsed = parseModelKey(m);
    if (!parsed) {
      throw new ServiceHttpError(400, 'invalid_model', 'Định dạng dòng xe không hợp lệ.');
    }
    const brandDef = BRAND_BY_ID[parsed.brandId];
    if (!brandDef || !brandDef.models.includes(parsed.modelName)) {
      throw new ServiceHttpError(
        400,
        'invalid_model',
        'Dòng xe không tồn tại trong danh mục hãng tương ứng.',
      );
    }
    if (!uniqueBrands.includes(parsed.brandId)) {
      throw new ServiceHttpError(
        400,
        'brand_model_mismatch',
        'Dòng xe đã chọn không thuộc các hãng xe bạn đã chọn.',
      );
    }
  }
  const hasOtherModel = uniqueModels.includes('other');
  const cleanOtherModel = hasOtherModel ? rawBody.otherModel?.trim() || null : null;
  if (hasOtherModel && !cleanOtherModel) {
    throw new ServiceHttpError(400, 'invalid_other_model', 'Vui lòng nhập dòng xe khác.');
  }

  // 6. Validate Nhiên liệu
  const uniqueFuels = Array.from(new Set(rawBody.fuels));
  if (uniqueFuels.includes('any') && uniqueFuels.length > 1) {
    throw new ServiceHttpError(
      400,
      'invalid_fuels',
      'Lựa chọn nhiên liệu Không quan trọng không thể kết hợp với lựa chọn khác.',
    );
  }

  // 7. Validate Visa & Đứng tên hộ
  if (rawBody.needsCosigner && rawBody.visaType !== null) {
    throw new ServiceHttpError(
      400,
      'invalid_visa',
      'Không thể vừa chọn Nhờ người đứng tên hộ vừa chọn mã Visa.',
    );
  }
  const cleanOtherVisa = rawBody.visaType === 'other' ? rawBody.otherVisa?.trim() || null : null;
  if (rawBody.visaType === 'other' && !cleanOtherVisa) {
    throw new ServiceHttpError(400, 'invalid_other_visa', 'Vui lòng nhập loại visa của bạn.');
  }

  // 8. Validate & chuẩn hóa số điện thoại Hàn Quốc phía server
  const phoneParsed = parseAndValidateKoreanPhone(rawBody.phoneRaw);
  if (!phoneParsed.valid) {
    throw new ServiceHttpError(
      400,
      'invalid_phone',
      phoneParsed.errorMessage || 'Số điện thoại Hàn Quốc không hợp lệ.',
    );
  }

  // 9. Validate thời gian submittedAt nếu có
  let validSubmittedAt: string | null = null;
  if (rawBody.submittedAt) {
    const dt = new Date(rawBody.submittedAt);
    if (Number.isNaN(dt.getTime())) {
      throw new ServiceHttpError(400, 'invalid_submitted_at', 'Thời gian gửi không hợp lệ.');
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
    submittedAt: validSubmittedAt,
  };
}

export function isPublicCarRequestEnabled(): boolean {
  return process.env.ENABLE_PUBLIC_CAR_REQUEST !== 'false';
}

export async function postPublicVehicleRequest(req: Request, res: Response) {
  if (!isPublicCarRequestEnabled()) {
    return res.status(503).json({
      ok: false,
      error: 'feature_disabled',
      message: 'Tính năng gửi yêu cầu tìm xe đang tạm bảo trì. Quý khách vui lòng liên hệ trực tiếp qua hotline hoặc Zalo/Kakao.',
    });
  }

  try {
    // Kiểm tra Idempotency-Key từ header hoặc body
    const headerIdempotency = req.headers['idempotency-key'];
    const rawKey =
      (typeof headerIdempotency === 'string' ? headerIdempotency.trim() : '') ||
      (typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '');

    if (!rawKey || !/^[A-Za-z0-9_-]{16,80}$/.test(rawKey)) {
      return res.status(400).json({
        ok: false,
        error: 'missing_idempotency_key',
        message: 'Thiếu hoặc sai định dạng mã chống trùng phiên gửi (Idempotency-Key).',
      });
    }

    const parsedBody = publicCarRequestSchema.parse(req.body);

    // Honeypot chống bot âm thầm
    if (parsedBody._hp && parsedBody._hp.trim().length > 0) {
      return res.status(202).json({
        ok: true,
        data: {
          requestId: 'accepted',
          requestCode: 'VT-0000',
          createdAt: new Date().toISOString(),
          deduplicated: false,
        },
      });
    }

    const validatedInput = validateAndNormalizeDomainPayload(parsedBody);
    const clientIp = extractPublicClientIp(req);
    const siteContext = req.vehicleRequestSite
      ? {
          id: req.vehicleRequestSite.id,
          brandKey: req.vehicleRequestSite.brandKey,
          name: req.vehicleRequestSite.name,
        }
      : null;

    const result = await createPublicVehicleRequest(validatedInput, rawKey, clientIp, siteContext);

    // Send customer_request.created notification immediately if Hub is enabled.
    // Never fail the customer request response if Telegram delivery fails; outbox keeps it for retry.
    if (!result.deduplicated && isNotificationHubEnabled()) {
      try {
        await processOutboxOnce({ batchSize: 5 });
      } catch (notifyErr: any) {
        console.warn('[PublicVehicleRequest] Immediate outbox flush failed (kept for retry):', notifyErr?.message || 'unknown');
      }
    }

    return res.status(result.deduplicated ? 200 : 201).json({
      ok: true,
      data: result,
    });
  } catch (err: any) {
    if (err instanceof ZodError) {
      const fields = err.issues.map((i) => ({
        field: i.path.join('.') || 'body',
        message: i.message,
      }));
      console.warn(
        '[PublicVehicleRequest] Validation failed fields:',
        fields.map((f) => f.field).join(', '),
      );
      return res.status(400).json({
        ok: false,
        error: 'validation_error',
        message: fields[0]?.message || 'Dữ liệu yêu cầu chưa hợp lệ.',
        errors: fields,
      });
    }

    if (err instanceof ServiceHttpError) {
      if (err.extra?.retryAfterSeconds) {
        res.setHeader('Retry-After', String(err.extra.retryAfterSeconds));
      }
      return res.status(err.statusCode).json({
        ok: false,
        error: err.code,
        message: err.message,
        ...(err.extra || {}),
      });
    }

    console.error('[PublicVehicleRequest] Unexpected error:', err?.code || err?.message);
    return res.status(500).json({
      ok: false,
      error: 'internal_server_error',
      message: 'Hệ thống đang bận. Vui lòng thử lại sau ít phút.',
    });
  }
}
