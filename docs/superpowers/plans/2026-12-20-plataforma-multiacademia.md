# Plataforma Multiacademia — Plano de Construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** uma instalação atende várias academias, administradas por um painel do vendedor, com login único e bloqueio por falta de pagamento.

**Architecture:** `Account` (e-mail + senha) passa a ser a identidade; `User` continua sendo o vínculo conta + academia com perfil e permissões. O vendedor tem autenticação própria (`/platform/*`), sem relação com as contas de academia. O bloqueio reaproveita `Organization.status = SUSPENDED`, que os guards já conferem.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL 17, Zod (`packages/contracts`), Next.js 15, Vitest + Supertest.

**Spec:** `docs/superpowers/specs/2026-12-20-plataforma-multiacademia-design.md`

## Global Constraints

- Uma academia nunca vê nem altera dado de outra.
- Dono de academia não define nem vê a senha de ninguém; convida por link de uso único.
- Convidar e-mail existente e e-mail novo tem a mesma resposta.
- Bloqueio após 7 dias de atraso (configurável); dados ficam guardados.
- Cobrança marcada como paga à mão; sem gateway, sem e-mail automático, sem troca de marca.
- Textos em pt-BR, em `apps/web/src/i18n`. Mudança de banco só por migração.
- Link de convite: validade de 72 h. Senha: 8 a 128 caracteres.

## Review Focus

1. Duas abas, academia trocada numa delas: a outra não pode gravar na academia nova (Tarefa 3).
2. Mesma pessoa com usuário suspenso numa academia e ativo noutra: entra só na ativa (Tarefa 2).
3. E-mail com maiúsculas ou espaços no cadastro e no login: é a mesma conta (Tarefa 1).
4. Link de convite usado duas vezes ou vencido: recusado, sem trocar a senha (Tarefa 4).
5. Bloqueio manual não pode ser desfeito por um pagamento marcado como pago (Tarefa 6).

## Testes que mudam de propósito

`onboarding.e2e-spec.ts` (a criação pública deixa de existir), os trechos de `management.e2e-spec.ts` que mandam `password` ao criar usuário e `test/helpers/phase0-test-harness.ts` (cria `Account` antes de `User`). Só mudam onde o desenho mudou o comportamento; nenhuma outra asserção é afrouxada.

## Estrutura de arquivos

| Caminho (em `apps/api/src/modules` salvo indicação) | Responsabilidade |
| --- | --- |
| `auth/` | login por conta, escolha e troca de academia |
| `invites/` (novo) | criar e aceitar links de senha |
| `platform/` (novo) | login do vendedor, academias, cobrança |
| `onboarding/` | vira só a função interna de criar academia |
| `apps/web/src/app/plataforma/` (novo) | painel do vendedor |
| `apps/web/src/app/convite/[token]/` (novo) | aceitar convite |

Comandos usados abaixo, na raiz: unidade `npm test`; integração `npm run test:e2e --workspace=@shapeiro/api -- <arquivo>`; tipos `npm run typecheck`.

---

### Task 0: Ambiente e linha de base

- [ ] Abrir o Docker Desktop (hoje o serviço está parado).
- [ ] Subir um PostgreSQL 17 só de teste: `docker run -d --name shapeiro-test-db -e POSTGRES_USER=shapeiro -e POSTGRES_PASSWORD=teste_local -e POSTGRES_DB=shapeiro_test -p 127.0.0.1:55432:5432 postgres:17`
- [ ] Com `DATABASE_URL=postgresql://shapeiro:teste_local@localhost:55432/shapeiro_test`: `npx prisma migrate deploy --schema apps/api/prisma/schema.prisma`, depois a suíte e2e inteira.
- [ ] Anotar o resultado neste arquivo. Já se sabe de duas falhas anteriores no Windows: separador de caminho em `exercises.spec.ts` e `pacote-catraca --confere` (quebra de linha).

**Linha de base (antes de qualquer mudança):** e2e 148/149; falha `onboarding.e2e-spec.ts` BR-01-02 (duas criações simultâneas). Unidade: falha só o separador de caminho em `exercises.spec.ts`.

- [ ] Criar o ramo `plataforma-multiacademia`; primeiro commit com a remoção do pedágio e os documentos.

### Task 1: Contas separadas dos usuários

**Files:** Modify `apps/api/prisma/schema.prisma`, `prisma/seed.ts`, `prisma/reset-password.ts`, `auth/auth.service.ts` (login e `changeOwnPassword`), `common/guards/jwt-auth.guard.ts`, `users/users.service.ts`, `onboarding/onboarding.service.ts`, `test/helpers/phase0-test-harness.ts`. Create `prisma/migrations/<data>_accounts/migration.sql`. Test `test/accounts.e2e-spec.ts`.

**Interfaces — Produces:**
- `Account { id, email @unique, passwordHash String?, passwordChangedAt DateTime?, createdAt, updatedAt }`
- `User.accountId String` (obrigatório), `@@unique([organizationId, accountId])`; saem `User.passwordHash` e `User.passwordChangedAt`; `User.email` fica como cópia de `Account.email`.

