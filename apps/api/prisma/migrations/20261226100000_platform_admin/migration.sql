-- Painel admin: anotação interna do vendedor e a data em que o plano atual passa a cobrar.
ALTER TABLE "organizations" ADD COLUMN "platform_notes" TEXT;
ALTER TABLE "platform_subscriptions" ADD COLUMN "billing_from" DATE;
