import { OTP_TTL_SECONDS } from "../../config/auth.js"

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function buildHtmlEmail(heading: string, body: string, code: string, note: string): string {
  const safeCode = escapeHtml(code)
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#F3F8FE;color:#123A68;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F3F8FE;padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border:1px solid #D9E4F0;border-radius:16px;">
          <tr><td style="padding:32px 28px;">
            <div style="color:#2452D8;font-size:14px;font-weight:700;letter-spacing:2px;">MOLDGUARD</div>
            <h1 style="margin:24px 0 12px;color:#123A68;font-size:28px;line-height:1.2;">${heading}</h1>
            <p style="margin:0;color:#526D8F;font-size:16px;line-height:1.6;">${body}</p>
            <div style="margin:28px 0;padding:20px;background:#F3F8FE;border:1px solid #D9E4F0;border-radius:12px;text-align:center;">
              <div style="color:#526D8F;font-size:12px;letter-spacing:1.5px;">VERIFICATION CODE</div>
              <div style="margin-top:10px;color:#2452D8;font-size:32px;font-weight:700;letter-spacing:8px;">${safeCode}</div>
            </div>
            <p style="margin:0;color:#526D8F;font-size:13px;line-height:1.6;">${note}</p>
            <div style="margin-top:28px;padding-top:20px;border-top:1px solid #D9E4F0;color:#526D8F;font-size:12px;">MoldGuard</div>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
}

export function buildSignupOtpEmail(code: string) {
  const text = [
    "Use this MoldGuard verification code to finish signing up:",
    "",
    code,
    "",
    `This code expires in ${OTP_TTL_SECONDS / 60} minutes. If you did not request it, you can ignore this email.`,
  ].join("\n")

  return {
    subject: "Your MoldGuard verification code",
    text,
    html: buildHtmlEmail("Verify your email", "Use this code to finish creating your MoldGuard account.", code, `This code expires in ${OTP_TTL_SECONDS / 60} minutes. If you did not request it, you can ignore this email.`),
  }
}

export function buildPasswordResetEmail(code: string) {
  const text = [
    "Use this MoldGuard password reset code:",
    "",
    code,
    "",
    `This code expires in ${OTP_TTL_SECONDS / 60} minutes. If you did not request a password reset, you can ignore this email.`,
  ].join("\n")

  return {
    subject: "Reset your MoldGuard password",
    text,
    html: buildHtmlEmail("Reset your password", "Use this code to continue resetting your MoldGuard password.", code, `This code expires in ${OTP_TTL_SECONDS / 60} minutes. If you did not request a password reset, you can ignore this email.`),
  }
}