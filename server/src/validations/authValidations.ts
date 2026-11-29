import { z } from "zod"

const normalizedEmail = z.string()
  .trim()
  .toLowerCase()
  .min(1, { error: "Email is required" })
  .max(320, { error: "Email is too long" })
  .pipe(z.email({ error: "Enter a valid email address" }))

const displayName = z.string()
  .trim()
  .min(1, { error: "Display name is required" })
  .max(100, { error: "Display name is too long" })

const password = z.string()
  .min(8, { error: "Password must be at least 8 characters" })
  .max(128, { error: "Password is too long" })

const verificationCode = z.string()
  .regex(/^\d{6}$/, { error: "Verification code must be six digits" })

export const signupRequestSchema = z.strictObject({
  email: normalizedEmail,
  displayName,
  password,
})

export const signupVerifySchema = z.strictObject({
  email: normalizedEmail,
  displayName,
  password,
  code: verificationCode,
})

export const signupResendSchema = z.strictObject({
  email: normalizedEmail,
})

export const signinSchema = z.strictObject({
  email: normalizedEmail,
  password,
})

export const googleSchema = z.strictObject({
  idToken: z.string().trim().min(20).max(16_384),
})

export const refreshSchema = z.strictObject({
  refreshToken: z.string().trim().min(32).max(512),
})

export const logoutSchema = refreshSchema

export const passwordResetRequestSchema = z.strictObject({
  email: normalizedEmail,
})

export const passwordResetConfirmSchema = z.strictObject({
  email: normalizedEmail,
  code: verificationCode,
})

export const passwordResetSaveSchema = z.strictObject({
  resetToken: z.string().trim().min(32).max(512),
  newPassword: password,
})

export const googleLinkSchema = z.strictObject({
  idToken: googleSchema.shape.idToken,
  currentPassword: password,
})

export const googleUnlinkSchema = z.strictObject({
  currentPassword: password,
})

export type SignupRequestInput = z.infer<typeof signupRequestSchema>
export type SignupVerifyInput = z.infer<typeof signupVerifySchema>
export type SignupResendInput = z.infer<typeof signupResendSchema>
export type SigninInput = z.infer<typeof signinSchema>
export type GoogleInput = z.infer<typeof googleSchema>
export type RefreshInput = z.infer<typeof refreshSchema>
export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>
export type PasswordResetConfirmInput = z.infer<typeof passwordResetConfirmSchema>
export type PasswordResetSaveInput = z.infer<typeof passwordResetSaveSchema>
export type GoogleLinkInput = z.infer<typeof googleLinkSchema>
export type GoogleUnlinkInput = z.infer<typeof googleUnlinkSchema>
