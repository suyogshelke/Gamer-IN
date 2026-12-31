import { useState } from 'react';
import Icon from './Icon.jsx';
import { PASSWORD_SHORT_HINT, getPasswordChecks } from '../utils/passwordPolicy.js';

/**
 * Masked password input with visibility toggle, a concise single-line rule
 * reminder below the box, and live validation pills expanded only on focus/input.
 */
export default function PasswordField({
  id,
  label = 'Password',
  labelRight = null,
  value,
  onChange,
  placeholder = '••••••••',
  showRules = true,
  autoComplete,
  autoFocus = false,
  required = false,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState(false);

  const checks = showRules ? getPasswordChecks(value) : [];
  const showChecklist = showRules && (focused || Boolean(value));

  return (
    <div className="field">
      <div className="spread">
        <label className="label" htmlFor={id}>{label}</label>
        {labelRight}
      </div>
      <div style={{ position: 'relative' }}>
        <input
          id={id}
          className="input"
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required={required}
          style={{ paddingRight: 42 }}
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          style={{
            position: 'absolute',
            right: 10,
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--text-3)',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
        </button>
      </div>

      {showRules && (
        <>
          <div className="field-hint" style={{ fontSize: 12 }}>
            {PASSWORD_SHORT_HINT}
          </div>
          {showChecklist && (
            <div className="row gap-6 wrap mt-8 fade-in" aria-live="polite">
              {checks.map((c) => (
                <span
                  key={c.key}
                  className="chip"
                  style={{
                    fontSize: 11,
                    padding: '3px 8px',
                    borderColor: c.pass ? 'rgba(52, 211, 153, 0.45)' : 'var(--glass-border)',
                    color: c.pass ? 'var(--success)' : 'var(--text-3)',
                    background: c.pass ? 'rgba(52, 211, 153, 0.1)' : 'var(--surface-2)',
                  }}
                >
                  {c.pass && <Icon name="check" size={11} />}
                  {c.label}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

