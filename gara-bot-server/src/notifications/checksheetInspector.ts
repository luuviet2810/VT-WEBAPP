/**
 * Đánh giá độ hoàn thiện và tổng hợp vấn đề thực tế của CheckSheet (Đầu vào & Đầu ra).
 * Khớp trực tiếp quy tắc của src/utils/inputChecksheetCompletion.ts và src/components/CheckSheetForm.tsx.
 */

const EXTERIOR_SPOTS: Array<[string, string]> = [
  ['frontBumper', 'Cản trước'],
  ['rearBumper', 'Cản sau'],
  ['leftFender', 'Càng A trái'],
  ['rightFender', 'Càng A phải'],
  ['driverDoor', 'Cửa lái'],
  ['passengerDoor', 'Cửa phụ'],
  ['rearLeftDoor', 'Cửa sau trái'],
  ['rearRightDoor', 'Cửa sau phải'],
];

const OUT_CHECK_KEYS: Array<[string, string]> = [
  ['camHanhTrinh', 'Cam hành trình'],
  ['manHinhBluetooth', 'Màn hình, Bluetooth'],
  ['cameraLui', 'Camera lùi'],
  ['denPhaCot', 'Đèn (Pha, Cốt, Phanh)'],
  ['motorGuongNutBam', 'Motor Gương, Nút bấm'],
  ['cuaSo', 'Cửa sổ'],
  ['gheChinhDien', 'Ghế chỉnh điện'],
];

function parseJsonObj(val: unknown): Record<string, any> {
  if (!val) return {};
  if (typeof val === 'object' && !Array.isArray(val)) return val as Record<string, any>;
  if (typeof val === 'string') {
    try {
      const p = JSON.parse(val);
      return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
    } catch {
      return {};
    }
  }
  return {};
}

function inChoices(value: unknown, choices: readonly string[]): boolean {
  return typeof value === 'string' && choices.includes(value);
}

/**
 * Trả về true CHỈ KHI phiếu kiểm tra đã điền đủ các mục bắt buộc (không phải bản nháp dở dang).
 */
