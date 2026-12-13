import { Request, Response } from 'express';
import { z, ZodError } from 'zod';
import { VEHICLE_REQUEST_STATUS_VALUES } from '../utils/carCatalog.js';
import {
  addVehicleRequestNote,
  deleteVehicleRequests,
  assignVehicleRequest,
  findMatchingVehicles,
  getVehicleRequestById,
  getVehicleRequestStats,
  getVehicleRequestStorageMetrics,
  listVehicleRequests,
  ServiceHttpError,
  updateVehicleRequestStatus,
} from '../services/vehicleRequest.service.js';

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertValidUuid(id: string): void {
  if (!uuidRegex.test(id)) {
    throw new ServiceHttpError(400, 'invalid_id', 'Mã định danh yêu cầu không hợp lệ.');
  }
}

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(VEHICLE_REQUEST_STATUS_VALUES).optional(),
  brand: z.string().trim().max(40).optional(),
  model: z.string().trim().max(60).optional(),
  budgetMin: z.coerce.number().int().min(0).max(100_000_000).optional(),
  budgetMax: z.coerce.number().int().min(0).max(100_000_000).optional(),
  assignedTo: z.string().trim().max(40).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(VEHICLE_REQUEST_STATUS_VALUES),
  note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').nullable().optional(),
});

const assignSchema = z.object({
  assignedTo: z.string().uuid('Mã nhân viên không hợp lệ').nullable(),
});

const addNoteSchema = z.object({
  note: z.string().trim().min(1, 'Vui lòng nhập nội dung ghi chú').max(500, 'Ghi chú tối đa 500 ký tự'),
});

function handleError(res: Response, err: any, context: string) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      ok: false,
      error: 'validation_error',
      message: err.issues[0]?.message || 'Dữ liệu không hợp lệ.',
    });
  }
  if (err instanceof ServiceHttpError) {
    return res.status(err.statusCode).json({
      ok: false,
      error: err.code,
      message: err.message,
    });
  }
  console.error(`[VehicleRequestsAdmin:${context}] Error:`, err?.code || err?.message);
  return res.status(500).json({
    ok: false,
    error: 'internal_server_error',
    message: 'Không thể xử lý yêu cầu lúc này.',
  });
}

export async function deleteRequests(req: Request, res: Response) {
  try {
    const parsed = z.object({ ids: z.array(z.string().regex(uuidRegex)).min(1).max(200) }).parse(req.body);
    const ids = [...new Set(parsed.ids)];
    return res.status(200).json({ ok: true, data: await deleteVehicleRequests(ids) });
  } catch (err) {
    return handleError(res, err, 'deleteRequests');
  }
}

export async function getStats(req: Request, res: Response) {
  try {
    const data = await getVehicleRequestStats();
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, 'getStats');
  }
}

export async function getStorageMetrics(req: Request, res: Response) {
  try {
    const data = await getVehicleRequestStorageMetrics();
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, 'getStorageMetrics');
  }
}

export async function listRequests(req: Request, res: Response) {
  try {
    const parsed = listQuerySchema.parse(req.query);
    if (parsed.assignedTo && parsed.assignedTo !== 'unassigned' && !uuidRegex.test(parsed.assignedTo)) {
      throw new ServiceHttpError(400, 'invalid_assigned_to', 'Bộ lọc nhân viên không hợp lệ.');
    }
    const data = await listVehicleRequests(parsed);
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, 'listRequests');
  }
}

export async function getRequestDetail(req: Request, res: Response) {
  try {
    assertValidUuid(req.params.id);
    const data = await getVehicleRequestById(req.params.id);
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, 'getRequestDetail');
  }
}

export async function patchRequestStatus(req: Request, res: Response) {
  try {
    assertValidUuid(req.params.id);
    const parsed = updateStatusSchema.parse(req.body);
    const actor = { id: req.user!.id, name: req.user!.name };
    const data = await updateVehicleRequestStatus(
      req.params.id,
      parsed.status,
      parsed.note ?? null,
      actor,
    );
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, 'patchRequestStatus');
  }
}

export async function patchRequestAssign(req: Request, res: Response) {
  try {
    assertValidUuid(req.params.id);
    const parsed = assignSchema.parse(req.body);
    const actor = { id: req.user!.id, name: req.user!.name };
    const data = await assignVehicleRequest(req.params.id, parsed.assignedTo, actor);
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, 'patchRequestAssign');
  }
}

export async function postRequestNote(req: Request, res: Response) {
  try {
    assertValidUuid(req.params.id);
    const parsed = addNoteSchema.parse(req.body);
    const actor = { id: req.user!.id, name: req.user!.name };
    const data = await addVehicleRequestNote(req.params.id, parsed.note, actor);
    return res.status(201).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, 'postRequestNote');
  }
}

export async function getRequestMatches(req: Request, res: Response) {
  try {
    assertValidUuid(req.params.id);
    const data = await findMatchingVehicles(req.params.id);
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return handleError(res, err, 'getRequestMatches');
  }
}
