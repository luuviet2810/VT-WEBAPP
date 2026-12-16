import type { UserRole, UserStatus } from '../types'
import { getApiBaseUrl } from './api.client'

export interface AuthProfile {
  id: string
  authId?: string
  name: string
  fullName: string
  email: string
  role: UserRole
  status: UserStatus
  disabled: boolean
  passkeyEnabled: boolean
  phone?: string | null
  avatar?: string | null
  managedSitesCount?: number
  createdAt: string
  updatedAt: string
}

export type AuthResult =
  | { ok: true; user: AuthProfile; token: string }
  | { ok: false; error: string; statusCode?: number }

const AUTH_TIMEOUT_MS = 15000

class AuthRequestError extends Error {
  constructor(public kind: 'timeout' | 'connection') { super(kind) }
}

// Include response body parsing in the deadline, not only the initial headers.
async function authRequest(path: string, init: RequestInit): Promise<{ response: Response; data: any }> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new AuthRequestError('timeout'))
    }, AUTH_TIMEOUT_MS)
  })
  try {
    const request = (async () => {
      const response = await fetch(`${getApiBaseUrl()}${path}`, { ...init, signal: controller.signal })
      const data = await response.json().catch(() => ({}))
      return { response, data }
    })()
    return await Promise.race([request, timeout])
  } finally {
    clearTimeout(timer!)
  }
}

export const TOKEN_STORAGE_KEY = 'vtauto_auth_token'

let inMemoryToken: string | null = null

export function getAuthToken(): string | null {
  if (inMemoryToken && inMemoryToken.trim() && inMemoryToken !== 'undefined' && inMemoryToken !== 'null') {
    return inMemoryToken.trim()
  }
  try {
    const stored = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (stored && stored.trim() && stored !== 'undefined' && stored !== 'null') {
      inMemoryToken = stored.trim()
      return inMemoryToken
    }
  } catch {}
  return null
}

export function setAuthToken(token: string): void {
  if (!token || typeof token !== 'string' || token === 'undefined' || token === 'null' || !token.trim()) {
    return
  }
  inMemoryToken = token.trim()
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, inMemoryToken)
  } catch {}
}

export function clearAuthToken(): void {
  inMemoryToken = null
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {}
}

function mapApiUserToProfile(apiUser: any): AuthProfile {
  const name = apiUser.name || ''
  return {
    id: apiUser.id,
    name,
    fullName: name,
    email: apiUser.email || '',
    role: (apiUser.role as UserRole) || 'staff',
    status: (apiUser.status as UserStatus) || 'approved',
    disabled: Boolean(apiUser.disabled),
    passkeyEnabled: false,
    phone: apiUser.phone || null,
    avatar: apiUser.avatar || null,
    managedSitesCount: typeof apiUser.managedSitesCount === 'number' ? apiUser.managedSitesCount : 0,
    createdAt: apiUser.createdAt || new Date().toISOString(),
    updatedAt: apiUser.updatedAt || new Date().toISOString(),
  }
}

/**
 * Đăng nhập qua Express Backend API (Neon PostgreSQL)
 * Sử dụng POST /api/auth/login
 */
export async function signInWithEmail(
  email: string,
  password: string
): Promise<AuthResult> {
  const normalizedEmail = (email || '').trim().toLowerCase()

  // Dọn dẹp token Supabase cũ nếu còn lưu trong localStorage để tránh xung đột
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith('sb-') && key.endsWith('-auth-token')) {
        localStorage.removeItem(key)
      }
    }
  } catch {}

  try {
    const { response, data } = await authRequest('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalizedEmail, password }),
    })

    if (!response.ok || !data.ok) {
      const errorMessage = response.status === 401
        ? 'Email hoặc mật khẩu không chính xác.'
        : response.status === 429
          ? 'Quá nhiều lần thử đăng nhập. Vui lòng chờ rồi thử lại.'
          : response.status >= 500
            ? 'Máy chủ xác thực đang gặp sự cố. Vui lòng thử lại sau.'
            : data.message || 'Đăng nhập không thành công.'
      return {
        ok: false,
        error: errorMessage,
        statusCode: response.status,
      }
    }

    const { token, user } = data.data
    if (!token || !user) {
      return {
        ok: false,
        error: 'Phản hồi từ máy chủ không hợp lệ.',
        statusCode: 500,
      }
    }

    // Lưu token duy nhất vào localStorage
    setAuthToken(token)

    const profile = mapApiUserToProfile(user)
    return {
      ok: true,
      user: profile,
      token,
    }
  } catch (err: any) {
    return {
      ok: false,
      error: err instanceof AuthRequestError && err.kind === 'timeout'
        ? 'Kết nối máy chủ xác thực quá thời gian. Vui lòng thử lại.'
        : 'Không thể kết nối đến máy chủ xác thực. Vui lòng kiểm tra kết nối mạng.',
      statusCode: 0,
    }
  }
}

