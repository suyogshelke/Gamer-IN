import nodemailer from 'nodemailer';
import env from '../config/env.js';

/**
 * Transactional email for GameRIN (password-reset OTPs today, more later).
 *
 * Configure with any SMTP provider - Gmail, Resend, Brevo, Mailgun, your own
 * mail server - via the SMTP_* variables in backend/.env. With no SMTP config
 * the service falls back to logging codes to the server console so local
 * development never needs an email account.
 *
 * Gmail recipe: enable 2FA, then create an App Password at
 * https://myaccount.google.com/apppasswords and use it as SMTP_PASS.
 */

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!env.smtpHost || !env.smtpUser) return null;

  transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: { user: env.smtpUser, pass: env.smtpPass },
  });
  return transporter;
}

/** Send the password-reset OTP. Resolves true when it actually went out. */
export async function sendPasswordResetOtp(user, otp) {
  const expiresMinutes = 10;
  const mail = {
    from: env.smtpFrom || `GameRIN <${env.smtpUser || 'no-reply@gamerin.local'}>`,
    to: user.email,
    subject: `${otp} is your GameRIN password reset code`,
    text:
      `Hi ${user.displayName || user.username},\n\n` +
      `Your GameRIN password reset code is:\n\n    ${otp}\n\n` +
      `It expires in ${expiresMinutes} minutes. If you didn't request this, ` +
      `you can safely ignore this email - your password stays as it was.\n\n` +
      `- GameRIN, where gamers belong`,
    html:
      `<div style="font-family:Segoe UI,Arial,sans-serif;background:#0f0f14;padding:32px;color:#e8e8ef">` +
      `<div style="max-width:480px;margin:0 auto;background:#17171f;border:1px solid #2a2a36;border-radius:12px;padding:28px">` +
      `<h2 style="margin:0 0 4px;color:#fff">Reset your password</h2>` +
      `<p style="color:#9a9aac;margin:0 0 20px">Hi ${user.displayName || user.username}, use this code to reset your GameRIN password:</p>` +
      `<div style="font-size:34px;letter-spacing:10px;font-weight:700;color:#7c5cff;background:#101018;border:1px solid #2a2a36;border-radius:10px;padding:16px;text-align:center">${otp}</div>` +
      `<p style="color:#9a9aac;font-size:13px;margin:20px 0 0">Expires in ${expiresMinutes} minutes. ` +
      `Didn't request this? Ignore this email - your password is unchanged.</p>` +
      `<p style="color:#5c5c70;font-size:12px;margin:24px 0 0">GameRIN - where gamers belong</p>` +
      `</div></div>`,
  };

  const tx = getTransporter();
  if (!tx) {
    console.log(`[GameRIN] [email:fallback] SMTP not configured. Password reset OTP for ${user.email}: ${otp}`);
    return false;
  }

  try {
    await tx.sendMail(mail);
    return true;
  } catch (err) {
    console.error('[GameRIN] Email send failed:', err.message);
    return false;
  }
}

/** Send an account verification OTP to confirm the user's email address. */
export async function sendAccountVerificationOtp(email, displayName, otp) {
  const expiresMinutes = 10;
  const mail = {
    from: env.smtpFrom || `GameRIN <${env.smtpUser || 'no-reply@gamerin.local'}>`,
    to: email,
    subject: `${otp} — verify your GameRIN email`,
    text:
      `Hi ${displayName || 'Gamer'},\n\n` +
      `Your GameRIN email verification code is:\n\n    ${otp}\n\n` +
      `It expires in ${expiresMinutes} minutes.\n\n` +
      `- GameRIN, where gamers belong`,
    html:
      `<div style="font-family:Segoe UI,Arial,sans-serif;background:#0f0f14;padding:32px;color:#e8e8ef">` +
      `<div style="max-width:480px;margin:0 auto;background:#17171f;border:1px solid #2a2a36;border-radius:12px;padding:28px">` +
      `<h2 style="margin:0 0 4px;color:#fff">Verify your email</h2>` +
      `<p style="color:#9a9aac;margin:0 0 20px">Hi ${displayName || 'Gamer'}, enter this code to verify your email on GameRIN:</p>` +
      `<div style="font-size:34px;letter-spacing:10px;font-weight:700;color:#7c5cff;background:#101018;border:1px solid #2a2a36;border-radius:10px;padding:16px;text-align:center">${otp}</div>` +
      `<p style="color:#9a9aac;font-size:13px;margin:20px 0 0">Expires in ${expiresMinutes} minutes.</p>` +
      `</div></div>`,
  };

  const tx = getTransporter();
  if (!tx) {
    console.log(`[GameRIN] [email:fallback] SMTP not configured. Verification OTP for ${email}: ${otp}`);
    return false;
  }

  try {
    await tx.sendMail(mail);
    return true;
  } catch (err) {
    console.error('[GameRIN] Verification email send failed:', err.message);
    return false;
  }
}

/** Is real email delivery configured? Lets the API decide what to reveal. */
export function isEmailConfigured() {
  return Boolean(getTransporter());
}

export default { sendPasswordResetOtp, sendAccountVerificationOtp, isEmailConfigured };
