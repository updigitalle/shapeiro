/**
 * Cria (ou troca a senha de) quem entra no painel do vendedor.
 *
 *   Docker:     docker compose exec api /app/node_modules/.bin/tsx apps/api/prisma/create-platform-admin.ts voce@dominio.com
 *   Sem Docker: node --env-file=.env --import tsx apps/api/prisma/create-platform-admin.ts voce@dominio.com
 *
 * A senha é pedida no terminal (não aparece na tela nem no histórico).
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createInterface } from 'node:readline';

/** Uma leitura só para as duas perguntas: com a entrada vinda de um pipe, a primeira não engole a segunda. */
function createPrompt(): { ask: (question: string) => Promise<string>; close: () => void } {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
  const muted = rl as unknown as { _writeToOutput: (text: string) => void; output: NodeJS.WriteStream };
  muted._writeToOutput = (text: string) => { if (text.includes('\n')) muted.output.write('\n'); };
  const lines: string[] = [];
  const waiting: Array<{ resolve: (line: string) => void; reject: (error: Error) => void }> = [];
  let ended = false;
  rl.on('line', (line) => { const next = waiting.shift(); if (next) next.resolve(line); else lines.push(line); });
  rl.on('close', () => { ended = true; for (const next of waiting.splice(0)) next.reject(new Error('a entrada terminou antes da senha.')); });
  return {
    ask(question: string) {
      process.stdout.write(question);
      const ready = lines.shift();
      if (ready !== undefined) { process.stdout.write('\n'); return Promise.resolve(ready); }
      if (ended) return Promise.reject(new Error('a entrada terminou antes da senha.'));
      return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
    },
    close: () => rl.close(),
  };
}

async function main(): Promise<void> {
  const email = (process.argv[2] ?? '').trim().toLowerCase();
  if (!email.includes('@')) {
    console.error('Uso: tsx prisma/create-platform-admin.ts voce@dominio.com');
    process.exit(2);
  }
  const input = createPrompt();
  const password = await input.ask('Senha (mínimo 12): ');
  const repeated = await input.ask('Repita a senha: ');
  input.close();
  if (password.length < 12 || password !== repeated) {
    console.error(password !== repeated ? 'As senhas não são iguais.' : 'A senha precisa de pelo menos 12 caracteres.');
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const passwordHash = await bcrypt.hash(password, Number(process.env.BCRYPT_SALT_ROUNDS) || 12);
    const admin = await prisma.platformAdmin.upsert({ where: { email }, update: { passwordHash }, create: { email, passwordHash } });
    await prisma.platformSession.updateMany({ where: { adminId: admin.id, revokedAt: null }, data: { revokedAt: new Date() } });
    console.log('Pronto. Entre em /plataforma com este e-mail.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
