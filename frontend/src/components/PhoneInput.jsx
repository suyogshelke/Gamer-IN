import { COUNTRY_CODES } from '../utils/phone.js';

export default function PhoneInput({
  countryCode,
  onCountryCodeChange,
  phone,
  onPhoneChange,
  placeholder = '9876543210',
  disabled = false,
  autoFocus = false,
}) {
  return (
    <div className="row gap-8">
      <select
        className="select"
        aria-label="Country code"
        style={{ width: 118, flexShrink: 0, padding: '11px 10px' }}
        value={countryCode}
        disabled={disabled}
        onChange={(e) => onCountryCodeChange(e.target.value)}
      >
        {COUNTRY_CODES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.label}
          </option>
        ))}
      </select>
      <input
        className="input grow"
        type="tel"
        inputMode="tel"
        value={phone}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(e) => onPhoneChange(e.target.value.replace(/[^\d+\-\s()]/g, ''))}
        placeholder={placeholder}
        autoComplete="tel-national"
      />
    </div>
  );
}
