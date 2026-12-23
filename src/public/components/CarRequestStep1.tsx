import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Banknote,
  Bus,
  CalendarRange,
  Car,
  ChevronDown,
  Droplets,
  Flame,
  Fuel,
  Leaf,
  Search,
  Sparkles,
  Users,
  WalletCards,
  Zap,
} from 'lucide-react'
import {
  BRAND_BY_ID,
  CAR_BRAND_CATALOG,
  FUEL_OPTIONS,
  KRW_NUMBER_FORMATTER,
  makeModelKey,
  parseModelKey,
  PAYMENT_OPTIONS,
  SEAT_OPTIONS,
} from '../config/carCatalog'
import type {
  CarRequestStep1State,
  FuelOptionValue,
  PaymentMethodValue,
  SeatOptionValue,
} from '../types/carRequest'
import BudgetRangeSlider from './BudgetRangeSlider'
import QuestionCard from './QuestionCard'
import SelectionTile from './SelectionTile'

interface Props {
  value: CarRequestStep1State
  onChange: (next: CarRequestStep1State) => void
  onInputFocusIntoView?: (el: HTMLElement) => void
}

function renderSeatIcon(val: SeatOptionValue) {
  switch (val) {
    case '4-5':
      return <Car size={24} />
    case '7':
      return <Users size={24} />
    case '9':
      return <Bus size={24} />
    case '11-12':
      return <Bus size={24} />
    case 'any':
      return <Sparkles size={22} />
  }
}

function renderFuelIcon(val: FuelOptionValue) {
  switch (val) {
    case 'gasoline':
      return <Fuel size={22} />
    case 'diesel':
      return <Droplets size={22} />
    case 'lpg':
      return <Flame size={22} />
    case 'hybrid':
      return <Leaf size={22} />
    case 'electric':
      return <Zap size={22} />
    case 'any':
      return <Sparkles size={22} />
  }
}

function renderPaymentIcon(val: PaymentMethodValue) {
  switch (val) {
    case 'cash':
      return <Banknote size={23} />
    case 'installment':
      return <CalendarRange size={23} />
    case 'downpayment_installment':
      return <WalletCards size={23} />
  }
}

