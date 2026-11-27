CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE "users" (
    "id" UUID PRIMARY KEY DEFAULT uuidv7(),
    "email" CITEXT UNIQUE NOT NULL,
    "email_verified_at" TIMESTAMPTZ,
    "display_name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active'
      CHECK ("status" IN ('active', 'suspended', 'deleted')),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "user_credentials" (
    "user_id" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
    "password_hash" TEXT NOT NULL,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "user_identities" (
    "id" UUID PRIMARY KEY DEFAULT uuidv7(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "provider" TEXT NOT NULL,
    "provider_user_id" TEXT NOT NULL,
    "provider_email" CITEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "last_used_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT "uq_provider_identity" UNIQUE ("provider", "provider_user_id")
);

CREATE INDEX "idx_user_identities_user_id" ON "user_identities"("user_id");

CREATE TABLE "user_sessions" (
    "id" UUID PRIMARY KEY DEFAULT uuidv7(),
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "refresh_token_hash" BYTEA UNIQUE NOT NULL,
    "user_agent" TEXT,
    "ip_address" INET,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX "idx_user_sessions_active"
  ON "user_sessions"("user_id")
  WHERE "revoked_at" IS NULL;
