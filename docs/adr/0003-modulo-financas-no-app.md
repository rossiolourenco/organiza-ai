# ADR 0003: Módulo Finanças no app (seletor de módulo e regras do cliente)

- **Status:** Aceito
- **Data:** 2026-11-24
- **Decisores:** dono do produto

## Contexto

O Organiza Aí passa a ter dois módulos com uma conta (ADR-0002 e ADR-0011 do `organiza-ai-web`). O app tem 5 abas de Tarefas que não podem mudar.

## Decisão

- `src/state/ModuloProvider.tsx` guarda o módulo ativo (último usado salvo em AsyncStorage) e consulta `GET /api/modulos`; sem Finanças habilitado, o seletor não aparece.
- Seletor "Tarefas | Finanças" no cabeçalho do Início de cada módulo.
- Finanças em `app/(main)/financas/` com `_layout.tsx` de abas próprio: **Resumo, Lançamentos, + (lançamento rápido), Planejar, Perfil**. Perfil reaproveita a tela existente.
- Telas e componentes em `src/features/financas/`; chamadas à API em `src/services/financas.ts` (mesmo `api.ts`/`config.ts`); formatação e conversão de valores em `src/domain/financas/`.
- O app **não calcula** saldos, faturas ou parcelas: exibe o que a API devolve. Criações enviam `Idempotency-Key`. Erros são lidos do Problem Details.
- Dados financeiros ficam só em memória/estado (sem cache em AsyncStorage) até decisão em ADR sobre modo offline.

## Alternativas consideradas

| Alternativa | Prós | Contras | Motivo do descarte |
|---|---|---|---|
| Aba extra "Finanças" | Simples | Não escala | Decisão do produto (seletor) |
| Cálculos também no app | Resposta offline | Duas implementações de regras de dinheiro divergindo | Cálculo só no backend |

## Consequências

- Positivas: Tarefas intacto; regras de dinheiro num só lugar.
- Negativas / débito técnico assumido: Finanças exige conexão.
- O que fica mais difícil de mudar depois desta decisão? Estrutura de rotas do Expo Router.

## Regras para o agente de IA

- Não alterar `app/(main)/(tabs)/` nem as telas de Tarefas ao implementar Finanças, exceto para inserir o seletor de módulo.
- Ler a documentação do Expo SDK 54 antes de mexer em rotas (exigência do `AGENTS.md`).

## Referências

- `../organiza-ai-web/docs/financas/ARQUITETURA.md` §5
