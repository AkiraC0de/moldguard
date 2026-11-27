import "dotenv/config"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/client.js"

const connectionString = process.env.NEON_URI
if (!connectionString) {
  throw new Error("NEON_URI is required to connect to the database")
}

const adapter = new PrismaPg({ connectionString })

export const prisma = new PrismaClient({ adapter })