/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface DunsValidationResult {
  valid: boolean;
  empty: boolean;
  digits: string;
  formatted: string;
  message: string;
}

const INVALID_SEQUENCES = new Set([
  '000000000',
  '111111111',
  '222222222',
  '333333333',
  '444444444',
  '555555555',
  '666666666',
  '777777777',
  '888888888',
  '999999999',
  '123456789',
  '987654321',
]);

/**
 * Extracts up to 9 numeric digits from a raw D-U-N-S input string.
 */
export function normalizeDunsDigits(raw?: string | null): string {
  if (!raw) return '';
  return String(raw).replace(/\D/g, '').slice(0, 9);
}

/**
 * Formats a D-U-N-S number progressively into the official XX-XXX-XXXX format.
 */
export function formatDuns(raw?: string | null): string {
  const digits = normalizeDunsDigits(raw);
  if (!digits) return '';
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5, 9)}`;
}

/**
 * Validates the structure and sanity of a 9-digit D-U-N-S number.
 * Note: Dun & Bradstreet discontinued the Mod-10 check digit in December 2006,
 * so valid modern D-U-N-S numbers are strictly 9 numeric digits (XX-XXX-XXXX).
 */
export function validateDunsFormat(raw?: string | null): DunsValidationResult {
  const digits = normalizeDunsDigits(raw);
  const formatted = formatDuns(digits);

  if (!digits) {
    return {
      valid: false,
      empty: true,
      digits: '',
      formatted: '',
      message: '',
    };
  }

  if (digits.length < 9) {
    return {
      valid: false,
      empty: false,
      digits,
      formatted,
      message: `Faltan ${9 - digits.length} ${9 - digits.length === 1 ? 'dígito' : 'dígitos'} (un D-U-N-S tiene exactamente 9 dígitos: XX-XXX-XXXX).`,
    };
  }

  if (INVALID_SEQUENCES.has(digits)) {
    return {
      valid: false,
      empty: false,
      digits,
      formatted,
      message: 'Secuencia numérica no válida como número D-U-N-S.',
    };
  }

  return {
    valid: true,
    empty: false,
    digits,
    formatted,
    message: 'Formato D-U-N-S válido (9 dígitos).',
  };
}

/**
 * Returns official Dun & Bradstreet and Informa D&B lookup URLs for manual verification.
 */
export function getDnbLookupUrls(empresaNombre?: string, duns?: string): {
  dnbLookupUrl: string;
  dnbDirectoryUrl: string;
  informaUrl: string;
  copyTerm: string;
} {
  const digits = normalizeDunsDigits(duns);
  const cleanName = (empresaNombre || '').trim();
  const searchTerm = digits || cleanName;

  return {
    dnbLookupUrl: 'https://www.dnb.com/duns-number/lookup.html',
    dnbDirectoryUrl: searchTerm
      ? `https://www.dnb.com/business-directory/company-search.html?term=${encodeURIComponent(searchTerm)}&page=1`
      : 'https://www.dnb.com/business-directory.html',
    informaUrl: searchTerm
      ? `https://www.informa.es/buscador-empresas?q=${encodeURIComponent(searchTerm)}`
      : 'https://www.informa.es/buscador-empresas',
    copyTerm: digits ? formatDuns(digits) : cleanName,
  };
}
