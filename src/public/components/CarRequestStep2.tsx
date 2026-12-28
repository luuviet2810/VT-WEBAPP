import { useState } from 'react'
import { AlertCircle, CheckCircle2, ChevronDown, Info, PencilLine, RefreshCw, ShieldCheck } from 'lucide-react'
import {
  BRAND_BY_ID,
  FUEL_OPTIONS,
  formatBudgetRangeDisplay,
  KRW_NUMBER_FORMATTER,
  parseModelKey,
  PAYMENT_OPTIONS,
  SEAT_OPTIONS,
  VISA_OPTIONS,
} from '../config/carCatalog'
import type { CarRequestFormState, VisaTileValue } from '../types/carRequest'
import { isCarRequestMockEnabled } from '../services/carRequestApi'
import { formatKoreanPhone, parseAndValidateKoreanPhone } from '../utils/phoneKr'
import { useBranding } from '../SiteSettingsContext'
import QuestionCard from './QuestionCard'
import SelectionTile from './SelectionTile'

interface Props {
  form: CarRequestFormState
  onChangeStep2: (next: CarRequestFormState['step2']) => void
  onEditStep1: () => void
  submitError: string | null
  onRetrySubmit?: () => void
  simulateNetworkError: boolean
  onToggleSimulateNetworkError: (val: boolean) => void
  onInputFocusIntoView?: (el: HTMLElement) => void
}

function summarizeStep1(step1: CarRequestFormState['step1']) {
  const seatLabel = SEAT_OPTIONS.find((s) => s.value === step1.seats)?.label || 'Chưa chọn'

  let brandText = 'Không giới hạn'
  if (step1.brands.includes('any')) {
    brandText = 'Không quan trọng'
  } else if (step1.brands.length > 0) {
    const names = step1.brands
      .map((id) => {
        if (id === 'other') return step1.otherBrand.trim() ? `Khác (${step1.otherBrand.trim()})` : null
        return BRAND_BY_ID[id]?.label || id
      })
      .filter((x): x is string => Boolean(x))
    if (names.length > 0) brandText = names.join(', ')
  }

  let modelText = ''
  if (step1.models.includes('any')) {
    modelText = 'Dòng xe: Không quan trọng'
  } else if (step1.models.length > 0) {
    const names = step1.models
      .map((k) => {
        if (k === 'other') return step1.otherModel.trim() ? `Khác (${step1.otherModel.trim()})` : null
        const parsed = parseModelKey(k)
        return parsed ? parsed.modelName : k
      })
      .filter((x): x is string => Boolean(x))
    modelText = names.join(', ')
  }

  const budgetText = formatBudgetRangeDisplay(step1.budgetMinKrw, step1.budgetMaxKrw)

  let fuelText = 'Chưa chọn'
  if (step1.fuels.includes('any')) {
    fuelText = 'Không quan trọng'
  } else if (step1.fuels.length > 0) {
    fuelText = step1.fuels
      .map((f) => FUEL_OPTIONS.find((o) => o.value === f)?.label || f)
      .join(', ')
  }

  const paymentLabel =
    PAYMENT_OPTIONS.find((p) => p.value === step1.paymentMethod)?.label || 'Chưa chọn'

  const downPaymentText =
    step1.paymentMethod === 'downpayment_installment' && step1.downPaymentKrw !== null
      ? `${KRW_NUMBER_FORMATTER.format(step1.downPaymentKrw)} ₩`
      : null

  const notesText = step1.otherNotes.trim() || null

  return { seatLabel, brandText, modelText, budgetText, fuelText, paymentLabel, downPaymentText, notesText }
}

