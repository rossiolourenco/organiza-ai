import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { API_ORIGIN } from '../src/services/config';
import { sessionStorage } from '../src/services/sessionStorage';
import { dataHojeApi } from '../src/domain/financas/data';
import {
  CategoriaFinanceira, ContaFinanceira, LancamentoFinanceiro, ResumoFinanceiro,
  TransferenciaFinanceira,
} from '../src/types/financas';

/**
 * E2E de tela do MVP de Finanças no app (F1-T10-mobile, spec §9/§10).
 *
 * Diferente das suítes por tela, este arquivo monta a **árvore real de `app/`** (`renderRouter('./app')`,
 * com layouts, tabs e telas de verdade) e percorre o fluxo de uma pessoa do início ao fim, com `fetch`
 * mockado no **envelope do contrato**: seletor de módulo/flag → Resumo → Contas (criar com
 * `Idempotency-Key`, saldos) → Categorias (criar subcategoria) → Lançamentos (receita/despesa,
 * transferência, ajuste, consulta com filtro e "Carregar mais", lote e histórico) → "+" (rápido) →
 * Planejar.
 *
 * Nenhuma dependência nova (sem Playwright/Detox): Jest + Testing Library. Os casos de 401 confirmam
 * que a sessão é encerrada em pontos-chave (leitura do resumo e escrita do rápido) e os de 409 que a
 * concorrência (`CONFLITO_CONCORRENCIA`) encerra a edição/limpa o lote e recarrega. Ao final, o teste
 * negativo prova que **nenhum dado financeiro** vai para `AsyncStorage`/`SecureStore` (M2/W4) e que a
 * única chave financeira é a preferência não-sensível do módulo.
 *
 * O que só o aparelho prova (ATS/HTTPS efetivo, cache HTTP nativo, backup do Keychain, app switcher,
 * teclado/Safe Area/leitor de tela e Hermes sem Web Crypto) NÃO é automatizado aqui: está no roteiro
 * `docs/financas/E2E-MOBILE.md` e segue pendente do dono.
 */

jest.mock('../src/services/sessionStorage', () => ({
  sessionStorage: { read: jest.fn(async () => null), write: jest.fn(async () => undefined) },
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async () => undefined),
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const usuario = {
  id: 1, nome: 'DEMO Teste', email: 'teste@demo.invalid', token: 'test-token',
  server: API_ORIGIN,
};

const TS = '2026-11-29T15:04:05.123456Z';
/** "Hoje" do espaço no envelope do servidor — independente da data da máquina. */
const HOJE_SERVIDOR = '2026-11-29';
const GRUPO_TRANSFERENCIA = '11111111-1111-4111-8111-111111111111';
const BASE = `${API_ORIGIN}/api/financas`;
/**
 * Saldos do card **não derivados** do saldo inicial: uma regressão que somasse no cliente ou trocasse
 * realizado×previsto não pode passar. A conta corrente tem inicial 100000, realizado 90000 e previsto
 * 95000; os totais (90000/95000) são literais e não a soma dos iniciais.
 */
const SALDO_REALIZADO = 90000;
const SALDO_PREVISTO = 95000;
const NOME_CONTA_SALDO = 'Conta corrente';

const fetchMock = jest.fn();

beforeEach(async () => {
  await AsyncStorage.clear();
  fetchMock.mockReset();
  jest.mocked(sessionStorage.read).mockResolvedValue(usuario);
  jest.mocked(sessionStorage.write).mockResolvedValue(undefined);
  jest.mocked(sessionStorage.write).mockClear();
  jest.mocked(SecureStore.setItemAsync).mockClear();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  global.fetch = fetchMock;
});

afterEach(() => {
  jest.restoreAllMocks();
});

/* ------------------------------- fixtures ------------------------------- */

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
    criadoEm: TS,
    atualizadoEm: TS,
    ...campos,
  };
}

function categoria(campos: Partial<CategoriaFinanceira> = {}): CategoriaFinanceira {
  return {
    id: 1,
    nome: 'Moradia',
    natureza: 'DESPESA',
    categoriaPaiId: null,
    cor: null,
    icone: null,
    arquivada: false,
    arquivadoEm: null,
    versao: 0,
    criadoEm: TS,
    atualizadoEm: TS,
    ...campos,
  };
}

function lancamento(campos: Partial<LancamentoFinanceiro> = {}): LancamentoFinanceiro {
  return {
    id: 101,
    tipo: 'DESPESA',
    descricao: 'Mercado',
    valorCentavos: 45000,
    moeda: 'BRL',
    data: '2026-11-10',
    pagoEm: '2026-11-10',
    contaId: 12,
    categoriaId: 3,
    grupoTransferenciaId: null,
    direcaoTransferencia: null,
    direcaoAjuste: null,
    observacao: null,
    versao: 0,
    criadoEm: TS,
    atualizadoEm: TS,
    ...campos,
  };
}

const corrente = conta({ id: 12, nome: 'Conta corrente' });

const moradia = categoria({ id: 1, nome: 'Moradia' });
const alimentacao = categoria({ id: 2, nome: 'Alimentação' });
const salario = categoria({ id: 4, nome: 'Salário', natureza: 'RECEITA' });

