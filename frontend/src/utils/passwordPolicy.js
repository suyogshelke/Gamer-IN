export const PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*[a-zA-Z])(?=.*[0-9])[A-Za-z0-9_@]{8,12}$/;

export const PASSWORD_SHORT_HINT =
  '8-12 chars · 1+ uppercase · letters & numbers · only _ and @ allowed';

export function validatePasswordStrength(password) {
  const value = typeof password === 'string' ? password : '';
  if (value.length < 8) return 'Password must be at least 8 characters';
  if (value.length > 12) return 'Password must be 12 characters or fewer';
  if (/[^A-Za-z0-9_@]/.test(value)) {
    return 'Only letters, numbers, _ and @ special characters are allowed';
  }
  if (!/[A-Z]/.test(value)) return 'Password must include at least 1 uppercase letter';
  if (!/[a-zA-Z]/.test(value) || !/[0-9]/.test(value)) {
    return 'Password must contain both letters and numbers';
  }
  return null;
}

export function getPasswordChecks(password) {
  const value = typeof password === 'string' ? password : '';
  return [
    { key: 'length', label: '8-12 chars', pass: value.length >= 8 && value.length <= 12 },
    { key: 'upper', label: '1 uppercase', pass: /[A-Z]/.test(value) },
    { key: 'alnum', label: 'Letters & numbers', pass: /[a-zA-Z]/.test(value) && /[0-9]/.test(value) },
    {
      key: 'charset',
      label: 'Only _ or @ special',
      pass: value.length > 0 && !/[^A-Za-z0-9_@]/.test(value),
    },
  ];
}

export default {
  PASSWORD_REGEX,
  PASSWORD_SHORT_HINT,
  validatePasswordStrength,
  getPasswordChecks,
};