export default function CarRequestStep2({
  form,
  onChangeStep2,
  onEditStep1,
  submitError,
  onRetrySubmit,
  simulateNetworkError,
  onToggleSimulateNetworkError,
  onInputFocusIntoView,
}: Props) {
  const { name: brandName } = useBranding()
  const displayBrand = brandName || 'showroom'
  const { step2 } = form
  const [nameTouched, setNameTouched] = useState(false)
  const [phoneTouched, setPhoneTouched] = useState(false)

  const nameValid = step2.fullName.trim().length > 0
  const phoneResult = parseAndValidateKoreanPhone(step2.phoneInput)
  const summary = summarizeStep1(form.step1)

  const topVisa = VISA_OPTIONS.filter((v) => v.group === 'top')
  const gridVisas = VISA_OPTIONS.filter((v) => v.group === 'grid')
  const showMockBanner = isCarRequestMockEnabled()

  function handleSelectVisa(tile: VisaTileValue) {
    const next = step2.selectedVisaTile === tile ? null : tile
    onChangeStep2({
      ...step2,
      selectedVisaTile: next,
      otherVisa: next === 'other' ? step2.otherVisa : '',
    })
  }

  function handlePhoneChange(raw: string) {
    const hasPlus82 = raw.trim().startsWith('+82')
    const digits = raw.replace(/\D/g, '')
    if (!hasPlus82 && digits.length >= 4 && !raw.includes('+')) {
      onChangeStep2({ ...step2, phoneInput: formatKoreanPhone(digits) })
    } else {
      onChangeStep2({ ...step2, phoneInput: raw })
    }
  }

  function handlePhoneBlur() {
    setPhoneTouched(true)
    if (phoneResult.valid && phoneResult.formatted) {
      onChangeStep2({ ...step2, phoneInput: phoneResult.formatted })
    }
  }

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* Chỉ hiển thị banner thử nghiệm trong automated test UI (không xuất hiện ở chế độ API thật/production) */}
      {showMockBanner && (
        <div
          data-testid="demo-mode-banner"
          className="rounded-[14px] border border-[var(--public-accent,#2684DF)]/30 bg-[var(--public-soft-surface,#E8F2FF)]/70 px-3.5 py-2.5 text-[14px] text-[var(--public-primary,#0D4A9E)]"
        >
          <div className="flex items-start gap-2">
            <Info size={18} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="font-semibold">Chế độ thử nghiệm giao diện (Demo Giai đoạn 1):</span>{' '}
              Khi bấm gửi chỉ mô phỏng phản hồi để duyệt UX, chưa lưu hoặc gửi thông tin thật lên hệ thống.
              <div className="mt-1.5 flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-[var(--public-primary,#1F4B85)]">
                  <input
                    type="checkbox"
                    data-testid="demo-simulate-error-toggle"
                    checked={simulateNetworkError}
                    onChange={(e) => onToggleSimulateNetworkError(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--public-accent,#2684DF)] accent-[var(--public-accent,#2684DF)]"
                  />
                  <span>Mô phỏng lỗi mạng khi gửi</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 9.1 HỌ VÀ TÊN */}
      <QuestionCard
        title="Họ và tên"
        titleId="q-fullname"
        htmlFor="car-request-fullname"
        required
        testId="card-fullname"
      >
        <input
          id="car-request-fullname"
          data-testid="fullname-input"
          type="text"
          required
          autoComplete="name"
          maxLength={80}
          value={step2.fullName}
          placeholder="Nhập tên để nhân viên tiện xưng hô"
          onChange={(e) => onChangeStep2({ ...step2, fullName: e.target.value })}
          onBlur={() => setNameTouched(true)}
          onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
          className={`min-h-[50px] w-full rounded-[12px] border bg-white px-3.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
            nameTouched && !nameValid
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
              : 'border-[var(--public-border,#E2E8F0)] focus:border-[var(--public-accent,#2684DF)] focus:ring-[var(--public-accent,#2684DF)]/20'
          }`}
        />
        {nameTouched && !nameValid && (
          <p role="alert" className="mt-1.5 text-[14px] font-medium text-rose-600">
            Vui lòng nhập họ và tên của bạn.
          </p>
        )}
      </QuestionCard>

      {/* 9.3 SỐ ĐIỆN THOẠI (không áp dụng câu nhắc chính tả) */}
      <QuestionCard
        title="Số điện thoại tại Hàn Quốc"
        titleId="q-phone"
        htmlFor="car-request-phone"
        required
        testId="card-phone"
      >
        <input
          id="car-request-phone"
          data-testid="phone-input"
          type="tel"
          inputMode="tel"
          required
          autoComplete="tel"
          maxLength={24}
          value={step2.phoneInput}
          placeholder="010-0000-0000"
          onChange={(e) => handlePhoneChange(e.target.value)}
          onBlur={handlePhoneBlur}
          onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
          className={`min-h-[50px] w-full rounded-[12px] border bg-white px-3.5 text-[16px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
            phoneTouched && !phoneResult.valid
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
              : phoneResult.valid
                ? 'border-emerald-400 focus:border-[var(--public-accent,#2684DF)] focus:ring-[var(--public-accent,#2684DF)]/20'
                : 'border-[var(--public-border,#E2E8F0)] focus:border-[var(--public-accent,#2684DF)] focus:ring-[var(--public-accent,#2684DF)]/20'
          }`}
        />
        {phoneTouched && !phoneResult.valid && phoneResult.errorMessage && (
          <p data-testid="phone-error" role="alert" className="mt-1.5 text-[14px] font-medium text-rose-600">
            {phoneResult.errorMessage}
          </p>
        )}
        {phoneResult.valid && (
          <p data-testid="phone-valid-note" className="mt-1.5 flex items-center gap-1.5 text-[14px] font-medium text-emerald-700">
            <CheckCircle2 size={16} />
            <span>Đã nhận dạng số: {phoneResult.formatted}</span>
          </p>
        )}
      </QuestionCard>

      {/* 9.2 VISA (Nhờ người đứng tên hộ toàn chiều rộng + 18 ô đúng 3 cột × 6 hàng) */}
      <QuestionCard
        title="Bạn đang có visa gì?"
        titleId="q-visa"
        testId="card-visa"
        rightMeta={<span className="text-[14px] font-medium text-slate-500">Không bắt buộc</span>}
      >
        <div role="radiogroup" aria-labelledby="q-visa" className="space-y-2">
          {/* Nhờ người đứng tên hộ luôn nằm trên cùng, chiếm toàn chiều rộng, không có dòng mô tả trong tile */}
          {topVisa.map((v) => (
            <SelectionTile
              key={v.value}
              testId={`visa-${v.value}`}
              selectionMode="radio"
              label={v.label}
              selected={step2.selectedVisaTile === v.value}
              onSelect={() => handleSelectVisa(v.value)}
            />
          ))}

          {/* Đúng 3 cột × 6 hàng = 18 ô cân đối */}
          <div data-testid="visa-grid" className="grid grid-cols-3 gap-2">
            {gridVisas.map((v) => {
              const isOther = v.value === 'other'
              return (
                <SelectionTile
                  key={v.value}
                  testId={`visa-${v.value}`}
                  selectionMode="radio"
                  label={v.label}
                  selected={step2.selectedVisaTile === v.value}
                  trailingIcon={
                    isOther ? (
                      <ChevronDown
                        size={16}
                        className={`transition-transform duration-200 ${
                          step2.selectedVisaTile === 'other' ? 'rotate-180' : ''
                        }`}
                      />
                    ) : undefined
                  }
                  onSelect={() => handleSelectVisa(v.value)}
                />
              )
            })}
          </div>
        </div>

        {step2.selectedVisaTile === 'other' && (
          <div
            data-testid="other-visa-panel"
            className="animate-fade-in mt-2.5 rounded-[14px] border border-[var(--public-border,#DCE8F8)] bg-white/80 p-2.5 sm:p-3"
          >
            <label htmlFor="other-visa-input" className="block text-[15px] font-semibold text-[var(--public-primary,#0F2744)]">
              Nhập loại visa của bạn
            </label>
            <p className="mt-1 text-[13px] italic leading-snug text-[var(--public-secondary-text,#52657D)]">
              Sai chính tả không sao đâu nha!
            </p>
            <input
              id="other-visa-input"
              data-testid="other-visa-input"
              type="text"
              maxLength={40}
              value={step2.otherVisa}
              placeholder="Ví dụ: F-1-11, C-3..."
              onChange={(e) => onChangeStep2({ ...step2, otherVisa: e.target.value })}
              onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
              className="mt-2 min-h-[48px] w-full rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white px-3.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
            />
          </div>
        )}

        <p className="mt-2.5 text-[13px] leading-snug text-[var(--public-secondary-text,#52657D)]">
          Thông tin visa giúp nhân viên tư vấn phương án mua bán hoặc trả góp phù hợp để bạn tham khảo, không tự động quyết định điều kiện mua hoặc vay xe.
        </p>
      </QuestionCard>

      {/* 9.4 TÓM TẮT YÊU CẦU */}
      <QuestionCard
        title="Tóm tắt nhu cầu tìm xe"
        titleId="q-summary"
        testId="card-summary"
        rightMeta={
          <button
            type="button"
            data-testid="edit-step1-btn"
            onClick={onEditStep1}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--public-border,#E2E8F0)] bg-white px-3 py-1.5 text-[14px] font-semibold text-[var(--public-primary,#1765BA)] hover:border-[var(--public-accent,#2684DF)] hover:bg-[var(--public-soft-surface,#E8F2FF)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)]"
          >
            <PencilLine size={15} />
            <span>Chỉnh sửa</span>
          </button>
        }
      >
        <dl className="divide-y divide-[var(--public-border,#E6EEF8)] rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white px-3.5 text-[15px]">
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500">Số chỗ</dt>
            <dd className="text-right font-semibold text-slate-900">{summary.seatLabel}</dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500">Hãng & dòng xe</dt>
            <dd className="text-right font-semibold text-slate-900">
              <div>{summary.brandText}</div>
              {summary.modelText && (
                <div className="mt-0.5 text-[14px] font-medium text-slate-600">{summary.modelText}</div>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500">Ngân sách</dt>
            <dd className="text-right font-semibold text-[var(--public-primary,#1765BA)]">{summary.budgetText}</dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500">Nhiên liệu</dt>
            <dd className="text-right font-semibold text-slate-900">{summary.fuelText}</dd>
          </div>
          <div className="flex justify-between gap-3 py-2.5">
            <dt className="text-slate-500">Thanh toán</dt>
            <dd className="text-right font-semibold text-slate-900">{summary.paymentLabel}</dd>
          </div>
          {summary.downPaymentText && (
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-slate-500">Trả trước dự kiến</dt>
              <dd className="text-right font-semibold text-slate-900">{summary.downPaymentText}</dd>
            </div>
          )}
          {summary.notesText && (
            <div className="py-2.5">
              <dt className="text-slate-500">Yêu cầu khác</dt>
              <dd className="mt-1 whitespace-pre-wrap text-[14px] font-medium text-slate-800">
                {summary.notesText}
              </dd>
            </div>
          )}
        </dl>
      </QuestionCard>

      {/* 9.5 ĐỒNG Ý CUNG CẤP THÔNG TIN */}
      <QuestionCard title="Thông tin bảo mật & quyền riêng tư" titleId="q-privacy" testId="card-privacy">
        <div className="space-y-3">
          <div className="rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white p-3.5 text-[13px] leading-relaxed text-slate-600 sm:text-[14px]">
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-[var(--public-primary,#0F2744)]">
              <ShieldCheck size={17} className="text-[var(--public-primary,#1765BA)]" />
              <span>Cam kết bảo vệ thông tin khách hàng</span>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>Mục đích & phạm vi:</strong> Chỉ sử dụng thông tin bạn cung cấp để đội ngũ {displayBrand} liên hệ tư vấn và giới thiệu xe phù hợp. Không chia sẻ cho bên thứ ba ngoài mục đích tư vấn.
              </li>
              <li>
                <strong>Thời gian lưu giữ:</strong> Tối đa 180 ngày kể từ lần cập nhật tư vấn cuối cho các yêu cầu chưa phát sinh giao dịch (hoặc lâu hơn đối với giao dịch đã thành công để phục vụ chăm sóc và bảo hành, trừ khi bạn yêu cầu xóa sớm hơn).
              </li>
              <li>
                <strong>Yêu cầu chỉnh sửa / xóa dữ liệu:</strong> Bạn có thể yêu cầu ngừng liên hệ hoặc xóa thông tin bất kỳ lúc nào qua số điện thoại / kênh liên hệ chính thức của {displayBrand}.
              </li>
            </ul>
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white p-3 transition-colors hover:border-[var(--public-accent,#2684DF)]">
            <input
              type="checkbox"
              data-testid="consent-checkbox"
              checked={step2.consentAccepted}
              onChange={(e) => onChangeStep2({ ...step2, consentAccepted: e.target.checked })}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-[var(--public-accent,#2684DF)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--public-accent,#2684DF)]"
            />
            <span className="text-[15px] font-medium leading-snug text-[var(--public-primary,#0F2744)]">
              Mình đồng ý để {displayBrand} liên hệ tư vấn theo thông tin đã cung cấp. <span className="text-rose-600">*</span>
            </span>
          </label>

          {submitError && (
            <div
              data-testid="submit-error-banner"
              role="alert"
              className="flex flex-col gap-2.5 rounded-[14px] border border-rose-200 bg-rose-50 p-3.5 text-[14px] text-rose-800 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <span>{submitError}</span>
              </div>
              {onRetrySubmit && (
                <button
                  type="button"
                  data-testid="retry-submit-btn"
                  onClick={onRetrySubmit}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-[14px] font-semibold text-white hover:bg-rose-700"
                >
                  <RefreshCw size={15} />
                  <span>Thử lại</span>
                </button>
              )}
            </div>
          )}
        </div>
      </QuestionCard>
    </div>
  )
}