/** Resumo do §12.2 da spec, com números literais (o app só formata; nunca soma os blocos). */
function resumoDoEspaco(): ResumoFinanceiro {
  return {
    hoje: HOJE_SERVIDOR,
    mesInicio: '2026-11-01',
    mesFim: '2026-11-30',
    moeda: 'BRL',
    saldoTotalCentavos: 396000,
    saldoArquivadasCentavos: 1500,
    saldoPrevistoFimMesCentavos: 231000,
    receitasMesCentavos: 300000,
    despesasMesCentavos: 176500,
    resultadoMesCentavos: 123500,
    despesasPorCategoria: [
      { categoriaId: 1, nome: 'Moradia', cor: '#B45309', centavos: 128000 },
      { categoriaId: 2, nome: 'Alimentação', cor: '#DC2626', centavos: 45000 },
      { categoriaId: 5, nome: 'Saúde', cor: null, centavos: 3500 },
    ],
    proximasContas: [
      {
        id: 91, tipo: 'DESPESA', descricao: 'Aluguel', valorCentavos: 120000, moeda: 'BRL',
        data: '2026-11-30', contaId: 12, contaNome: 'Conta corrente',
        categoriaId: 1, categoriaNome: 'Moradia',
      },
      {
        id: 92, tipo: 'RECEITA', descricao: 'Freela', valorCentavos: 20000, moeda: 'BRL',
        data: '2026-12-05', contaId: 12, contaNome: 'Conta corrente',
        categoriaId: null, categoriaNome: null,
      },
    ],
  };
}

/* ---------------------------- servidor falso ---------------------------- */

interface RespostaFake {
  ok: boolean;
  status: number;
  headers?: { get: (nome: string) => string | null };
  json?: () => Promise<unknown>;
}

function resposta(corpo: unknown, status = 200): RespostaFake {
  const base: RespostaFake = { ok: status < 400, status };
  if (status !== 204) base.json = async () => corpo;
  return base;
}

function corpoDe(init: RequestInit): Record<string, unknown> {
  return JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
}

function chaveDe(init: RequestInit): string | undefined {
  const headers = init.headers as Record<string, string> | undefined;
  return headers?.['Idempotency-Key'];
}

interface EnvioRegistrado {
  url: string;
  corpo: Record<string, unknown>;
  chave?: string;
}

interface Registros {
  consultas: string[];
  contasGet: number;
  postsConta: EnvioRegistrado[];
  putsConta: EnvioRegistrado[];
  postsCategoria: EnvioRegistrado[];
  postsLancamento: EnvioRegistrado[];
  postsTransferencia: EnvioRegistrado[];
  postsAjuste: EnvioRegistrado[];
  lotes: EnvioRegistrado[];
  historicos: string[];
}

interface OpcoesServidor {
  /** `GET /api/modulos` anuncia Finanças desligada (guard/flag). */
  financasDesligada?: boolean;
  /** 401 na leitura do resumo (sessão encerrada logo ao abrir o módulo). */
  resumo401?: boolean;
  /** 401 na escrita (lançamento rápido/ form). */
  escrita401?: boolean;
  /** 409 na edição de conta (versão vencida). */
  conta409?: boolean;
  /** 409 no lote (versão vencida de um item). */
  lote409?: boolean;
  contasIniciais?: ContaFinanceira[];
  categoriasIniciais?: CategoriaFinanceira[];
  lancamentosIniciais?: LancamentoFinanceiro[];
}

/**
 * Servidor falso no **envelope do contrato** (Problem Details, `{itens,proximoCursor,temMais}`,
 * `{afetados}`) com estado mutável: criar conta/categoria/lançamento atualiza o que as próximas
 * leituras devolvem, como a API real faria. Os totais de saldo e o resumo são literais de fixture
 * (o E2E não recalcula nada no cliente).
 */
