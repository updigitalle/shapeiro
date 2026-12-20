# Plataforma única para várias academias

Status: aguardando aprovação.

## Intenção
Vender assinatura de um sistema de gestão: um endereço, uma instalação, várias academias, cada uma vendo só o que é dela.

## Objetivos
- Painel do vendedor para cadastrar e administrar academias.
- Dono entra, segue os primeiros passos e libera a equipe.
- Um login acessa várias academias, quando tiver direito.
- Cobrança da assinatura (vendedor → academia), separada da mensalidade (academia → aluno).

## Fora desta etapa
- Cadastro e compra feitos sozinhos pela academia no site.
- Pagamento online, tanto da assinatura quanto do aluno.
- Troca de nome e marca (etapa própria).

Não pode acontecer: uma academia ver ou alterar qualquer dado de outra.

## Caminhos considerados
| Caminho | Ganho | Custo |
| --- | --- | --- |
| Uma hospedagem por academia | isolamento total, quase nada a mudar | atualizar uma por uma |
| **Plataforma única (escolhido)** | atualiza uma vez, um servidor | exige painel e provas de isolamento |

Para o login em várias academias:
| Caminho | Ganho | Custo |
| --- | --- | --- |
| Manter uma senha por academia e juntar pelo e-mail | mudança pequena | a mesma pessoa pode ter senhas diferentes |
| **Uma conta (e-mail + senha) ligada a várias academias (escolhido)** | um login só, como pedido | migração de banco |

A escolha do segundo quadro é do construtor e pode ser revista.

## Como funciona

### Contas
- Nova tabela de contas: e-mail único e senha.
- O usuário atual vira o vínculo conta + academia, mantendo perfil e permissões por academia.
- Uma academia só: entra direto. Duas ou mais: cartões para escolher, e um seletor no topo para trocar sem sair.
- A troca emite uma sessão nova, presa à academia escolhida.
- O dono de uma academia não define nem vê a senha de ninguém: convida por link. Sem isso, ele poderia tomar a conta de quem também acessa outra academia.
- Convidar um e-mail que já existe só cria o vínculo, sem revelar que a conta existia.

### Painel do vendedor (`/plataforma`)
- Login próprio, separado das contas de academia.
- Lista de academias com situação (ativa, atrasada, bloqueada).
- Cadastro: nome da academia, responsável, e-mail, valor da assinatura, dia de vencimento.
- Ao salvar, gera um link de primeiro acesso, com validade e uso único. O dono cria a própria senha (proposta, no lugar de enviar senha pronta).
- Ações: reenviar link, bloquear, reativar.
- A tela pública "Primeiro acesso" deixa de criar academias.

### Primeiros passos
Lista no início do painel do dono, marcada conforme os dados existem: dados da academia, regras, planos e preços, equipe, primeiro aluno.

### Assinatura
- Cada vencimento gera uma cobrança. Nesta etapa o vendedor marca como paga à mão.
- Atraso: aviso ao dono. Após 7 dias, bloqueio (proposta; o prazo é configurável).
- Bloqueada: ninguém da academia entra, inclusive sessões já abertas, app do aluno e catraca. Os dados ficam guardados.
- A catraca bloqueada não pode prender ninguém dentro nem travar a saída.
- O pagamento automático entra depois, após comparar Stripe, SumUp e outros.

### Mensalidade dos alunos
Já existe (cobranças, vencidos, fechamento do dia). Só precisa ser conferida por academia.

## Provas exigidas
- Testes com duas academias: nenhuma rota, incluindo app do aluno, catraca, WhatsApp, arquivos e TV, devolve dado da outra.
- Login com uma e com várias academias; bloqueio e reativação.

## Riscos a verificar antes de construir
- Quantos números de WhatsApp um servidor aguenta ao mesmo tempo.
- Pontos do código que assumem uma única academia.
- Política de privacidade e contrato: o vendedor passa a guardar dados sensíveis de várias academias (LGPD).

## Ordem de construção
1. Contas e escolha de academia.
2. Painel do vendedor e link de primeiro acesso.
3. Assinatura e bloqueio.
4. Primeiros passos.
5. Testes de isolamento (acompanham cada etapa).

## A critério do construtor
Nomes de tabelas e rotas, layout das telas seguindo o visual atual.
