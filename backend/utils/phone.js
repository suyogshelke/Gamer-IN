const E164_REGEX = /^\+[1-9]\d{6,14}$/;

/**
 * Normalize a mobile phone input into strict E.164 format (+[country][number]).
 * Rejects empty or malformed strings by returning null.
 */
export function normalizePhone(raw, defaultCountryCode = '') {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  let cleaned = String(raw).trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  if (!cleaned.startsWith('+')) {
    const digitsOnly = cleaned.replace(/^0+/, '');
    if (defaultCountryCode && /^\+\d{1,4}$/.test(defaultCountryCode)) {
      cleaned = `${defaultCountryCode}${digitsOnly}`;
    } else if (/^\d{10}$/.test(digitsOnly)) {
      // Fall back to +91 for bare 10-digit Indian numbers when no country prefix is passed.
      cleaned = `+91${digitsOnly}`;
    } else if (/^\d{7,15}$/.test(cleaned)) {
      cleaned = `+${cleaned}`;
    } else {
      return null;
    }
  }

  return E164_REGEX.test(cleaned) ? cleaned : null;
}

/** Check if an arbitrary login identifier looks like a phone number. */
export function looksLikePhone(raw) {
  const s = String(raw || '').trim();
  if (!s || s.includes('@') || /[a-zA-Z_]/.test(s)) return false;
  return Boolean(normalizePhone(s));
}

export default { normalizePhone, looksLikePhone };
