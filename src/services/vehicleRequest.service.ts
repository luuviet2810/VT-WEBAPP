import { apiGet, apiPatch, apiPost } from './api.client'
import type {
  CarRequestStatus,
  VehicleRequestDetailResponse,
  VehicleRequestListResponse,
  VehicleRequestMatchesResponse,
  VehicleRequestStats,
} from '../types/vehicleRequest'

export interface VehicleRequestListParams {
  page?: number
  limit?: number
  search?: string
  status?: CarRequestStatus | ''
  brand?: string
  model?: string
  budgetMin?: number
  budgetMax?: number
  assignedTo?: string
}

export async function getVehicleRequestStats(): Promise<VehicleRequestStats> {
  return apiGet<VehicleRequestStats>('/api/vehicle-requests/stats')
}

export async function getVehicleRequests(
  params: VehicleRequestListParams = {},
): Promise<VehicleRequestListResponse> {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.search?.trim()) qs.set('search', params.search.trim())
  if (params.status) qs.set('status', params.status)
  if (params.brand?.trim()) qs.set('brand', params.brand.trim())
  if (params.model?.trim()) qs.set('model', params.model.trim())
  if (typeof params.budgetMin === 'number') qs.set('budgetMin', String(params.budgetMin))
  if (typeof params.budgetMax === 'number') qs.set('budgetMax', String(params.budgetMax))
  if (params.assignedTo) qs.set('assignedTo', params.assignedTo)

  const queryStr = qs.toString()
  return apiGet<VehicleRequestListResponse>(
    `/api/vehicle-requests${queryStr ? `?${queryStr}` : ''}`,
  )
}

export async function deleteVehicleRequests(ids: string[]): Promise<{ deletedCount: number }> {
  return apiPost('/api/vehicle-requests/delete-batch', { ids })
}

export async function getVehicleRequestDetail(id: string): Promise<VehicleRequestDetailResponse> {
  return apiGet<VehicleRequestDetailResponse>(`/api/vehicle-requests/${id}`)
}

export async function updateVehicleRequestStatus(
  id: string,
  status: CarRequestStatus,
  note?: string | null,
): Promise<VehicleRequestDetailResponse> {
  return apiPatch<VehicleRequestDetailResponse>(`/api/vehicle-requests/${id}/status`, {
    status,
    note: note?.trim() || null,
  })
}

export async function assignVehicleRequest(
  id: string,
  assignedTo: string | null,
): Promise<VehicleRequestDetailResponse> {
  return apiPatch<VehicleRequestDetailResponse>(`/api/vehicle-requests/${id}/assign`, {
    assignedTo,
  })
}

export async function addVehicleRequestNote(
  id: string,
  note: string,
): Promise<VehicleRequestDetailResponse> {
  return apiPost<VehicleRequestDetailResponse>(`/api/vehicle-requests/${id}/notes`, {
    note: note.trim(),
  })
}

export async function getVehicleRequestMatches(
  id: string,
): Promise<VehicleRequestMatchesResponse> {
  return apiGet<VehicleRequestMatchesResponse>(`/api/vehicle-requests/${id}/matches`)
}