function iniciarServidor(opcoes: OpcoesServidor = {}) {
  const estado = {
    contas: [...(opcoes.contasIniciais ?? [])],
    categorias: [...(opcoes.categoriasIniciais ?? [])],
    lancamentos: [...(opcoes.lancamentosIniciais ?? [])],
    paginaCompleta: false,
    proximoId: 100,
  };
  const registros: Registros = {
    consultas: [], contasGet: 0, postsConta: [], putsConta: [], postsCategoria: [],
    postsLancamento: [], postsTransferencia: [], postsAjuste: [], lotes: [], historicos: [],
  };

  function proximoId(): number {
    estado.proximoId += 1;
    return estado.proximoId;
  }

  function paginaDaConsulta(url: string) {
    if (url.includes('status=PENDENTE')) {
      const pendentes = estado.lancamentos.filter(item => item.pagoEm === null);
      return { itens: pendentes, proximoCursor: null, temMais: false };
    }
    if (estado.paginaCompleta) {
      return { itens: estado.lancamentos, proximoCursor: null, temMais: false };
    }
    if (url.includes('cursor=')) {
      return { itens: estado.lancamentos.slice(2), proximoCursor: null, temMais: false };
    }
    const itens = estado.lancamentos.slice(0, 2);
    const temMais = estado.lancamentos.length > 2;
    return { itens, proximoCursor: temMais ? 'cursor-2' : null, temMais };
  }

  function saldosDoEspaco() {
    const contas = estado.contas.map(item => {
      const comSaldo = item.nome === NOME_CONTA_SALDO;
      return {
        contaId: item.id,
        nome: item.nome,
        tipo: item.tipo,
        moeda: item.moeda,
        arquivada: item.arquivada,
        saldoInicialCentavos: item.saldoInicialCentavos,
        dataSaldoInicial: item.dataSaldoInicial,
        saldoRealizadoCentavos: comSaldo ? SALDO_REALIZADO : 0,
        saldoPrevistoCentavos: comSaldo ? SALDO_PREVISTO : 0,
      };
    });
    const temContaComSaldo = estado.contas.some(item => item.nome === NOME_CONTA_SALDO);
    return {
      hoje: HOJE_SERVIDOR, data: HOJE_SERVIDOR, moeda: 'BRL', contas,
      totalRealizadoCentavos: temContaComSaldo ? SALDO_REALIZADO : 0,
      totalPrevistoCentavos: temContaComSaldo ? SALDO_PREVISTO : 0,
    };
  }

  async function handler(urlEntrada: string, init: RequestInit = {}): Promise<RespostaFake> {
    const url = String(urlEntrada);
    const metodo = (init.method ?? 'GET').toUpperCase();

    if (url.endsWith('/api/modulos')) {
      if (metodo !== 'GET') throw new Error(`Método inesperado em /modulos: ${metodo}`);
      return resposta({ tarefas: true, financas: opcoes.financasDesligada !== true });
    }
    if (url === `${BASE}/resumo`) {
      if (metodo !== 'GET') throw new Error(`Método inesperado em /resumo: ${metodo}`);
      return opcoes.resumo401
        ? resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401)
        : resposta(resumoDoEspaco());
    }
    if (url.startsWith(`${BASE}/saldos?`)) {
      if (metodo !== 'GET') throw new Error(`Método inesperado em /saldos: ${metodo}`);
      const query = url.slice(`${BASE}/saldos?incluirArquivadas=`.length);
      if (!url.startsWith(`${BASE}/saldos?incluirArquivadas=`)
        || !/^(true|false)(&data=\d{4}-\d{2}-\d{2})?$/.test(query)) {
        throw new Error(`Query inesperada em /saldos: ${url}`);
      }
      return resposta(saldosDoEspaco());
    }

    if (url.includes('/api/financas/lancamentos/consulta')) {
      if (metodo !== 'GET') throw new Error(`Método inesperado na consulta: ${metodo}`);
      if (!url.startsWith(`${BASE}/lancamentos/consulta?limite=50`)) {
        throw new Error(`Query inesperada na consulta: ${url}`);
      }
      registros.consultas.push(url);
      return resposta(paginaDaConsulta(url));
    }
    if (url.includes('/api/financas/lancamentos/acoes-em-lote') && metodo === 'POST') {
      const envio = { url, corpo: corpoDe(init), chave: chaveDe(init) };
      registros.lotes.push(envio);
      if (opcoes.lote409) {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'Um lançamento foi alterado por outra sessão. Recarregue e tente de novo.',
        }, 409);
      }
      const itens = Array.isArray(envio.corpo.itens)
        ? envio.corpo.itens as { id: number; versao: number }[] : [];
      estado.lancamentos = estado.lancamentos.map(item => {
        if (!itens.some(alvo => alvo.id === item.id)) return item;
        if (envio.corpo.acao === 'MARCAR_PAGO') {
          return { ...item, pagoEm: String(envio.corpo.pagoEm), versao: item.versao + 1 };
        }
        if (envio.corpo.acao === 'MARCAR_PENDENTE') {
          return { ...item, pagoEm: null, versao: item.versao + 1 };
        }
        return item;
      });
      return resposta({ afetados: itens.length });
    }
    if (url.includes('/historico')) {
      if (metodo !== 'GET') throw new Error(`Método inesperado no histórico: ${metodo}`);
      if (!url.startsWith(`${BASE}/lancamentos/`) || !url.includes('/historico?limite=50')) {
        throw new Error(`URL inesperada no histórico: ${url}`);
      }
      registros.historicos.push(url);
      return resposta({
        itens: [{
          id: 501,
          ocorridoEm: '2026-11-29T12:00:00Z',
          autorUsuarioId: 1,
          operacao: 'ALTERAR',
          antes: { pagoEm: null, moeda: 'BRL', ip: '203.0.113.9', userAgent: 'Teste/1.0' },
          depois: { pagoEm: HOJE_SERVIDOR, moeda: 'BRL', ip: '203.0.113.9', userAgent: 'Teste/1.0' },
        }],
        proximoCursor: null,
        temMais: false,
      });
    }
    if (url.endsWith('/api/financas/lancamentos') && metodo === 'POST') {
      const corpo = corpoDe(init);
      const envio = { url, corpo, chave: chaveDe(init) };
      registros.postsLancamento.push(envio);
      if (opcoes.escrita401) {
        return resposta({ code: 'NAO_AUTENTICADO', message: 'Sessão expirada.' }, 401);
      }
      const criado = lancamento({
        id: proximoId(),
        tipo: corpo.tipo as LancamentoFinanceiro['tipo'],
        descricao: String(corpo.descricao),
        valorCentavos: Number(corpo.valorCentavos),
        data: String(corpo.data),
        pagoEm: (corpo.pagoEm ?? null) as string | null,
        contaId: Number(corpo.contaId),
        categoriaId: Number(corpo.categoriaId),
        observacao: (corpo.observacao ?? null) as string | null,
      });
      estado.lancamentos = [...estado.lancamentos, criado];
      if (criado.descricao === 'Café') estado.paginaCompleta = true;
      return resposta(criado, 201);
    }

    if (url.includes('/api/financas/contas?')) {
      if (metodo !== 'GET') throw new Error(`Método inesperado em /contas: ${metodo}`);
      if (url !== `${BASE}/contas?incluirArquivadas=true`
        && url !== `${BASE}/contas?incluirArquivadas=false`) {
        throw new Error(`Query inesperada em /contas: ${url}`);
      }
      registros.contasGet += 1;
      return resposta(estado.contas);
    }
    if (url.endsWith('/api/financas/contas') && metodo === 'POST') {
      const corpo = corpoDe(init);
      const envio = { url, corpo, chave: chaveDe(init) };
      registros.postsConta.push(envio);
      const criada = conta({
        id: proximoId(),
        nome: String(corpo.nome),
        tipo: corpo.tipo as ContaFinanceira['tipo'],
        saldoInicialCentavos: Number(corpo.saldoInicialCentavos),
        dataSaldoInicial: String(corpo.dataSaldoInicial),
        cor: (corpo.cor ?? null) as string | null,
        icone: (corpo.icone ?? null) as string | null,
      });
      estado.contas = [...estado.contas, criada];
      return resposta(criada, 201);
    }
    if (url.includes('/api/financas/contas/') && metodo === 'PUT') {
      const corpo = corpoDe(init);
      registros.putsConta.push({ url, corpo, chave: chaveDe(init) });
      const camposPermitidos = [
        'nome', 'tipo', 'saldoInicialCentavos', 'dataSaldoInicial', 'cor', 'icone', 'versao',
      ];
      const extra = Object.keys(corpo).find(campo => !camposPermitidos.includes(campo));
      const tipos = ['CORRENTE', 'POUPANCA', 'CARTEIRA', 'INVESTIMENTO', 'OUTRA'];
      const corpoInvalido = extra !== undefined
        || typeof corpo.nome !== 'string' || corpo.nome.trim() === ''
        || typeof corpo.tipo !== 'string' || !tipos.includes(corpo.tipo)
        || typeof corpo.saldoInicialCentavos !== 'number'
        || !Number.isSafeInteger(corpo.saldoInicialCentavos)
        || typeof corpo.dataSaldoInicial !== 'string'
        || (corpo.cor !== null && typeof corpo.cor !== 'string')
        || (corpo.icone !== null && typeof corpo.icone !== 'string')
        || typeof corpo.versao !== 'number' || !Number.isSafeInteger(corpo.versao);
      if (corpoInvalido) {
        return resposta({
          code: 'DADOS_INVALIDOS',
          message: 'Confira os dados informados e tente novamente.',
        }, 400);
      }
      if (opcoes.conta409) {
        return resposta({
          code: 'CONFLITO_CONCORRENCIA',
          message: 'Este registro foi alterado por outra pessoa. Recarregue e tente novamente.',
        }, 409);
      }
      return resposta(estado.contas[0] ?? corrente);
    }

    if (url.includes('/api/financas/categorias?')) {
      if (metodo !== 'GET') throw new Error(`Método inesperado em /categorias: ${metodo}`);
      if (url !== `${BASE}/categorias?incluirArquivadas=true`
        && url !== `${BASE}/categorias?incluirArquivadas=false`) {
        throw new Error(`Query inesperada em /categorias: ${url}`);
      }
      return resposta(estado.categorias);
    }
    if (url.endsWith('/api/financas/categorias') && metodo === 'POST') {
      const corpo = corpoDe(init);
      const envio = { url, corpo, chave: chaveDe(init) };
      registros.postsCategoria.push(envio);
      const criada = categoria({
        id: proximoId(),
        nome: String(corpo.nome),
        natureza: corpo.natureza as CategoriaFinanceira['natureza'],
        categoriaPaiId: (corpo.categoriaPaiId ?? null) as number | null,
        cor: (corpo.cor ?? null) as string | null,
        icone: (corpo.icone ?? null) as string | null,
      });
      estado.categorias = [...estado.categorias, criada];
      return resposta(criada, 201);
    }

    if (url.endsWith('/api/financas/transferencias') && metodo === 'POST') {
      const corpo = corpoDe(init);
      const envio = { url, corpo, chave: chaveDe(init) };
      registros.postsTransferencia.push(envio);
      const saida = lancamento({
        id: proximoId(),
        tipo: 'TRANSFERENCIA',
        descricao: String(corpo.descricao),
        valorCentavos: Number(corpo.valorCentavos),
        data: String(corpo.data),
        pagoEm: (corpo.pagoEm ?? null) as string | null,
        contaId: Number(corpo.contaOrigemId),
        categoriaId: null,
        grupoTransferenciaId: GRUPO_TRANSFERENCIA,
        direcaoTransferencia: 'SAIDA',
      });
      const entrada = lancamento({
        ...saida,
        id: proximoId(),
        contaId: Number(corpo.contaDestinoId),
        direcaoTransferencia: 'ENTRADA',
      });
      estado.lancamentos = [...estado.lancamentos, saida, entrada];
      const transferencia: TransferenciaFinanceira = {
        grupoId: GRUPO_TRANSFERENCIA,
        contaOrigemId: Number(corpo.contaOrigemId),
        contaDestinoId: Number(corpo.contaDestinoId),
        valorCentavos: Number(corpo.valorCentavos),
        moeda: 'BRL',
        data: String(corpo.data),
        pagoEm: (corpo.pagoEm ?? null) as string | null,
        descricao: String(corpo.descricao),
        versao: 0,
      };
      return resposta(transferencia, 201);
    }

    if (url.endsWith('/api/financas/ajustes') && metodo === 'POST') {
      const corpo = corpoDe(init);
      const envio = { url, corpo, chave: chaveDe(init) };
      registros.postsAjuste.push(envio);
      const ajuste = lancamento({
        id: proximoId(),
        tipo: 'AJUSTE',
        descricao: String(corpo.descricao),
        valorCentavos: Number(corpo.valorCentavos),
        data: String(corpo.data),
        pagoEm: (corpo.pagoEm ?? null) as string | null,
        contaId: Number(corpo.contaId),
        categoriaId: null,
        direcaoAjuste: corpo.direcao as LancamentoFinanceiro['direcaoAjuste'],
        observacao: (corpo.observacao ?? null) as string | null,
      });
      estado.lancamentos = [...estado.lancamentos, ajuste];
      return resposta(ajuste, 201);
    }

    if (url.includes('/api/financas')) {
      throw new Error(`URL financeira inesperada: ${metodo} ${url}`);
    }
    // Tarefas/planejamento/foco da casca: listas vazias válidas.
    return resposta([]);
  }

  fetchMock.mockImplementation(handler);
  return { estado, registros, handler };
}

