export const PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*[a-zA-Z])(?=.*[0-9])[A-Za-z0-9_@]{8,12}$/;

export const PASSWORD_HINT =
  '8-12 chars, at least 1 uppercase letter & number, only _ and @ allowed';

/**
 * Validate a user password against GamerIN's strict policy:
 * - 8 to 12 characters inclusive
 * - At least 1 uppercase ASCII letter (A-Z)
 * - Contains letters and numbers
 * - Only letters, numbers, '_' and '@' are permitted
 * Returns null if valid, or a clear error message if invalid.
 */
export function validatePasswordStrength(password) {
  const value = typeof password === 'string' ? password : '';
  if (value.length < 8) return 'Password must be at least 8 characters';
  if (value.length > 12) return 'Password must be 12 characters or fewer';
  if (/[^A-Za-z0-9_@]/.test(value)) {
    return 'Password may only use letters, numbers, _ and @';
  }
  if (!/[A-Z]/.test(value)) return 'Password must include at least 1 uppercase letter';
  if (!/[a-zA-Z]/.test(value) || !/[0-9]/.test(value)) {
    return 'Password must contain both letters and numbers';
  }
  return null;
}

export default { PASSWORD_REGEX, PASSWORD_HINT, validatePasswordStrength };

