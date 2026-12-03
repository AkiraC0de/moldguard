import { prisma } from "../lib/prisma.js"

const PROFILE_SELECT = {
  id: true,
  email: true,
  displayName: true,
  avatarUrl: true,
  emailVerifiedAt: true,
} as const

export interface UserProfile {
  id: string
  email: string
  displayName: string
  avatarUrl: string | null
  emailVerifiedAt: Date | null
}

export interface ProfileService {
  getProfile(userId: string): Promise<UserProfile | null>
}

export function createProfileService(): ProfileService {
  return {
    getProfile: userId => prisma.user.findUnique({
      where: { id: userId },
      select: PROFILE_SELECT,
    }),
  }
}

export const profileService = createProfileService()
