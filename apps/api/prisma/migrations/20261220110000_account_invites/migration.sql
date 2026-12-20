-- Convites de acesso por link (uso único, com validade).
CREATE TABLE "account_invites" (
  "id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "account_id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "account_invites_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "account_invites_token_hash_key" ON "account_invites"("token_hash");
CREATE INDEX "account_invites_account_id_organization_id_idx" ON "account_invites"("account_id", "organization_id");
ALTER TABLE "account_invites" ADD CONSTRAINT "account_invites_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "account_invites" ADD CONSTRAINT "account_invites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