export function isCheckSheetRowComplete(row: any): boolean {
  if (!row || !row.type) return false;

  if (row.type === 'in') {
    const dieuHoa = parseJsonObj(row.input_dieu_hoa);
    const suoiGhe = parseJsonObj(row.input_suoi_ghe);
    const tireState = parseJsonObj(row.input_tire_state);
    const interior = parseJsonObj(row.interior);
    const exterior = parseJsonObj(row.exterior);

    if (!inChoices(row.song_nung_result_status, ['draft', 'printed', 'none'])) return false;
    if (row.song_nung_result_status === 'draft' && !inChoices(row.song_nung_location, ['big_lot', 'near_dirt_lot'])) return false;
    if (!inChoices(row.needs_engine_wash, ['yes', 'no'])) return false;
    if (row.needs_engine_wash === 'yes' && row.engine_wash_status !== 'washed' && !inChoices(row.engine_wash_location, ['couple', 'upstairs'])) return false;
    if (!inChoices(row.undercarriage_status, ['ok', 'slightly_rusty', 'very_rusty'])) return false;
    if (!inChoices(row.key_type, ['smartkey', 'mechanical', 'both'])) return false;
    if ((row.key_type === 'smartkey' || row.key_type === 'both') && !inChoices(row.smartkey_status, ['one', 'two', 'damaged'])) {
      return false;
    }
    if (!inChoices(row.fuel_level, ['empty', 'quarter', 'half', 'full'])) return false;
    if (!inChoices(row.screen, ['normal', 'android', 'broken'])) return false;
    if (!inChoices(row.rear_camera, ['ok', 'blurry', 'broken'])) return false;
    if (!inChoices(row.hipass, ['mirror', 'device', 'none'])) return false;
    if (!inChoices(row.rear_sensor, ['ok', 'broken', 'none'])) return false;
    if (!inChoices(row.dashcam, ['good', 'maybe', 'none'])) return false;
    if (!inChoices(dieuHoa.status, ['good', 'need_gas'])) return false;
    if (!inChoices(suoiGhe.status, ['good', 'broken', 'none'])) return false;
    if (!inChoices(tireState.status, ['ok', 'error', 'none'])) return false;
    if (!inChoices(row.input_tire_inflated, ['ok', 'not_yet'])) return false;
    if (!inChoices(row.engine_oil_level, ['sufficient', 'between_marks', 'needs_topup'])) return false;

    const eqChoices = ['ok', 'error', 'none'] as const;
    if (!inChoices(row.input_den_pha_cot, eqChoices)) return false;
    if (!inChoices(row.input_motor_guong_nut_bam, eqChoices)) return false;
    if (!inChoices(row.input_cua_so, eqChoices)) return false;
    if (!inChoices(row.input_ghe_chinh_dien, eqChoices)) return false;

    const seatChoices = ['good', 'dirty', 'torn'] as const;
    if (!inChoices(interior.driverSeat?.condition, seatChoices)) return false;
    if (!inChoices(interior.passengerSeat?.condition, seatChoices)) return false;
    if (!inChoices(interior.rearSeat?.condition, seatChoices)) return false;

    for (const [spotKey] of EXTERIOR_SPOTS) {
      if (!inChoices(exterior[spotKey]?.condition, ['good', 'polish', 'dent', 'discolor', 'touchup'])) {
        return false;
      }
    }
    return true;
  }

  if (row.type === 'out') {
    const outCheck = parseJsonObj(row.out_check);
    const outTire = parseJsonObj(row.out_tire_state);

    if (!inChoices(row.song_nung_result_status, ['draft', 'printed', 'none'])) return false;
    if (row.song_nung_result_status === 'draft' && !inChoices(row.song_nung_location, ['big_lot', 'near_dirt_lot'])) return false;
    if (!inChoices(row.needs_engine_wash, ['yes', 'no'])) return false;
    if (!inChoices(row.undercarriage_status, ['ok', 'slightly_rusty', 'very_rusty'])) return false;
    if (!inChoices(row.out_key_type, ['smartkey', 'mechanical', 'both'])) return false;
    if ((row.out_key_type === 'smartkey' || row.out_key_type === 'both') && !inChoices(row.out_smartkey_status, ['one', 'two', 'damaged'])) {
      return false;
    }
    if (!inChoices(outCheck.dauMay?.status, ['good', 'replacing', 'empty'])) return false;
    if (!inChoices(outCheck.nuocLamMat?.status, ['good', 'replacing', 'empty'])) return false;
    if (!inChoices(outCheck.dieuHoa?.status, ['good', 'need_gas'])) return false;
    if (!inChoices(outCheck.suoiGhe?.status, ['good', 'broken', 'none'])) return false;
    if (!inChoices(outTire.status, ['ok', 'error', 'none'])) return false;
    if (!inChoices(row.output_tire_inflated, ['ok', 'not_yet'])) return false;

    for (const [key] of OUT_CHECK_KEYS) {
      if (!inChoices(outCheck[key]?.status, ['ok', 'error', 'none'])) return false;
    }
    return true;
  }

  return false;
}

/**
 * Trích xuất danh sách vấn đề xác thực từ dữ liệu CheckSheet đã lưu (tuyệt đối không suy đoán).
 */