- [ ] Teste: `it('mesmo e-mail em duas academias é uma conta só')` → após criar as duas, `prisma.account.count({ where: { email } })` é `1`; `it('normaliza e-mail')` → login com `"  Dono@A.com "` responde 200.
- [ ] Rodar e ver falhar.
- [ ] Alterar o schema e escrever a migração: cria `accounts` a partir de `lower(trim(users.email))`, preenche `account_id`, depois remove as colunas. Com e-mail repetido, vale a senha alterada mais recentemente.
- [ ] Ajustar os arquivos listados; o guard passa a comparar `iat` com `account.passwordChangedAt`. Trocar a própria senha revoga as sessões em todas as academias.
- [ ] `test:e2e` completo igual à linha de base; `typecheck` limpo; commit.

### Task 2: Login com várias academias

**Files:** Modify `packages/contracts/src/auth.ts`, `auth/auth.service.ts`, `auth/auth.controller.ts`, `auth/token.service.ts`. Test `test/multi-academy.e2e-spec.ts`.

**Interfaces — Produces:**
- `LoginResponse = { tokens, user } | { choose: true, selectionToken: string, organizations: { id, name }[] }`
- `POST /auth/select { selectionToken, organizationId }` → `{ tokens, user }`; token com segredo derivado `org-select`, validade 5 min.
- `GET /auth/organizations` → `{ items: { id, name, current: boolean }[] }`
- `POST /auth/switch { organizationId }` → `{ tokens, user }`; revoga a sessão atual.

- [ ] Testes:
  - uma academia → 200 com `user`;
  - duas → `choose: true`, `organizations.length === 2`, sem cookie de sessão;
  - `select` de academia alheia → 403; token vencido → 401;
  - suspenso em A, ativo em B → entra direto em B;
  - `switch` → o token antigo passa a dar 401;
  - senha certa e todas as academias bloqueadas → 403 `ORGANIZATION_SUSPENDED`; senha errada → 401 `INVALID_CREDENTIALS`.
- [ ] Ver falhar, implementar, ver passar. `select` e `switch` com o mesmo limite de tentativas do login.
- [ ] Commit.

### Task 3: Cartões e seletor na tela

**Files:** Modify `apps/web/src/lib/api.ts`, `lib/api-client.ts`, `components/login-form.tsx`, `components/session-provider.tsx`, `components/admin-shell.tsx`, `i18n/pt-BR.ts`. Create `components/auth/academy-picker.tsx`. Test `lib/api-client.spec.ts`.

**Interfaces — Consumes:** rotas da Tarefa 2.

- [ ] Teste: `it('não repete o pedido se o refresh voltar de outra academia')` → POST recebe 401, refresh devolve `user.organization.id` diferente; o `fetch` do POST acontece uma vez só e a página recarrega.
- [ ] Implementar a trava no `api-client`, os cartões após o login e o seletor no topo (só com 2+ academias). Trocar recarrega em `/admin`.
- [ ] Abrir no navegador com uma conta em duas academias: escolher, trocar, conferir duas abas. Commit.

### Task 4: Convite por link no lugar de senha

**Files:** Create `invites/invites.{module,service,controller}.ts`, migração `account_invites`, `apps/web/src/app/convite/[token]/page.tsx`. Modify `packages/contracts/src/users.ts`, `users/users.service.ts`, `apps/web/src/components/users-view.tsx`. Test `test/invites.e2e-spec.ts`.

**Interfaces — Produces:**
- `AccountInvite { id, tokenHash @unique, accountId, organizationId, expiresAt, usedAt }`
- `InvitesService.create(accountId: string, organizationId: string): Promise<{ path: string; expiresAt: Date }>` (`path = /convite/<token>`)
- `GET /invites/:token` → `{ organizationName, email, needsNewPassword: boolean }`
- `POST /invites/:token/accept { password }`

Comportamento: `POST /users` perde `password`, cria o vínculo `INVITED` e devolve `invite`. Conta sem senha define uma; conta com senha precisa informar a atual. Aceitar põe o vínculo em `ACTIVE`. `PATCH /users/:id` deixa de aceitar `password` e `email`.

- [ ] Testes: resposta de `POST /users` com as mesmas chaves para e-mail novo e existente; usado duas vezes → 410; vencido → 410 e senha inalterada; conta existente com senha errada → 401; `PATCH` com `password` → 400.
- [ ] Ver falhar, implementar, ver passar. Na tela de equipe, mostrar o link com botão de copiar e "gerar novo link".
- [ ] Commit.

### Task 5: Vendedor e cadastro de academias (API)

