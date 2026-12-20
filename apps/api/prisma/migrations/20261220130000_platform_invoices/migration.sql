-- Cobranças da assinatura das academias.
CREATE TABLE "platform_invoices" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "due_date" DATE NOT NULL,
  "amount_cents" INTEGER NOT NULL,
  "paid_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_invoices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "platform_invoices_organization_id_due_date_key" ON "platform_invoices"("organization_id", "due_date");
ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