/* ------------------------------- utilidades ------------------------------ */

function digitarSaldo(digitos: string) {
  for (const digito of digitos) {
    const campo = screen.getByLabelText('Saldo inicial');
    fireEvent.changeText(campo, `${campo.props.value}${digito}`);
  }
}

async function criarConta(nome: string, digitos: string) {
  fireEvent.press(screen.getByLabelText('Nova'));
  await screen.findByText('Nova conta');
  fireEvent.changeText(screen.getByLabelText('Nome da conta'), nome);
  digitarSaldo(digitos);
  fireEvent.press(screen.getByLabelText('Criar conta'));
  await screen.findByText('Conta criada.');
  await screen.findByText(nome);
}

function preencherLancamento(opcoes: {
  tipo?: 'Receita' | 'Despesa';
  descricao: string;
  valor: string;
  data: string;
  categoria: string;
  pago?: boolean;
}) {
  if (opcoes.tipo) fireEvent.press(screen.getByLabelText(`Tipo ${opcoes.tipo}`));
  fireEvent.changeText(screen.getByLabelText('Descrição'), opcoes.descricao);
  fireEvent.changeText(screen.getByLabelText('Valor do lançamento'), opcoes.valor);
  fireEvent.changeText(screen.getByLabelText('Data do lançamento'), opcoes.data);
  fireEvent.press(screen.getByLabelText(opcoes.categoria));
  if (opcoes.pago) fireEvent.press(screen.getByLabelText('Já foi pago'));
}

