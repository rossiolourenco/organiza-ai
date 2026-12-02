/**
 * Revisão em memória das escritas financeiras (F1-T09-mobile).
 *
 * O lançamento rápido cria em uma aba e a lista/resumo vivem em outras: para refletirem a criação quando o
 * usuário voltar, as telas recarregam ao ganhar foco **somente** quando a revisão mudou. Não há cache de dado
 * financeiro nem storage: é um contador de processo, e a lista continua sendo lida do servidor.
 */

let revisao = 0;

/** Marca que houve uma escrita financeira concluída (a próxima tela a ganhar foco revalida). */
export function marcarFinancasAlteradas(): void {
  revisao += 1;
}

/** Revisão atual; as telas comparam com a última que viram no foco. */
export function revisaoDasFinancas(): number {
  return revisao;
}
