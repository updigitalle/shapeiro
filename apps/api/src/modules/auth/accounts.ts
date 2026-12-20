import type { Prisma } from '@prisma/client';

/** Conta do e-mail, criada se faltar. Uma conta existente nunca tem a senha trocada por aqui. */
export function findOrCreateAccount(tx: Prisma.TransactionClient, email: string, passwordHash: string | null) {
  const normalized = email.trim().toLowerCase();
  return tx.account.upsert({
    where: { email: normalized },
    update: {},
    create: { email: normalized, passwordHash },
    select: { id: true },
  });
}