**Files:** Create `platform/platform.{module,service,controller,guard}.ts`, `platform/platform-auth.{service,controller}.ts`, `prisma/create-platform-admin.ts`, `packages/contracts/src/platform.ts`, migração `platform`. Modify `onboarding/*`, `apps/web/src/app/primeiro-acesso/` e `components/login-form.tsx` (remover o desvio). Test `test/platform.e2e-spec.ts`.

**Interfaces — Consumes:** `InvitesService.create`. **Produces:**
- `PlatformAdmin`, `PlatformSession`; `PlatformSubscription { organizationId @unique, priceCents Int, dueDay Int, graceDays Int @default(7), manualBlock Boolean @default(false) }`
- `OnboardingService.createAcademy({ name, ownerName, ownerEmail }): Promise<{ organizationId, accountId }>`
- `POST /platform/auth/{login,refresh,logout}`; `GET|POST /platform/academies`; `POST /platform/academies/:id/{invite,block,unblock}`; `POST /platform/accounts/reset-link { email }`
- `dueDay`: 1 a 28. `priceCents`: inteiro ≥ 0.

Token do vendedor: segredo derivado `platform-access`, audiência própria, cookie próprio, refresh protegido por `CsrfOriginGuard`.

- [ ] Testes: token de dono em `/platform/academies` → 401; token do vendedor em `/members` → 401; criar academia devolve link que funciona e o dono entra; `POST /onboarding` → 404; `block` derruba sessão aberta da equipe e do app do aluno (401) e a catraca (`/turnstile-bridge/entry` → 401); `unblock` restaura; link de redefinição revoga as sessões da conta.
- [ ] Ver falhar, implementar, ver passar. O script pede a senha sem mostrar na tela.
- [ ] Commit.

### Task 6: Cobrança e bloqueio

**Files:** Create `platform/billing.service.ts`, `platform/billing-rules.ts`, `platform/billing-rules.spec.ts`, migração `platform_invoices`.

**Interfaces — Produces:**
- `PlatformInvoice { id, organizationId, dueDate, amountCents, paidAt }`, único por `(organizationId, dueDate)`
- `standing(invoices, graceDays, today): 'ACTIVE' | 'OVERDUE' | 'BLOCKED'`
- `BillingService.run(now = new Date())` (de hora em hora, pelo padrão `setInterval` já usado)
- `POST /platform/invoices/:id/pay`; `GET /platform/academies` inclui `standing`; `GET /home/billing-notice` para o dono.

- [ ] Testes de `standing`: vence hoje → `ACTIVE`; 7 dias de atraso → `OVERDUE`; 8 → `BLOCKED`. De `run`: chamar duas vezes não duplica cobrança; paga a vencida → reativa; com `manualBlock` → continua `SUSPENDED`. Datas no fuso da academia (`business-time.ts`).
- [ ] Ver falhar, implementar, ver passar. Commit.

### Task 7: Painel do vendedor (tela)

**Files:** Create `apps/web/src/app/plataforma/{login,academias,academias/[id]}/page.tsx`, `lib/api-platform.ts`, `components/platform/`. Modify `i18n/pt-BR.ts`.

**Interfaces — Consumes:** rotas das Tarefas 5 e 6. Visual com os componentes de `@shapeiro/ui`.

- [ ] Lista com situação; formulário (academia, responsável, e-mail, valor, vencimento); detalhe com cobranças, marcar paga, bloquear, reativar, copiar link; redefinir senha por e-mail.
- [ ] Aviso de atraso no início do dono.
- [ ] No navegador: cadastrar, abrir o link, entrar, bloquear, ver o acesso cair. `typecheck` e `build`. Commit.

### Task 8: Primeiros passos

**Files:** Modify `home/home.service.ts`, `home/home.controller.ts`, componentes em `components/home/`. Test `test/setup.e2e-spec.ts`.

**Interfaces — Produces:** `GET /home/setup` → `{ academyData, rules, plans, team, firstMember }`, todos `boolean`, visível só ao dono.

- [ ] Critérios: documento ou telefone preenchido; alguma regra salva; ≥ 1 plano; ≥ 2 usuários; ≥ 1 aluno.
- [ ] Teste: academia nova → tudo `false`; após criar um plano → `plans: true`. Implementar, mostrar a lista até completar, commit.

### Task 9: Provas de isolamento

**Files:** Create `test/isolation.e2e-spec.ts`. Corrigir o que o teste apontar.

- [ ] Com duas academias povoadas, percorrer toda rota com `:id` usando o id da outra → 403 ou 404; toda listagem não contém id alheio. Incluir app do aluno, catraca, WhatsApp, arquivos e TV.
- [ ] O teste lê as rotas registradas no Nest e falha se aparecer uma rota com `:id` fora da tabela.
- [ ] Medir memória do servidor com WhatsApp conectado e anotar (risco do desenho). Sem número real para testar, registrar como não verificado.
- [ ] Suíte completa, `typecheck`, `build`. Commit.

## Fica para depois

Pagamento automático, e-mail de convite, troca de marca, contrato e política de privacidade (LGPD), hospedagem de produção.