/** Nenhum valor financeiro em `AsyncStorage`/`SecureStore`: só a preferência de módulo/foco. */
function conferirArmazenamentoLimpo(setItem: jest.SpyInstance) {
  const chaves = setItem.mock.calls.map(([chave]) => String(chave));
  expect(chaves.every(chave => chave === 'organiza-modulo-ativo'
    || chave.startsWith('organiza.focus.v2:'))).toBe(true);
  const conteudo = setItem.mock.calls.map(([, valor]) => String(valor)).join('\n');
  for (const dado of ['Conta corrente', 'Poupança', 'Mercado', 'Salário', 'Restaurante',
    'Café', '45000', '300000', '50000', '2500', '1250', 'Correção do caixa']) {
    expect(conteudo).not.toContain(dado);
  }
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
}

/* --------------------------------- testes -------------------------------- */

test('fluxo do MVP: seletor/flag → Resumo → Contas → Categorias → Lançamentos → "+" → Planejar', async () => {
  const setItem = jest.spyOn(AsyncStorage, 'setItem');
  const { estado, registros } = iniciarServidor({ categoriasIniciais: [moradia, alimentacao, salario] });
  const navigation = renderRouter('./app', { initialUrl: '/home' });

  // Seletor de módulo só aparece com a flag ligada e abre Finanças no Resumo.
  await screen.findByText('Seu dia, com mais intenção.');
  expect(screen.getByLabelText('Seletor de módulo: Tarefas ou Finanças')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Finanças'));
  await screen.findByText('Quanto você tem hoje');
  expect(navigation.getPathname()).toContain('/financas');
  expect(await AsyncStorage.getItem('organiza-modulo-ativo')).toBe('financas');

  // Resumo: valores literais do servidor, arquivadas fora do total.
  expect(screen.getByText('R$ 3.960,00')).toBeTruthy();
  expect(screen.getByText('R$ 2.310,00')).toBeTruthy();
  expect(screen.getByText('R$ 15,00')).toBeTruthy();
  expect(screen.getByText('R$ 3.000,00')).toBeTruthy();
  expect(screen.getByText('R$ 1.765,00')).toBeTruthy();
  expect(screen.getByText('R$ 1.235,00')).toBeTruthy();
  expect(screen.getByText('R$ 1.280,00')).toBeTruthy();
  expect(screen.getByText('R$ 450,00')).toBeTruthy();
  expect(screen.getByText('R$ 35,00')).toBeTruthy();
  expect(screen.getByText('- R$ 1.200,00')).toBeTruthy();
  expect(screen.getByText('+ R$ 200,00')).toBeTruthy();
  expect(screen.queryByText('R$ 3.975,00')).toBeNull();

  // Planejar → Contas (rota oculta): criar as duas contas com Idempotency-Key e ver os saldos literais.
  fireEvent.press(screen.getByLabelText('Planejar — aba'));
  await screen.findByText('Contas');
  fireEvent.press(screen.getByLabelText('Contas financeiras — abrir'));
  await screen.findByText('Sua primeira conta começa aqui');
  await criarConta('Conta corrente', '100000');
  const contaCorrente = estado.contas[0];
  expect(registros.postsConta[0].corpo).toEqual({
    nome: 'Conta corrente', tipo: 'CORRENTE', saldoInicialCentavos: 100000,
    dataSaldoInicial: dataHojeApi(), cor: null, icone: null,
  });
  expect(registros.postsConta[0].chave).toBeTruthy();
  expect(registros.postsConta[0].corpo).not.toHaveProperty('moeda');
  await screen.findByText('Realizado em 29/11/2026');
  expect(screen.getByText('Previsto em 29/11/2026')).toBeTruthy();
  expect(screen.getByText('Realizado R$ 900,00 · Previsto R$ 950,00')).toBeTruthy();
  expect(screen.getAllByText('R$ 1.000,00')).toHaveLength(1);
  await screen.findByText('R$ 900,00');
  expect(screen.getByText('R$ 950,00')).toBeTruthy();
  await criarConta('Poupança', '0');
  const contaPoupanca = estado.contas[1];
  expect(registros.postsConta[1].corpo).toEqual({
    nome: 'Poupança', tipo: 'CORRENTE', saldoInicialCentavos: 0,
    dataSaldoInicial: dataHojeApi(), cor: null, icone: null,
  });
  expect(registros.postsConta[1].chave).toBeTruthy();
  expect(registros.postsConta[1].chave).not.toBe(registros.postsConta[0].chave);
  await screen.findByText('Realizado R$ 0,00 · Previsto R$ 0,00');
  expect(screen.getByText('R$ 900,00')).toBeTruthy();
  expect(screen.getByText('R$ 950,00')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Planejar — aba'));
  await waitFor(() => expect(navigation.getPathname()).toBe('/financas/planejar'));

  // Categorias → criar subcategoria pela raiz (natureza herdada).
  fireEvent.press(screen.getByLabelText('Categorias financeiras — abrir'));
  await screen.findByText('Alimentação');
  fireEvent.press(screen.getByLabelText('Adicionar subcategoria em Alimentação'));
  await screen.findByText('Nova subcategoria');
  fireEvent.changeText(screen.getByLabelText('Nome da categoria'), 'Restaurante');
  fireEvent.press(screen.getByLabelText('Criar subcategoria'));
  await screen.findByText('Categoria criada.');
  await screen.findByText('Subcategoria de Alimentação');
  const restaurante = estado.categorias[estado.categorias.length - 1];
  expect(registros.postsCategoria).toHaveLength(1);
  expect(registros.postsCategoria[0].corpo).toEqual({
    nome: 'Restaurante', natureza: 'DESPESA', categoriaPaiId: alimentacao.id,
    cor: null, icone: null,
  });
  expect(registros.postsCategoria[0].chave).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Planejar — aba'));
  await waitFor(() => expect(navigation.getPathname()).toBe('/financas/planejar'));

  // Lançamentos: despesa paga, receita paga, transferência pendente e ajuste pendente.
  fireEvent.press(screen.getByLabelText('Lançamentos — aba'));
  await screen.findByText('Nenhum lançamento por aqui');

  fireEvent.press(screen.getByLabelText('Novo'));
  await screen.findByText('Novo lançamento');
  preencherLancamento({
    descricao: 'Mercado', valor: '450,00', data: '10/11/2026',
    categoria: 'Categoria Alimentação › Restaurante', pago: true,
  });
  fireEvent.press(screen.getByLabelText('Criar lançamento'));
  await screen.findByText('Lançamento criado.');
  await screen.findByText('Mercado');
  const mercado = estado.lancamentos[0];
  expect(registros.postsLancamento[0].corpo).toEqual({
    tipo: 'DESPESA', descricao: 'Mercado', valorCentavos: 45000, data: '2026-11-10',
    pagoEm: dataHojeApi(), contaId: contaCorrente.id, categoriaId: restaurante.id,
    observacao: null,
  });
  expect(registros.postsLancamento[0].chave).toBeTruthy();
  expect(registros.postsLancamento[0].corpo).not.toHaveProperty('moeda');

  fireEvent.press(screen.getByLabelText('Novo'));
  preencherLancamento({
    tipo: 'Receita', descricao: 'Salário', valor: '3.000,00', data: '05/11/2026',
    categoria: 'Categoria Salário', pago: true,
  });
  fireEvent.press(screen.getByLabelText('Criar lançamento'));
  await screen.findByText('Lançamento criado.');
  await screen.findByText('+ R$ 3.000,00');
  expect(registros.postsLancamento[1].corpo).toEqual({
    tipo: 'RECEITA', descricao: 'Salário', valorCentavos: 300000, data: '2026-11-05',
    pagoEm: dataHojeApi(), contaId: contaCorrente.id, categoriaId: salario.id,
    observacao: null,
  });
  expect(registros.postsLancamento[1].chave).toBeTruthy();

  fireEvent.press(screen.getByLabelText('Novo'));
  fireEvent.press(screen.getByLabelText('Tipo Transferência'));
  fireEvent.changeText(screen.getByLabelText('Descrição'), 'Para a poupança');
  fireEvent.changeText(screen.getByLabelText('Valor da transferência'), '500,00');
  fireEvent.changeText(screen.getByLabelText('Data da transferência'), '20/11/2026');
  fireEvent.press(screen.getByLabelText('Origem Conta corrente'));
  fireEvent.press(screen.getByLabelText('Destino Poupança'));
  fireEvent.press(screen.getByLabelText('Transferir'));
  await screen.findByText('Transferência criada.');
  expect(registros.postsTransferencia).toHaveLength(1);
  expect(registros.postsTransferencia[0].corpo).toEqual({
    contaOrigemId: contaCorrente.id, contaDestinoId: contaPoupanca.id, valorCentavos: 50000,
    data: '2026-11-20', pagoEm: null, descricao: 'Para a poupança',
  });
  expect(registros.postsTransferencia[0].chave).toBeTruthy();
  expect(registros.postsTransferencia[0].corpo).not.toHaveProperty('categoriaId');

  fireEvent.press(screen.getByLabelText('Novo'));
  fireEvent.press(screen.getByLabelText('Tipo Ajuste de saldo'));
  fireEvent.changeText(screen.getByLabelText('Descrição'), 'Correção do caixa');
  fireEvent.changeText(screen.getByLabelText('Valor do ajuste'), '25,00');
  fireEvent.changeText(screen.getByLabelText('Data do ajuste'), '21/11/2026');
  fireEvent.press(screen.getByLabelText('Direção Entrada'));
  fireEvent.press(screen.getByLabelText('Criar ajuste'));
  await screen.findByText('Ajuste criado.');
  expect(registros.postsAjuste).toHaveLength(1);
  expect(registros.postsAjuste[0].corpo).toEqual({
    direcao: 'POSITIVO', descricao: 'Correção do caixa', valorCentavos: 2500,
    data: '2026-11-21', pagoEm: null, contaId: contaCorrente.id, observacao: null,
  });
  expect(registros.postsAjuste[0].chave).toBeTruthy();
  expect(registros.postsAjuste[0].corpo).not.toHaveProperty('categoriaId');

  // "Carregar mais": a consulta pagina sem duplicar e a transferência aparece consolidada.
  fireEvent.press(screen.getByLabelText('Carregar mais lançamentos'));
  await screen.findByText('Para a poupança');
  expect(screen.getByText('20/11/2026 · Conta corrente → Poupança')).toBeTruthy();
  expect(screen.getByText('R$ 500,00')).toBeTruthy();
  expect(screen.getByText('Ajuste de entrada')).toBeTruthy();
  await screen.findByText('Correção do caixa');
  expect(registros.consultas[0]).toBe(`${BASE}/lancamentos/consulta?limite=50`);
  expect(registros.consultas[registros.consultas.length - 1]).toContain('cursor=cursor-2');

  // Filtro em bottom sheet: status Pendente recorta a lista e o resumo aparece no topo.
  fireEvent.press(screen.getByLabelText('Filtros'));
  await screen.findByText('Filtrar lançamentos');
  fireEvent.press(screen.getByLabelText('Filtrar por status Pendente'));
  fireEvent.press(screen.getByLabelText('Aplicar filtros'));
  await waitFor(() => expect(screen.getByText('Filtros aplicados')).toBeTruthy());
  expect(screen.getByText('Status: Pendente')).toBeTruthy();
  await screen.findByText('Correção do caixa');
  expect(screen.queryByText('Mercado')).toBeNull();
  expect(registros.consultas.some(url => url.includes('status=PENDENTE'))).toBe(true);
  await waitFor(() => expect(screen.getByLabelText('Limpar filtros aplicados')
    .props.accessibilityState).toMatchObject({ disabled: false }));
  fireEvent.press(screen.getByLabelText('Limpar filtros aplicados'));
  await screen.findByText('Mercado');
  expect(registros.consultas[registros.consultas.length - 1])
    .toBe(`${BASE}/lancamentos/consulta?limite=50`);

  // Lote: marca o Mercado como pendente com {id, versao} e SEM Idempotency-Key.
  fireEvent.press(screen.getByLabelText('Selecionar'));
  fireEvent.press(screen.getByLabelText('Selecionar lançamento Mercado'));
  await screen.findByText('1 lançamento selecionado');
  fireEvent.press(screen.getByLabelText('Marcar pendente'));
  await screen.findByText('1 lançamento marcado como pendente.');
  expect(registros.lotes).toHaveLength(1);
  expect(registros.lotes[0].corpo).toEqual({
    acao: 'MARCAR_PENDENTE', itens: [{ id: mercado.id, versao: mercado.versao }],
  });
  expect(registros.lotes[0].chave).toBeUndefined();

  // Histórico em tela própria: antes/depois, autor, sem IP/UA.
  fireEvent.press(screen.getByLabelText('Histórico do lançamento Mercado'));
  await screen.findByText('Histórico de Mercado');
  expect(registros.historicos).toEqual([
    `${BASE}/lancamentos/${mercado.id}/historico?limite=50`,
  ]);
  expect(screen.getByText('Alterado')).toBeTruthy();
  expect(screen.getByText('Pagamento')).toBeTruthy();
  expect(screen.getByText('Você')).toBeTruthy();
  expect(screen.getByText('29/11/2026')).toBeTruthy();
  expect(screen.queryByText('203.0.113.9')).toBeNull();
  expect(screen.queryByText('Teste/1.0')).toBeNull();
  fireEvent.press(screen.getByLabelText('Voltar'));
  await screen.findByText('Mercado');

  // Aba "+" (lançamento rápido): despesa pendente com a conta/categoria escolhidas.
  fireEvent.press(screen.getByLabelText('Lançamento rápido — aba'));
  await screen.findByText('Lançamento rápido');
  await screen.findByLabelText('Descrição');
  fireEvent.changeText(screen.getByLabelText('Descrição'), 'Café');
  fireEvent.changeText(screen.getByLabelText('Valor do lançamento'), '12,50');
  fireEvent.press(screen.getByLabelText('Conta Conta corrente'));
  fireEvent.press(screen.getByLabelText('Categoria Alimentação › Restaurante'));
  fireEvent.press(screen.getByLabelText('Salvar lançamento'));
  await screen.findByText('Lançamento criado.');
  expect(screen.getByLabelText('Já foi pago').props.accessibilityState)
    .toMatchObject({ checked: false });
  expect(registros.postsLancamento).toHaveLength(3);
  expect(registros.postsLancamento[2].corpo).toEqual({
    tipo: 'DESPESA', descricao: 'Café', valorCentavos: 1250, data: dataHojeApi(),
    pagoEm: null, contaId: contaCorrente.id, categoriaId: restaurante.id, observacao: null,
  });
  expect(registros.postsLancamento[2].chave).toBeTruthy();

  // "Ver lançamentos" volta para a lista; o foco recarrega a revisão marcada pelo rápido.
  fireEvent.press(screen.getByLabelText('Ver lançamentos'));
  await screen.findByText('Café');
  expect(navigation.getPathname()).toContain('/financas/lancamentos');

  // Planejar fecha o fluxo, com o hub e a nota de que o cálculo é do servidor.
  fireEvent.press(screen.getByLabelText('Planejar — aba'));
  await screen.findByText('Os valores são calculados pelo servidor; o app só formata.');
  expect(screen.getByLabelText('Categorias financeiras — abrir')).toBeTruthy();

  // W4/M2: nada financeiro em AsyncStorage/SecureStore (só a preferência de módulo/foco).
  conferirArmazenamentoLimpo(setItem);

  // Toda chamada financeira usa Bearer e nenhuma carrega id de espaço/usuário na URL.
  const chamadasFinanceiras = fetchMock.mock.calls
    .map(([url, init]) => ({ url: String(url), init: init as RequestInit }))
    .filter(({ url }) => url.includes('/api/financas'));
  expect(chamadasFinanceiras.length).toBeGreaterThan(10);
  expect(chamadasFinanceiras.every(({ url }) => !url.includes('usuarioId')
    && !url.includes('espacoId'))).toBe(true);
  expect(chamadasFinanceiras.every(({ init }) =>
    (init.headers as Record<string, string>).Authorization === 'Bearer test-token')).toBe(true);
}, 60000);

test('409 na edição concorrente de conta encerra o formulário e recarrega a lista', async () => {
  const setItem = jest.spyOn(AsyncStorage, 'setItem');
  const { registros } = iniciarServidor({ contasIniciais: [corrente], conta409: true });
  renderRouter('./app', { initialUrl: '/financas/contas' });

  await screen.findByText('Conta corrente');
  fireEvent.press(screen.getByLabelText('Editar conta Conta corrente'));
  await screen.findByText('Editar conta');
  fireEvent.changeText(screen.getByLabelText('Nome da conta'), 'Conta renomeada');
  fireEvent.press(screen.getByLabelText('Salvar alterações'));

  await screen.findByText(
    'Este registro foi alterado por outra pessoa. Recarregue e tente novamente.');
  expect(screen.queryByLabelText('Nome da conta')).toBeNull();
  await waitFor(() => expect(registros.contasGet).toBeGreaterThanOrEqual(2));

  const [envio] = registros.putsConta;
  expect(envio.url).toBe(`${BASE}/contas/${corrente.id}`);
  expect(envio.corpo).toEqual({
    nome: 'Conta renomeada', tipo: 'CORRENTE', saldoInicialCentavos: 100000,
    dataSaldoInicial: corrente.dataSaldoInicial, cor: null, icone: null, versao: corrente.versao,
  });
  expect(envio.chave).toBeUndefined();
  expect(envio.corpo).not.toHaveProperty('moeda');
  expect(envio.corpo).not.toHaveProperty('usuarioId');
  expect(envio.corpo).not.toHaveProperty('espacoId');
  conferirArmazenamentoLimpo(setItem);
}, 30000);

test('409 no lote (versão vencida) limpa a seleção, recarrega e explica', async () => {
  const setItem = jest.spyOn(AsyncStorage, 'setItem');
  const { registros } = iniciarServidor({
    contasIniciais: [corrente],
    categoriasIniciais: [alimentacao, categoria({ id: 3, nome: 'Restaurante', categoriaPaiId: 2 })],
    lancamentosIniciais: [lancamento({ id: 101, descricao: 'Mercado', pagoEm: '2026-11-10' })],
    lote409: true,
  });
  renderRouter('./app', { initialUrl: '/financas/lancamentos' });

  await screen.findByText('Mercado');
  fireEvent.press(screen.getByLabelText('Selecionar'));
  fireEvent.press(screen.getByLabelText('Selecionar lançamento Mercado'));
  await screen.findByText('1 lançamento selecionado');
  fireEvent.press(screen.getByLabelText('Marcar pendente'));

  await screen.findByText(
    'Um lançamento foi alterado por outra sessão. Recarregue e tente de novo.');
  expect(screen.queryByText('1 lançamento selecionado')).toBeNull();
  await waitFor(() => expect(registros.consultas.length).toBeGreaterThanOrEqual(2));
  const [lote] = registros.lotes;
  expect(lote.corpo).toEqual({ acao: 'MARCAR_PENDENTE', itens: [{ id: 101, versao: 0 }] });
  expect(lote.chave).toBeUndefined();
  conferirArmazenamentoLimpo(setItem);
}, 30000);

test('401 na leitura do resumo encerra a sessão e leva ao login sem expor o dashboard', async () => {
  const setItem = jest.spyOn(AsyncStorage, 'setItem');
  iniciarServidor({ resumo401: true });
  renderRouter('./app', { initialUrl: '/financas' });

  await screen.findByText('Bem-vindo de volta');
  expect(screen.queryByText('Quanto você tem hoje')).toBeNull();
  expect(sessionStorage.write).toHaveBeenCalledWith(null);
  conferirArmazenamentoLimpo(setItem);
}, 30000);

test('401 na escrita do lançamento rápido encerra a sessão e leva ao login', async () => {
  const setItem = jest.spyOn(AsyncStorage, 'setItem');
  const { registros } = iniciarServidor({
    contasIniciais: [corrente],
    categoriasIniciais: [alimentacao, categoria({ id: 3, nome: 'Restaurante', categoriaPaiId: 2 })],
    escrita401: true,
  });
  renderRouter('./app', { initialUrl: '/financas/novoLancamento' });

  await screen.findByText('Novo lançamento');
  await screen.findByLabelText('Descrição');
  fireEvent.changeText(screen.getByLabelText('Descrição'), 'Café');
  fireEvent.changeText(screen.getByLabelText('Valor do lançamento'), '12,50');
  fireEvent.press(screen.getByLabelText('Categoria Alimentação › Restaurante'));
  fireEvent.press(screen.getByLabelText('Salvar lançamento'));

  await screen.findByText('Bem-vindo de volta');
  expect(screen.queryByText('Novo lançamento')).toBeNull();
  expect(registros.postsLancamento).toHaveLength(1);
  expect(registros.postsLancamento[0].chave).toBeTruthy();
  expect(sessionStorage.write).toHaveBeenCalledWith(null);
  conferirArmazenamentoLimpo(setItem);
}, 30000);

test('deep link /financas sem sessão não abre a casca e mostra o login (A7)', async () => {
  iniciarServidor();
  jest.mocked(sessionStorage.read).mockResolvedValue(null);
  renderRouter('./app', { initialUrl: '/financas' });

  await screen.findByText('Bem-vindo de volta');
  expect(screen.queryByText('Quanto você tem hoje')).toBeNull();
  const financeiras = fetchMock.mock.calls
    .map(([url]) => String(url)).filter(url => url.includes('/api/financas'));
  expect(financeiras).toHaveLength(0);
}, 30000);

test('flag desligada: /financas volta ao Início e nenhuma rota financeira é chamada', async () => {
  iniciarServidor({ financasDesligada: true });
  const navigation = renderRouter('./app', { initialUrl: '/financas' });

  await screen.findByText('Seu dia, com mais intenção.');
  await waitFor(() => expect(navigation.getPathname()).toBe('/home'));
  expect(screen.queryByLabelText('Finanças')).toBeNull();
  expect(screen.queryByText('Quanto você tem hoje')).toBeNull();
  const financeiras = fetchMock.mock.calls
    .map(([url]) => String(url)).filter(url => url.includes('/api/financas'));
  expect(financeiras).toHaveLength(0);
}, 30000);
