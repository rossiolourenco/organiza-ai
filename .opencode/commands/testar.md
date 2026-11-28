---
description: Delega ao subagente testador a ampliação de testes. Uso /testar <ID-parte>
agent: testador
subagent: true
---

Alvo: **$ARGUMENTS**

Analise o código alterado (`git diff`) e a spec em `../organiza-ai-web/docs/specs/`. Amplie os testes com foco em:
- cada critério de aceite desta sub-tarefa;
- regras RN-xxx (ID no nome do teste);
- limites de valores e datas;
- estados carregando/vazio/erro, Problem Details, envio único com `Idempotency-Key`;
- formatação pt-BR e conversão de entrada para centavos.

Rode os testes e reporte cenários, resultados e bugs (sem corrigir código de produção). Gate: `npm run verify` (typecheck, lint, testes, doctor).