export default function CarRequestStep1({ value, onChange, onInputFocusIntoView }: Props) {
  const popularBrands = useMemo(() => CAR_BRAND_CATALOG.filter((b) => b.popular), [])
  const extraBrands = useMemo(() => CAR_BRAND_CATALOG.filter((b) => !b.popular), [])

  const extraSelectedCount = useMemo(() => {
    const catalogExtra = extraBrands.filter((b) => value.brands.includes(b.id)).length
    const hasCustom = value.otherBrand.trim().length > 0 ? 1 : 0
    return catalogExtra + hasCustom
  }, [extraBrands, value.brands, value.otherBrand])

  const [otherBrandExpanded, setOtherBrandExpanded] = useState(() => extraSelectedCount > 0)
  const [otherModelExpanded, setOtherModelExpanded] = useState(
    () => value.otherModel.trim().length > 0,
  )
  const [expandedOtherByBrand, setExpandedOtherByBrand] = useState<Record<string, boolean>>({})
  const [modelSearch, setModelSearch] = useState('')
  const [downPaymentText, setDownPaymentText] = useState(() =>
    value.downPaymentKrw != null ? KRW_NUMBER_FORMATTER.format(value.downPaymentKrw) : '',
  )

  useEffect(() => {
    if (value.paymentMethod !== 'downpayment_installment') {
      setDownPaymentText('')
    } else if (value.downPaymentKrw != null) {
      setDownPaymentText(KRW_NUMBER_FORMATTER.format(value.downPaymentKrw))
    }
  }, [value.paymentMethod, value.downPaymentKrw])

  const selectedCatalogBrands = useMemo(
    () => CAR_BRAND_CATALOG.filter((b) => value.brands.includes(b.id)),
    [value.brands],
  )

  const totalAvailableModels = useMemo(
    () =>
      selectedCatalogBrands.reduce(
        (sum, b) => sum + b.models.length + (b.otherModels?.length ?? 0),
        0,
      ),
    [selectedCatalogBrands],
  )

  const visibleBrandCount = useMemo(
    () =>
      value.brands.filter((b) => {
        if (b === 'any') return false
        if (b === 'other') return value.otherBrand.trim().length > 0
        return true
      }).length,
    [value.brands, value.otherBrand],
  )

  function handleSelectSeat(seat: SeatOptionValue) {
    onChange({
      ...value,
      seats: value.seats === seat ? null : seat,
    })
  }

  function handleToggleBrand(brandId: string) {
    if (brandId === 'any') {
      const nextBrands = value.brands.includes('any') ? [] : ['any']
      // Xóa các hãng, hãng thủ công và các dòng xe thuộc hãng catalog
      const nextModels = value.models.filter((m) => !parseModelKey(m))
      onChange({
        ...value,
        brands: nextBrands,
        otherBrand: '',
        models: nextModels,
      })
      return
    }

    const baseBrands = value.brands.filter((b) => b !== 'any')
    const exists = baseBrands.includes(brandId)
    const nextBrands = exists ? baseBrands.filter((b) => b !== brandId) : [...baseBrands, brandId]

    // Khi bỏ chọn một hãng -> chỉ loại bỏ dòng xe thuộc hãng đó
    const nextModels = exists
      ? value.models.filter((m) => !m.startsWith(`${brandId}::`))
      : value.models

    onChange({
      ...value,
      brands: nextBrands,
      models: nextModels,
    })
  }

  function handleOtherBrandInputChange(raw: string) {
    const hasText = raw.trim().length > 0
    const baseBrands = value.brands.filter((b) => b !== 'any' && b !== 'other')
    const nextBrands = hasText ? [...baseBrands, 'other'] : baseBrands
    onChange({
      ...value,
      otherBrand: raw,
      brands: nextBrands,
    })
  }

  function handleToggleModel(modelKey: string) {
    if (modelKey === 'any') {
      const nextModels = value.models.includes('any') ? [] : ['any']
      onChange({
        ...value,
        models: nextModels,
        otherModel: '',
      })
      return
    }

    const baseModels = value.models.filter((m) => m !== 'any')
    const exists = baseModels.includes(modelKey)
    const nextModels = exists ? baseModels.filter((m) => m !== modelKey) : [...baseModels, modelKey]
    onChange({
      ...value,
      models: nextModels,
    })
  }

  function handleOtherModelInputChange(raw: string) {
    const hasText = raw.trim().length > 0
    const baseModels = value.models.filter((m) => m !== 'any' && m !== 'other')
    const nextModels = hasText ? [...baseModels, 'other'] : baseModels
    onChange({
      ...value,
      otherModel: raw,
      models: nextModels,
    })
  }

  function handleToggleFuel(fuel: FuelOptionValue) {
    if (fuel === 'any') {
      onChange({
        ...value,
        fuels: value.fuels.includes('any') ? [] : ['any'],
      })
      return
    }
    const base = value.fuels.filter((f) => f !== 'any')
    const exists = base.includes(fuel)
    onChange({
      ...value,
      fuels: exists ? base.filter((f) => f !== fuel) : [...base, fuel],
    })
  }

  function handleSelectPayment(method: PaymentMethodValue) {
    const nextMethod = value.paymentMethod === method ? null : method
    if (nextMethod !== 'downpayment_installment') {
      setDownPaymentText('')
    }
    onChange({
      ...value,
      paymentMethod: nextMethod,
      downPaymentKrw: nextMethod === 'downpayment_installment' ? value.downPaymentKrw : null,
    })
  }

  function handleDownPaymentChange(raw: string) {
    const digits = raw.replace(/[^\d]/g, '')
    if (!digits) {
      setDownPaymentText('')
      onChange({ ...value, downPaymentKrw: null })
      return
    }
    const parsed = Number.parseInt(digits, 10)
    if (!Number.isFinite(parsed) || parsed < 0) return
    const capped = Math.min(parsed, 1_000_000_000)
    setDownPaymentText(KRW_NUMBER_FORMATTER.format(capped))
    onChange({ ...value, downPaymentKrw: capped })
  }

  const downPaymentExceedsMaxBudget =
    value.paymentMethod === 'downpayment_installment' &&
    value.downPaymentKrw !== null &&
    value.downPaymentKrw > value.budgetMaxKrw

  const queryNorm = modelSearch.trim().toLowerCase()
  const hasManualBrandOnly =
    selectedCatalogBrands.length === 0 && value.otherBrand.trim().length > 0

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* 8.1 SỐ CHỖ NGỒI */}
      <QuestionCard title="Bạn muốn mua xe bao nhiêu chỗ?" titleId="q-seats" testId="card-seats">
        <div role="radiogroup" aria-labelledby="q-seats" className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {SEAT_OPTIONS.filter((o) => o.value !== 'any').map((opt) => (
              <SelectionTile
                key={opt.value}
                testId={`seat-${opt.value}`}
                selectionMode="radio"
                layout="stack"
                icon={renderSeatIcon(opt.value)}
                label={opt.label}
                selected={value.seats === opt.value}
                onSelect={() => handleSelectSeat(opt.value)}
              />
            ))}
          </div>
          <SelectionTile
            testId="seat-any"
            selectionMode="radio"
            layout="stack"
            icon={renderSeatIcon('any')}
            label="Không quan trọng"
            selected={value.seats === 'any'}
            onSelect={() => handleSelectSeat('any')}
          />
        </div>
      </QuestionCard>

      {/* 8.2 HÃNG XE (6 hãng phổ biến 3x2 + hàng [Hãng khác ⌄ | Không quan trọng]) */}
      <QuestionCard
        title="Bạn thích hãng xe nào?"
        titleId="q-brands"
        testId="card-brands"
        rightMeta={
          <span
            data-testid="brands-selected-count"
            className="text-[14px] font-semibold text-[var(--public-primary,#1765BA)]"
          >
            {value.brands.includes('any')
              ? 'Không quan trọng hãng'
              : visibleBrandCount > 0
                ? `Đã chọn ${visibleBrandCount} hãng`
                : 'Chọn một hoặc nhiều'}
          </span>
        }
      >
        <div className="space-y-2">
          {/* Grid 3 cột × 2 hàng: KIA, HYUNDAI, CHEVROLET / SAMSUNG, KGM, GENESIS */}
          <div data-testid="popular-brands-grid" className="grid grid-cols-3 gap-2">
            {popularBrands.map((b) => (
              <SelectionTile
                key={b.id}
                testId={`brand-${b.id}`}
                label={b.shortLabel ?? b.label}
                selected={value.brands.includes(b.id)}
                onSelect={() => handleToggleBrand(b.id)}
              />
            ))}
          </div>

          {/* Hàng gồm 2 ô bằng nhau: Hãng khác ⌄ | Không quan trọng */}
          <div className="grid grid-cols-2 gap-2">
            <SelectionTile
              testId="brand-other"
              label="Hãng khác"
              expanded={otherBrandExpanded}
              selected={extraSelectedCount > 0}
              badgeText={!otherBrandExpanded && extraSelectedCount > 0 ? String(extraSelectedCount) : null}
              trailingIcon={
                <ChevronDown
                  size={17}
                  className={`transition-transform duration-200 ${otherBrandExpanded ? 'rotate-180' : ''}`}
                />
              }
              onSelect={() => setOtherBrandExpanded((prev) => !prev)}
            />
            <SelectionTile
              testId="brand-any"
              label="Không quan trọng"
              selected={value.brands.includes('any')}
              onSelect={() => handleToggleBrand('any')}
            />
          </div>

          {/* Nội dung mở rộng bên dưới trong cùng card */}
          {otherBrandExpanded && (
            <div
              data-testid="other-brands-panel"
              className="animate-fade-in space-y-3 rounded-[14px] border border-[var(--public-border,#DCE8F8)] bg-white/80 p-2 sm:p-3"
            >
              {/* Đúng 6 hãng bổ sung: grid 3 cột × 2 hàng */}
              <div data-testid="extra-brands-grid" className="grid grid-cols-3 gap-1.5 min-[360px]:gap-2">
                {extraBrands.map((b) => (
                  <SelectionTile
                    key={b.id}
                    testId={`brand-${b.id}`}
                    label={b.shortLabel ?? b.label}
                    selected={value.brands.includes(b.id)}
                    onSelect={() => handleToggleBrand(b.id)}
                  />
                ))}
              </div>

              {/* Nhập hãng xe thủ công */}
              <div>
                <label
                  htmlFor="other-brand-input"
                  className="block text-[15px] font-semibold text-[var(--public-primary,#0F2744)]"
                >
                  Không có hãng bạn muốn?
                </label>
                <p className="mt-1 text-[13px] italic leading-snug text-[var(--public-secondary-text,#52657D)]">
                  Sai chính tả không sao đâu nha!
                </p>
                <input
                  id="other-brand-input"
                  data-testid="other-brand-input"
                  type="text"
                  value={value.otherBrand}
                  maxLength={80}
                  placeholder="Nhập tên hãng xe..."
                  onChange={(e) => handleOtherBrandInputChange(e.target.value)}
                  onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
                  className="mt-2 min-h-[48px] w-full rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white px-3.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
                />
              </div>
            </div>
          )}
        </div>
      </QuestionCard>

      {/* 8.3 DÒNG XE (grid 3 cột, nhóm theo hãng, Dòng xe khác ⌄) */}
      <QuestionCard title="Bạn thích dòng xe nào?" titleId="q-models" testId="card-models">
        <div className="space-y-3">
          {selectedCatalogBrands.length === 0 ? (
            <p className="text-[14px] leading-relaxed text-[var(--public-secondary-text,#52657D)]">
              {hasManualBrandOnly
                ? `Bạn đã nhập hãng "${value.otherBrand.trim()}". Bấm "Dòng xe khác" bên dưới để nhập dòng xe tương ứng hoặc chọn "Không quan trọng".`
                : 'Chọn hãng xe ở trên để hiển thị gợi ý các dòng xe, hoặc bấm bên dưới nếu chưa xác định.'}
            </p>
          ) : (
            <div className="space-y-3">
              {totalAvailableModels >= 8 && (
                <div className="relative">
                  <Search
                    size={18}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    data-testid="model-quick-search"
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                    onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
                    placeholder="Tìm nhanh dòng xe (ví dụ: K5, Avante, Cayenne)..."
                    className="min-h-[48px] w-full rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white pl-10 pr-3.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
                  />
                </div>
              )}

              <div className="space-y-3.5">
                {selectedCatalogBrands.map((brand) => {
                  const filteredModels = queryNorm
                    ? brand.models.filter((m) => m.toLowerCase().includes(queryNorm))
                    : brand.models
                  const brandOtherModels = brand.otherModels ?? []
                  const filteredOtherModels = queryNorm
                    ? brandOtherModels.filter((m) => m.toLowerCase().includes(queryNorm))
                    : brandOtherModels
                  const selectedOtherCount = brandOtherModels.filter((m) =>
                    value.models.includes(makeModelKey(brand.id, m)),
                  ).length
                  const isBrandOtherExpanded =
                    Boolean(expandedOtherByBrand[brand.id]) ||
                    (queryNorm.length > 0 && filteredOtherModels.length > 0)
                  const isBrandOtherSelected =
                    selectedOtherCount > 0 ||
                    value.otherModel.trim().length > 0 ||
                    value.models.includes('other')

                  return (
                    <div key={brand.id} data-testid={`model-group-${brand.id}`}>
                      <div className="mb-1.5 text-[13px] font-bold uppercase tracking-wide text-[var(--public-secondary-text,#3B5575)]">
                        {BRAND_BY_ID[brand.id]?.label}
                      </div>
                      {filteredModels.length === 0 && filteredOtherModels.length === 0 ? (
                        <div className="rounded-xl bg-white/80 px-3 py-2 text-[14px] text-slate-400">
                          Không có dòng xe nào khớp &ldquo;{modelSearch}&rdquo;.
                        </div>
                      ) : filteredModels.length > 0 ? (
                        <div className="grid grid-cols-3 auto-rows-fr gap-2">
                          {filteredModels.map((modelName) => {
                            const key = makeModelKey(brand.id, modelName)
                            return (
                              <SelectionTile
                                key={key}
                                testId={`model-${brand.id}-${modelName}`}
                                label={modelName}
                                selected={value.models.includes(key)}
                                onSelect={() => handleToggleModel(key)}
                              />
                            )
                          })}
                        </div>
                      ) : null}

                      {/* Cuối mỗi hãng có 2 nút bằng nhau: Dòng xe khác | Không quan trọng */}
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <SelectionTile
                          testId={`model-other-${brand.id}`}
                          label="Dòng xe khác"
                          expanded={isBrandOtherExpanded}
                          selected={isBrandOtherSelected}
                          badgeText={
                            !isBrandOtherExpanded && selectedOtherCount > 0
                              ? String(selectedOtherCount)
                              : null
                          }
                          trailingIcon={
                            <ChevronDown
                              size={17}
                              className={`transition-transform duration-200 ${isBrandOtherExpanded ? 'rotate-180' : ''}`}
                            />
                          }
                          onSelect={() =>
                            setExpandedOtherByBrand((prev) => ({
                              ...prev,
                              [brand.id]: !prev[brand.id],
                            }))
                          }
                        />
                        <SelectionTile
                          testId={`model-any-${brand.id}`}
                          label="Không quan trọng"
                          selected={value.models.includes('any')}
                          onSelect={() => handleToggleModel('any')}
                        />
                      </div>

                      {isBrandOtherExpanded && (
                        <div
                          data-testid={`other-models-panel-${brand.id}`}
                          className="mt-2 animate-fade-in space-y-3 rounded-[14px] border border-[var(--public-border,#DCE8F8)] bg-white/80 p-2.5 sm:p-3"
                        >
                          {filteredOtherModels.length > 0 && (
                            <div className="grid grid-cols-3 auto-rows-fr gap-2">
                              {filteredOtherModels.map((modelName) => {
                                const key = makeModelKey(brand.id, modelName)
                                return (
                                  <SelectionTile
                                    key={key}
                                    testId={`model-${brand.id}-${modelName}`}
                                    label={modelName}
                                    selected={value.models.includes(key)}
                                    onSelect={() => handleToggleModel(key)}
                                  />
                                )
                              })}
                            </div>
                          )}

                          <div>
                            <label
                              htmlFor={`other-model-input-${brand.id}`}
                              className="block text-[15px] font-semibold text-[var(--public-primary,#0F2744)]"
                            >
                              Nhập dòng xe bạn mong muốn
                            </label>
                            <p className="mt-1 text-[13px] italic leading-snug text-[var(--public-secondary-text,#52657D)]">
                              Sai chính tả không sao đâu nha!
                            </p>
                            <input
                              id={`other-model-input-${brand.id}`}
                              data-testid="other-model-input"
                              type="text"
                              value={value.otherModel}
                              maxLength={100}
                              placeholder="Ví dụ: Stargazer, Odyssey..."
                              onChange={(e) => handleOtherModelInputChange(e.target.value)}
                              onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
                              className="mt-2 min-h-[48px] w-full rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white px-3.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {selectedCatalogBrands.length === 0 && (
            <>
              {/* Hàng gồm Dòng xe khác ⌄ | Không quan trọng */}
              <div className="grid grid-cols-2 gap-2">
                <SelectionTile
                  testId="model-other"
                  label="Dòng xe khác"
                  expanded={otherModelExpanded}
                  selected={value.otherModel.trim().length > 0 || value.models.includes('other')}
                  trailingIcon={
                    <ChevronDown
                      size={17}
                      className={`transition-transform duration-200 ${otherModelExpanded ? 'rotate-180' : ''}`}
                    />
                  }
                  onSelect={() => setOtherModelExpanded((prev) => !prev)}
                />
                <SelectionTile
                  testId="model-any"
                  label="Không quan trọng"
                  selected={value.models.includes('any')}
                  onSelect={() => handleToggleModel('any')}
                />
              </div>

              {otherModelExpanded && (
                <div
                  data-testid="other-models-panel"
                  className="animate-fade-in rounded-[14px] border border-[var(--public-border,#DCE8F8)] bg-white/80 p-2.5 sm:p-3"
                >
                  <label
                    htmlFor="other-model-input"
                    className="block text-[15px] font-semibold text-[var(--public-primary,#0F2744)]"
                  >
                    Nhập dòng xe bạn mong muốn
                  </label>
                  <p className="mt-1 text-[13px] italic leading-snug text-[var(--public-secondary-text,#52657D)]">
                    Sai chính tả không sao đâu nha!
                  </p>
                  <input
                    id="other-model-input"
                    data-testid="other-model-input"
                    type="text"
                    value={value.otherModel}
                    maxLength={100}
                    placeholder="Ví dụ: Stargazer, Odyssey..."
                    onChange={(e) => handleOtherModelInputChange(e.target.value)}
                    onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
                    className="mt-2 min-h-[48px] w-full rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white px-3.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </QuestionCard>

      {/* 8.4 NGÂN SÁCH */}
      <QuestionCard title="Ngân sách của bạn khoảng bao nhiêu?" titleId="q-budget" testId="card-budget">
        <BudgetRangeSlider
          minKrw={value.budgetMinKrw}
          maxKrw={value.budgetMaxKrw}
          onChange={(nextMin, nextMax) =>
            onChange({
              ...value,
              budgetMinKrw: nextMin,
              budgetMaxKrw: nextMax,
            })
          }
        />
      </QuestionCard>

      {/* 8.5 NHIÊN LIỆU (3 cột × 2 hàng) */}
      <QuestionCard title="Bạn thích xe chạy nhiên liệu gì?" titleId="q-fuel" testId="card-fuel">
        <div className="grid grid-cols-3 gap-2">
          {FUEL_OPTIONS.map((opt) => (
            <SelectionTile
              key={opt.value}
              testId={`fuel-${opt.value}`}
              layout="stack"
              icon={renderFuelIcon(opt.value)}
              label={opt.label}
              selected={value.fuels.includes(opt.value)}
              onSelect={() => handleToggleFuel(opt.value)}
            />
          ))}
        </div>
      </QuestionCard>

      {/* 8.6 HÌNH THỨC THANH TOÁN */}
      <QuestionCard title="Bạn muốn thanh toán thế nào?" titleId="q-payment" testId="card-payment">
        <div
          role="radiogroup"
          aria-labelledby="q-payment"
          className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3"
        >
          {PAYMENT_OPTIONS.map((opt) => (
            <SelectionTile
              key={opt.value}
              testId={`payment-${opt.value}`}
              selectionMode="radio"
              layout="stack"
              icon={renderPaymentIcon(opt.value)}
              label={opt.label}
              selected={value.paymentMethod === opt.value}
              onSelect={() => handleSelectPayment(opt.value)}
            />
          ))}
        </div>

        {value.paymentMethod === 'downpayment_installment' && (
          <div className="mt-2.5 space-y-2 rounded-[14px] border border-[var(--public-border,#DCE8F8)] bg-white p-3">
            <label htmlFor="downpayment-input" className="block text-[15px] font-semibold text-[var(--public-primary,#0F2744)]">
              Số tiền dự kiến trả trước (không bắt buộc)
            </label>
            <div className="relative">
              <input
                id="downpayment-input"
                data-testid="downpayment-input"
                type="text"
                inputMode="numeric"
                value={downPaymentText}
                placeholder="Ví dụ: 3.000.000"
                onChange={(e) => handleDownPaymentChange(e.target.value)}
                onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
                className="min-h-[48px] w-full rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white pl-3.5 pr-12 text-[16px] font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-slate-500">
                ₩
              </span>
            </div>

            {downPaymentExceedsMaxBudget && (
              <div
                data-testid="downpayment-warning"
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[14px] text-amber-800"
              >
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <span>
                  Số tiền trả trước dự kiến đang lớn hơn ngân sách tối đa của bạn. Bạn vui lòng kiểm tra lại nhé.
                </span>
              </div>
            )}

            <p className="text-[13px] leading-snug text-slate-500">
              Thông tin này chỉ giúp tư vấn viên tính phương án tham khảo phù hợp, không phải cam kết hay phê duyệt khoản vay.
            </p>
          </div>
        )}
      </QuestionCard>

      {/* 8.7 YÊU CẦU KHÁC */}
      <QuestionCard
        title="Bạn có yêu cầu gì thêm không?"
        titleId="q-notes"
        htmlFor="other-notes-input"
        testId="card-notes"
        hint="Sai chính tả không sao đâu nha!"
        rightMeta={<span className="text-[13px] text-slate-500">{value.otherNotes.length}/500</span>}
      >
        <textarea
          id="other-notes-input"
          data-testid="other-notes-input"
          rows={3}
          maxLength={500}
          value={value.otherNotes}
          onChange={(e) => onChange({ ...value, otherNotes: e.target.value })}
          onFocus={(e) => onInputFocusIntoView?.(e.currentTarget)}
          placeholder="Ví dụ: xe màu trắng, đời 2015 trở lên, ít km, có camera lùi..."
          className="w-full rounded-[12px] border border-[var(--public-border,#E2E8F0)] bg-white px-3.5 py-3 text-[16px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[var(--public-accent,#2684DF)] focus:outline-none focus:ring-2 focus:ring-[var(--public-accent,#2684DF)]/20"
        />
      </QuestionCard>
    </div>
  )
}
