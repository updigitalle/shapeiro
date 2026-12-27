<div align="center">

<img src="apps/web/public/icon-192.png" width="96" alt="Logo do Shape On" />

# Shape On

**Gestão completa para academias, do check-in ao caixa.**

Aluno, recepção, professor e dono no mesmo sistema, cada um vendo só o que é seu.

<br />

<img src=".github/readme/inicio.webp" alt="Início do dono no Shape On: alunos ativos, recebido no mês, atrasos e frequência" width="100%" />

</div>

## O que é

O Shape On é um sistema por assinatura para academias, boxes e estúdios de musculação, CrossFit, luta, funcional e pilates. Uma única plataforma atende várias academias, e os dados de cada uma ficam isolados dos dados das outras.

| Quem usa | O que encontra |
| --- | --- |
| **Dono** | Alunos ativos, dinheiro do mês, atrasos, frequência e o que precisa de atenção hoje. |
| **Recepção** | Check-in, matrícula, venda de plano, mensalidades e fechamento do dia. |
| **Professor** | Fichas de treino, avaliações físicas, aulas e WOD. |
| **Aluno** | Treino do dia, evolução e QR de entrada, direto no navegador do celular. |
| **Administrador da plataforma** | Academias, contratos, módulos, cobranças e planos. |

## O que o sistema faz

- **Recepção:** cadastro, venda do plano num fluxo só, check-in por nome ou QR, congelamento, cancelamento e troca de plano.
- **Mensalidades e caixa:** cobranças geradas automaticamente, atrasos à vista e fechamento do dia com conferência da gaveta.
- **Treinos:** biblioteca com 324 exercícios, modelos prontos e a ficha de cada aluno no celular ou impressa.
- **Avaliação física:** anamnese, dobras ou bioimpedância, perímetros, fotos e manequim 3D com as medidas da pessoa.
- **Evolução:** metas, frequência, recordes, gráfico de carga e comparação entre avaliações.
- **Agenda de aulas:** grade da semana, vagas por turma, reservas e presença.
- **CrossFit:** WOD do dia, resultados, recordes, pódio e modo TV com cronômetro.
- **Catraca:** Control iD com rosto, digital, cartão ou QR do app, e outras marcas por relé de rede.
- **WhatsApp (opcional):** conversas ao lado da ficha do aluno, respostas prontas, funil de interessados e avisos automáticos.

> [!WARNING]
> **Catraca:** a ligação com a Control iD foi testada em simulador, ainda não em uma catraca física. Teste antes de confiar a entrada a ela e confirme com o instalador se ela destrava em caso de incêndio ou falta de energia.
>
> **WhatsApp:** a conexão por QR Code não é a API oficial da Meta. Disparo em massa pode bloquear o número.

## Painel admin

<p align="center"><img src=".github/readme/painel-admin.webp" alt="Painel admin do Shape On: receita, academias em dia, atrasos e uso dos módulos" width="100%" /></p>

É por aqui, em `/plataforma/login`, que se administra a plataforma:

- cadastrar academias e enviar o link de primeiro acesso ao dono;
- escolher plano, desconto, período de teste, validade do contrato e vencimento;
- liberar ou desligar os módulos de cada academia;
- acompanhar cobranças, atrasos, uso e limite de alunos;
- bloquear e desbloquear o acesso de uma academia.

As telas desta página usam dados inventados.

## Tecnologias

- **Interface:** Next.js 15, React 19, TypeScript, Tailwind CSS e three.js.
- **Servidor:** NestJS 11 e Prisma 6, com contratos em Zod compartilhados entre a API e as telas.
- **Banco:** PostgreSQL 17.
- **Publicação:** Docker Compose, com Caddy cuidando do HTTPS.

Os nomes internos do código, dos pacotes e das variáveis ainda usam `shapeiro`.

## Instalação

### Num servidor

Precisa de um servidor com Docker, pelo menos 2 GB de memória e 10 GB livres. Aponte o domínio para ele, abra as portas 80 e 443 e rode:

```bash
git clone https://github.com/updigitalle/shapeiro.git
cd shapeiro/deploy
cp .env.example .env && chmod 600 .env
nano .env
docker compose up -d --build
```

| Variável | O que pôr |
| --- | --- |
| `SHAPEIRO_URL` | O endereço que as pessoas digitam, por exemplo `https://app.exemplo.com.br`. |
| `SHAPEIRO_SITE` | O domínio sem `https://`. O certificado sai sozinho. |
| `POSTGRES_PASSWORD` | O resultado de `openssl rand -hex 24`. |
| `JWT_ACCESS_SECRET` | O resultado de `openssl rand -base64 48`. |
| `TZ` | Fuso horário (padrão `America/Sao_Paulo`). |

Depois crie a conta de quem administra a plataforma. A senha é pedida no terminal e não aparece na tela:

```bash
docker compose exec api /app/node_modules/.bin/tsx apps/api/prisma/create-platform-admin.ts voce@exemplo.com.br
```

Entre em `/plataforma/login` com essa conta e cadastre a primeira academia. Backup, catraca, WhatsApp e problemas comuns estão no [guia de instalação](INSTALAR.md).

### Atualizações

Faça o backup antes, sempre. As migrações do banco rodam sozinhas quando a API sobe.

```bash
./deploy/backup.sh
git pull
cd deploy && docker compose up -d --build
```

### Desenvolvimento

Precisa do Node.js 22 ou mais novo e de um PostgreSQL 17 com o banco e o usuário já criados.

```bash
npm ci
cp .env.example .env && chmod 600 .env   # troque os CHANGE_ME
node --env-file=.env ./node_modules/prisma/build/index.js generate --schema apps/api/prisma/schema.prisma
node --env-file=.env ./node_modules/prisma/build/index.js migrate deploy --schema apps/api/prisma/schema.prisma
node --env-file=.env --import tsx apps/api/prisma/seed.ts
npm run build:packages
npm run dev:api    # http://localhost:3001
npm run dev:web    # em outro terminal, http://localhost:3000
```

| Comando | Uso |
| --- | --- |
| `npm run build` | Gera os pacotes, a API e a interface de produção. |
| `npm run typecheck` | Verifica os tipos TypeScript. |
| `npm run lint` | Verifica o código da interface. |
| `npm test` | Testes de contratos, regras de negócio e interface. |
| `npm run test:e2e --workspace=@shapeiro/api` | Testes de integração. Use um banco só de teste. |

## Estrutura do projeto

```text
apps/api/             API, regras de negócio e integrações
apps/api/prisma/      Banco, migrações e catálogo de exercícios
apps/web/             Painel admin, painel da academia, app do aluno e modo TV
packages/contracts/   Contratos usados pela API e pelas telas
packages/ui/          Componentes visuais compartilhados
deploy/               Docker Compose, HTTPS, backup e restauração
```

## Dados e segurança

- A academia vem sempre do login, nunca do endereço da página. Testes automáticos tentam acessar dados de outra academia e precisam ser recusados.
- Cada perfil só recebe o que pode ver, e o que mexe com dinheiro ou acesso fica registrado.
- A API se recusa a subir com senha de exemplo.
- Avaliação física e foto do aluno são dados sensíveis pela LGPD. Use sempre HTTPS.
- Nunca envie para o repositório o `.env`, os backups ou a sessão do WhatsApp.

## Licenças e créditos

Este repositório contém código distribuído sob a licença MIT. O aviso de direitos autorais e os termos estão em [LICENSE](LICENSE) e devem ser mantidos nas cópias.

- **Exercícios:** [wger](https://wger.de), com autor e licença de cada um em [CREDITOS.md](apps/web/public/exercicios/CREDITOS.md).
- **Manequim 3D:** malha do [MakeHuman](https://github.com/makehumancommunity/makehuman) (CC0), obtida do [Anny](https://github.com/naver/anny) (Apache 2.0).
- **Mascote:** [Open Bot Avatar](https://github.com/DominikScholz/open-bot-avatar), de Dominik Scholz (MIT).
- **Fonte:** [Barlow](https://github.com/jpt/barlow) (SIL Open Font License 1.1).
