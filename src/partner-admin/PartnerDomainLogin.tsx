import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Globe2, KeyRound, LogIn, UserPlus } from 'lucide-react'
import { apiGet, apiPost } from '../services/api.client'
import { setAuthToken } from '../services/auth.service'
import { useAuthStore } from '../store/useAuthStore'
import type { DomainBrandingInfo } from './useDomainBranding'

interface Props {
  branding: DomainBrandingInfo
}

type AuthMode = 'login' | 'register' | 'reset'

export default function PartnerDomainLogin({ branding }: Props) {
  const navigate = useNavigate()
  const { login, logout, initializeAuth, currentUser, isAuthenticated, authLoading, sessionExpired } = useAuthStore()

  const [mode, setMode] = useState<AuthMode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [checkingAccess, setCheckingAccess] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (!isAuthenticated || !currentUser) return
    let active = true
    setCheckingAccess(true)
    apiGet<Array<{ id: string | number }>>(
      `/api/partner/sites?origin=${encodeURIComponent(window.location.origin)}`,
      { timeoutMs: 12000 },
    )
      .then((sites) => {
        if (!active) return
        if (Array.isArray(sites) && sites.length > 0) {
          navigate('/admin', { replace: true })
        } else {
          setError('Tài khoản của bạn chưa được cấp quyền quản trị website này.')
          void logout()
        }
      })
      .catch(() => {
        if (active) setError('Không thể xác minh quyền truy cập website này.')
      })
      .finally(() => {
        if (active) setCheckingAccess(false)
      })
    return () => {
      active = false
    }
  }, [isAuthenticated, currentUser, navigate, logout])

  if (authLoading || checkingAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div
          className="h-8 w-8 animate-spin rounded-full border-4 border-t-transparent"
          style={{ borderColor: `${branding.theme.primary} transparent ${branding.theme.primary} ${branding.theme.primary}` }}
        />
      </div>
    )
  }

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError('')
    setSuccessMsg('')
    setPassword('')
    setConfirmPassword('')
    setOtp('')
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')
    setIsLoading(true)
    try {
      const result = await login(email, password)
      if (!result.success) {
        setError(result.error || 'Email hoặc mật khẩu không chính xác.')
      }
    } catch {
      setError('Không thể kết nối máy chủ. Vui lòng thử lại.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.')
      return
    }
    if (password.length < 8) {
      setError('Mật khẩu phải có ít nhất 8 ký tự.')
      return
    }
    setIsLoading(true)
    try {
      const data = await apiPost<{ token: string }>(
        '/api/partner/auth/register',
        {
          name: name.trim(),
          email: email.trim(),
          otp: otp.trim(),
          password,
          origin: window.location.origin,
        },
        { timeoutMs: 15000 },
      )
      setAuthToken(data.token)
      await initializeAuth(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng ký tài khoản thất bại.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')
    if (password !== confirmPassword) {
      setError('Mật khẩu mới xác nhận không khớp.')
      return
    }
    if (password.length < 8) {
      setError('Mật khẩu mới phải có ít nhất 8 ký tự.')
      return
    }
    setIsLoading(true)
    try {
      const data = await apiPost<{ message?: string }>(
        '/api/partner/auth/reset-password',
        {
          email: email.trim(),
          otp: otp.trim(),
          newPassword: password,
          origin: window.location.origin,
        },
        { timeoutMs: 15000 },
      )
      switchMode('login')
      setSuccessMsg(data?.message || 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đặt lại mật khẩu thất bại.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div
          className="h-2 w-full"
          style={{ background: branding.theme.gradient || branding.theme.primary }}
        />
        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-center gap-3.5">
            {branding.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={branding.name}
                className="h-11 max-w-[140px] object-contain"
              />
            ) : (
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: branding.theme.secondary }}
              >
                <Globe2 size={22} />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold text-slate-900">{branding.name}</h1>
              <p className="truncate text-xs text-slate-500">
                {branding.slogan || 'Quản trị website đối tác'}
              </p>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg py-2 transition-colors ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-lg py-2 transition-colors ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Đăng ký
            </button>
            <button
              type="button"
              onClick={() => switchMode('reset')}
              className={`rounded-lg py-2 transition-colors ${
                mode === 'reset' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Quên MK
            </button>
          </div>

          {sessionExpired && (
            <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Phiên đăng nhập đã hết hạn hoặc quyền truy cập đã bị thu hồi. Vui lòng đăng nhập lại.
            </p>
          )}

          {successMsg && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email quản trị</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@domain.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Mật khẩu</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: branding.theme.primary }}
              >
                <LogIn size={16} />
                <span>{isLoading ? 'Đang đăng nhập...' : 'Đăng nhập quản trị'}</span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Họ tên</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email đã được cấp phép</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@domain.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Mã OTP kích hoạt (6 chữ số)</label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm tracking-widest text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Mật khẩu (tối thiểu 8 ký tự)</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Xác nhận mật khẩu</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: branding.theme.primary }}
              >
                <UserPlus size={16} />
                <span>{isLoading ? 'Đang kích hoạt...' : 'Đăng ký & Kích hoạt tài khoản'}</span>
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email tài khoản</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@domain.com"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">OTP đặt lại mật khẩu (do VT AUTO cấp)</label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm tracking-widest text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Mật khẩu mới (tối thiểu 8 ký tự)</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Xác nhận mật khẩu mới</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: branding.theme.primary }}
              >
                <KeyRound size={16} />
                <span>{isLoading ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
