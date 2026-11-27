import "dotenv/config"
import { z } from "zod"

const corsOrigin = z.string().trim().min(1).refine(value => {
  try {
    const url = new URL(value)
    return (
      ["http:", "https:", "capacitor:"].includes(url.protocol) &&
      url.username === "" &&
      url.password === "" &&
      (url.pathname === "" || url.pathname === "/") &&
      url.search === "" &&
      url.hash === ""
    )
  } catch {
    return false
  }
}, { error: "must be an HTTP(S) or Capacitor origin without a path" })

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CORS_ORIGIN: z.preprocess(
    value => typeof value === "string" ? value.split(",").map(origin => origin.trim()) : value,
    z.array(corsOrigin).min(1).optional(),
  ),
  REDIS_URL: z.url(),
  GOOGLE_CLIENT_ID: z.string().trim().min(1),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1),
  GOOGLE_EMAIL: z.email(),
  GOOGLE_REDIRECT_URI: z.url(),
  GOOGLE_GMAIL_REFRESH_TOKEN: z.string().trim().min(1).optional(),
}).superRefine((value, context) => {
  if (value.NODE_ENV === "production" && !value.CORS_ORIGIN) {
    context.addIssue({
      code: "custom",
      path: ["CORS_ORIGIN"],
      message: "is required in production",
    })
  }

  if (!value.REDIS_URL.startsWith("redis://") && !value.REDIS_URL.startsWith("rediss://")) {
    context.addIssue({
      code: "custom",
      path: ["REDIS_URL"],
      message: "must use redis:// or rediss://",
    })
  }
})

export const env = envSchema.parse({
  NODE_ENV: process.env.NODE_ENV,
  PORT: process.env.PORT,
  CORS_ORIGIN: process.env.CORS_ORIGIN,
  REDIS_URL: process.env.REDIS_URL,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  GOOGLE_EMAIL: process.env.GOOGLE_EMAIL,
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
  GOOGLE_GMAIL_REFRESH_TOKEN: process.env.GOOGLE_GMAIL_REFRESH_TOKEN,
})
