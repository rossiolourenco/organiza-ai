import {
  categoriaPadraoLancamentoRapido, consumirSolicitacaoFormularioCompleto,
  contaPadraoLancamentoRapido, iniciarMemoriaLancamentoRapido, lembrarPadroesLancamentoRapido,
  limparMemoriaLancamentoRapido, solicitarFormularioCompleto,
} from '../src/domain/financas/lancamento-rapido';
import { marcarFinancasAlteradas, revisaoDasFinancas } from '../src/domain/financas/revalidacao';
import { CategoriaFinanceira, ContaFinanceira } from '../src/types/financas';

function conta(campos: Partial<ContaFinanceira> = {}): ContaFinanceira {
  return {
    id: 12,
    nome: 'Conta corrente',
    tipo: 'CORRENTE',
    saldoInicialCentavos: 100000,
    dataSaldoInicial: '2026-01-01',
    moeda: 'BRL',
    cor: null,
    icone: null,
    arquivada: false,
    arquivadoEm: null,
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

function categoria(campos: Partial<CategoriaFinanceira> = {}): CategoriaFinanceira {
  return {
    id: 34,
    nome: 'Restaurante',
    natureza: 'DESPESA',
    categoriaPaiId: 2,
    cor: null,
    icone: null,
    arquivada: false,
    arquivadoEm: null,
    versao: 0,
    criadoEm: '2026-11-29T15:04:05.123456Z',
    atualizadoEm: '2026-11-29T15:04:05.123456Z',
    ...campos,
  };
}

const corrente = conta({ id: 12 });
const carteira = conta({ id: 13, nome: 'Carteira' });
const contaAntiga = conta({ id: 14, nome: 'Conta antiga', arquivada: true,
  arquivadoEm: '2026-12-01T10:00:00Z' });

const restaurante = categoria({ id: 34, nome: 'Restaurante' });
const alimentacao = categoria({ id: 2, nome: 'Alimentação', categoriaPaiId: null });
const salario = categoria({ id: 36, nome: 'Salário', natureza: 'RECEITA', categoriaPaiId: null });
const categoriaAntiga = categoria({ id: 35, nome: 'Mercado antigo', arquivada: true,
  arquivadoEm: '2026-12-01T10:00:00Z' });

beforeEach(() => {
  limparMemoriaLancamentoRapido();
});

describe('memória do lançamento rápido', () => {
  it('começa vazia e só lembra ids válidos de uma criação bem-sucedida', () => {
    iniciarMemoriaLancamentoRapido(1);
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBeNull();
    expect(categoriaPadraoLancamentoRapido([alimentacao, restaurante], 'DESPESA')).toBeNull();

    lembrarPadroesLancamentoRapido(12, 'DESPESA', 34);
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBe(12);
    expect(categoriaPadraoLancamentoRapido([alimentacao, restaurante], 'DESPESA')).toBe(34);
    expect(categoriaPadraoLancamentoRapido([alimentacao, restaurante], 'RECEITA')).toBeNull();

    // Id fora do contrato não apaga o padrão anterior nem vira padrão.
    lembrarPadroesLancamentoRapido(0, 'DESPESA', -1);
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBe(12);
    expect(categoriaPadraoLancamentoRapido([alimentacao, restaurante], 'DESPESA')).toBe(34);
  });

  it('descarta padrão arquivado ou de outra natureza em vez de enviar um valor recusado', () => {
    iniciarMemoriaLancamentoRapido(1);
    lembrarPadroesLancamentoRapido(14, 'DESPESA', 35);
    // Duas contas ativas: a lembrada arquivada não vira "única conta ativa".
    expect(contaPadraoLancamentoRapido([corrente, carteira, contaAntiga])).toBeNull();
    expect(categoriaPadraoLancamentoRapido([alimentacao, categoriaAntiga], 'DESPESA')).toBeNull();
  });

  it('usa a única conta ativa como fallback e ignora a arquivada', () => {
    iniciarMemoriaLancamentoRapido(1);
    expect(contaPadraoLancamentoRapido([corrente, contaAntiga])).toBe(12);
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBeNull();
    expect(contaPadraoLancamentoRapido([])).toBeNull();
  });

  it('não mistura padrões de usuários diferentes e limpa no 401', () => {    iniciarMemoriaLancamentoRapido(1);
    lembrarPadroesLancamentoRapido(12, 'DESPESA', 34);
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBe(12);

    iniciarMemoriaLancamentoRapido(2);
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBeNull();
    expect(categoriaPadraoLancamentoRapido([alimentacao, restaurante], 'DESPESA')).toBeNull();

    iniciarMemoriaLancamentoRapido(1);
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBeNull();

    iniciarMemoriaLancamentoRapido(1);
    lembrarPadroesLancamentoRapido(13, 'RECEITA', 36);
    expect(categoriaPadraoLancamentoRapido([salario], 'RECEITA')).toBe(36);
    limparMemoriaLancamentoRapido();
    expect(contaPadraoLancamentoRapido([corrente, carteira])).toBeNull();
    expect(categoriaPadraoLancamentoRapido([salario], 'RECEITA')).toBeNull();
  });
  it('registra e consome uma vez o pedido de formulário completo, sem dado financeiro e por usuário', () => {
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(false);
    solicitarFormularioCompleto(1);
    // Outro usuário nunca recebe o pedido do anterior, e o pedido é descartado ao ser consumido.
    expect(consumirSolicitacaoFormularioCompleto(2)).toBe(false);
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(false);

    solicitarFormularioCompleto(1);
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(true);
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(false);

    solicitarFormularioCompleto(1);
    iniciarMemoriaLancamentoRapido(2);
    expect(consumirSolicitacaoFormularioCompleto(2)).toBe(false);

    solicitarFormularioCompleto(1);
    limparMemoriaLancamentoRapido();
    expect(consumirSolicitacaoFormularioCompleto(1)).toBe(false);
  });
});

describe('revisão das escritas financeiras', () => {
  it('incrementa a cada escrita e permite à tela comparar o que já viu', () => {
    const antes = revisaoDasFinancas();
    marcarFinancasAlteradas();
    expect(revisaoDasFinancas()).toBe(antes + 1);
    marcarFinancasAlteradas();
    expect(revisaoDasFinancas()).toBe(antes + 2);
  });
});
