import { AuthenticationError } from "./authTypes.js"
import { prisma } from "../../lib/prisma.js"
import { verifyPassword } from "./passwordService.js"
import { verifyGoogleIdToken } from "./googleAuthService.js"

export interface LinkUser {
  id: string
  status: string
  emailVerifiedAt: Date | null
  credential: { passwordHash: string } | null
}

export interface GoogleLinkIdentity {
  userId: string
}

export interface GoogleAccountLinkDependencies {
  getUser(userId: string): Promise<LinkUser | null>
  verifyPassword(hash: string, password: string): Promise<boolean>
  verifyGoogleIdToken(token: string): Promise<{ sub: string; email: string; email_verified?: boolean; iss?: string; aud?: string; exp?: number }>
  findIdentity(providerUserId: string): Promise<GoogleLinkIdentity | null>
  createIdentity(data: { userId: string; provider: string; providerUserId: string; providerEmail: string }): Promise<void>
  deleteIdentity(userId: string): Promise<void>
}

export function createGoogleAccountLinkService(dependencies: GoogleAccountLinkDependencies) {
  async function getLocalUser(userId: string): Promise<LinkUser> {
    const user = await dependencies.getUser(userId)
    if (!user || user.status !== "active" || user.emailVerifiedAt === null || user.credential === null) {
      throw new AuthenticationError("Invalid account linking request")
    }
    return user
  }

  async function verifyCurrentPassword(user: LinkUser, password: string) {
    if (!await dependencies.verifyPassword(user.credential!.passwordHash, password)) {
      throw new AuthenticationError("Invalid account linking request")
    }
  }

  async function linkGoogleAccount(userId: string, idToken: string, currentPassword: string): Promise<void> {
    const user = await getLocalUser(userId)
    await verifyCurrentPassword(user, currentPassword)
    const google = await dependencies.verifyGoogleIdToken(idToken)
    if (google.email_verified !== undefined && !google.email_verified) throw new AuthenticationError("Invalid account linking request")
    const existing = await dependencies.findIdentity(google.sub)
    if (existing && existing.userId !== userId) throw new AuthenticationError("Invalid account linking request")
    if (existing) return
    await dependencies.createIdentity({
      userId,
      provider: "google",
      providerUserId: google.sub,
      providerEmail: google.email.trim().toLowerCase(),
    })
  }

  async function unlinkGoogleAccount(userId: string, currentPassword: string): Promise<void> {
    const user = await getLocalUser(userId)
    await verifyCurrentPassword(user, currentPassword)
    await dependencies.deleteIdentity(userId)
  }

  return { linkGoogleAccount, unlinkGoogleAccount }
}

export const defaultGoogleAccountLinkService = createGoogleAccountLinkService({
  getUser: async userId => prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, status: true, emailVerifiedAt: true, credential: { select: { passwordHash: true } } },
  }),
  verifyPassword,
  verifyGoogleIdToken,
  findIdentity: async providerUserId => prisma.userIdentity.findUnique({
    where: { provider_providerUserId: { provider: "google", providerUserId } },
    select: { userId: true },
  }),
  createIdentity: async data => { await prisma.userIdentity.create({ data, select: { userId: true } }) },
  deleteIdentity: async userId => { await prisma.userIdentity.deleteMany({ where: { userId, provider: "google" } }) },
})
