import { ProblemaHttp, traduzirErroApi } from '../src/domain/financas/problema-api';

function erro(status: number, corpo: unknown): ProblemaHttp {
  return { status, corpo };
}

describe('traduzirErroApi', () => {
  it('400 DADOS_INVALIDOS usa texto pt-BR e mapeia errors[] por campo', () => {
    const resposta = traduzirErroApi(
      erro(400, {
        status: 400,
        title: 'Dados inválidos',
        detail: 'Confira os campos.',
        message: 'Confira os campos.',
        code: 'DADOS_INVALIDOS',
        errors: [
          { campo: 'valorCentavos', mensagem: 'Informe um valor maior que zero.' },
          { campo: 'data', mensagem: 'Data inválida.' },
        ],
      }),
    );

    expect(resposta.mensagem).toBe('Confira os dados informados e tente novamente.');
    expect(resposta.campos['valorCentavos']).toBe('Informe um valor maior que zero.');
    expect(resposta.campos['data']).toBe('Data inválida.');
  });

  it('422 CHAVE_IDEMPOTENCIA_REUTILIZADA tem texto próprio', () => {
    const resposta = traduzirErroApi(
      erro(422, {
        status: 422,
        message: 'Chave de idempotência reutilizada',
        code: 'CHAVE_IDEMPOTENCIA_REUTILIZADA',
        errors: [{ campo: 'valorCentavos', mensagem: 'Valor inválido' }],
      }),
    );

    expect(resposta.mensagem).toBe(
      'Esta ação já foi enviada com outros dados. Recarregue a página e tente novamente.',
    );
    expect(resposta.campos['valorCentavos']).toBe('Valor inválido');
  });

  it('401 NAO_AUTENTICADO e 409 CONFLITO têm texto próprio', () => {
    expect(traduzirErroApi(erro(401, { code: 'NAO_AUTENTICADO', message: 'Não autenticado' })).mensagem).toBe(
      'Sua sessão expirou. Entre novamente para continuar.',
    );
    expect(traduzirErroApi(erro(409, { code: 'CONFLITO', message: 'Conflito' })).mensagem).toBe(
      'Este registro foi alterado por outra pessoa. Recarregue e tente novamente.',
    );
  });

  it('4xx sem code conhecido usa message (compatibilidade)', () => {
    const resposta = traduzirErroApi(
      erro(400, { status: 400, message: 'Informe um nome para a conta.', code: 'NOME_OBRIGATORIO' }),
    );

    expect(resposta.mensagem).toBe('Informe um nome para a conta.');
    expect(Object.keys(resposta.campos)).toEqual([]);
  });

  it('4xx sem message cai no texto do status', () => {
    expect(traduzirErroApi(erro(404, null)).mensagem).toBe('Não encontramos o que você procura.');
    expect(traduzirErroApi(erro(403, {})).mensagem).toBe('Você não tem permissão para esta ação.');
    expect(traduzirErroApi(erro(429, {})).mensagem).toBe(
      'Muitas tentativas. Aguarde um instante e tente novamente.',
    );
  });

  it('500 devolve mensagem genérica sem detail, message, errors nem stack trace', () => {
    const resposta = traduzirErroApi(
      erro(500, {
        status: 500,
        title: 'Erro interno',
        detail: 'SQLState 23505 na tabela lancamentos',
        message: 'NullPointerException em LancamentoService',
        code: 'ERRO_INTERNO',
        errors: [{ campo: 'segredo', mensagem: 'stack trace' }],
      }),
    );

    expect(resposta.mensagem).toBe(
      'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.',
    );
    expect(Object.keys(resposta.campos)).toEqual([]);
    expect(resposta.mensagem).not.toContain('SQL');
    expect(resposta.mensagem).not.toContain('NullPointer');
  });

  it('502 e corpo em texto não vazam o conteúdo do servidor', () => {
    const resposta = traduzirErroApi(erro(502, 'Bad Gateway: backend inacessível'));

    expect(resposta.mensagem).toBe(
      'Não foi possível concluir a ação agora. Tente novamente em alguns instantes.',
    );
    expect(resposta.mensagem).not.toContain('Gateway');
    expect(Object.keys(resposta.campos)).toEqual([]);
  });

  it('status 0 (rede) devolve mensagem de conexão', () => {
    expect(traduzirErroApi({ status: 0 }).mensagem).toBe(
      'Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.',
    );
  });

  it('ignora errors[] malformado, vazio e chaves de protótipo', () => {
    const resposta = traduzirErroApi(
      erro(400, {
        code: 'DADOS_INVALIDOS',
        errors: [
          { campo: '  ', mensagem: 'vazio' },
          { campo: 'valor', mensagem: '  ' },
          { campo: 10, mensagem: 'campo numérico' },
          { campo: '__proto__', mensagem: 'poluído' },
          { campo: 'constructor', mensagem: 'poluído' },
          { campo: 'valorCentavos', mensagem: ' Valor inválido ' },
        ],
      }),
    );

    expect(resposta.campos['valorCentavos']).toBe('Valor inválido');
    expect(resposta.campos['']).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(resposta.campos, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(resposta.campos, 'constructor')).toBe(false);
    expect(Object.keys(resposta.campos)).toEqual(['valorCentavos']);
  });

  it('errors[] que não é lista é ignorado', () => {
    const resposta = traduzirErroApi(erro(400, { code: 'DADOS_INVALIDOS', errors: 'campo=valor' }));
    expect(Object.keys(resposta.campos)).toEqual([]);
  });

  it('code com chave de protótipo cai no message do 4xx, nunca no Object.prototype', () => {
    for (const codigo of ['__proto__', 'constructor', 'toString']) {
      const resposta = traduzirErroApi(erro(400, { code: codigo, message: 'Dados recusados.' }));
      expect(resposta.mensagem).toBe('Dados recusados.');
    }
  });

  it('status 200 e 302 com message/SyntaxError nunca exibem o corpo do servidor', () => {
    const naoErro = traduzirErroApi(
      erro(200, { message: 'Resposta tratada como erro', code: 'DADOS_INVALIDOS' }),
    );
    expect(naoErro.mensagem).toBe('Não foi possível concluir a ação. Tente novamente.');
    expect(Object.keys(naoErro.campos)).toEqual([]);

    const redirecionamento = traduzirErroApi(erro(302, { message: 'Unexpected token < em /api/x' }));
    expect(redirecionamento.mensagem).toBe(
      'Não foi possível concluir a ação. Tente novamente.',
    );
  });

  it('higieniza controles/bidi e limita message e campos a 300 caracteres', () => {
    const resposta = traduzirErroApi(
      erro(400, {
        message: '\u202EConfira\u0007  o\n valor\u202C',
        errors: [{ campo: 'valor', mensagem: '\u200F' + 'x'.repeat(400) }],
      }),
    );

    expect(resposta.mensagem).toBe('Confira o valor');
    expect(resposta.campos['valor'].length).toBe(300);

    const longa = traduzirErroApi(erro(400, { message: 'a'.repeat(400) }));
    expect(longa.mensagem.length).toBe(300);
  });

  it('limita a leitura a 50 campos e mantém o protótipo nulo', () => {
    const erros = Array.from({ length: 60 }, (_, indice) => ({
      campo: `campo${indice}`,
      mensagem: 'erro',
    }));
    const resposta = traduzirErroApi(
      erro(400, { errors: [...erros, { campo: 'toString', mensagem: 'texto seguro' }] }),
    );

    expect(Object.getPrototypeOf(resposta.campos)).toBeNull();
    expect(Object.keys(resposta.campos).length).toBe(50);
    expect(resposta.campos['campo49']).toBe('erro');
    expect(resposta.campos['campo50']).toBeUndefined();
    expect(resposta.campos['toString']).toBeUndefined();
  });

  it('aceita chave toString sem vazar a função do Object.prototype', () => {
    const resposta = traduzirErroApi(
      erro(400, { errors: [{ campo: 'toString', mensagem: 'texto seguro' }] }),
    );

    expect(Object.getPrototypeOf(resposta.campos)).toBeNull();
    expect(resposta.campos['toString']).toBe('texto seguro');
  });

  it('higieniza a chave do campo (bidi/zero-width) e remove invisíveis (BOM/soft-hyphen) da mensagem', () => {
    const resposta = traduzirErroApi(
      erro(400, {
        errors: [{ campo: '\u200B\u202EvalorCentavos\u202C', mensagem: '\uFEFFInforme\u200B\u00AD um valor' }],
      }),
    );

    expect(resposta.campos['valorCentavos']).toBe('Informe um valor');
    expect(resposta.campos['\u200B\u202EvalorCentavos\u202C']).toBeUndefined();
  });

  it('limita a chave do campo a 64 caracteres', () => {
    const resposta = traduzirErroApi(
      erro(400, { errors: [{ campo: 'x'.repeat(100), mensagem: 'erro' }] }),
    );

    const chave = Object.keys(resposta.campos)[0];
    expect(chave.length).toBe(64);
    expect(resposta.campos[chave]).toBe('erro');
  });
});
