import { dataHojeApi } from '../src/domain/financas/data';
import {
  corContaValida, iconeContaValido, nomeContaValido, tipoContaValido,
} from '../src/domain/financas/contas';
import { chaveIdempotencia, FonteAleatoria } from '../src/domain/financas/idempotencia';
import { traduzirErroDeTransporte } from '../src/domain/financas/problema-api';

describe('dataHojeApi', () => {
  it('monta AAAA-MM-DD com o calendário local e zeros à esquerda', () => {
    expect(dataHojeApi(new Date(2026, 0, 1, 23, 59))).toBe('2026-01-01');
    expect(dataHojeApi(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
    expect(dataHojeApi(new Date(2024, 1, 29, 12))).toBe('2024-02-29');
  });

  it('não desloca o dia perto da meia-noite (sem UTC)', () => {
    expect(dataHojeApi(new Date(2026, 10, 1, 0, 0, 0))).toBe('2026-11-01');
    expect(dataHojeApi(new Date(2026, 10, 1, 23, 59, 59))).toBe('2026-11-01');
  });
});

describe('validações de conta (espelho da borda)', () => {
  it('aceita nomes reais em pt-BR e recusa vazio/invisível/HTML', () => {
    for (const nome of ['Conta corrente', 'Poupança', 'Carteira & cia', "D'Ávila", 'Nubank 2']) {
      expect(nomeContaValido(nome)).toBe(true);
    }
    for (const nome of ['', '   ', '\u00A0', '<conta>', 'conta\u0007', 'conta\u202E', '🚀']) {
      expect(nomeContaValido(nome)).toBe(false);
    }
    expect(nomeContaValido('a'.repeat(80))).toBe(true);
    expect(nomeContaValido('a'.repeat(81))).toBe(false);
    expect(nomeContaValido(null)).toBe(false);
    expect(nomeContaValido(undefined)).toBe(false);
  });

  it('aceita cor opcional apenas como #RRGGBB', () => {
    expect(corContaValida(null)).toBe(true);
    expect(corContaValida(undefined)).toBe(true);
    expect(corContaValida('#2F6FED')).toBe(true);
    expect(corContaValida('#2f6fed')).toBe(true);
    for (const cor of ['', 'red', '#12345', '#GGGGGG', '#2F6FED00']) expect(corContaValida(cor)).toBe(false);
  });

  it('aceita ícone opcional como slug de 1 a 40', () => {
    expect(iconeContaValido(null)).toBe(true);
    expect(iconeContaValido('')).toBe(true);
    expect(iconeContaValido('bank')).toBe(true);
    expect(iconeContaValido('piggy-bank')).toBe(true);
    expect(iconeContaValido('a'.repeat(40))).toBe(true);
    for (const icone of ['Bank', 'piggy_bank', 'bank ', 'a'.repeat(41)]) expect(iconeContaValido(icone)).toBe(false);
  });

  it('aceita somente os cinco tipos do contrato', () => {
    for (const tipo of ['CORRENTE', 'POUPANCA', 'CARTEIRA', 'INVESTIMENTO', 'OUTRA']) {
      expect(tipoContaValido(tipo)).toBe(true);
    }
    for (const tipo of ['corrente', 'BANCO', '', null, 1]) expect(tipoContaValido(tipo)).toBe(false);
  });
});

describe('chaveIdempotencia', () => {
  it('usa randomUUID quando disponível', () => {
    expect(chaveIdempotencia({ randomUUID: () => 'chave-fixa' })).toBe('chave-fixa');
  });

  it('cai em getRandomValues (32 hex) quando não há randomUUID', () => {
    const fonte: FonteAleatoria = {
      getRandomValues: destino => destino.fill(0xab),
    };
    expect(chaveIdempotencia(fonte)).toBe('ab'.repeat(16));
  });

  it('ignora fonte que lança e usa o último recurso documentado', () => {
    const chave = chaveIdempotencia({
      randomUUID: () => { throw new Error('sem crypto'); },
      getRandomValues: () => { throw new Error('sem crypto'); },
    });
    expect(chave).toMatch(/^idem-[a-z0-9]+-[a-z0-9]+-[a-z0-9]+$/);
    expect(chaveIdempotencia({})).not.toBe(chave);
  });
});

describe('traduzirErroDeTransporte', () => {
  it('usa a mensagem do servidor e os campos do ApiError', () => {
    const problema = traduzirErroDeTransporte({
      status: 400,
      message: 'Confira os campos.',
      code: 'VALIDACAO',
      campos: { nome: 'Nome inválido.', saldoInicialCentavos: 'Informe o saldo.' },
    });
    expect(problema.mensagem).toBe('Confira os campos.');
    expect(problema.campos.nome).toBe('Nome inválido.');
    expect(problema.campos.saldoInicialCentavos).toBe('Informe o saldo.');
  });

  it('prefere o texto do código conhecido', () => {
    expect(traduzirErroDeTransporte({ status: 400, code: 'DADOS_INVALIDOS', message: 'x' }).mensagem)
      .toBe('Confira os dados informados e tente novamente.');
  });

  it('mantém a mensagem de conflito do servidor (409)', () => {
    const problema = traduzirErroDeTransporte({
      status: 409,
      code: 'CONFLITO_CONCORRENCIA',
      message: 'A conta foi alterada por outra sessão. Recarregue e tente novamente.',
    });
    expect(problema.mensagem).toBe('A conta foi alterada por outra sessão. Recarregue e tente novamente.');
  });

  it('não expõe texto do servidor em 5xx e trata falha de rede', () => {
    expect(traduzirErroDeTransporte({ status: 500, message: 'stack trace' }).mensagem)
      .toBe('Não foi possível concluir a ação agora. Tente novamente em alguns instantes.');
    expect(traduzirErroDeTransporte(undefined).mensagem)
      .toBe('Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.');
  });
});
