import { useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Check, Phone, Wallet, X } from 'lucide-react'
import { isInstallmentPageActive, useBranding, useSiteSettings } from '../SiteSettingsContext'
import { trackPublicEvent } from '../analytics'
import PublicHeader from '../components/PublicHeader'
import {
  calculateEqualPrincipalInterest,
  DEFAULT_ANNUAL_INTEREST_RATE,
  DEFAULT_PRINCIPAL_KRW,
  formatKrwDigits,
  INSTALLMENT_TERMS,
  parseInterestRateInput,
  parseKrwInput,
  type InstallmentResult,
  type InstallmentTerm,
} from '../utils/installmentCalculator'

interface Props {
  onOpenCarRequest?: () => void
}

export default function InstallmentCalculatorPage({ onOpenCarRequest }: Props) {
  const branding = useBranding()
  const s = useSiteSettings()
  const active = isInstallmentPageActive(branding)
  const { name, isPreview, siteAttributionToken } = branding
  const supportHref = s.phoneRaw
    ? `tel:${s.phoneRaw}`
    : s.messengerUrl || s.facebookUrl || s.kakaoUrl || s.zaloUrl || '#vt-footer'

  const [amountText, setAmountText] = useState<string>(() => formatKrwDigits(DEFAULT_PRINCIPAL_KRW))
  const [rateText, setRateText] = useState<string>(() => String(DEFAULT_ANNUAL_INTEREST_RATE))
  const [selectedTerms, setSelectedTerms] = useState<InstallmentTerm[]>([24, 36])

  const parsedAmount = useMemo(() => parseKrwInput(amountText), [amountText])
  const parsedRate = useMemo(() => parseInterestRateInput(rateText), [rateText])

  const results: InstallmentResult[] = useMemo(() => {
    if (!parsedAmount.valid || parsedAmount.amount == null) return []
    if (!parsedRate.valid || parsedRate.rate == null) return []
    return INSTALLMENT_TERMS.filter((t) => selectedTerms.includes(t))
      .map((term) => calculateEqualPrincipalInterest(parsedAmount.amount!, parsedRate.rate!, term))
      .filter((r): r is InstallmentResult => r !== null)
  }, [parsedAmount, parsedRate, selectedTerms])

  const maxMonthlyRounded = useMemo(
    () => (results.length > 0 ? Math.max(...results.map((r) => r.monthlyPaymentRounded)) : 0),
    [results],
  )

  if (!active) {
    return <Navigate to="/" replace />
  }

  function handleAmountChange(nextRaw: string) {
    if (!nextRaw.trim()) {
      setAmountText('')
      return
    }
    if (nextRaw.includes('-')) return
    const digits = nextRaw.replace(/\D/g, '').slice(0, 13)
    if (!digits) {
      setAmountText('')
      return
    }
    if (digits === '0') {
      setAmountText('0')
      return
    }
    setAmountText(formatKrwDigits(Number(digits)))
  }

  function handleRateChange(nextRaw: string) {
    if (nextRaw.includes('-')) return
    const normalized = nextRaw.replace(',', '.')
    if (normalized === '' || /^\d{0,3}(?:\.\d{0,2})?$/.test(normalized)) {
      setRateText(nextRaw)
    }
  }

  function toggleTerm(term: InstallmentTerm) {
    setSelectedTerms((prev) => {
      if (prev.includes(term)) {
        if (prev.length === 1) return prev
        return prev.filter((t) => t !== term)
      }
      return INSTALLMENT_TERMS.filter((t) => t === term || prev.includes(t))
    })
  }

  return (
    <div id="top" className="flex min-h-screen flex-col bg-[var(--public-page-bg,#F2F6F9)] text-[var(--public-primary,#13233B)]">
      <PublicHeader onOpenCarRequest={onOpenCarRequest} />

      <main className="public-theme-main flex-1 pb-16 pt-5 sm:pb-24 sm:pt-8">
        <div className="mx-auto max-w-2xl space-y-5 px-3 sm:space-y-6 sm:px-6">
          <h1
            id="installment-page-heading"
            className="text-center text-2xl font-bold tracking-tight text-[var(--public-primary,#13233B)] sm:text-3xl"
          >
            Tính trả góp
          </h1>

          {/* Card nhập liệu */}
          <section
            aria-label="Thông số tính trả góp"
            className="space-y-4 rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-white p-4 sm:space-y-5 sm:p-6"
          >
            {/* Số tiền trả góp (KRW) */}
            <div>
              <label
                htmlFor="installment-amount-input"
                className="mb-1.5 block text-sm font-semibold text-[var(--public-primary,#13233B)]"
              >
                Số tiền trả góp (KRW)
              </label>
              <div className="relative">
                <input
                  id="installment-amount-input"
                  data-testid="installment-amount-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="VD: 5.500.000"
                  value={amountText}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  className={`h-12 w-full rounded-xl border bg-white pl-3.5 pr-16 text-base font-semibold tabular-nums text-[var(--public-primary,#13233B)] placeholder:font-normal placeholder:text-[var(--public-secondary-text,#697786)] focus:outline-none ${
                    parsedAmount.error && amountText !== ''
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-[var(--public-border,#E0E5EA)] focus:border-[var(--public-primary,#13233B)]'
                  }`}
                />
                <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
                  {amountText && (
                    <button
                      type="button"
                      aria-label="Xóa số tiền"
                      onClick={() => setAmountText('')}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--public-secondary-text,#697786)] transition-colors hover:bg-[var(--public-page-bg,#F2F6F9)] hover:text-[var(--public-primary,#13233B)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                  <span className="text-sm font-bold text-[var(--public-secondary-text,#697786)]">₩</span>
                </div>
              </div>
              {parsedAmount.error && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                  {parsedAmount.error}
                </p>
              )}
            </div>

            {/* Lãi suất trả góp (%/năm) */}
            <div>
              <label
                htmlFor="installment-rate-input"
                className="mb-1.5 block text-sm font-semibold text-[var(--public-primary,#13233B)]"
              >
                Lãi suất trả góp (%/năm)
              </label>
              <div className="relative">
                <input
                  id="installment-rate-input"
                  data-testid="installment-rate-input"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="10.5"
                  value={rateText}
                  onChange={(e) => handleRateChange(e.target.value)}
                  className={`h-12 w-full rounded-xl border bg-white pl-3.5 pr-12 text-base font-semibold tabular-nums text-[var(--public-primary,#13233B)] placeholder:font-normal placeholder:text-[var(--public-secondary-text,#697786)] focus:outline-none ${
                    parsedRate.error
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-[var(--public-border,#E0E5EA)] focus:border-[var(--public-primary,#13233B)]'
                  }`}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--public-secondary-text,#697786)]">
                  %
                </span>
              </div>
              {parsedRate.error && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                  {parsedRate.error}
                </p>
              )}
            </div>

            {/* Số tháng trả góp: chỉ có 24 tháng và 36 tháng trên cùng 1 hàng */}
            <div>
              <span className="mb-2 block text-sm font-semibold text-[var(--public-primary,#13233B)]">
                Số tháng trả góp
              </span>
              <div
                role="group"
                aria-label="Chọn kỳ hạn trả góp"
                className="grid grid-cols-2 gap-2.5"
              >
                {INSTALLMENT_TERMS.map((term) => {
                  const selected = selectedTerms.includes(term)
                  return (
                    <button
                      key={term}
                      type="button"
                      data-testid={`installment-term-${term}`}
                      aria-pressed={selected}
                      onClick={() => toggleTerm(term)}
                      className={`flex min-h-12 touch-manipulation items-center justify-center gap-2 rounded-xl border px-3 text-sm font-bold transition-colors sm:text-base ${
                        selected
                          ? 'border-[var(--public-primary,#13233B)] bg-[var(--public-primary,#13233B)] text-white'
                          : 'border-[var(--public-border,#E0E5EA)] bg-white text-[var(--public-primary,#13233B)] hover:border-[var(--public-border-strong,#C9D7E1)] hover:bg-[var(--public-page-bg,#F2F6F9)]'
                      }`}
                    >
                      {selected && <Check className="h-4 w-4 shrink-0" />}
                      <span>{term} tháng</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          {/* Card kết quả trả góp */}
          <section
            aria-label="Kết quả trả góp"
            data-testid="installment-results-card"
            className="space-y-5 rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-white p-4 sm:p-6"
          >
            {results.length === 0 ? (
              <div className="py-6 text-center text-sm text-[var(--public-secondary-text,#697786)]">
                Nhập số tiền và lãi suất hợp lệ để xem kết quả trả góp.
              </div>
            ) : (
              <>
                {/* Biểu đồ thanh ngang màu navy so sánh số tiền trả hàng tháng */}
                <div className="space-y-3" data-testid="installment-bar-chart">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[var(--public-secondary-text,#697786)]">
                    So sánh trả hàng tháng
                  </div>
                  <div className="space-y-3">
                    {results.map((r) => {
                      const pct =
                        maxMonthlyRounded > 0
                          ? Math.max(8, Math.round((r.monthlyPaymentRounded / maxMonthlyRounded) * 100))
                          : 0
                      return (
                        <div key={r.termMonths} className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="font-bold text-[var(--public-primary,#13233B)]">{r.termMonths} tháng</span>
                            <span className="font-extrabold tabular-nums text-[var(--public-primary,#13233B)]">
                              {formatKrwDigits(r.monthlyPaymentRounded)} ₩/tháng
                            </span>
                          </div>
                          <div className="h-3.5 w-full overflow-hidden rounded-full bg-[var(--public-page-bg,#F2F6F9)]">
                            <div
                              data-testid={`installment-bar-${r.termMonths}`}
                              className="h-full rounded-full bg-[var(--public-primary,#13233B)] transition-all duration-200"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Bảng kết quả 3 cột: Kỳ hạn | Trả/tháng | Tổng lãi */}
                <div className="overflow-hidden rounded-xl border border-[var(--public-border,#E0E5EA)]">
                  <table className="w-full text-left text-sm" data-testid="installment-result-table">
                    <thead className="border-b border-[var(--public-border,#E0E5EA)] bg-[var(--public-page-bg,#F2F6F9)] text-xs font-bold text-[var(--public-primary,#13233B)]">
                      <tr>
                        <th className="px-3.5 py-2.5 sm:px-4">Kỳ hạn</th>
                        <th className="px-3.5 py-2.5 text-right sm:px-4">Trả hàng tháng</th>
                        <th className="px-3.5 py-2.5 text-right sm:px-4">Tổng lãi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--public-border,#E0E5EA)] bg-white">
                      {results.map((r) => (
                        <tr key={r.termMonths} data-testid={`installment-row-${r.termMonths}`}>
                          <td className="px-3.5 py-3 font-bold text-[var(--public-primary,#13233B)] sm:px-4">
                            {r.termMonths} tháng
                          </td>
                          <td className="px-3.5 py-3 text-right font-extrabold tabular-nums text-[var(--public-primary,#13233B)] sm:px-4">
                            {formatKrwDigits(r.monthlyPaymentRounded)} ₩
                          </td>
                          <td className="px-3.5 py-3 text-right font-semibold tabular-nums text-[var(--public-secondary-text,#697786)] sm:px-4">
                            {formatKrwDigits(r.totalInterestRounded)} ₩
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <p className="text-center text-xs leading-relaxed text-[var(--public-secondary-text,#697786)]">
              Kết quả mang tính tham khảo. Lãi suất thực tế phụ thuộc công ty tài chính.
            </p>
          </section>

          {/* Khối thông tin trả nợ trước hạn */}
          <section
            aria-labelledby="early-repayment-heading"
            data-testid="early-repayment-card"
            className="space-y-4 rounded-2xl border border-[var(--public-border,#E0E5EA)] bg-white p-4 sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--public-page-bg,#F2F6F9)] text-[var(--public-primary,#13233B)]">
                <Wallet className="h-5 w-5" />
              </div>
              <h2
                id="early-repayment-heading"
                className="text-base font-bold leading-snug text-[var(--public-primary,#13233B)] sm:text-lg"
              >
                Trả nợ trước hạn – Tiết kiệm tiền lãi
              </h2>
            </div>

            <div className="space-y-2.5 text-sm leading-relaxed text-[var(--public-secondary-text,#697786)]">
              <p>
                Khách hàng có thể thanh toán trước một phần khoản vay ngay sau tháng trả góp đầu tiên mà không cần chờ đến khi kết thúc hợp đồng.
              </p>
              <p>
                Khi thanh toán trước 1 triệu, 2 triệu won hoặc nhiều hơn, dư nợ gốc sẽ giảm, giúp tiết kiệm tiền lãi trong những tháng tiếp theo.
              </p>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[var(--public-border-strong,#C9D7E1)] bg-[var(--public-page-bg,#F2F6F9)] p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--public-primary,#13233B)]">Phí trả nợ trước hạn</h3>
                <span className="inline-flex items-center rounded-lg bg-[var(--public-primary,#13233B)] px-2.5 py-1 text-xs font-bold tabular-nums text-white">
                  15.000 ₩ / 1 triệu won
                </span>
              </div>
              <ul className="space-y-1.5 text-sm text-[var(--public-primary,#13233B)]">
                <li>
                  • Trả trước 1.000.000 ₩: phí dự kiến <strong className="tabular-nums">15.000 ₩</strong>.
                </li>
                <li>
                  • Trả trước 2.000.000 ₩: phí dự kiến <strong className="tabular-nums">30.000 ₩</strong>.
                </li>
              </ul>
              <p className="text-xs leading-relaxed text-[var(--public-secondary-text,#697786)]">
                Mức phí tương đương 1,5% số tiền gốc trả trước, tùy theo điều khoản hợp đồng vay.
              </p>
            </div>

            <p className="text-sm leading-relaxed text-[var(--public-secondary-text,#697786)]">
              Khi có nhu cầu trả nợ trước hạn, quý khách vui lòng liên hệ {name}. Chúng tôi sẽ hỗ trợ kiểm tra dư nợ, hướng dẫn thủ tục và cung cấp thông tin tài khoản thanh toán chính xác.
            </p>

            <a
              href={supportHref}
              target={supportHref.startsWith('http') ? '_blank' : undefined}
              rel={supportHref.startsWith('http') ? 'noreferrer' : undefined}
              onClick={() => {
                if (s.phoneRaw) {
                  trackPublicEvent('contact_hotline', { isPreview, siteAttributionToken })
                }
              }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--public-primary,#13233B)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--public-primary-hover,#1b3152)] sm:w-auto sm:px-5"
            >
              <Phone className="h-4 w-4 shrink-0" />
              <span>Liên hệ hỗ trợ trả trước</span>
            </a>
          </section>
        </div>
      </main>
    </div>
  )
}
