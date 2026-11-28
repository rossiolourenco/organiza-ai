# STACK.md — Organiza Aí Mobile

- **Projeto:** Organiza Aí Mobile 3.3 RC
- **Data da decisão:** 2026-11-20
- **Responsável:** decisão do usuário no prompt 3.2 (projeto existente)
- **Situação:** projeto em desenvolvimento; stack detectada e preservada. Release Candidate 3.3
  (`3.3.0-rc.1`) preparado; publicação em loja pendente de build assinado.

## Stack

| Camada | Escolha | Justificativa |
|---|---|---|
| Mobile | React Native 0.81.5 + Expo SDK 54 | app existente iOS/Android |
| Navegação | Expo Router (tabs + stack) | estrutura atual |
| Linguagem | TypeScript 5.9 (`strict: true`) | código existente |
| Backend | API REST Java/Spring Boot compartilhada | mesma API do Web |
| Banco | PostgreSQL via API; nenhum banco local no app | dados no servidor |
| Sessão | Expo SecureStore (nativo); memória na prévia Web | segurança de credencial |
| API | `https://organizaai.evox.net.br/api` por padrão | produção |
| Testes | Jest + Testing Library; ESLint; typecheck; Expo Doctor | suíte existente |
| Distribuição | Expo/EAS; build assinado pendente de credenciais Apple/Google | pendência de release |
| Módulos | **Tarefas** e **Finanças** (4.0) com seletor de módulo; Finanças visível só se `GET /api/modulos` habilitar | ADR-0002/0011 (organiza-ai-web), ADR-0003 (este repo) |
| Framework de padrões | dev-standards **v2.0.0**, submódulo Git em `dev-standards/` | ADR-0002 (este repo) |

## Convenções do projeto

| Item | Decisão |
|---|---|
| Fonte da verdade do produto | Specs, regras e contratos em `../organiza-ai-web/docs/` (`specs/`, `financas/`) |
| Dinheiro | Recebido como `valorCentavos` + `moeda`; formatado com `Intl.NumberFormat('pt-BR')`; entrada convertida para centavos; **sem cálculo autoritativo no app** |
| Erros | Ler Problem Details (`code`, `errors`, `message`) da API |
| Idempotência | Criações financeiras enviam `Idempotency-Key` gerada por envio de formulário |
| Dados financeiros locais | Só em memória/estado; nada em AsyncStorage sem ADR (o módulo ativo pode ficar salvo) |
| Idioma | Código em português sem acento, como o resto do app (ADR-0004 do organiza-ai-web) |
| Testes | Jest + Testing Library; toda tela nova com estados carregando/vazio/erro |

## Alternativas consideradas

Não aplicável: o projeto já existe. Não foi introduzida uma segunda abordagem mobile nem troca de
navegador/estado.

## Confirmação

- [x] Stack existente apresentada e confirmada pelo usuário
- [x] Nenhuma migração de tecnologia nesta intervenção

## Observações

- A API é centralizada em `src/services/config.ts`; o campo de IP não deve voltar.
- Preferências de foco, metas e tema são locais por aparelho.
- Hábitos, tarefas, categorias e revisão dependem do backend.
- Não há modo offline completo.
- Não publicar em loja sem build assinado e autorização.
- Versão centralizada em `VERSION`; o gate valida `package.json` e `app.json`.
- Artefato de homologação em `dist-release/` (fora do Git) via `scripts/build-release.sh`.
- Dependências com advisories de DoS (deep link/build) exigem upgrade do Expo SDK — P0 do 3.4.
- 3.3.1: revalidação ao retomar o app (`RevalidateOnActive`, throttle de 10 s) sem alterar telas.
- Teste em aparelho físico e build assinado continuam pendentes.

## Referências

- `dev-standards/AI-GUIDELINES.md`
- `docs/DEV-STANDARDS-SCOPE.md` (antigo `dev-standards/PROJECT-SCOPE.md`)
- `../organiza-ai-web/docs/financas/` e `../organiza-ai-web/docs/specs/`
- `docs/DEV-STANDARDS-COMPLIANCE.md`