/**
 * Lấy thông tin tài khoản hiện tại từ Express Backend API
 * Sử dụng GET /api/auth/me
 */
export async function getCurrentProfile(): Promise<AuthProfile | null> {
  const token = getAuthToken()
  if (!token) {
    return null
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { response, data } = await authRequest('/api/auth/me', {
        method: 'GET', headers: { Authorization: `Bearer ${token}` },
      })
      if (response.status === 401 || response.status === 403) {
        // Do not erase a newer session established while this request was in flight.
        if (getAuthToken() === token) clearAuthToken()
        return null
      }
      if (response.ok && data.ok && data.data?.user) return mapApiUserToProfile(data.data.user)
      if (response.status === 429) throw new Error('Quá nhiều yêu cầu xác thực. Vui lòng chờ rồi thử lại.')
      if (response.status < 500 && !response.ok) throw new Error('Không thể xác minh phiên làm việc. Vui lòng thử lại.')
      if (attempt === 1) throw new Error('Máy chủ xác thực đang gặp sự cố. Vui lòng thử lại.')
    } catch (err) {
      if (err instanceof Error && !(err instanceof AuthRequestError) && !(err instanceof TypeError)) throw err
      if (attempt === 1) throw new Error(err instanceof AuthRequestError && err.kind === 'timeout'
        ? 'Kết nối xác thực quá thời gian. Vui lòng thử lại.'
        : 'Không thể kết nối đến máy chủ xác thực. Vui lòng kiểm tra mạng và thử lại.')
    }
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  return null
}

/**
 * Đăng xuất tài khoản qua Express Backend API
 * Sử dụng POST /api/auth/logout
 */
export async function signOut(): Promise<void> {
  const token = getAuthToken()
  if (token) {
    try {
      await authRequest('/api/auth/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).catch(() => {})
    } catch {}
  }

  // Xóa token ở client
  clearAuthToken()
}

/**
 * Khôi phục phiên làm việc (Backward compatibility)
 */
export async function getCurrentSession(): Promise<{ user: { id: string; email: string } } | null> {
  const profile = await getCurrentProfile()
  if (!profile) return null
  return {
    user: {
      id: profile.id,
      email: profile.email,
    },
  }
}

/**
 * Đăng ký tài khoản người dùng mới qua Express Backend API
 * Sử dụng POST /api/auth/register
 */
export async function signUpWithEmail(
  fullName: string,
  email: string,
  password: string,
  confirmPassword?: string
): Promise<AuthResult> {
  const normalizedEmail = (email || '').trim().toLowerCase()
  const trimmedName = (fullName || '').trim()

  try {
    const response = await fetch(`${getApiBaseUrl()}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fullName: trimmedName,
        email: normalizedEmail,
        password,
        confirmPassword: confirmPassword || password,
      }),
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok || !data.ok) {
      const errorMessage = data.message || 'Đăng ký không thành công.'
      return {
        ok: false,
        error: errorMessage,
        statusCode: response.status,
      }
    }

    const user = data.data?.user
    if (!user) {
      return {
        ok: false,
        error: 'Phản hồi từ máy chủ không hợp lệ.',
        statusCode: 500,
      }
    }

    const profile: AuthProfile = {
      id: user.id,
      name: user.name,
      fullName: user.name,
      email: user.email,
      role: (user.role as UserRole) || 'staff',
      status: (user.status as UserStatus) || 'pending',
      disabled: false,
      passkeyEnabled: false,
      phone: null,
      avatar: null,
      createdAt: user.createdAt || new Date().toISOString(),
      updatedAt: user.createdAt || new Date().toISOString(),
    }

    return {
      ok: true,
      user: profile,
      token: '', // Tài khoản pending không cấp JWT
    }
  } catch (err: any) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes('fetch') || msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
      return {
        ok: false,
        error: 'Không thể kết nối đến máy chủ xác thực. Vui lòng kiểm tra kết nối mạng.',
        statusCode: 0,
      }
    }
    return {
      ok: false,
      error: 'Đã xảy ra lỗi trong quá trình đăng ký. Vui lòng thử lại.',
      statusCode: 500,
    }
  }
}

/**
 * Lắng nghe thay đổi auth (In-memory observer để tương thích ngược)
 */
type AuthListener = (session: any) => void
const authListeners = new Set<AuthListener>()

export function onAuthStateChanged(callback: AuthListener): () => void {
  authListeners.add(callback)
  return () => {
    authListeners.delete(callback)
  }
}

export function notifyAuthListeners(session: any) {
  authListeners.forEach((fn) => {
    try {
      fn(session)
    } catch {}
  })
}
