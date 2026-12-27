-- Planos por quantidade de alunos e os termos de cada contrato. As academias que já existem ficam sem plano,
-- com o preço, o vencimento e os módulos que já tinham.
CREATE TABLE "platform_plans" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "max_members" INTEGER,
    "price_cents" INTEGER,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "platform_plans_pkey" PRIMARY KEY ("id")
);

INSERT INTO "platform_plans" ("id", "name", "max_members", "price_cents", "position") VALUES
    ('essencial', 'Essencial', 100, 14900, 1),
    ('performance', 'Performance', 250, 24900, 2),
    ('elite', 'Elite', 500, 34900, 3),
    ('sob-medida', 'Sob medida', NULL, NULL, 4);

CREATE TYPE "PlatformDiscountType" AS ENUM ('PERCENT', 'AMOUNT');

ALTER TABLE "platform_subscriptions"
    ADD COLUMN "plan_id" TEXT,
    ADD COLUMN "base_price_cents" INTEGER,
    ADD COLUMN "member_limit" INTEGER,
    ADD COLUMN "whatsapp_cents" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "discount_type" "PlatformDiscountType",
    ADD COLUMN "discount_value" INTEGER,
    ADD COLUMN "contract_months" INTEGER,
    ADD COLUMN "contract_start" DATE,
    ADD COLUMN "trial_until" DATE;

CREATE INDEX "platform_subscriptions_plan_id_idx" ON "platform_subscriptions"("plan_id");
ALTER TABLE "platform_subscriptions" ADD CONSTRAINT "platform_subscriptions_plan_id_fkey"
    FOREIGN KEY ("plan_id") REFERENCES "platform_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
