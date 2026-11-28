import { OTP_TTL_SECONDS } from "../../config/auth.js"

export function buildSignupOtpEmail(code: string) {
  return {
    subject: "Your MoldGuard verification code",
    text: [
      "Use this MoldGuard verification code to finish signing up:",
      "",
      code,
      "",
      `This code expires in ${OTP_TTL_SECONDS / 60} minutes. If you did not request it, you can ignore this email.`,
    ].join("\n"),
  }
}

export function buildPasswordResetEmail(code: string) {
  return {
    subject: "Reset your MoldGuard password",
    text: [
      "Use this MoldGuard password reset code:",
      "",
      code,
      "",
      `This code expires in ${OTP_TTL_SECONDS / 60} minutes. If you did not request a password reset, you can ignore this email.`,
    ].join("\n"),
  }
}
