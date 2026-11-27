import { google } from "googleapis"
import { z } from "zod"
import { env } from "../config/env.js"

const emailMessageSchema = z.strictObject({
  to: z.union([z.email(), z.array(z.email()).min(1)]),
  subject: z.string()
    .trim()
    .min(1)
    .max(998)
    .refine(value => !/[\r\n]/.test(value), {
      error: "subject cannot contain line breaks",
    }),
  text: z.string().optional(),
  html: z.string().optional(),
}).refine(message => message.text !== undefined || message.html !== undefined, {
  error: "text or html content is required",
})

export type EmailMessage = z.infer<typeof emailMessageSchema>

function encodeSubject(subject: string) {
  return `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`
}

function buildRawMessage(message: EmailMessage) {
  const recipients = Array.isArray(message.to) ? message.to : [message.to]
  const headers = [
    `From: ${env.GOOGLE_EMAIL}`,
    `To: ${recipients.join(", ")}`,
    `Subject: ${encodeSubject(message.subject)}`,
    "MIME-Version: 1.0",
  ]

  if (message.html === undefined) {
    return [
      ...headers,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      message.text ?? "",
    ].join("\r\n")
  }

  const boundary = `=_MoldGuard_${crypto.randomUUID()}`
  return [
    ...headers,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    message.text ?? "",
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    message.html,
    `--${boundary}--`,
    "",
  ].join("\r\n")
}

function createGmailClient() {
  if (!env.GOOGLE_GMAIL_REFRESH_TOKEN) {
    throw new Error("GOOGLE_GMAIL_REFRESH_TOKEN is required to send email")
  }

  const auth = new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI,
  )
  auth.setCredentials({ refresh_token: env.GOOGLE_GMAIL_REFRESH_TOKEN })

  return google.gmail({ version: "v1", auth })
}

export async function sendEmail(input: EmailMessage) {
  const result = emailMessageSchema.safeParse(input)
  if (!result.success) throw result.error

  const response = await createGmailClient().users.messages.send({
    userId: "me",
    requestBody: {
      raw: Buffer.from(buildRawMessage(result.data), "utf8").toString("base64url"),
    },
  })

  return {
    id: response.data.id ?? undefined,
    threadId: response.data.threadId ?? undefined,
  }
}