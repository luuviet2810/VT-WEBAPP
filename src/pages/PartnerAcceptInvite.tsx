import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Globe2, Loader2, ShieldCheck } from 'lucide-react'
import { apiGet, apiPost } from '../services/api.client'
import { setAuthToken } from '../services/auth.service'
import { useAuthStore } from '../store/useAuthStore'

interface VerifyResponse {
  email: string
  siteName: string
  expiresAt: string
  accountExists?: boolean
  accountRole?: string | null
  requiresPin?: boolean
}

export default function PartnerAcceptInvite() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const initializeAuth = useAuthStore((s) => s.initializeAuth)
  const token = searchParams.get('token')?.trim() || ''

  const [checking, setChecking] = useState(true)
  const [invite, setInvite] = useState<VerifyResponse | null>(null)
  const [verifyError, setVerifyError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [pin, setPin] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (!token) {
      setVerifyError('Liên kết mời không hợp lệ hoặc bị thiếu mã xác nhận.')
      setChecking(false)
      return
    }
    apiGet<VerifyResponse>(`/api/partner/invitations/verify?token=${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return
        setInvite(res)
      })
      .catch((err) => {
        if (!active) return
        const msg = err instanceof Error ? err.message : ''
        if (msg.includes('invalid_invitation') || msg.includes('invitation_not_found')) {
          setVerifyError('Liên kết mời không hợp lệ hoặc không tồn tại.')
        } else if (msg.includes('invitation_revoked')) {
          setVerifyError('Lời mời này đã bị thu hồi hoặc đã được thay thế bằng liên kết mới.')
        } else if (msg.includes('invitation_accepted')) {
          setVerifyError('Lời mời này đã được sử dụng.')
        } else if (msg.includes('invitation_expired')) {
          setVerifyError('Lời mời này đã hết hạn.')
        } else {
          setVerifyError(msg || 'Lời mời không hợp lệ hoặc đã hết hạn.')
        }
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [token])

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault()
    if (!invite || !token) return
    setSubmitError(null)
    if (invite.requiresPin !== false && !/^\d{6}$/.test(pin.trim())) {
      setSubmitError('Vui lòng nhập đầy đủ mã PIN 6 chữ số.')
      return
    }
    if (!invite.accountExists && password.length < 8) {
      setSubmitError('Mật khẩu phải có ít nhất 8 ký tự.')
      return
    }
    if (invite.accountExists && password.length < 6) {
      setSubmitError('Vui lòng nhập mật khẩu hiện tại.')
      return
    }
    setSubmitting(true)
    try {
      const res = await apiPost<{ token: string }>('/api/partner/invitations/accept', {
        token,
        email: invite.email,
        name: name.trim(),
        password,
        ...(invite.requiresPin !== false ? { pin: pin.trim() } : {}),
      })
      setAuthToken(res.token)
      await initializeAuth(true)
      try {
        const sites = await apiGet<Array<{ origin?: string | null }>>('/api/partner/sites', { timeoutMs: 8000 })
        const assignedOrigin = sites?.[0]?.origin?.trim()
        if (assignedOrigin) {
          if (assignedOrigin === window.location.origin) {
            navigate('/admin', { replace: true })
          } else {
            window.location.href = `${assignedOrigin.replace(/\/$/, '')}/admin/login`
          }
          return
        }
      } catch {
        // Fallback to /partner if site origin lookup fails
      }
      navigate('/partner', { replace: true })
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Không thể kích hoạt tài khoản đối tác.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-brand-50/40 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Globe2 size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Kích hoạt quản lý website đối tác</h1>
            <p className="text-xs text-slate-500">Cổng tự phục vụ thương hiệu đối tác</p>
          </div>
        </div>

        {checking ? (
          <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
            <Loader2 size={18} className="animate-spin" />
            Đang xác minh liên kết mời...
          </div>
        ) : verifyError || !invite ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
              <div>{verifyError || 'Lời mời không còn hiệu lực.'}</div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/partner/login', { replace: true })}
              className="btn-secondary w-full"
            >
              Về trang đăng nhập đối tác
            </button>
          </div>
        ) : (
          <form onSubmit={handleAccept} className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 size={15} className="text-emerald-600" />
                Website được phân quyền: {invite.siteName}
              </div>
              <div className="mt-1 text-emerald-700">Email được mời: {invite.email}</div>
              {invite.accountExists && invite.accountRole && invite.accountRole !== 'partner' && (
                <div className="mt-1 font-medium text-emerald-800">
                  Tài khoản nhân viên hiện có — vai trò và mật khẩu hiện tại của bạn sẽ được giữ nguyên.
                </div>
              )}
              <div className="mt-1 text-[11px] text-emerald-700/80">
                Liên kết mời một lần này được quản trị viên chia sẻ trực tiếp cho bạn.
              </div>
            </div>

            {submitError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                {submitError}
              </div>
            )}

            {invite.requiresPin !== false && (
              <div>
                <label className="label">Mã PIN kích hoạt (6 chữ số)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  className="input w-full font-mono tracking-widest"
                  placeholder="Nhập 6 chữ số PIN"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  autoComplete="one-time-code"
                />
              </div>
            )}

            {!invite.accountExists && (
              <div>
                <label className="label">Tên hiển thị</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  className="input w-full"
                  placeholder="Ví dụ: Nguyễn Văn A"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}

            <div>
              <label className="label">
                {invite.accountExists
                  ? 'Mật khẩu hiện tại của tài khoản'
                  : 'Mật khẩu đăng nhập (tối thiểu 8 ký tự)'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={invite.accountExists ? 6 : 8}
                  className="input w-full pr-10"
                  placeholder={invite.accountExists ? 'Nhập mật khẩu hiện tại' : 'Nhập mật khẩu mới'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={invite.accountExists ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Đang kích hoạt...
                </>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  Xác nhận và vào trang quản lý
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
