---
description: "Implementa uma sub-tarefa a partir da spec aprovada: plano (aprovado se for tarefa de risco), testes e gate. Uso: /feature F1-T04-mobile"
agent: build
---

Implementar: $ARGUMENTS

Branch atual:
!`git branch --show-current`

1. Se a branch for `main`, pare e peça para eu criar `feature/$ARGUMENTS`.
2. Leia `docs/PROGRESS.md`, `STACK.md` e a spec aprovada em `../organiza-ai-web/docs/specs/` correspondente ao ID (sem o sufixo de camada). Sem spec com status "Aprovada", pare. Confirme que a sub-tarefa `-api` está concluída e use o contrato da seção 8 da spec.
3. Carregue as skills: `ds-code-nodejs` + `ds-frontend` + `organiza-financas-mobile`, `ds-financial` + `organiza-financas-dominio` (formatação), `ds-security`, `ds-testing`.
4. Apresente o plano: entendimento, dúvidas, arquivos a criar/alterar, testes por RN, riscos, fora de escopo, impacto no módulo Tarefas (deve ser nenhum). Classifique a tarefa pela seção "Quando o plano precisa da sua aprovação" do `AGENTS.md` e diga a classificação e o motivo:
   - **Risco** → espere minha aprovação antes de editar.
   - **Sem risco** → mostre o resumo do plano e siga para a implementação.
   - Na dúvida, trate como risco.
5. Implemente um passo por vez; depois de cada passo rode os testes da camada afetada. Nenhuma dependência nova sem aprovação. Atualize o status no roadmap para 🟨.
6. Testes: caminho feliz, bordas, estados carregando/vazio/erro, leitura de Problem Details, envio único com Idempotency-Key.
7. Rode o gate: `npm run verify` (typecheck, lint, testes, doctor). Mostre a saída real.
8. Atualize `docs/PROGRESS.md`; liste pendências e riscos. Recomende `/testar` e `/review`. Sem commit nem push.