export function extractVerifiedCheckSheetIssues(row: any): {
  issueCount: number;
  issueSummary: string | null;
} {
  if (!row) return { issueCount: 0, issueSummary: null };
  const issues: string[] = [];

  if (row.type === 'in') {
    if (row.screen === 'broken') issues.push('Màn hình hỏng');
    if (row.rear_camera === 'broken' || row.rear_camera === 'blurry') {
      issues.push(row.rear_camera === 'broken' ? 'Camera lùi hỏng' : 'Camera lùi mờ');
    }
    if (row.rear_sensor === 'broken') issues.push('Cảm biến lùi hỏng');
    if (row.dashcam === 'maybe') issues.push('Cam hành trình kiểm tra lại');

    const dieuHoa = parseJsonObj(row.input_dieu_hoa);
    if (dieuHoa.status === 'need_gas') issues.push('Điều hòa cần đổ ga');

    const suoiGhe = parseJsonObj(row.input_suoi_ghe);
    if (suoiGhe.status === 'broken') issues.push('Sưởi ghế hỏng');

    const tireState = parseJsonObj(row.input_tire_state);
    if (tireState.status === 'error') issues.push('Lốp có vấn đề');
    if (row.input_tire_inflated === 'not_yet') issues.push('Chưa bơm lốp');
    if (row.needs_engine_wash === 'yes' && row.engine_wash_status !== 'washed') issues.push('Cần rửa máy');
    if (row.needs_window_tint === 'yes') issues.push('Cần dán kính');
    if (row.engine_oil_level === 'needs_topup') issues.push('Thiếu dầu máy');
    if (row.cabin_air_filter === 'dirty') issues.push('Lọc gió cabin bẩn');
    if (row.input_den_pha_cot === 'error') issues.push('Đèn xe lỗi');
    if (row.input_motor_guong_nut_bam === 'error') issues.push('Gương/nút bấm lỗi');
    if (row.input_cua_so === 'error') issues.push('Cửa sổ lỗi');
    if (row.input_ghe_chinh_dien === 'error') issues.push('Ghế chỉnh điện lỗi');

    if (row.smartkey_status === 'damaged') issues.push('Chìa khóa hỏng');
    if (row.undercarriage_status === 'very_rusty') issues.push('Gầm rỉ nhiều');
    else if (row.undercarriage_status === 'slightly_rusty') issues.push('Gầm hơi rỉ');

    // Chỉ đánh giá ắc quy khi CÓ ĐỦ cả SOH và SOC hợp lệ
    if (row.input_acquy_soh != null && row.input_acquy_soc != null) {
      const soh = Number(row.input_acquy_soh);
      const soc = Number(row.input_acquy_soc);
      if (Number.isFinite(soh) && Number.isFinite(soc) && (soh < 50 || soc < 50)) {
        issues.push(`Ắc quy cần sạc (SOH ${soh}%, SOC ${soc}%)`);
      }
    }

    const interior = parseJsonObj(row.interior);
    let dirtySeats = 0;
    let tornSeats = 0;
    for (const sKey of ['driverSeat', 'passengerSeat', 'rearSeat']) {
      if (interior[sKey]?.condition === 'dirty') dirtySeats += 1;
      if (interior[sKey]?.condition === 'torn') tornSeats += 1;
    }
    if (tornSeats > 0) issues.push(`Rách ${tornSeats} ghế`);
    if (dirtySeats > 0) issues.push(`Bẩn ${dirtySeats} ghế`);

    const exterior = parseJsonObj(row.exterior);
    let dentSpots = 0;
    let polishSpots = 0;
    for (const [spotKey] of EXTERIOR_SPOTS) {
      const c = exterior[spotKey]?.condition;
      if (c === 'dent' || c === 'discolor' || c === 'touchup') dentSpots += 1;
      else if (c === 'polish') polishSpots += 1;
    }
    if (dentSpots > 0) issues.push(`Ngoại thất ${dentSpots} vị trí cần sơn/gò`);
    if (polishSpots > 0) issues.push(`Ngoại thất ${polishSpots} vị trí đánh bóng`);
  } else if (row.type === 'out') {
    const outCheck = parseJsonObj(row.out_check);
    if (outCheck.conSeongnyeong?.status === 'can_repair') issues.push('Cần song nưng lại');
    if (outCheck.dauMay?.status === 'empty') issues.push('Hết dầu máy');
    if (outCheck.nuocLamMat?.status === 'empty') issues.push('Hết nước làm mát');
    if (outCheck.dieuHoa?.status === 'need_gas') issues.push('Cần đổ ga điều hòa');
    if (outCheck.suoiGhe?.status === 'broken') issues.push('Hỏng sưởi ghế');

    for (const [k, label] of OUT_CHECK_KEYS) {
      if (outCheck[k]?.status === 'error') {
        issues.push(`${label} lỗi`);
      }
    }

    const outTire = parseJsonObj(row.out_tire_state);
    if (outTire.status === 'error') issues.push('Lốp hơi mòn');
    else if (outTire.status === 'none') issues.push('Lốp mòn nhiều');
    if (row.output_tire_inflated === 'not_yet') issues.push('Chưa bơm lốp');
    if (row.out_smartkey_status === 'damaged') issues.push('Chìa khóa hỏng');
    if (row.undercarriage_status === 'very_rusty') issues.push('Gầm rỉ nhiều');
  }

  if (issues.length === 0) {
    return { issueCount: 0, issueSummary: null };
  }

  const head = issues.slice(0, 4).join(', ');
  const summary = issues.length > 4 ? `${head} (+${issues.length - 4} mục khác)` : head;
  return { issueCount: issues.length, issueSummary: summary };
}
