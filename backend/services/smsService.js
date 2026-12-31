import env from '../config/env.js';

export function isSmsConfigured() {
  return Boolean(env.twilioAccountSid && env.twilioAuthToken && env.twilioFromNumber);
}

/**
 * Send a 6-digit SMS OTP using Twilio when configured, or log to the server
 * console in local development so testing never blocks on SMS credentials.
 */
export async function sendSmsOtp(phone, otp, label = 'sign-in') {
  if (!isSmsConfigured()) {
    console.log(`[GameRIN] [sms:fallback] SMS not configured. ${label} OTP for ${phone}: ${otp}`);
    return false;
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.twilioAccountSid)}/Messages.json`;
  const authHeader = Buffer.from(`${env.twilioAccountSid}:${env.twilioAuthToken}`).toString('base64');
  const form = new URLSearchParams({
    To: phone,
    From: env.twilioFromNumber,
    Body: `${otp} is your GameRIN verification code. Valid for 10 minutes.`,
  });

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error('[GameRIN] SMS send failed:', res.status, text);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[GameRIN] SMS request failed:', err.message);
    return false;
  }
}

export default { isSmsConfigured, sendSmsOtp };
