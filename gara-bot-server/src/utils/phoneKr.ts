/**
 * Chuẩn hóa và kiểm tra số điện thoại Hàn Quốc (+82 / 010 / 01x / 02 / 0xx / 070).
 * Giữ nguyên đầu số 0, đồng nhất 100% quy tắc với src/public/utils/phoneKr.ts.
 */

export interface KoreanPhoneParseResult {
  valid: boolean;
  normalized: string;
  formatted: string;
  errorMessage: string | null;
}

const VALID_AREA_OR_SERVICE_PREFIXES = [
  '010',
  '011',
  '016',
  '017',
  '018',
  '019',
  '02',
  '031',
  '032',
  '033',
  '041',
  '042',
  '043',
  '044',
  '051',
  '052',
  '053',
  '054',
  '055',
  '061',
  '062',
  '063',
  '064',
  '070',
];

function isTrivialFakePattern(digits: string): boolean {
  const afterPrefix = digits.startsWith('010') ? digits.slice(3) : digits.slice(2);
  if (!afterPrefix) return true;
  if (/^(\d)\1+$/.test(afterPrefix)) return true;
  if (digits === '01012345678' || digits === '1234567890' || digits === '0987654321') {
    return false;
  }
  return false;
}

export function normalizeKoreanPhoneDigits(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  if (digits.startsWith('0082')) {
    digits = digits.slice(4);
    if (!digits.startsWith('0')) digits = `0${digits}`;
  } else if (trimmed.startsWith('+82') || (digits.startsWith('82') && !digits.startsWith('0'))) {
    digits = digits.slice(2);
    if (!digits.startsWith('0')) digits = `0${digits}`;
  }

  if (digits.startsWith('10') && (digits.length === 9 || digits.length === 10)) {
    digits = `0${digits}`;
  }

  return digits;
}

export function formatKoreanPhone(digitsInput: string): string {
  const digits = normalizeKoreanPhoneDigits(digitsInput);
  if (!digits) return '';

  if (digits.startsWith('02')) {
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
    if (digits.length <= 9) return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
    return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}`;
  }

  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length <= 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`;
}

export function parseAndValidateKoreanPhone(rawInput: string): KoreanPhoneParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      formatted: '',
      errorMessage: 'Vui lòng nhập số điện thoại liên hệ.',
    };
  }

  const digits = normalizeKoreanPhoneDigits(trimmed);
  const formatted = formatKoreanPhone(digits);

  if (!digits.startsWith('0')) {
    return {
      valid: false,
      normalized: digits,
      formatted,
      errorMessage: 'Số điện thoại Hàn Quốc cần bắt đầu bằng 010 (hoặc mã +82).',
    };
  }

  const matchedPrefix = VALID_AREA_OR_SERVICE_PREFIXES.find((p) => digits.startsWith(p));
  if (!matchedPrefix) {
    return {
      valid: false,
      normalized: digits,
      formatted,
      errorMessage: 'Đầu số chưa đúng định dạng số điện thoại Hàn Quốc (ví dụ: 010-1234-5678).',
    };
  }

  if (digits.startsWith('010')) {
    if (digits.length !== 11) {
      return {
        valid: false,
        normalized: digits,
        formatted,
        errorMessage: 'Số 010 tại Hàn Quốc gồm 11 chữ số (ví dụ: 010-1234-5678).',
      };
    }
  } else if (digits.startsWith('02')) {
    if (digits.length < 9 || digits.length > 10) {
      return {
        valid: false,
        normalized: digits,
        formatted,
        errorMessage: 'Số điện thoại chưa đủ chữ số hợp lệ.',
      };
    }
  } else {
    if (digits.length < 10 || digits.length > 11) {
      return {
        valid: false,
        normalized: digits,
        formatted,
        errorMessage: 'Số điện thoại chưa đủ chữ số hợp lệ.',
      };
    }
  }

  if (isTrivialFakePattern(digits)) {
    return {
      valid: false,
      normalized: digits,
      formatted,
      errorMessage: 'Vui lòng nhập số điện thoại thực tế để VT AUTO có thể liên hệ lại.',
    };
  }

  return {
    valid: true,
    normalized: digits,
    formatted,
    errorMessage: null,
  };
}
