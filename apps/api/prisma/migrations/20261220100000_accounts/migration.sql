-- Identidade (e-mail + senha) separada do vínculo com a academia.
CREATE TABLE "accounts" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "password_hash" TEXT,
  "password_changed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "accounts_email_key" ON "accounts"("email");

-- E-mail repetido entre academias: vale a senha alterada mais recentemente.
INSERT INTO "accounts" ("id", "email", "password_hash", "password_changed_at", "created_at", "updated_at")
SELECT DISTINCT ON (lower(trim("email")))
  'acc_' || "id", lower(trim("email")), "password_hash", "password_changed_at", "created_at", CURRENT_TIMESTAMP
FROM "users"
ORDER BY lower(trim("email")), "deleted_at" IS NOT NULL, "password_changed_at" DESC NULLS LAST, "updated_at" DESC;

ALTER TABLE "users" ADD COLUMN "account_id" TEXT;
UPDATE "users" SET "account_id" = a."id" FROM "accounts" a WHERE a."email" = lower(trim("users"."email"));
ALTER TABLE "users" ALTER COLUMN "account_id" SET NOT NULL;
ALTER TABLE "users" DROP COLUMN "password_hash", DROP COLUMN "password_changed_at";

CREATE UNIQUE INDEX "users_organization_id_account_id_key" ON "users"("organization_id", "account_id");
CREATE INDEX "users_account_id_idx" ON "users"("account_id");
ALTER TABLE "users" ADD CONSTRAINT "users_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
